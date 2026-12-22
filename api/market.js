// Prices for investments, and the figures for the halal check.
//   GET /api/market?q=IN:SYMBOL,US:TICKER,CRYPTO:BTC,MF:<ISIN>   → last price of each
//   GET /api/market?halal=US:TICKER                              → AAOIFI ratios from the yearly report
//   Auth: Authorization: Bearer <Firebase ID token> of a signed-in user.
// Free sources: NSE end-of-day file (Indian stocks), AMFI (mutual funds), CoinGecko (crypto),
// SEC EDGAR (US company accounts). US prices need a free Finnhub key.
// Optional env: FINNHUB_API_KEY, COINGECKO_API_KEY (free "demo" key).
// Results are cached in Firestore (collection "market"), so sources are asked only a few times a day.
import { admin } from './_firebase.js';
import { getAuth } from 'firebase-admin/auth';
import * as M from '../lib/market.js';
import { halalVerdict } from '../lib/invest.js';

export const config = { maxDuration: 30 };
const UA = 'Mozilla/5.0 (compatible; HisabReader/1.0; +https://hisab-tracker.vercel.app)';
const HOUR = 3600e3;

export default async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    let db;
    try { ({ db } = admin()); } catch (e) { return res.status(500).json({ ok: false, error: e.message }); }
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) return res.status(401).json({ ok: false, error: 'Sign in to load prices.' });
    try { await getAuth().verifyIdToken(token); } catch (e) { return res.status(401).json({ ok: false, error: 'Couldn’t check your sign-in. Reload the app.' }); }
    try {
        if (req.query.halal) {
            const a = M.parseAsset(req.query.halal);
            if (!a) return res.status(400).json({ ok: false, error: 'Unknown stock.' });
            return res.status(200).json({ ok: true, ...(await halal(db, a, Date.now())) });
        }
        const assets = String(req.query.q || '').split(',').map(M.parseAsset).filter(Boolean).slice(0, 80);
        return res.status(200).json({ ok: true, ...(await quotes(db, assets, Date.now())) });
    } catch (e) {
        console.error('market', e);
        return res.status(500).json({ ok: false, error: 'Prices couldn’t be loaded. Try again later.' });
    }
}

async function get(url, { json = false, headers = {}, ms = 9000 } = {}) {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: json ? 'application/json' : 'text/csv,text/plain,*/*', ...headers }, redirect: 'follow', signal: AbortSignal.timeout(ms) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return json ? r.json() : r.text();
}
const istKey = ms => new Date(ms + 5.5 * HOUR).toISOString().slice(0, 10);
const docId = key => key.replace(/[^A-Za-z0-9]/g, '_');

export async function quotes(db, assets, now) {
    const out = {}, errors = {};
    const col = db.collection('market');
    const by = m => assets.filter(a => a.market === m);
    const run = async (market, fn) => { if (by(market).length) try { await fn(by(market)); } catch (e) { errors[market] = String(e.message || e).slice(0, 120); } };
    // One saved price per item, reused for a few hours.
    const saved = async (list, maxAge) => {
        const old = [];
        await Promise.all(list.map(async a => { const d = (await col.doc('q_' + docId(a.key)).get()).data(); if (d && now - d.at < maxAge) out[a.key] = d.v; else { if (d) out[a.key] = d.v; old.push(a); } }));
        return old;
    };
    const keep = (a, v) => { out[a.key] = v; return col.doc('q_' + docId(a.key)).set({ at: now, v }); };
    await Promise.all([
        run('IN', async list => {
            const day = await nseDay(col, now);
            for (const a of list) if (day.prices[a.id]) out[a.key] = { p: day.prices[a.id], d: day.date, cur: 'INR' };
        }),
        run('MF', async list => {
            const need = await saved(list, 12 * HOUR); if (!need.length) return;
            const nav = M.parseNav(await get('https://portal.amfiindia.com/spages/NAVAll.txt', { ms: 15000 }), need.map(a => a.id));
            await Promise.all(need.filter(a => nav[a.id]).map(a => keep(a, { p: nav[a.id].p, d: nav[a.id].d, cur: 'INR' })));
        }),
        run('CRYPTO', async list => {
            const need = (await saved(list, 6 * HOUR)).filter(a => M.COIN_IDS[a.id]); if (!need.length) return;
            const key = process.env.COINGECKO_API_KEY;
            const j = await get(`https://api.coingecko.com/api/v3/simple/price?ids=${need.map(a => M.COIN_IDS[a.id]).join(',')}&vs_currencies=inr,usd`, { json: true, headers: key ? { 'x-cg-demo-api-key': key } : {} });
            await Promise.all(need.map(a => { const x = j[M.COIN_IDS[a.id]]; return x && x.inr > 0 ? keep(a, { p: x.inr, usd: x.usd || 0, d: istKey(now), cur: 'INR' }) : null; }));
        }),
        run('US', async list => {
            const need = await saved(list, 6 * HOUR); if (!need.length) return;
            const key = process.env.FINNHUB_API_KEY;
            if (!key) throw new Error('no-key');
            const got = await Promise.allSettled(need.slice(0, 40).map(async a => {
                const j = await get(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(a.id)}`, { json: true, headers: { 'X-Finnhub-Token': key } });
                if (j.c > 0) await keep(a, { p: j.c, d: j.t ? new Date(j.t * 1000).toISOString().slice(0, 10) : istKey(now), cur: 'USD' });
            }));
            const bad = got.find(r => r.status === 'rejected'); if (bad) throw bad.reason;
        }),
    ]);
    return { prices: out, errors };
}

// The newest end-of-day file from NSE. Weekends and holidays have none, so older days are tried.
async function nseDay(col, now) {
    const ref = col.doc('nse');
    const d = (await ref.get()).data();
    if (d && (now - d.at < 3 * HOUR || d.date === istKey(now))) return { date: d.date, prices: JSON.parse(d.json) };
    let last = null;
    for (let i = 0; i < 7; i++) {
        const key = istKey(now - i * 24 * HOUR);
        if (d && key <= d.date) break;
        const dow = new Date(key + 'T00:00:00Z').getUTCDay(); if (dow === 0 || dow === 6) continue;
        try {
            const day = M.parseBhavcopy(await get(`https://nsearchives.nseindia.com/products/content/sec_bhavdata_full_${key.slice(8)}${key.slice(5, 7)}${key.slice(0, 4)}.csv`, { ms: 7000 }));
            if (day) { await ref.set({ at: now, date: day.date, json: JSON.stringify(day.prices) }); return day; }
        } catch (e) { last = e; if (!/HTTP 404/.test(e.message)) break; }
    }
    if (d) { await ref.set({ ...d, at: now }); return { date: d.date, prices: JSON.parse(d.json) }; }
    throw last || new Error('no file');
}

export async function halal(db, a, now) {
    if (a.market !== 'US') return { status: 'check', reason: 'manual' };
    const ref = db.collection('market').doc('h_' + docId(a.key));
    const d = (await ref.get()).data();
    if (d && now - d.at < 7 * 24 * HOUR) return d.v;
    const list = await get('https://www.sec.gov/files/company_tickers.json', { json: true });
    const co = Object.values(list).find(x => x.ticker === a.id.replace('.', '-'));
    if (!co) return { status: 'check', reason: 'not-found' };
    const cik = 'CIK' + String(co.cik_str).padStart(10, '0');
    const [sub, facts] = await Promise.all([
        get(`https://data.sec.gov/submissions/${cik}.json`, { json: true }),
        get(`https://data.sec.gov/api/xbrl/companyfacts/${cik}.json`, { json: true, ms: 15000 }).catch(e => { if (/404/.test(e.message)) return null; throw e; }),
    ]);
    const f = facts ? M.secFigures(facts, istKey(now)) : null;
    const v = { ...halalVerdict({ business: M.businessFromSic(sub.sic), ...(f || {}) }), company: co.title, industry: sub.sicDescription || '', reportDate: f ? f.end : '', reason: !f ? 'no-report' : f.old ? 'old-report' : '', checkedAt: now };
    await ref.set({ at: now, v });
    return v;
}
