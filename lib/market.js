// Turning price files and company accounts into what Hisab needs. Pure functions; api/market.js does the fetching.
export const COIN_IDS = { BTC: 'bitcoin', ETH: 'ethereum', USDT: 'tether', USDC: 'usd-coin', BNB: 'binancecoin', SOL: 'solana', XRP: 'ripple', ADA: 'cardano', DOGE: 'dogecoin', DOT: 'polkadot', TRX: 'tron', LTC: 'litecoin', AVAX: 'avalanche-2', LINK: 'chainlink', BCH: 'bitcoin-cash', XLM: 'stellar', ATOM: 'cosmos', UNI: 'uniswap', NEAR: 'near', ALGO: 'algorand', HBAR: 'hedera-hashgraph', SHIB: 'shiba-inu', TON: 'the-open-network', SUI: 'sui', APT: 'aptos', ARB: 'arbitrum', FIL: 'filecoin', AAVE: 'aave', ETC: 'ethereum-classic' };

export function parseAsset(s) {
    const m = String(s || '').trim().match(/^(IN|US|CRYPTO|MF):([A-Za-z0-9&._-]{1,24})$/);
    return m ? { market: m[1], id: m[2].toUpperCase(), key: `${m[1]}:${m[2].toUpperCase()}` } : null;
}
const MON = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
const dmonY = s => { const m = String(s).trim().match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/); return m && MON[m[2]] ? `${m[3]}-${String(MON[m[2]]).padStart(2, '0')}-${m[1].padStart(2, '0')}` : ''; };

// NSE's end-of-day file: { date, prices: { SYMBOL: close } }
export function parseBhavcopy(csv) {
    const lines = String(csv).split(/\r?\n/).filter(Boolean);
    const head = (lines.shift() || '').split(',').map(x => x.trim());
    const s = head.indexOf('SYMBOL'), se = head.indexOf('SERIES'), d = head.indexOf('DATE1'), c = head.indexOf('CLOSE_PRICE');
    if (s < 0 || d < 0 || c < 0) return null;
    const prices = {}; let date = '';
    for (const l of lines) {
        const p = l.split(',').map(x => x.trim());
        if (!/^(EQ|BE|BZ|SM|ST)$/.test(p[se])) continue;
        const v = Number(p[c]); if (!(v > 0)) continue;
        if (prices[p[s]] == null || p[se] === 'EQ') prices[p[s]] = v;
        date = date || dmonY(p[d]);
    }
    return date ? { date, prices } : null;
}
// AMFI's daily NAV file, looked up by ISIN.
export function parseNav(txt, wanted) {
    const want = new Set(wanted), out = {};
    for (const l of String(txt).split(/\r?\n/)) {
        const p = l.split(';'); if (p.length < 6) continue;
        for (const isin of [p[1], p[2]]) if (want.has(isin) && Number(p[4]) > 0) out[isin] = { p: Number(p[4]), d: dmonY(p[5]), name: p[3].trim() };
    }
    return out;
}

// ---------- Main business, from the SEC's industry code ----------
const inside = (n, list) => list.some(([a, b]) => n >= a && n <= b);
const NOT_ALLOWED = [[2082, 2085], [2100, 2199], [5180, 5182], [6000, 6411], [7990, 7993]];
const LOOK_CLOSER = [[100, 299], [2000, 2081], [2086, 2099], [3480, 3489], [3760, 3769], [3795, 3795], [4512, 4512], [4830, 4841], [5140, 5149], [5300, 5499], [5800, 5999], [6412, 6799], [7000, 7041], [7800, 7999]];
export function businessFromSic(sic) {
    const n = Number(sic);
    return !n ? 'check' : inside(n, NOT_ALLOWED) ? 'fail' : inside(n, LOOK_CLOSER) ? 'check' : 'pass';
}

// ---------- Figures from a US company's yearly report (SEC company facts) ----------
export function secFigures(facts, todayKey) {
    const g = (facts && facts.facts && facts.facts['us-gaap']) || {}, dei = (facts && facts.facts && facts.facts.dei) || {};
    const rows = (set, tag) => ((set[tag] || {}).units || {}).USD || [];
    const yearly = r => /^10-K/.test(r.form || '');
    const newest = a => a.reduce((b, r) => (!b || r.end > b.end || (r.end === b.end && r.filed > b.filed) ? r : b), null);
    const base = newest(rows(g, 'Assets').filter(yearly));
    if (!base) return null;
    const end = base.end;
    const at = tag => { const r = newest(rows(g, tag).filter(x => yearly(x) && x.end === end && !x.start)); return r ? r.val : null; };
    const over = tag => { const r = newest(rows(g, tag).filter(x => yearly(x) && x.end === end && x.start && (Date.parse(x.end) - Date.parse(x.start)) / 864e5 > 340)); return r ? r.val : null; };
    const first = (fn, ...tags) => { for (const t of tags) { const v = fn(t); if (v != null) return v; } return null; };
    const add = (...v) => v.every(x => x == null) ? null : v.reduce((s, x) => s + (x || 0), 0);

    const short = first(at, 'ShortTermBorrowings', 'CommercialPaper');
    const nonCurrent = first(at, 'LongTermDebtNoncurrent', 'LongTermDebtAndCapitalLeaseObligations');
    const debt = nonCurrent != null ? add(nonCurrent, at('DebtCurrent') != null ? at('DebtCurrent') : add(first(at, 'LongTermDebtCurrent', 'LongTermDebtAndCapitalLeaseObligationsCurrent'), short))
        : add(first(at, 'LongTermDebt', 'DebtInstrumentCarryingAmount'), short);
    const cash = first(at, 'CashAndCashEquivalentsAtCarryingValue', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents');
    const deposits = cash == null ? null : add(cash, first(at, 'MarketableSecuritiesCurrent', 'ShortTermInvestments', 'AvailableForSaleSecuritiesDebtSecuritiesCurrent'), first(at, 'MarketableSecuritiesNoncurrent', 'AvailableForSaleSecuritiesDebtSecuritiesNoncurrent', 'LongTermInvestments'));
    const haramIncome = first(over, 'InvestmentIncomeInterest', 'InvestmentIncomeInterestAndDividend', 'InterestIncomeOther');
    const revs = ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'SalesRevenueNet'].map(over).filter(x => x > 0);
    // The rule averages 36 months of market value. Each yearly report gives the value held by the public once a year.
    const floats = [...new Map(rows(dei, 'EntityPublicFloat').filter(yearly).sort((a, b) => a.filed < b.filed ? -1 : 1).map(r => [r.end, r.val])).entries()].sort((a, b) => a[0] < b[0] ? 1 : -1).slice(0, 3).map(x => x[1]).filter(v => v > 0);
    const old = todayKey && (Date.parse(todayKey) - Date.parse(end)) / 864e5 > 550;
    if (old) return { end, old: true };
    return { end, debt, deposits, haramIncome, revenue: revs.length ? Math.max(...revs) : null, marketValue: floats.length === 3 ? Math.round(floats.reduce((a, b) => a + b, 0) / 3) : null };
}
