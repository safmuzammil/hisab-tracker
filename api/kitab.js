// Kitab Q&A: questions about Shafi'i fiqh answered only from the books' text.
//   POST /api/kitab  {q, books?}         → answer (Gemini, free tier) or the passages alone, with book/volume/page
//   POST /api/kitab  {q, compare: true}  → the two books side by side (lib/khilaf.js): what each says, and whether they agree
//   GET  /api/kitab?warm=1               → wakes the book search (call when the tab opens); returns its state
//   GET  /api/kitab?books=1              → the books in the library
//   GET  /api/kitab?book=&vol=&page=     → full text of one printed page (page viewer)
// Auth: Authorization: Bearer <Firebase ID token> of a signed-in user.
// Env: KITAB_SERVICE_URL, KITAB_SERVICE_KEY (the Cloud Run search server), GEMINI_API_KEY (free tier key),
//      optional GEMINI_MODEL, KITAB_DAILY_LIMIT (questions per user per day, default 40; admins unlimited).
// Costs nothing per question: Gemini's free tier writes the answer; when it is busy or over its daily limit
// the passages are shown on their own. Paid AI is never called.
import { admin } from './_firebase.js';
import { getAuth } from 'firebase-admin/auth';
import crypto from 'node:crypto';
import * as K from '../lib/kitab.js';
import * as C from '../lib/khilaf.js';

export const config = { maxDuration: 60 };

const SVC = () => String(process.env.KITAB_SERVICE_URL || '').replace(/\/+$/, '');
const CACHE_DAYS = 30;

export default async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (!SVC() || !process.env.KITAB_SERVICE_KEY) return res.status(500).json({ ok: false, error: 'Kitab is not set up: add KITAB_SERVICE_URL and KITAB_SERVICE_KEY on Vercel.' });
    let db;
    try { ({ db } = admin()); } catch (e) { return res.status(500).json({ ok: false, error: e.message }); }
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) return res.status(401).json({ ok: false, error: 'Sign in to ask the books.' });
    let user;
    try { user = await getAuth().verifyIdToken(token); } catch (e) {
        return res.status(401).json({ ok: false, error: e.code === 'auth/id-token-expired' ? 'Your sign-in expired. Reload the app.' : 'Couldn’t check your sign-in.' });
    }
    try {
        if (req.method === 'GET') {
            if (req.query.warm) return res.status(200).json(await warm());
            if (req.query.books) return res.status(200).json(await svc('GET', '/books'));
            if (req.query.book) {
                const vol = parseInt(req.query.vol, 10), page = parseInt(req.query.page, 10);
                if (!/^[a-z0-9-]{2,62}$/.test(req.query.book) || !vol || !page) return res.status(400).json({ ok: false, error: 'bad page' });
                return res.status(200).json(await svc('GET', `/page?book=${encodeURIComponent(req.query.book)}&vol=${vol}&page=${page}`));
            }
            return res.status(400).json({ ok: false, error: 'unknown request' });
        }
        if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST a question' });
        const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
        const q = String(body.q || '').replace(/\s+/g, ' ').trim();
        if (q.length < 3) return res.status(400).json({ ok: false, error: 'Type a question.' });
        if (q.length > 600) return res.status(400).json({ ok: false, error: 'Please keep the question under 600 characters.' });
        const books = (Array.isArray(body.books) ? body.books : []).filter(b => /^[a-z0-9-]{2,62}$/.test(b)).slice(0, 20);
        const out = body.compare === true ? await compare(db, user, q, !!body.fresh) : await ask(db, user, q, books, !!body.fresh);
        return res.status(200).json(out);
    } catch (e) {
        if (e.waking) return res.status(200).json({ ok: false, status: 'waking', message: 'The book search is waking up. This takes up to a minute after a quiet spell.' });
        if (e.limit) return res.status(429).json({ ok: false, status: 'limit', error: e.message });
        return res.status(502).json({ ok: false, error: e.message || String(e) });
    }
}

function isAdmin(user) {
    const allowed = String(process.env.ADMIN_EMAILS || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
    return !!user.email && allowed.includes(String(user.email).toLowerCase());
}

// Call the search server. A sleeping server answers 503 (or is slow to accept); both mean "waking".
async function svc(method, path, body, timeoutMs = 25000) {
    let r;
    try {
        r = await fetch(SVC() + path, {
            method, headers: { 'X-Kitab-Key': process.env.KITAB_SERVICE_KEY, ...(body ? { 'Content-Type': 'application/json' } : {}) },
            body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(timeoutMs),
        });
    } catch (e) {
        if (e.name === 'TimeoutError') { const w = new Error('waking'); w.waking = true; throw w; }
        throw new Error('Couldn’t reach the book search: ' + e.message);
    }
    if (r.status === 503) { const w = new Error('waking'); w.waking = true; throw w; }
    if (r.status === 401) throw new Error('The book search refused the key. Check KITAB_SERVICE_KEY on Vercel matches the server.');
    if (r.status === 429) { const l = new Error('Too many searches in a minute. Wait a moment.'); l.limit = true; throw l; }
    if (r.status === 404) return { ok: false, notFound: true };
    if (!r.ok) throw new Error(`Book search error (HTTP ${r.status})`);
    return { ok: true, ...(await r.json()) };
}

async function warm() {
    try {
        const r = await fetch(SVC() + '/health', { signal: AbortSignal.timeout(9000) });
        const j = await r.json().catch(() => ({}));
        return { ok: true, state: j.state || 'loading', books: j.books || 0 };
    } catch (e) { return { ok: true, state: 'waking' }; }
}

async function countQuestion(db, user) {
    if (isAdmin(user)) return;
    const limit = parseInt(process.env.KITAB_DAILY_LIMIT || '40', 10);
    const day = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
    const ref = db.collection('kitabUsage').doc(user.uid);
    await db.runTransaction(async t => {
        const d = (await t.get(ref)).data() || {};
        const n = d.day === day ? (d.n || 0) : 0;
        if (n >= limit) { const e = new Error(`You’ve asked ${limit} questions today. Kitab opens again tomorrow.`); e.limit = true; throw e; }
        t.set(ref, { day, n: n + 1 });
    });
}

async function ask(db, user, q, books, fresh) {
    const lang = K.detectLang(q);
    const key = crypto.createHash('sha256').update(K.cacheKeyText(q, books) + '|' + K.ANSWER_VERSION).digest('hex').slice(0, 40);
    const cref = db.collection('kitabCache').doc(key);
    if (!fresh) {
        const c = (await cref.get()).data();
        // A saved "passages only" answer is retried once Gemini may be back (after an hour).
        if (c && Date.now() - c.at < CACHE_DAYS * 864e5 && (c.out.mode !== 'passages' || Date.now() - c.at < 3600e3)) return { ...c.out, cached: true };
    }
    await countQuestion(db, user);

    // 1. Arabic search words for English/Malayalam questions (free AI; the server's glossary covers it if this fails).
    let kw = { question_ar: '', keywords: [] }, kwError = '';
    if (lang !== 'ar' && process.env.GEMINI_API_KEY) {
        try { kw = K.parseKeywords(await geminiText(K.keywordPrompt(q), { budgetMs: 9000, lite: true })); } catch (e) { kwError = e.message; }
    }
    // 2. Search the books.
    const sq = kw.question_ar ? `${kw.question_ar} ${q}` : q;
    const s = await svc('POST', '/search', { q: sq.slice(0, 1000), keywords: kw.keywords, books, top_k: 10, follow: true }); // each passage joined with the next, so a correction just past the cut is read
    const passages = (s.results || []).map(K.slimPassage);
    const base = { ok: true, q, lang, index: s.index || null, keywords: kw.keywords, disclaimer: K.DISCLAIMER[lang] || K.DISCLAIMER.en };
    if (s.status !== 'ok' || !passages.length) {
        const out = { ...base, status: 'not_found', mode: 'none', passages: [], weak: (s.weak_results || []).map(K.slimPassage) };
        db.collection('kitabGaps').add({ q, lang, books, at: Date.now(), best: s.best_dense || 0 }).catch(() => { });
        return out;
    }
    // 3. The free AI writes the answer from the top passages only; code checks every quote.
    let answer = null, aiError = '', aiDetail = '';
    if (process.env.GEMINI_API_KEY) {
        const use = passages.slice(0, 8);
        try {
            answer = K.checkAnswer(await geminiText(K.answerPrompt(q, lang, use), { budgetMs: 40000 }), use);
            if (!answer) aiError = 'The AI’s answer didn’t match the passages, so only the passages are shown.';
        } catch (e) { aiError = e.message; aiDetail = e.detail || ''; }
    } else aiError = 'No free AI key (GEMINI_API_KEY) is set, so only the passages are shown.';
    let out;
    if (answer && answer.found === false) out = { ...base, status: 'not_answered', mode: 'ai', passages, note: 'The passages found don’t answer this question directly.' };
    else if (answer) out = { ...base, status: 'ok', mode: 'ai', answer, passages };
    else out = { ...base, status: 'ok', mode: 'passages', passages, aiError, aiDetail: aiDetail || kwError.slice(0, 200) };
    if (out.status !== 'ok' || out.mode === 'passages') db.collection('kitabGaps').add({ q, lang, books, at: Date.now(), best: s.best_dense || 0, why: out.status === 'ok' ? 'no-ai' : out.status }).catch(() => { });
    cref.set({ at: Date.now(), out }).catch(() => { });
    return out;
}

// Side by side. Each book is searched on its own, so one book can't crowd the other out of the results.
// Free AI calls: Arabic search words (not for Arabic questions), the comparison, and a second reading that checks it.
async function compare(db, user, q, fresh) {
    const t0 = Date.now(), left = () => 56000 - (Date.now() - t0); // the function stops at 60 s
    const lang = K.detectLang(q);
    const key = crypto.createHash('sha256').update(K.cacheKeyText(q, [C.COMPARE_VERSION])).digest('hex').slice(0, 40);
    const cref = db.collection('kitabCache').doc(key);
    if (!fresh) {
        const c = (await cref.get()).data();
        // Passages only, or never double-checked: worth another try after an hour.
        const whole = c && c.out.mode !== 'passages' && !(c.out.compare && !c.out.compare.checked);
        if (c && Date.now() - c.at < (whole ? CACHE_DAYS * 864e5 : 3600e3)) return { ...c.out, cached: true };
    }
    await countQuestion(db, user);
    let kw = { question_ar: '', keywords: [] };
    if (lang !== 'ar' && process.env.GEMINI_API_KEY) {
        try { kw = K.parseKeywords(await geminiText(K.keywordPrompt(q), { budgetMs: 9000, lite: true })); } catch (e) { /* the server's glossary covers it */ }
    }
    const sq = (kw.question_ar ? `${kw.question_ar} ${q}` : q).slice(0, 1000);
    const found = await Promise.all(C.PAIR.map(b => svc('POST', '/search', { q: sq, keywords: kw.keywords, books: [b.id], top_k: C.PER_BOOK, follow: true })));
    // Without the joined passages a correction just past the cut would be missed, and the weaker view shown as the book's.
    if (found.some(s => s.status === 'ok' && !s.follow)) throw new Error('Side by side needs the updated search server (run kitab\\deploy.ps1).');
    const passages = found.flatMap((s, i) => (s.status === 'ok' ? s.results || [] : []).filter(p => p.book_id === C.PAIR[i].id).slice(0, C.PER_BOOK).map(K.slimPassage));
    const base = { ok: true, kind: 'compare', q, lang, keywords: kw.keywords, passages, disclaimer: K.DISCLAIMER[lang] || K.DISCLAIMER.en };
    const gap = why => db.collection('kitabGaps').add({ q, lang, books: C.PAIR.map(b => b.id), at: Date.now(), best: Math.max(...found.map(s => s.best_dense || 0)), why }).catch(() => { });
    if (!passages.length) { gap('compare-not-found'); return { ...base, status: 'not_found', mode: 'none', weak: found.flatMap(s => (s.weak_results || []).slice(0, 2)).map(K.slimPassage) }; }

    let cmp = null, aiError = '', aiDetail = '';
    if (process.env.GEMINI_API_KEY) {
        try {
            cmp = C.checkCompare(await geminiText(C.comparePrompt(q, lang, passages), { budgetMs: Math.min(34000, left() - 8000) }), passages);
            if (!cmp) aiError = 'The AI’s comparison couldn’t be used, so only the passages are shown.';
        } catch (e) { aiError = e.message; aiDetail = e.detail || ''; }
    } else aiError = 'No free AI key (GEMINI_API_KEY) is set, so only the passages are shown.';
    if (cmp) {
        const list = C.claimList(cmp);
        if (!list.claims.length) cmp.checked = true; // nothing was claimed, so there is nothing to check
        else if (left() > 5000) {
            try { if (!C.applyVerify(cmp, await geminiText(C.verifyPrompt(q, passages, list), { budgetMs: left() }))) console.error('kitab compare: the second reading was incomplete'); }
            catch (e) { console.error('kitab compare: no second reading:', e.detail || e.message); }
        }
        C.settle(cmp);
    }
    const out = cmp ? { ...base, status: cmp.verdict === 'none' ? 'not_answered' : 'ok', mode: 'ai', compare: cmp } : { ...base, status: 'ok', mode: 'passages', aiError, aiDetail };
    if (!cmp || ['none', 'one_book', 'unclear'].includes(cmp.verdict)) gap(cmp ? 'compare-' + cmp.verdict : 'no-ai');
    cref.set({ at: Date.now(), out }).catch(() => { });
    return out;
}

// Gemini (free tier). Tries models in turn within the budget; busy or limited models fall through to the next.
async function geminiText(prompt, { budgetMs = 30000, lite = false } = {}) {
    const key = process.env.GEMINI_API_KEY;
    // The -latest names follow Google's current models, so retired model names (2.0 shut down in June 2026;
    // 2.5 only for keys that used it before) don't break answers on a new free key.
    const list = lite ? [process.env.GEMINI_LITE_MODEL, 'gemini-flash-lite-latest', 'gemini-3.5-flash-lite', 'gemini-flash-latest', 'gemini-2.5-flash-lite']
        : [process.env.GEMINI_MODEL, 'gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash'];
    const models = [...new Set(list.filter(Boolean))];
    const deadline = Date.now() + budgetMs, errs = [];
    for (const m of models) {
        const left = deadline - Date.now();
        if (left < 3000) break;
        const generationConfig = { temperature: 0.1, responseMimeType: 'application/json' };
        if (m.startsWith('gemini-2.5-flash')) generationConfig.thinkingConfig = { thinkingBudget: lite ? 0 : 512 };
        // Low thinking keeps answers inside the time limit; the passages do the work.
        if (!m.startsWith('gemini-2.5')) generationConfig.thinkingConfig = { thinkingLevel: 'low' };
        let r;
        try {
            // Each model gets a share of the time, so one slow model can't use it all up.
            const share = Math.max(6000, Math.min(lite ? 8000 : 20000, left - 2000));
            r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, {
                method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
                body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig }), signal: AbortSignal.timeout(share),
            });
        } catch (e) { errs.push(`${m}: ${e.name === 'TimeoutError' ? 'timed out' : e.message}`); continue; }
        if (r.status === 401 || r.status === 403) throw new Error('Gemini refused the key; check GEMINI_API_KEY on Vercel.');
        if (r.status === 402) throw new Error('Gemini says the key’s Google project has paid billing with no credit. Use a free-tier key from AI Studio.');
        if (!r.ok) {
            const t = (await r.text().catch(() => '')).replace(/\s+/g, ' ');
            const msg = (t.match(/"message":\s*"([^"]{0,140})/) || [])[1] || '';
            errs.push(`${m}: HTTP ${r.status}${r.status === 429 ? ' (free limit)' : ''}${msg ? ' ' + msg : ''}`); continue;
        }
        const j = await r.json().catch(() => ({}));
        const text = (((j.candidates || [])[0] || {}).content || {}).parts?.map(p => p.text || '').join('') || '';
        if (text) return text;
        errs.push(`${m}: empty reply`);
    }
    const limit = errs.some(e => /429/.test(e));
    console.error('kitab gemini failed:', errs.join(' | '));
    const e = new Error((limit ? 'The free AI has reached its limit for now' : 'The free AI didn’t answer') + ', so only the passages are shown.');
    e.detail = errs.slice(-3).join('; ').slice(0, 400);
    throw e;
}

export const _test = { ask, compare, geminiText };
