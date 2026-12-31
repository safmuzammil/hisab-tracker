// Urdu conversation: answers the learner in Urdu and corrects their mistakes.
//   POST /api/urdu  { text, level, scene, who, topic?, history: [{ me, text }], spoken?, strong? }
// Auth: Authorization: Bearer <Firebase ID token> of a signed-in user.
// Env: GEMINI_API_KEY (free tier key), optional URDU_DAILY_LIMIT (messages per user per day, default 120).
// Uses the Flash-Lite models first: their free allowance is far bigger, and Kitab and the crossword need the small Flash one.
// "strong" (the "Check again" button) asks Flash first. Nothing the learner writes is stored here.
import { admin } from './_firebase.js';
import { getAuth } from 'firebase-admin/auth';
import * as U from '../lib/urdu.js';
import { parseJson } from '../lib/kitab.js';

export const config = { maxDuration: 60 };
const LITE = ['gemini-flash-lite-latest', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'], FLASH = ['gemini-flash-latest', 'gemini-3.6-flash'];

export default async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST a message' });
    if (!process.env.GEMINI_API_KEY) return res.status(500).json({ ok: false, error: 'The conversation needs GEMINI_API_KEY on Vercel.' });
    let db;
    try { ({ db } = admin()); } catch (e) { return res.status(500).json({ ok: false, error: e.message }); }
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) return res.status(401).json({ ok: false, error: 'Sign in to talk with the trainer.' });
    let user;
    try { user = await getAuth().verifyIdToken(token); } catch (e) {
        return res.status(401).json({ ok: false, error: e.code === 'auth/id-token-expired' ? 'Your sign-in expired. Reload the app.' : 'Couldn’t check your sign-in.' });
    }
    try {
        const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body;
        const out = await turn(db, user, body);
        return res.status(out.status || 200).json(out.body);
    } catch (e) {
        console.error('urdu failed:', e.detail || e.message);
        return res.status(502).json({ ok: false, error: e.detail ? e.message : 'The trainer couldn’t answer. Try again.', detail: e.detail || undefined });
    }
}

async function turn(db, user, body) {
    const r = U.cleanRequest(body);
    if (!r.text) return { status: 400, body: { ok: false, error: 'Write or say something first.' } };
    if (r.text.length > 400) return { status: 400, body: { ok: false, error: 'Please keep it under 400 characters.' } };
    if (!await count(db, user)) return { status: 429, body: { ok: false, error: 'That’s enough talking for today. The conversation opens again tomorrow. Topics and mistakes still work.' } };
    return { body: { ok: true, ...await ask(U.turnPrompt(r), r) } };
}

async function count(db, user) {
    const limit = parseInt(process.env.URDU_DAILY_LIMIT || '120', 10), day = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
    const ref = db.collection('urduUsage').doc(user.uid);
    return db.runTransaction(async t => {
        const d = (await t.get(ref)).data() || {}, n = d.day === day ? (d.n || 0) : 0;
        if (n >= limit) return false;
        t.set(ref, { day, n: n + 1 });
        return true;
    });
}

async function ask(prompt, r) {
    const deadline = Date.now() + 45000, errs = [];
    let limited = false;
    for (const m of r.strong ? [...FLASH, ...LITE] : [...LITE, ...FLASH]) {
        const left = deadline - Date.now();
        if (left < 3000) break;
        let g;
        try {
            g = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
                method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
                body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.3, responseMimeType: 'application/json', thinkingConfig: { thinkingLevel: 'low' } } }),
                signal: AbortSignal.timeout(Math.min(15000, left)),
            });
        } catch (e) { errs.push(`${m}: ${e.name === 'TimeoutError' ? 'timed out' : e.message}`); continue; }
        if (!g.ok) {
            const msg = ((await g.text().catch(() => '')).replace(/\s+/g, ' ').match(/"message":\s*"([^"]{0,140})/) || [])[1] || '';
            if (g.status === 429) limited = true;
            errs.push(`${m}: HTTP ${g.status} ${msg}`);
            if ([401, 402, 403].includes(g.status)) break; // the key itself is refused
            continue;
        }
        const j = await g.json().catch(() => ({}));
        const out = U.checkTurn(parseJson((j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('')), r.text);
        if (out) return { ...out, strong: FLASH.includes(m) };
        errs.push(`${m}: no usable answer`);
    }
    const e = new Error(limited ? 'The free AI has reached its limit for now. Try again later; topics and mistakes still work.' : 'The free AI didn’t answer. Try again in a minute.');
    e.detail = errs.slice(-3).join('; ').slice(0, 400) || 'timed out';
    throw e;
}
export const _test = { turn };
