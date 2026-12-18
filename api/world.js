// "This week": the week's significant analysis on world politics, the economy and tech.
//   GET /api/world?week=YYYY-MM-DD (a Monday; default this week) [&refresh=1]
//   Auth: Authorization: Bearer <Firebase ID token> of a signed-in user,
//         or Bearer <CRON_SECRET> / ?key=<CRON_SECRET> (to warm the cache from a scheduler).
// Feeds are fetched on demand when the week's data is older than STALE_MINUTES and kept in
// Firestore (collection "world", one doc per week). Only headlines, short intros and links are stored.
// Optional env: GEMINI_API_KEY (free key from aistudio.google.com) → Gemini rates each story's
// significance and adds a "why it matters" line. GEMINI_MODEL overrides the model.
import { admin } from './_firebase.js';
import { getAuth } from 'firebase-admin/auth';
import { WORLD_SOURCES, STALE_MINUTES, LANES, KEEP_DAYS } from '../lib/world-config.js';
import * as W from '../lib/world.js';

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
        if (!given) return res.status(401).json({ ok: false, error: 'Sign in to load this week’s reads.' });
        try { await getAuth().verifyIdToken(given); } catch (e) {
            const code = e.code || e.errorInfo?.code || '';
            console.error('world: verifyIdToken failed', code, e.message);
            const error = code === 'auth/id-token-expired' ? 'Your sign-in expired. Reload the app.'
                : `Couldn’t check your sign-in (${code || e.message || 'unknown error'}).`;
            return res.status(401).json({ ok: false, error, code });
        }
    }
    try {
        const now = Date.now(), thisWeek = W.weekKeyOf(now);
        let week = W.isWeekKey(req.query.week) ? req.query.week : thisWeek;
        if (week > thisWeek) week = thisWeek;
        const ref = db.collection('world').doc(week);
        let doc = (await ref.get()).data() || null;
        const weekEnd = Date.parse(W.shiftWeek(week, 1) + 'T00:00:00+05:30');
        const age = doc && doc.fetchedAt ? now - doc.fetchedAt : Infinity;
        // Past weeks are finished once fetched after the week ended; very old weeks can't be fetched (feeds only go back ~2 weeks).
        const canFetch = week === thisWeek || (doc ? doc.fetchedAt < weekEnd + 864e5 : now - weekEnd < (KEEP_DAYS - 7) * 864e5);
        const force = req.query.refresh === '1' && age > 5 * 60e3;
        if (canFetch && (force || age > STALE_MINUTES * 60e3)) doc = await refresh(db, now, week);
        doc = doc || { items: [], ai: {}, feeds: {} };
        const digest = W.buildDigest(doc.items || [], doc.ai || {});
        return res.status(200).json({
            ok: true, week, thisWeek, fetchedAt: doc.fetchedAt || 0, feeds: doc.feeds || {}, aiOn: !!process.env.GEMINI_API_KEY, aiError: doc.aiError || '',
            lanes: LANES, sources: WORLD_SOURCES.map(({ id, name, note }) => ({ id, name, note: note || '' })), ...digest,
        });
    } catch (e) {
        return res.status(500).json({ ok: false, error: e.message });
    }
}

async function fetchText(url) {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5' }, redirect: 'follow', signal: AbortSignal.timeout(9000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.text();
}

// Fetch every feed, file the items under the week they were published in, rate new stories with Gemini.
export async function refresh(db, now, week) {
    const results = await Promise.all(WORLD_SOURCES.map(async src => {
        let lastErr = '';
        for (const url of src.rss) {
            try {
                const parsed = W.parseFeed(await fetchText(url));
                if (!parsed.length) { lastErr = 'empty feed'; continue; }
                const r = W.itemsFromFeed(parsed, src, now);
                return { id: src.id, ok: true, items: r.items, n: r.items.length, seen: parsed.length };
            } catch (e) { lastErr = e.name === 'TimeoutError' ? 'timed out' : e.message; }
        }
        return { id: src.id, ok: false, items: [], error: lastErr };
    }));
    const byWeek = new Map();
    for (const r of results) for (const it of r.items) { const wk = W.weekKeyOf(it.at); if (!byWeek.has(wk)) byWeek.set(wk, []); byWeek.get(wk).push(it); }
    const feeds = {};
    for (const r of results) feeds[r.id] = r.ok ? { ok: true, at: now, n: r.n } : { ok: false, at: now, error: r.error };

    const weeks = new Set([week, ...[...byWeek.keys()].filter(k => k >= W.shiftWeek(W.weekKeyOf(now), -1))]);
    let out = null;
    for (const wk of weeks) {
        const ref = db.collection('world').doc(wk);
        const old = (await ref.get()).data() || {};
        const items = W.mergeItems(old.items || [], byWeek.get(wk) || [], now).filter(x => W.weekKeyOf(x.at) === wk);
        const prevFeeds = old.feeds || {};
        const mergedFeeds = {}; for (const [k, v] of Object.entries(feeds)) mergedFeeds[k] = v.ok ? v : Object.assign({}, prevFeeds[k] || {}, { ok: false, error: v.error, at: v.at });
        const doc = { items, ai: old.ai || {}, feeds: mergedFeeds, fetchedAt: now, aiError: '' };
        if (process.env.GEMINI_API_KEY && items.length) {
            try { await rateWithGemini(doc); } catch (e) { doc.aiError = e.message; }
        }
        await ref.set(doc);
        if (wk === week) out = doc;
    }
    return out;
}

async function rateWithGemini(doc) {
    const todo = W.unratedStories(W.buildDigest(doc.items, doc.ai), doc.ai).slice(0, 60);
    if (!todo.length) return;
    const key = process.env.GEMINI_API_KEY;
    const models = [...new Set([process.env.GEMINI_MODEL, 'gemini-3.8-flash', 'gemini-flash-latest', 'gemini-2.5-flash'].filter(Boolean))];
    const body = JSON.stringify({ contents: [{ role: 'user', parts: [{ text: W.geminiPrompt(todo) }] }], generationConfig: { temperature: 0.2, responseMimeType: 'application/json' } });
    let lastErr = '';
    for (const m of models) {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body, signal: AbortSignal.timeout(30000) });
        if (r.status === 404 || r.status === 400) { lastErr = `model ${m}: HTTP ${r.status}`; continue; }
        if (!r.ok) throw new Error(`Gemini HTTP ${r.status}${r.status === 429 ? ' (free limit reached for now)' : ''}`);
        const j = await r.json();
        const text = (((j.candidates || [])[0] || {}).content || {}).parts?.map(p => p.text || '').join('') || '';
        const rated = W.parseGeminiReply(text);
        if (!rated.length) throw new Error('Gemini gave no ratings');
        const byKey = new Map(todo.map(s => [s.key, s]));
        for (const x of rated) {
            const s = byKey.get(x.k); if (!s) continue;
            for (const id of [s.lead.id, ...s.also.map(a => a.id)]) doc.ai[id] = { s: x.s, why: x.why };
        }
        // forget ratings of items no longer stored
        const ids = new Set(doc.items.map(x => x.id));
        for (const id of Object.keys(doc.ai)) if (!ids.has(id)) delete doc.ai[id];
        return;
    }
    throw new Error('No Gemini model available (' + lastErr + ')');
}
