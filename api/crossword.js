// Daily news crossword.
//   GET /api/crossword?date=YYYY-MM-DD (IST; default today; up to 7 days back)
//   Auth: Authorization: Bearer <Firebase ID token> of a signed-in user,
//         or Bearer <CRON_SECRET> / ?key=<CRON_SECRET> (Vercel Cron makes the day's puzzle early in the morning).
// The day's puzzle is made once, from the India and world news feeds in lib/crossword.js, and kept in
// Firestore (collection "crossword", one doc per date) so it is the same on every device all day.
// With GEMINI_API_KEY set, Gemini writes the clues; without it, clues are headlines with a name blanked out.
import { admin } from './_firebase.js';
import { getAuth } from 'firebase-admin/auth';
import * as C from '../lib/crossword.js';
import { parseFeed, cleanLink } from '../lib/world.js';

export const config = { maxDuration: 60 };
const UA = 'Mozilla/5.0 (compatible; HisabReader/1.0; +https://hisab-tracker.vercel.app)';

export default async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    const given = (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || '';
    let db;
    try { ({ db } = admin()); } catch (e) { return res.status(500).json({ ok: false, error: e.message }); }
    const secret = process.env.CRON_SECRET;
    const isCron = !!secret && (given === secret || req.query.key === secret);
    if (!isCron) {
        if (!given) return res.status(401).json({ ok: false, error: 'Sign in to play the news crossword.' });
        try { await getAuth().verifyIdToken(given); } catch (e) {
            const code = e.code || e.errorInfo?.code || '';
            return res.status(401).json({ ok: false, error: code === 'auth/id-token-expired' ? 'Your sign-in expired. Reload the app.' : `Couldn’t check your sign-in (${code || e.message || 'unknown error'}).`, code });
        }
    }
    try {
        const now = Date.now(), today = C.dateKeyInTz(now);
        let date = C.isDateKey(req.query.date) ? req.query.date : today;
        if (date > today) date = today;
        if (date < C.shiftDay(today, -7)) return res.status(400).json({ ok: false, error: 'Only the last 7 days are kept.' });
        const doc = await getOrMake(db, date, today, now);
        if (!doc) return res.status(404).json({ ok: false, date, today, error: 'There was no crossword that day.' });
        return res.status(200).json({ ok: true, today, ...doc, keySet: !!process.env.GEMINI_API_KEY });
    } catch (e) {
        console.error('crossword:', e);
        return res.status(500).json({ ok: false, error: e.message });
    }
}

export async function getOrMake(db, date, today, now = Date.now()) {
    const ref = db.collection('crossword').doc(date);
    const old = (await ref.get()).data() || null;
    // A puzzle made before the Gemini key existed is remade once the key is there (today only).
    // Also remade (today only) when the way puzzles are made changed (CW_VERSION).
    // While the key is set but Gemini keeps failing (e.g. a key from a billed project with no credit), it is
    // tried again every 15 minutes; the puzzle is only replaced when Gemini actually wrote the clues.
    const keySet = !!process.env.GEMINI_API_KEY;
    const versionUp = !!old && date === today && (old.v || 1) < C.CW_VERSION;
    const keyFirst = !!old && date === today && !old.aiOn && keySet && !old.upgraded;
    const keyRetry = !!old && date === today && !old.aiOn && keySet && !!old.upgraded && now - (old.aiTry || old.createdAt || 0) > 15 * 60e3;
    const keyUpgrade = keyFirst || keyRetry;
    const upgrade = keyUpgrade || versionUp;
    if (old && !upgrade) return old;
    if (!old && date !== today) return null;
    // A remake that failed is not tried again for 10 minutes (each try reads the feeds and asks Gemini).
    if (old && old.remakeTry && now - old.remakeTry < 10 * 60e3) return old;
    let made;
    try { made = await makePuzzle(db, date, now); }
    catch (e) {
        const why = e.message || String(e);
        console.error('crossword: remake failed:', why);
        if (!old) throw e;
        const kept = { ...old, remakeTry: now, remakeError: why };
        try { await ref.set(kept); } catch (e2) { }
        return kept;
    }
    if (upgrade) {
        if (keyUpgrade) made.upgraded = true;
        // A retry that still has no Gemini clues keeps the puzzle you may be halfway through.
        if (keyRetry && !versionUp && made.made !== 'gemini') {
            const kept = { ...old, aiTry: now, aiError: made.aiError };
            await ref.set(kept); return kept;
        }
        made.aiTry = now;
        await ref.set(made); return made;
    }
    try { await ref.create(made); return made; }
    catch (e) { const again = (await ref.get()).data(); return again || made; } // someone else made it first
}

async function fetchText(url) {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.5' }, redirect: 'follow', signal: AbortSignal.timeout(9000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.text();
}

export async function makePuzzle(db, date, now = Date.now()) {
    const feeds = {};
    const lists = await Promise.all(C.CW_SOURCES.map(async src => {
        for (const url of src.rss) {
            try {
                const items = C.newsItems(parseFeed(await fetchText(url)), src, now, cleanLink);
                feeds[src.id] = { ok: true, n: items.length };
                return items;
            } catch (e) { feeds[src.id] = { ok: false, error: e.name === 'TimeoutError' ? 'timed out' : e.message }; }
        }
        return [];
    }));
    const all = C.rankNews(C.dedupeNews(lists.flat()));
    const india = all.filter(x => x.scope === 'india').slice(0, 16), world = all.filter(x => x.scope === 'world').slice(0, 16);
    const items = [...india, ...world];
    if (items.length < 6) throw new Error(`only ${items.length} news stories could be read (` + Object.entries(feeds).map(([k, f]) => `${k}: ${f.ok ? f.n : f.error}`).join(', ') + ')');

    let entries = [], aiError = '';
    const aiOn = !!process.env.GEMINI_API_KEY;
    if (aiOn) {
        try { entries = await geminiEntries(items, date); } catch (e) { aiError = e.message; }
    }
    const used = new Set(entries.map(e => e.answer));
    const fb = C.fallbackEntries(items).filter(e => !used.has(e.answer));
    // Top up a thin Gemini answer (or replace a missing one) with headline clues, keeping India/world balanced.
    for (const scope of ['india', 'world']) {
        const have = entries.filter(e => e.scope === scope).length;
        entries.push(...fb.filter(e => e.scope === scope).slice(0, Math.max(0, 8 - have)));
    }
    const puzzle = C.buildPuzzle(entries, date);
    if (!puzzle || puzzle.entries.length < 4) throw new Error(`couldn’t fit the answers into a grid (${entries.length} answers)`);
    const out = { v: C.CW_VERSION, date, puzzle, made: aiOn && !aiError ? 'gemini' : 'headlines', aiOn: aiOn && !aiError, aiError, feeds, createdAt: now };

    // Sunday: a recap crossword from Monday–Saturday.
    if (new Date(date + 'T12:00:00Z').getUTCDay() === 0) {
        const days = Array.from({ length: 6 }, (_, k) => C.shiftDay(date, -6 + k));
        const docs = (await Promise.all(days.map(d => db.collection('crossword').doc(d).get()))).map(s => s.data()).filter(Boolean);
        const rec = C.recapEntries(docs, date);
        if (rec.length >= 6) { const p = C.buildPuzzle(rec, 'recap:' + date); if (p && p.entries.length >= 5) out.recap = p; }
    }
    return out;
}

async function geminiEntries(items, date) {
    const key = process.env.GEMINI_API_KEY;
    const models = [...new Set([process.env.GEMINI_MODEL, 'gemini-2.5-flash', 'gemini-flash-latest', 'gemini-2.0-flash'].filter(Boolean))];
    const prompt = C.geminiCrosswordPrompt(items, date);
    const deadline = Date.now() + 38000; // the whole function has 60 s; feeds take some of it
    let lastErr = '';
    for (const m of models) {
        const left = deadline - Date.now();
        if (left < 5000) { lastErr = lastErr || 'out of time'; break; }
        const generationConfig = { temperature: 0.4, responseMimeType: 'application/json' };
        if (m === 'gemini-2.5-flash') generationConfig.thinkingConfig = { thinkingBudget: 0 };
        const body = JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig });
        let r;
        try { r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body, signal: AbortSignal.timeout(Math.min(30000, left)) }); }
        catch (e) { lastErr = `model ${m}: ${e.name === 'TimeoutError' ? 'timed out' : e.message}`; continue; }
        if (r.status === 404 || r.status === 400) { const t = (await r.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 160); lastErr = `model ${m}: HTTP ${r.status}${t ? ' ' + t : ''}`; continue; }
        if (r.status === 401 || r.status === 403) throw new Error(`Gemini refused the key (HTTP ${r.status}); check GEMINI_API_KEY on Vercel`);
        if (r.status === 402) throw new Error('Gemini HTTP 402: the key belongs to a Google project on paid Prepay billing with no credit left. Make a new key in AI Studio under a new project without billing (free tier) and put it in Vercel');
        if (!r.ok) throw new Error(`Gemini HTTP ${r.status}${r.status === 429 ? ' (free limit reached for now)' : ''}`);
        const j = await r.json();
        const text = (((j.candidates || [])[0] || {}).content || {}).parts?.map(p => p.text || '').join('') || '';
        const entries = C.parseCrosswordReply(text, items);
        if (entries.length < 4) throw new Error('Gemini gave too few usable clues');
        return entries;
    }
    throw new Error('Gemini didn’t answer (' + lastErr + ')');
}
