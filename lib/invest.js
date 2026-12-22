// Investments: what you hold, SIP instalments, reading broker files and the halal check.
// No page or network code here, so all of it can be tested with Node.
import { addDaysKey, daysBetweenKeys } from './core.js';

const num = v => Number(v) || 0;
const round = (n, d = 2) => { const f = 10 ** d; return Math.round((n + Number.EPSILON) * f) / f; };

export const MARKETS = {
    IN: { label: 'Indian stock', plural: 'Indian stocks', unit: 'Shares', cur: 'INR' },
    US: { label: 'US stock', plural: 'US stocks', unit: 'Shares', cur: 'USD' },
    CRYPTO: { label: 'Crypto', plural: 'Crypto', unit: 'Coins', cur: 'INR' },
    MF: { label: 'Mutual fund', plural: 'Mutual funds', unit: 'Units', cur: 'INR' },
    OTHER: { label: 'Other', plural: 'Other investments', unit: 'Quantity', cur: 'INR' },
};

// =====================================================================
// HOLDINGS — oldest purchase is sold first. Costs are in rupees.
// =====================================================================
export function holdingLots(invTx, hid) {
    const list = (invTx || []).filter(t => t.hid === hid && num(t.qty) > 0)
        .sort((a, b) => a.date - b.date || (a.type === 'sell') - (b.type === 'sell'));
    const lots = [];
    let realised = 0, oversold = 0;
    for (const t of list) {
        if (t.type !== 'sell') { lots.push({ id: t.id, date: t.date, qty: num(t.qty), price: num(t.price), cost: num(t.amount) }); continue; }
        let q = num(t.qty); const each = num(t.amount) / q;
        for (const l of lots) {
            if (q <= 1e-9) break;
            if (l.qty <= 1e-9) continue;
            const use = Math.min(l.qty, q), cost = l.cost * use / l.qty;
            realised += each * use - cost; l.qty -= use; l.cost -= cost; q -= use;
        }
        if (q > 1e-9) oversold += q;
    }
    return { lots: lots.filter(l => l.qty > 1e-9), realised, oversold };
}
export function summariseHolding(h, invTx, price, usd) {
    const { lots, realised, oversold } = holdingLots(invTx, h.id);
    const qty = lots.reduce((s, l) => s + l.qty, 0);
    const cost = lots.reduce((s, l) => s + l.cost, 0);
    const paid = lots.reduce((s, l) => s + l.qty * l.price, 0);
    const rate = h.cur === 'USD' ? num(usd) : 1;
    const value = qty * num(price) * rate;
    return { qty: round(qty, 8), cost, avg: qty ? paid / qty : 0, price: num(price), value, gain: value - cost, realised, oversold, lots };
}

// =====================================================================
// SIP — one purchase for every instalment, each with its own date
// =====================================================================
const pad = n => String(n).padStart(2, '0');
export function sipDates({ every = 'month', startKey, endKey, day }) {
    const out = [];
    if (!startKey || !endKey || startKey > endKey) return out;
    if (every === 'week' || every === 'day') {
        for (let k = startKey; k <= endKey && out.length < 1500; k = addDaysKey(k, every === 'week' ? 7 : 1)) {
            const dow = new Date(k + 'T12:00:00Z').getUTCDay();
            if (every === 'week' || (dow !== 0 && dow !== 6)) out.push(k);
        }
        return out;
    }
    let [y, m] = startKey.split('-').map(Number);
    const want = Math.min(31, Math.max(1, num(day) || Number(startKey.slice(8))));
    for (let i = 0; i < 600; i++) {
        const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
        const k = `${y}-${pad(m)}-${pad(Math.min(want, last))}`;
        if (k > endKey) break;
        if (k >= startKey) out.push(k);
        if (++m > 12) { m = 1; y++; }
    }
    return out;
}
// Shares out the units you own today over the instalments, in proportion to the money put in.
// Without a total, each instalment is bought at the price given.
export function sipInstalments(dates, amount, { totalQty = 0, price = 0 } = {}) {
    const rows = dates.map(d => (typeof d === 'string' ? { key: d, amount } : { key: d.key, amount: num(d.amount) }));
    const sum = rows.reduce((s, r) => s + r.amount, 0);
    let used = 0;
    return rows.map((r, i) => {
        let qty = totalQty > 0 ? (i === rows.length - 1 ? totalQty - used : round(totalQty * r.amount / sum, 8)) : price > 0 ? r.amount / price : 0;
        qty = round(qty, 8); used += qty;
        return { ...r, qty, price: qty > 0 ? r.amount / qty : 0 };
    });
}
// The next instalment that is waiting to be added, or the next one to come.
export function sipNext(sip, todayKey) {
    const after = sip.lastKey ? addDaysKey(sip.lastKey, 1) : sip.startKey;
    if (sip.every === 'week') {
        const k = sip.lastKey ? addDaysKey(sip.lastKey, 7) : sip.startKey;
        return { key: k, waiting: k <= todayKey, days: daysBetweenKeys(todayKey, k) };
    }
    const next = sipDates({ every: sip.every, startKey: after, endKey: addDaysKey(after, 62), day: sip.day })[0];
    return next ? { key: next, waiting: next <= todayKey, days: daysBetweenKeys(todayKey, next) } : null;
}

// =====================================================================
// READING FILES — a file becomes tables (rows of cells); these turn a table into trades
// =====================================================================
export function parseCSV(text) {
    text = String(text || '').replace(/^\uFEFF/, '');
    const head = text.slice(0, 4000);
    const count = c => head.split(c).length;
    const sep = [',', '\t', ';', '|'].sort((a, b) => count(b) - count(a))[0];
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
        else if (c === '"' && cell.trim() === '') { q = true; cell = ''; }
        else if (c === sep) { row.push(cell.trim()); cell = ''; }
        else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
        else cell += c;
    }
    if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
    return rows.filter(r => r.some(x => x !== ''));
}

const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const okKey = (y, m, d) => {
    y = Number(y); m = Number(m); d = Number(d);
    if (y < 100) y += 2000;
    if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > new Date(Date.UTC(y, m, 0)).getUTCDate()) return '';
    return `${y}-${pad(m)}-${pad(d)}`;
};
// order: 'dmy' (India) or 'mdy' (US) for dates like 03/04/2026
export function parseDateCell(v, order = 'dmy') {
    if (v == null || v === '') return '';
    const s = String(v).trim();
    if (/^\d{5}(\.\d+)?$/.test(s)) {   // Excel's day number
        const n = Math.floor(Number(s));
        return n > 32000 && n < 73000 ? new Date(Date.UTC(1899, 11, 30) + n * 86400000).toISOString().slice(0, 10) : '';
    }
    let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/); if (m) return okKey(m[1], m[2], m[3]);
    m = s.match(/^(\d{4})(\d{2})(\d{2})$/); if (m) return okKey(m[1], m[2], m[3]);
    m = s.match(/^(\d{1,2})[-/.\s](\d{1,2})[-/.\s](\d{4}|\d{2})(?!\d)/);
    if (m) return order === 'mdy' ? okKey(m[3], m[1], m[2]) : okKey(m[3], m[2], m[1]);
    m = s.match(/(\d{1,2})(?:st|nd|rd|th)?[-/\s,]*([A-Za-z]{3})[a-z]*[-/\s,.']*(\d{4}|\d{2})(?!\d)/);
    if (m && MON[m[2].toLowerCase()]) return okKey(m[3], MON[m[2].toLowerCase()], m[1]);
    m = s.match(/([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/);
    if (m && MON[m[1].toLowerCase()]) return okKey(m[3], MON[m[1].toLowerCase()], m[2]);
    return '';
}
// Which way round are the numbers in this column? 'unsure' when every date could be either.
export function dateOrder(cells) {
    let first = 0, second = 0, plain = 0;
    for (const c of cells) {
        const m = String(c || '').trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/);
        if (!m) continue; plain++;
        if (Number(m[1]) > 12) first++;
        if (Number(m[2]) > 12) second++;
    }
    return !plain ? 'none' : first && !second ? 'dmy' : second && !first ? 'mdy' : 'unsure';
}
export function parseNum(v) {
    if (typeof v === 'number') return v;
    let s = String(v == null ? '' : v).trim(); if (!s) return NaN;
    const neg = /^\(.*\)$/.test(s) || /^[^\d]*[-−]/.test(s);
    s = s.replace(/(rs\.?|inr|usd|₹|\$)/gi, '').replace(/[,\s()+−-]/g, '');
    const m = s.match(/^(\d*\.?\d+(?:e[-+]?\d+)?|\d+\.)/i); if (!m) return NaN;
    return neg ? -Number(m[1]) : Number(m[1]);
}

const COLS = [
    // field, header must match, header must not match
    ['buyDate', /(buy|purchase|entry|acqui\w*|open)[\s_-]*(trade )?date|date of (purchase|acquisition|buy)|bought on/, /price|value/],
    ['sellDate', /(sell|sale|exit|close|redemption)[\s_-]*(trade )?date|date of (sale|transfer)|sold on/, /price|value|opening/],
    ['buyPrice', /(buy|purchase|entry|acquisition)[\s_-]*(avg\.? ?|average )?(price|rate|nav)/, /value|amount/],
    ['sellPrice', /(sell|sale|exit|redemption)[\s_-]*(avg\.? ?|average )?(price|rate|nav)/, /value|amount/],
    ['date', /\bdate\b|\btime\b|timestamp|executed (at|on)|traded on/, /expiry|settle|maturity|birth|report/],
    ['side', /^(side|type|b\/s|buy ?\/ ?sell|action|trade type|transaction type|transaction|order type|order side|txn type|nature)$|buy.{0,3}sell/, /product|instrument|asset|segment/],
    ['isin', /isin/, null],
    ['symbol', /symbol|ticker|scrip code|^scrip$|^coin$|^asset$|^market$|^pair$|trading pair|^crypto(currency)?$/, /description/],
    ['name', /company|stock ?name|scrip ?name|security|scheme|fund ?name|instrument ?name|^stocks?$|^name$|^instrument$|^script?$|description|^holding/, /type|isin|code|amc|value/],
    ['qty', /\bqty\b|quantity|\bunits?\b|^shares$|no\.? of (shares|units)|shares (held|owned)|^volume$|^balance$/, /price|value|pledge|discrepant|open|sold/],
    ['price', /avg|average|\bprice\b|\brate\b|\bnav\b|cost (per|price)/, /current|market|ltp|last|clos|value|sell|sale|exit|limit|trigger|exchange|dollar|usd.?inr|fx/],
    ['nowPrice', /ltp|current (price|nav)|market (price|rate)|(last|closing|close) (traded )?price|previous close/, /value/],
    ['amount', /invested|buy value|total (amount|value|cost)|trade value|^amount|^value$|net amount|order (amount|value)|cost basis|gross/, /current|market|profit|p&l|unreal|charge|brokerage|tax|fee/],
    ['cur', /^currency|^ccy$/, null],
    ['status', /^(order )?status$/, null],
    ['segment', /segment/, null],
];
const norm = h => String(h == null ? '' : h).toLowerCase().replace(/[_\n\r]+/g, ' ').replace(/\s+/g, ' ').replace(/[:*]+$/, '').trim();
export function mapHeader(row) {
    const map = {}, used = new Set();
    for (const [field, yes, no] of COLS) {
        for (let i = 0; i < row.length; i++) {
            const h = norm(row[i]);
            if (!h || h.length > 45 || used.has(i) || map[field] != null || !yes.test(h) || (no && no.test(h))) continue;
            map[field] = i; used.add(i);
        }
    }
    return map;
}
const headerScore = m => (m.symbol != null || m.name != null || m.isin != null ? 2 : 0) + (m.qty != null ? 2 : 0) + (m.price != null || m.buyPrice != null || m.amount != null ? 1 : 0) + (m.date != null || m.buyDate != null ? 1 : 0) + (m.side != null ? 1 : 0);
export function findHeader(rows) {
    let best = null;
    for (let i = 0; i < Math.min(rows.length, 60); i++) {
        const map = mapHeader(rows[i]); const score = headerScore(map);
        if (score >= 5 && (!best || score > best.score)) best = { i, map, score };
    }
    return best;
}

const COINS = /^(BTC|ETH|USDT|USDC|BNB|SOL|XRP|ADA|DOGE|DOT|MATIC|POL|TRX|LTC|AVAX|LINK|SHIB|BCH|XLM|ATOM|UNI|NEAR|APT|ARB|OP|SUI|TON|PEPE|FIL|ALGO|HBAR|ICP|AAVE|INJ|ETC|KAS|RENDER|FET)$/;
const cleanSymbol = s => String(s || '').toUpperCase().trim().replace(/\.(NS|BO)$/, '').replace(/-(EQ|BE|BZ|SM|ST)$/, '');
function splitPair(s) {
    const m = s.match(/^([A-Z0-9]{2,10}?)[\/_-]?(INR|USDT|USD|USDC)$/);
    return m && (COINS.test(m[1]) || /[\/_-]/.test(s)) ? { coin: m[1], quote: m[2] } : null;
}
export function guessMarket({ isin, symbol, name, cur }, hint = '', headerCur = '') {
    const i = String(isin || '').toUpperCase();
    if (/^INF/.test(i)) return 'MF';
    if (/^IN[E0-9]/.test(i)) return 'IN';
    if (/^US/.test(i)) return 'US';
    const s = cleanSymbol(symbol);
    if (COINS.test(s) || splitPair(s)) return 'CRYPTO';
    if (/\b(fund|direct plan|growth plan|direct growth|elss)\b/i.test(name || '')) return 'MF';
    if (hint) return hint;
    if (/usd|\$/i.test(String(cur || '') + headerCur)) return 'US';
    return 'IN';
}
// A table in, trades out. Rows that can't be read are counted, not guessed.
export function readTable(rows, { market = '', order: want = '' } = {}) {
    const head = findHeader(rows);
    if (!head) return null;
    const m = head.map, body = rows.slice(head.i + 1);
    const at = (r, f) => (m[f] == null ? '' : r[m[f]]);
    const headerText = rows[head.i].join(' ');
    const headerCur = /\(\s*(\$|usd)\s*\)|\busd\b|\$/i.test(headerText) ? 'USD' : '';
    const dcols = ['date', 'buyDate', 'sellDate'].filter(f => m[f] != null);
    let order = dateOrder(body.flatMap(r => dcols.map(f => at(r, f))));
    const unsure = order === 'unsure';
    const out = { trades: [], skipped: 0, unsure, kind: '' };
    if (want) order = want; else if (order !== 'mdy') order = 'dmy';
    for (const r of body) {
        const symRaw = String(at(r, 'symbol') || '').trim(), name = String(at(r, 'name') || '').trim(), isin = String(at(r, 'isin') || '').trim().toUpperCase();
        if (/^(grand )?total/i.test(symRaw || name)) continue;
        let qty = parseNum(at(r, 'qty'));
        if (!(symRaw || name || isin)) continue;
        if (!Number.isFinite(qty) || qty === 0) { if (r.filter(x => x !== '' && x != null).length > 3) out.skipped++; continue; }
        if (/reject|cancel|fail|pending|open/i.test(at(r, 'status') || '')) { out.skipped++; continue; }
        if (/\b(f&o|fno|fo|futures|options|currency|commodity|mcx)\b/i.test(at(r, 'segment') || '')) { out.skipped++; continue; }
        const sideTxt = String(at(r, 'side') || '').toLowerCase().trim();
        let type = 'buy';
        if (/^(s|sell|sold|sale|redemption|redeem|switch.?out|debit)/.test(sideTxt)) type = 'sell';
        else if (sideTxt && !/^(b|buy|bought|purchase|sip|sys|switch.?in|allot|market|limit|cnc|delivery|credit|equity|eq|stock|long)/.test(sideTxt)) { out.skipped++; continue; }
        if (qty < 0) { type = 'sell'; qty = -qty; }
        let symbol = cleanSymbol(symRaw), cur = String(at(r, 'cur') || '').toUpperCase();
        const mk = guessMarket({ isin, symbol, name, cur }, market, headerCur);
        if (mk === 'CRYPTO') { const p = splitPair(symbol); if (p) { symbol = p.coin; if (!cur) cur = p.quote === 'INR' ? 'INR' : 'USD'; } }
        cur = mk === 'US' || (mk === 'CRYPTO' && (/^USD/.test(cur) || headerCur)) ? 'USD' : 'INR';
        let price = Math.abs(parseNum(at(r, 'buyPrice'))) || Math.abs(parseNum(at(r, 'price'))) || 0;
        const amount = Math.abs(parseNum(at(r, 'amount'))) || 0;
        if (!price && amount) price = amount / qty;
        const base = { market: mk, symbol, isin, name: name || symbol, cur, qty };
        const nowPrice = Math.abs(parseNum(at(r, 'nowPrice'))) || 0;
        const bd = parseDateCell(at(r, 'buyDate'), order), sd = parseDateCell(at(r, 'sellDate'), order);
        if (m.sellPrice != null || m.sellDate != null) {   // a gains report: a purchase and its sale in one row
            out.trades.push({ ...base, type: 'buy', price, key: bd });
            const sp = Math.abs(parseNum(at(r, 'sellPrice')));
            if (sd && sp) out.trades.push({ ...base, type: 'sell', price: sp, key: sd });
            continue;
        }
        out.trades.push({ ...base, type, price, key: bd || parseDateCell(at(r, 'date'), order), ...(nowPrice ? { nowPrice } : {}) });
    }
    out.kind = m.side != null ? 'trades' : m.date != null || m.buyDate != null ? 'dated' : 'holdings';
    return out.trades.length ? out : null;
}
// PDF text pieces ({x, y, w, s} from one page) to rows of cells, lined up under the header.
export function pdfRows(items) {
    const lines = [];
    for (const it of items.filter(i => i.s && i.s.trim()).sort((a, b) => b.y - a.y || a.x - b.x)) {
        const l = lines[lines.length - 1];
        if (l && Math.abs(l.y - it.y) <= 3) l.items.push(it); else lines.push({ y: it.y, items: [it] });
    }
    const cells = lines.map(l => {
        const out = [];
        for (const it of l.items.sort((a, b) => a.x - b.x)) {
            const p = out[out.length - 1];
            if (p && it.x - p.end < 4.5) { p.s += (it.x - p.end > 0.8 ? ' ' : '') + it.s.trim(); p.end = it.x + it.w; }
            else out.push({ x: it.x, end: it.x + it.w, s: it.s.trim() });
        }
        return out;
    });
    const hi = cells.findIndex(c => headerScore(mapHeader(c.map(x => x.s))) >= 5);
    if (hi < 0) return cells.map(c => c.map(x => x.s));
    const cols = cells[hi];
    return cells.slice(0, hi + 1).map(c => c.map(x => x.s)).concat(cells.slice(hi + 1).map(c => {
        const row = cols.map(() => '');
        for (const x of c) {
            let best = 0, bestD = Infinity;
            cols.forEach((h, i) => {
                const overlap = Math.min(h.end, x.end) - Math.max(h.x, x.x);
                const d = overlap > 0 ? -overlap : Math.max(h.x - x.end, x.x - h.end);
                if (d < bestD) { bestD = d; best = i; }
            });
            row[best] = row[best] ? row[best] + ' ' + x.s : x.s;
        }
        return row;
    }));
}

// ---------- Matching and duplicates ----------
export function sameHolding(h, t) {
    if (h.market !== t.market) return false;
    if (h.isin && t.isin) return h.isin === t.isin;
    if (h.symbol && t.symbol) return h.symbol === t.symbol;
    const n = s => String(s || '').toLowerCase().replace(/\b(limited|ltd|inc|corporation|corp|company|co|plc)\b|[^a-z0-9]/g, '');
    return !!n(h.name) && n(h.name) === n(t.name);
}
const tradeKey = (type, key, qty, price) => [type, key, round(num(qty), 6), round(num(price), 2)].join('|');
// Marks trades already saved. Two equal orders on one day are both kept the first time.
export function markDuplicates(trades, holdings, invTx, keyOf) {
    const have = new Map();
    for (const t of invTx || []) { const k = t.hid + '|' + tradeKey(t.type, keyOf(t.date), t.qty, t.price); have.set(k, (have.get(k) || 0) + 1); }
    return trades.map(t => {
        const h = (holdings || []).find(x => sameHolding(x, t));
        if (!h) return { ...t, dup: false };
        const k = h.id + '|' + tradeKey(t.type, t.key, t.qty, t.price), left = have.get(k) || 0;
        if (t.key && left > 0) { have.set(k, left - 1); return { ...t, hid: h.id, dup: true }; }
        // A holdings list repeats what you already hold; without a date there is nothing to tell them apart.
        const owned = (invTx || []).filter(x => x.hid === h.id).reduce((s, x) => s + (x.type === 'sell' ? -1 : 1) * num(x.qty), 0);
        return { ...t, hid: h.id, dup: !t.key && Math.abs(owned - t.qty) < 1e-6 };
    });
}

// =====================================================================
// HALAL CHECK — the AAOIFI limits as Musaffa publishes them.
// A missing figure always means "check", never a pass.
// =====================================================================
export const HALAL_LIMITS = { income: 5, debt: 30, deposits: 30 };
export function halalVerdict({ business = 'check', haramIncome, revenue, debt, deposits, marketValue } = {}) {
    const pct = (a, b) => (a == null || a === '' || !(num(b) > 0) || !(num(a) >= 0) ? null : num(a) / num(b) * 100);
    const ratios = { income: pct(haramIncome, revenue), debt: pct(debt, marketValue), deposits: pct(deposits, marketValue) };
    const tests = Object.fromEntries(Object.entries(ratios).map(([k, v]) => [k, v == null ? 'check' : v <= HALAL_LIMITS[k] ? 'pass' : 'fail']));
    const all = [business, ...Object.values(tests)];
    const status = all.includes('fail') ? 'fail' : all.every(x => x === 'pass') ? 'pass' : 'check';
    return { status, business, tests, ratios: Object.fromEntries(Object.entries(ratios).map(([k, v]) => [k, v == null ? null : round(v, 1)])) };
}
