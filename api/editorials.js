// Vercel Serverless Function: Editorials (headlines + short RSS intros + links only).
//
//   GET  /api/editorials?date=YYYY-MM-DD        → cached items for that day (anyone). Send the Firebase ID token
//                                                  as "Authorization: Bearer <token>" to also get isAdmin.
//   POST /api/editorials                         → refresh now. Admins only (Firebase ID token whose email is in ADMIN_EMAILS).
//   GET  /api/editorials?read=<article url>      → the article's paragraphs for Hisab's reader. Admins only; never stored.
//   GET  /api/editorials?cron=1                  → daily refresh from a scheduler, with "Authorization: Bearer <CRON_SECRET>"
//                                                  (Vercel Cron sends this header automatically) or ?key=<CRON_SECRET>.
//
// Firestore: editorials/{YYYY-MM-DD} = { date, items: { <sourceId>: [...] }, updatedAt }
//            editorialsMeta/status  = { lastRun, sources: { <sourceId>: { lastSuccess, lastAttempt, lastError, count } } }
// Only the Admin SDK touches these collections; firestore.rules keeps them closed to clients.
import { getAuth } from 'firebase-admin/auth';
import { admin, firestoreDiag } from './_firebase.js';
import { EDITORIAL_SOURCES } from '../lib/editorials-config.js';
import { parseFeed, decodeBody, groupByDate, mergeItems, dateKeyInTz, isDateKey, listPageLinks, itemFromArticle, linkFits, onSourceDay, articleMeta, articleParagraphs } from '../lib/editorials.js';

export const config = { maxDuration: 60 };
const FETCH_TIMEOUT_MS = 12000;
const UA = 'Mozilla/5.0 (compatible; HisabEditorials/1.0; RSS reader; +https://hisab-tracker.vercel.app)';

export default async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    let db;
    try { ({ db } = admin()); } catch (e) { return res.status(500).json({ ok: false, error: e.message }); }

    try {
        const bearer = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');

        // Scheduled run
        if (req.method === 'GET' && req.query.cron) {
            const secret = process.env.CRON_SECRET;
            const given = bearer || req.query.key;
            if (!secret || given !== secret) return res.status(401).json({ ok: false, error: 'unauthorized' });
            const result = await refreshAll(db);
            return res.status(200).json({ ok: true, ...result });
        }

        const isAdmin = await checkAdmin(bearer);

        // Read one article inside Hisab (sources with reader: true). Fetched on request, not stored.
        if (req.method === 'GET' && req.query.read) {
            if (!isAdmin) return res.status(403).json({ ok: false, error: 'Reading inside Hisab is only for the app owner. Sign in, and add your email to ADMIN_EMAILS on Vercel.' });
            const src = readerSourceFor(req.query.read);
            if (!src) return res.status(400).json({ ok: false, error: 'That article can’t be opened here' });
            const html = await fetchFeed(src.url);
            const meta = articleMeta(html);
            if (!meta) return res.status(502).json({ ok: false, error: 'Couldn’t read this article. Open it on the site instead.' });
            res.setHeader('Cache-Control', 'private, no-store');
            return res.status(200).json({ ok: true, title: meta.title, pubDate: meta.pubDate, link: src.url, source: src.src.name, paragraphs: articleParagraphs(html, meta.body) });
        }

        // Manual refresh
        if (req.method === 'POST') {
            if (!isAdmin) return res.status(403).json({ ok: false, error: 'Only admins can refresh' });
            const result = await refreshAll(db);
            return res.status(200).json({ ok: true, isAdmin, ...result });
        }

        if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'method not allowed' });

        // Read
        const date = isDateKey(req.query.date) ? req.query.date : dateKeyInTz();
        const [daySnap, metaSnap] = await Promise.all([
            db.collection('editorials').doc(date).get(),
            db.collection('editorialsMeta').doc('status').get(),
        ]);
        let day = daySnap.exists ? daySnap.data() : null;
        let meta = metaSnap.exists ? metaSnap.data() : {};
        // Self-heal: if today's items are missing or stale and no refresh ran recently, fetch the feeds now,
        // so the page works even when the daily scheduler hasn't run.
        if (date === dateKeyInTz() && needsRefresh(day, meta)) {
            try {
                await refreshAll(db);
                const [d2, m2] = await Promise.all([
                    db.collection('editorials').doc(date).get(),
                    db.collection('editorialsMeta').doc('status').get(),
                ]);
                day = d2.exists ? d2.data() : null;
                meta = m2.exists ? m2.data() : {};
            } catch (e) { console.error('editorials: auto-refresh failed', e.message); }
        }
        // No items for this day: point to the most recent earlier day that has some.
        // (A "newest first by document id" query is refused by Firestore, so look back day by day.)
        let latestDate = null;
        if (!day) {
            try { latestDate = await latestDayBefore(db, date); }
            catch (e) { console.error('editorials: look-back failed', e.message); }
        }
        return res.status(200).json({
            ok: true, date, isAdmin,
            items: day ? cleanItems(day.items) : {},
            updatedAt: day ? day.updatedAt || null : null,
            latestDate,
            lastRun: meta.lastRun || null,
            status: meta.sources || {},
        });
    } catch (e) {
        console.error('editorials error:', e);
        const diag = e && e.code === 5 ? await firestoreDiag(db) : undefined;
        if (diag) console.error('editorials: Firestore NOT_FOUND diagnosis', JSON.stringify(diag));
        return res.status(500).json({ ok: false, error: diag ? notFoundHelp(diag) : (e.message || 'Server error'), diag });
    }
}

// Drop stored items that no longer fit their section (e.g. a video copy saved before linkPattern existed).
export function cleanItems(items) {
    const out = {};
    for (const [sid, list] of Object.entries(items || {})) {
        const src = EDITORIAL_SOURCES.find(s => s.id === sid);
        out[sid] = (list || []).filter(it => it && linkFits(it.link, src) && (!src || !src.titleMatch || String(it.title).includes(src.titleMatch)));
    }
    return out;
}

const LOOK_BACK_DAYS = 14;
const STALE_MS = 6 * 3600e3;          // today's items older than this are refreshed on read
const MIN_GAP_MS = 20 * 60e3;         // but never more often than this
export function needsRefresh(day, meta, now = Date.now()) {
    const lastRun = Date.parse(meta && meta.lastRun) || 0;
    if (now - lastRun < MIN_GAP_MS) return false;
    // A source added since the last run (e.g. Madhyamam) is fetched right away.
    const known = (meta && meta.sources) || {};
    if (EDITORIAL_SOURCES.some(s => ((s.rss || []).length || s.listPage) && !known[s.id])) return true;
    const updated = Date.parse(day && day.updatedAt) || 0;
    return now - updated > STALE_MS;
}
export function previousDateKeys(date, n = LOOK_BACK_DAYS) {
    const t = Date.parse(date + 'T00:00:00Z');
    return Array.from({ length: n }, (_, i) => new Date(t - (i + 1) * 864e5).toISOString().slice(0, 10));
}
async function latestDayBefore(db, date) {
    const snaps = await db.getAll(...previousDateKeys(date).map(d => db.collection('editorials').doc(d)));
    const hit = snaps.find(s => s.exists && Object.values(s.data().items || {}).some(l => (l || []).length));
    return hit ? hit.id : null;
}

// Plain-English reason for a Firestore NOT_FOUND, from the diagnosis.
export function notFoundHelp(d) {
    const msg = (d.rest && d.rest.message) || '';
    if (d.envOverrides && d.envOverrides.length) return `The server's database isn't reachable: remove ${d.envOverrides.join(', ')} from Vercel's environment variables. (${msg})`;
    if (/does not exist/i.test(msg)) return `The server is using project "${d.projectId}", which has no Firestore database "${d.databaseId}". Use a service account key from the project the app uses. (${msg})`;
    if (d.rest && d.rest.status === 200) return `The server can read project "${d.projectId}" over REST but not over gRPC. (${msg})`;
    return `The server's database isn't reachable (project "${d.projectId}", database "${d.databaseId}"). ${msg}`;
}

async function checkAdmin(idToken) {
    const allowed = String(process.env.ADMIN_EMAILS || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
    if (!idToken || !allowed.length || idToken === process.env.CRON_SECRET) return false;
    try {
        const t = await getAuth().verifyIdToken(idToken);
        return !!(t.email && t.email_verified !== false && allowed.includes(t.email.toLowerCase()));
    } catch { return false; }
}

export async function fetchFeed(url) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
    try {
        const r = await fetch(url, {
            signal: ctrl.signal, redirect: 'follow',
            headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.5' },
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return decodeBody(await r.arrayBuffer(), r.headers.get('content-type') || '');
    } catch (e) {
        throw new Error(e.name === 'AbortError' ? 'timed out' : e.message);
    } finally { clearTimeout(timer); }
}

// Only article pages of a reader source, on its own host.
function readerSourceFor(raw) {
    let u; try { u = new URL(String(raw)); } catch { return null; }
    for (const src of EDITORIAL_SOURCES) {
        if (!src.reader || u.protocol !== 'https:') continue;
        const host = u.hostname.toLowerCase();
        if (!(src.allowedHosts || []).some(h => host === h || host.endsWith('.' + h))) continue;
        if (!u.pathname.includes(src.listPattern) || !/-\d{5,}\/?$/.test(u.pathname)) continue;
        return { src, url: u.origin + u.pathname };
    }
    return null;
}

// A source without a feed: read the newest article links from its page, then each article's headline/date/summary.
export async function fetchListSource(src) {
    const links = listPageLinks(await fetchFeed(src.listPage), src).slice(0, src.maxNew || 6);
    if (!links.length) throw new Error(`${src.listPage}: no articles found on the page`);
    const items = (await Promise.all(links.map(async link => {
        try { return itemFromArticle(await fetchFeed(link), link, src); } catch { return null; }
    }))).filter(Boolean);
    if (!items.length) throw new Error(`${src.listPage}: couldn't read any article`);
    return { items, url: src.listPage };
}

// Fetch one source, trying its feed URLs in order.
export async function fetchSource(src) {
    if (!(src.rss || []).length && src.listPage) return fetchListSource(src);
    let lastErr = 'no RSS feed configured';
    for (const url of src.rss || []) {
        try {
            const items = parseFeed(await fetchFeed(url), src);
            if (!items.length) throw new Error('feed had no usable items');
            return { items, url };
        } catch (e) { lastErr = `${url}: ${e.message}`; }
    }
    throw new Error(lastErr);
}

// Fetch all feeds, merge into the per-date docs. A failed feed leaves its cached data untouched.
export async function refreshAll(db, now = Date.now()) {
    const today = dateKeyInTz(now);
    const nowIso = new Date(now).toISOString();
    const metaRef = db.collection('editorialsMeta').doc('status');
    const metaSnap = await metaRef.get();
    const prevSources = (metaSnap.exists && metaSnap.data().sources) || {};

    const results = await Promise.all(EDITORIAL_SOURCES.filter(s => (s.rss || []).length || s.listPage).map(async src => {
        try { const r = await fetchSource(src); return { src, ok: true, ...r }; }
        catch (e) { return { src, ok: false, error: e.message }; }
    }));

    // date → sourceId → items
    const perDate = {};
    for (const r of results) {
        if (!r.ok) continue;
        for (const [k, list] of Object.entries(groupByDate(r.items, today))) {
            if (!onSourceDay(k, r.src)) continue;
            ((perDate[k] ||= {})[r.src.id] ||= []).push(...list);
        }
    }

    const dates = Object.keys(perDate);
    const snaps = dates.length ? await db.getAll(...dates.map(d => db.collection('editorials').doc(d))) : [];
    const batch = db.batch();
    snaps.forEach((snap, i) => {
        const d = dates[i];
        const items = cleanItems(snap.exists && snap.data().items);
        for (const [sid, list] of Object.entries(perDate[d])) items[sid] = mergeItems(items[sid], list);
        batch.set(snap.ref, { date: d, items, updatedAt: nowIso });
    });

    const sources = { ...prevSources };
    const summary = {};
    for (const r of results) {
        const prev = prevSources[r.src.id] || {};
        sources[r.src.id] = r.ok
            ? { lastSuccess: nowIso, lastAttempt: nowIso, lastError: null, count: r.items.length, feedUrl: r.url }
            : { ...prev, lastAttempt: nowIso, lastError: r.error };
        summary[r.src.id] = r.ok ? { ok: true, items: r.items.length } : { ok: false, error: r.error };
    }
    batch.set(metaRef, { lastRun: nowIso, sources });
    await batch.commit();
    return { today, datesUpdated: dates.sort(), sources: summary };
}
