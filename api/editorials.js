// Vercel Serverless Function: Editorials (headlines + short RSS intros + links only).
//
//   GET  /api/editorials?date=YYYY-MM-DD        → cached items for that day (anyone). Send the Firebase ID token
//                                                  as "Authorization: Bearer <token>" to also get isAdmin.
//   POST /api/editorials                         → refresh now. Admins only (Firebase ID token whose email is in ADMIN_EMAILS).
//   GET  /api/editorials?cron=1                  → daily refresh from a scheduler, with "Authorization: Bearer <CRON_SECRET>"
//                                                  (Vercel Cron sends this header automatically) or ?key=<CRON_SECRET>.
//
// Firestore: editorials/{YYYY-MM-DD} = { date, items: { <sourceId>: [...] }, updatedAt }
//            editorialsMeta/status  = { lastRun, sources: { <sourceId>: { lastSuccess, lastAttempt, lastError, count } } }
// Only the Admin SDK touches these collections; firestore.rules keeps them closed to clients.
import { getAuth } from 'firebase-admin/auth';
import { FieldPath } from 'firebase-admin/firestore';
import { admin } from './_firebase.js';
import { EDITORIAL_SOURCES } from '../lib/editorials-config.js';
import { parseFeed, decodeBody, groupByDate, mergeItems, dateKeyInTz, isDateKey } from '../lib/editorials.js';

const FETCH_TIMEOUT_MS = 15000;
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
        const day = daySnap.exists ? daySnap.data() : null;
        let latestDate = null;
        if (!day) {
            const prev = await db.collection('editorials').where(FieldPath.documentId(), '<=', date)
                .orderBy(FieldPath.documentId(), 'desc').limit(1).get();
            latestDate = prev.empty ? null : prev.docs[0].id;
        }
        const meta = metaSnap.exists ? metaSnap.data() : {};
        return res.status(200).json({
            ok: true, date, isAdmin,
            items: day ? day.items || {} : {},
            updatedAt: day ? day.updatedAt || null : null,
            latestDate,
            lastRun: meta.lastRun || null,
            status: meta.sources || {},
        });
    } catch (e) {
        console.error('editorials error:', e);
        return res.status(500).json({ ok: false, error: e.message || 'Server error' });
    }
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

// Fetch one source, trying its feed URLs in order.
export async function fetchSource(src) {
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

    const results = await Promise.all(EDITORIAL_SOURCES.filter(s => (s.rss || []).length).map(async src => {
        try { const r = await fetchSource(src); return { src, ok: true, ...r }; }
        catch (e) { return { src, ok: false, error: e.message }; }
    }));

    // date → sourceId → items
    const perDate = {};
    for (const r of results) {
        if (!r.ok) continue;
        for (const [k, list] of Object.entries(groupByDate(r.items, today))) {
            ((perDate[k] ||= {})[r.src.id] ||= []).push(...list);
        }
    }

    const dates = Object.keys(perDate);
    const snaps = dates.length ? await db.getAll(...dates.map(d => db.collection('editorials').doc(d))) : [];
    const batch = db.batch();
    snaps.forEach((snap, i) => {
        const d = dates[i];
        const items = { ...((snap.exists && snap.data().items) || {}) };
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
