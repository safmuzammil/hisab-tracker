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
        return res.status(200).json({ ok: true, today, aiOn: !!process.env.GEMINI_API_KEY, ...doc });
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
    const keyUpgrade = !!old && date === today && !old.aiOn && !!process.env.GEMINI_API_KEY && !old.upgraded;
    const upgrade = keyUpgrade || (!!old && date === today && (old.v || 1) < C.CW_VERSION);
    if (old && !upgrade) return old;
    if (!old && date !== today) return null;
    const made = await makePuzzle(db, date, now);
    if (!made) return old;
    if (upgrade) { if (keyUpgrade) made.upgraded = true; await ref.set(made); return made; }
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
    const india = all.filter(x => x.scope === 'india').slice(0, 22), world = all.filter(x => x.scope === 'world').slice(0, 22);
    const items = [...india, ...world];
    if (items.length < 6) { console.error('crossword: too little news', feeds); return null; }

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
    if (!puzzle || puzzle.entries.length < 4) { console.error('crossword: could not lay out', entries.length); return null; }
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
    const models = [...new Set([process.env.GEMINI_MODEL, 'gemini-3.8-flash', 'gemini-flash-latest', 'gemini-2.5-flash'].filter(Boolean))];
    const body = JSON.stringify({ contents: [{ role: 'user', parts: [{ text: C.geminiCrosswordPrompt(items, date) }] }], generationConfig: { temperature: 0.4, responseMimeType: 'application/json' } });
    let lastErr = '';
    for (const m of models) {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body, signal: AbortSignal.timeout(40000) });
        if (r.status === 404 || r.status === 400) { lastErr = `model ${m}: HTTP ${r.status}`; continue; }
        if (!r.ok) throw new Error(`Gemini HTTP ${r.status}${r.status === 429 ? ' (free limit reached for now)' : ''}`);
        const j = await r.json();
        const text = (((j.candidates || [])[0] || {}).content || {}).parts?.map(p => p.text || '').join('') || '';
        const entries = C.parseCrosswordReply(text, items);
        if (entries.length < 4) throw new Error('Gemini gave too few usable clues');
        return entries;
    }
    throw new Error('No Gemini model available (' + lastErr + ')');
}
