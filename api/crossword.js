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

// Puzzles made before True or False existed (or whose statements came from headlines while a key is set)
// get the day's statements added without touching the crossword. Retried at most every 15 minutes.
// Sundays get a 15-question weekly quiz (Monday to Sunday); the last day of a month gets a 40-question month quiz.
// Built from the stored days, so no extra Gemini call. ref is given when the doc is already saved.
export async function withBigQuiz(db, ref, doc, date) {
    if (!doc || !doc.puzzle) return doc;
    const wantW = C.isSundayKey(date) && !doc.weekly, wantM = C.isMonthEnd(date) && !doc.monthly;
    if (!wantW && !wantM) return doc;
    const read = async days => (await Promise.all(days.map(d => d === date ? doc : db.collection('crossword').doc(d).get().then(s => s.data())))).filter(Boolean);
    const out = { ...doc };
    if (wantW) { const docs = await read(Array.from({ length: 7 }, (_, k) => C.shiftDay(date, -6 + k))); const q = C.buildBigQuiz(docs, 15, 'w:' + date); out.weekly = q.length >= 8 ? q : []; }
    if (wantM) { const n = Number(date.slice(8)); const docs = await read(Array.from({ length: n }, (_, k) => C.shiftDay(date, -(n - 1) + k))); const q = C.buildBigQuiz(docs, 40, 'o:' + date); out.monthly = q.length >= 15 ? q : []; }
    if (ref) { try { await ref.set(out); } catch (e) { } }
    return out;
}

async function withTrueFalse(ref, doc, date, today, now) {
    const want = date === today && (!doc.tf || (doc.tfMade !== 'gemini' && !!process.env.GEMINI_API_KEY)) && now - (doc.tfAt || 0) > 15 * 60e3;
    if (!want) return doc;
    try {
        const { items } = await readNews(now);
        const t = await makeTrueFalse(items, date);
        if (doc.tf && t.tfMade !== 'gemini') { const kept = { ...doc, tfAt: now, tfError: t.tfError }; await ref.set(kept); return kept; }
        const out = { ...doc, ...t, tfAt: now };
        await ref.set(out); return out;
    } catch (e) {
        const kept = { ...doc, tfAt: now, tfError: e.message }; try { await ref.set(kept); } catch (e2) { } return kept;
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
    if (old && !upgrade) return withBigQuiz(db, ref, await withTrueFalse(ref, old, date, today, now), date);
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
        try { made = await withBigQuiz(db, null, made, date); } catch (e) { }
        await ref.set(made); return made;
    }
    try { made = await withBigQuiz(db, null, made, date); } catch (e) { console.error('crossword: big quiz failed:', e.message); }
    try { await ref.create(made); return made; }
    catch (e) { const again = (await ref.get()).data(); return again || made; } // someone else made it first
}

async function fetchText(url) {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.5' }, redirect: 'follow', signal: AbortSignal.timeout(9000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.text();
}

export async function readNews(now = Date.now()) {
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
    return { items, feeds };
}

export async function makePuzzle(db, date, now = Date.now()) {
    const { items, feeds } = await readNews(now);
    let entries = [], aiError = '';
    const aiOn = !!process.env.GEMINI_API_KEY;
    // Crossword clues and the True or False statements are asked for at the same time.
    const [cw, tfOut] = await Promise.all([
        aiOn ? geminiEntries(items, date).then(e => ({ e }), err => ({ err })) : Promise.resolve({ e: [] }),
        makeTrueFalse(items, date),
    ]);
    if (cw.err) aiError = cw.err.message; else entries = cw.e;
    const used = new Set(entries.map(e => e.answer));
    const fb = C.fallbackEntries(items).filter(e => !used.has(e.answer));
    // Top up a thin Gemini answer (or replace a missing one) with headline clues, keeping India/world balanced.
    for (const scope of ['india', 'world']) {
        const have = entries.filter(e => e.scope === scope).length;
        entries.push(...fb.filter(e => e.scope === scope).slice(0, Math.max(0, 8 - have)));
    }
    const puzzle = C.buildPuzzle(entries, date);
    if (!puzzle || puzzle.entries.length < 4) throw new Error(`couldn’t fit the answers into a grid (${entries.length} answers)`);
    const out = { v: C.CW_VERSION, date, puzzle, made: aiOn && !aiError ? 'gemini' : 'headlines', aiOn: aiOn && !aiError, aiError, feeds, createdAt: now, ...tfOut, tfAt: now };

    // Sunday: a recap crossword from Monday–Saturday.
    if (new Date(date + 'T12:00:00Z').getUTCDay() === 0) {
        const days = Array.from({ length: 6 }, (_, k) => C.shiftDay(date, -6 + k));
        const docs = (await Promise.all(days.map(d => db.collection('crossword').doc(d).get()))).map(s => s.data()).filter(Boolean);
        const rec = C.recapEntries(docs, date);
        if (rec.length >= 6) { const p = C.buildPuzzle(rec, 'recap:' + date); if (p && p.entries.length >= 5) out.recap = p; }
    }
    return out;
}

// Ask Gemini for JSON; tries the models in turn within the time budget. Returns the reply text.
// Busy (503/500/502/504) or rate-limited (429) answers are retried once on the same model after a short wait,
// then the next model is tried, so one overloaded model doesn't leave the day with headline clues.
async function geminiText(prompt, budgetMs = 38000) {
    const key = process.env.GEMINI_API_KEY;
    const models = [...new Set([process.env.GEMINI_MODEL, 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-flash-latest', 'gemini-2.0-flash', 'gemini-2.0-flash-lite'].filter(Boolean))];
    const deadline = Date.now() + budgetMs; // the whole function has 60 s; feeds take some of it
    const errs = [];
    for (const m of models) {
        for (let attempt = 0; attempt < 2; attempt++) {
            const left = deadline - Date.now();
            if (left < 5000) { errs.push('out of time'); return fail(); }
            const generationConfig = { temperature: 0.4, responseMimeType: 'application/json' };
            if (m === 'gemini-2.5-flash') generationConfig.thinkingConfig = { thinkingBudget: 0 };
            const body = JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig });
            let r;
            try { r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body, signal: AbortSignal.timeout(Math.min(30000, left)) }); }
            catch (e) { errs.push(`${m}: ${e.name === 'TimeoutError' ? 'timed out' : e.message}`); break; }
            if (r.status === 404 || r.status === 400) { const t = (await r.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 120); errs.push(`${m}: HTTP ${r.status}${t ? ' ' + t : ''}`); break; }
            if (r.status === 401 || r.status === 403) throw new Error(`Gemini refused the key (HTTP ${r.status}); check GEMINI_API_KEY on Vercel`);
            if (r.status === 402) throw new Error('Gemini HTTP 402: the key belongs to a Google project on paid Prepay billing with no credit left. Make a new key in AI Studio under a new project without billing (free tier) and put it in Vercel');
            if (r.status === 429 || r.status >= 500) {
                errs.push(`${m}: HTTP ${r.status}${r.status === 429 ? ' (free limit)' : ' (busy)'}`);
                if (attempt === 0 && deadline - Date.now() > 8000) { await new Promise(ok => setTimeout(ok, 1500)); continue; }
                break;
            }
            if (!r.ok) { errs.push(`${m}: HTTP ${r.status}`); break; }
            const j = await r.json();
            const text = (((j.candidates || [])[0] || {}).content || {}).parts?.map(p => p.text || '').join('') || '';
            if (text) return text;
            errs.push(`${m}: empty reply`); break;
        }
    }
    return fail();
    function fail() {
        const busy = errs.some(e => /HTTP 50\d/.test(e)), limit = errs.some(e => /HTTP 429/.test(e));
        const why = busy ? 'Gemini HTTP 503: Google’s servers were busy; trying again in 15 minutes' : limit ? 'Gemini HTTP 429: free limit reached for now' : 'Gemini didn’t answer';
        throw new Error(`${why} (${errs.slice(-3).join('; ')})`);
    }
}
async function geminiEntries(items, date) {
    const entries = C.parseCrosswordReply(await geminiText(C.geminiCrosswordPrompt(items, date)), items);
    if (entries.length < 4) throw new Error('Gemini gave too few usable clues');
    return entries;
}
// The day's True or False: Gemini's statements, topped up from headlines when needed.
async function makeTrueFalse(items, date) {
    let tf = [], tfError = '';
    if (process.env.GEMINI_API_KEY) {
        try { tf = C.parseTrueFalseReply(await geminiText(C.geminiTrueFalsePrompt(items, date), 30000), items); if (tf.length < 6) throw new Error('Gemini gave too few statements'); }
        catch (e) { tfError = e.message; tf = []; }
    }
    const tfMade = tf.length ? 'gemini' : 'headlines';
    if (tf.length < C.TF_COUNT) tf.push(...C.fallbackTrueFalse(items, date).slice(0, C.TF_COUNT - tf.length));
    return { tf, tfMade, tfError };
}
