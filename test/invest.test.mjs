import assert from 'node:assert/strict';
import * as Core from '../lib/core.js';
import * as Inv from '../lib/invest.js';

const ms = k => new Date(k + 'T12:00:00').getTime();
const keyOf = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
let n = 0; const test = (name, f) => { try { f(); n++; } catch (e) { console.error('FAILED: ' + name); throw e; } };

// Silver at 100/g and no premium: nisab is 59,500.
const START = '2026-01-10';
const budget = (over = {}, z = {}) => ({
    income: [], expenses: [], debts: [], holdings: [{ id: 'h', market: 'IN', name: 'Tech', cur: 'INR', intent: 'long' }], invTx: [], ...over,
    zakat: { startKey: START, accounts: [{ id: 'bank' }], openings: [{ id: 'o', accountId: 'bank', amount: 100000, heldSince: START }], prices: { '2025-01-01': { s: 100, g: 9000, u: 80 } }, premiumPct: 0, mode: 'strict', ...z },
});
const run = (b, today) => Core.hawlEngine(Core.zakatInputsFromBudget(b, keyOf), today);
const tx = (id, type, key, qty, price, extra = {}) => ({ id, hid: 'h', type, date: ms(key), qty, price, amount: qty * price, accountId: 'bank', ...extra });
const wealthOn = (e, k) => e.series.find(s => s.key === k).wealth;

test('buying from the bank moves wealth, it does not add or lose any', () => {
    const e = run(budget({ invTx: [tx('b', 'buy', '2026-02-10', 100, 200)] }), '2026-02-20');
    assert.equal(wealthOn(e, '2026-02-09'), 100000); assert.equal(wealthOn(e, '2026-02-10'), 100000);
});
test('a purchase carries on the year of the money that paid for it', () => {
    const e = run(budget({ invTx: [tx('b', 'buy', '2026-06-10', 100, 200)] }), '2026-06-20');
    const lot = e.tranches.find(t => t.hid === 'h');
    assert.equal(lot.since, START); assert.equal(lot.due, Core.hijriAddYears(START, 1, 0));
});
test('the income you name pays first, and the purchase keeps that income\'s year', () => {
    const e = run(budget({ income: [{ id: 'i1', date: ms('2026-02-01'), amount: 30000 }, { id: 'i2', date: ms('2026-03-01'), amount: 30000 }], invTx: [tx('b', 'buy', '2026-03-05', 100, 200, { fromIncomeId: 'i1' })] }), '2026-03-06');
    assert.equal(e.tranches.find(t => t.hid === 'h').since, '2026-02-01');
});
test('bought outside Hisab: bank stays, year runs from the purchase date', () => {
    const e = run(budget({ invTx: [tx('b', 'buy', '2025-11-05', 100, 200, { accountId: '' })] }), '2026-02-01');
    assert.equal(e.wealth, 120000); assert.equal(e.tranches.find(t => t.hid === 'h').since, '2025-11-05');
});
test('a trade before tracking began never lowers the bank, even with an account set', () => {
    assert.equal(run(budget({ invTx: [tx('b', 'buy', '2025-11-05', 100, 200)] }), '2026-02-01').wealth, 120000);
});
test('zakat is on market value at the year end', () => {
    const b = budget({ invTx: [tx('b', 'buy', '2026-02-10', 100, 200)] }, { hpx: { 'h|2026-12-01': 300 } });
    const due = Core.hijriAddYears(START, 1, 0);
    const e = run(b, due);
    assert.equal(e.dues.reduce((s, d) => s + d.base, 0), 110000); assert.equal(e.totalDue, 2750);
});
test('quarter and profit-only counting apply to long-term holdings, never to goods bought to sell', () => {
    const w = h => run(budget({ holdings: [{ id: 'h', market: 'IN', name: 'T', cur: 'INR', ...h }], invTx: [tx('b', 'buy', '2026-02-10', 100, 200)] }), '2026-02-20').wealth;
    assert.equal(w({ intent: 'long' }), 100000); assert.equal(w({ intent: 'long', count: 'quarter' }), 85000);
    assert.equal(w({ intent: 'long', count: 'profit' }), 80000); assert.equal(w({ intent: 'trade', count: 'quarter' }), 100000);
});
test('a dip below nisab restarts money, not shares; nisab is checked when their year ends', () => {
    const b = budget({ expenses: [{ id: 'e', date: ms('2026-05-01'), amount: 75000 }], income: [{ id: 'i', date: ms('2026-06-01'), amount: 90000 }], invTx: [tx('b', 'buy', '2026-02-10', 100, 200)] });
    const e = run(b, '2026-06-10');
    assert.ok(e.breaks.length); assert.equal(e.tranches.find(t => t.hid === 'h').since, START);
    assert.ok(e.tranches.filter(t => !t.hid).every(t => t.since >= '2026-06-01'));
    const poor = budget({ expenses: [{ id: 'e', date: ms('2026-05-01'), amount: 75000 }], invTx: [tx('b', 'buy', '2026-02-10', 100, 200)] });
    const due = Core.hijriAddYears(START, 1, 0), e2 = run(poor, Core.addDaysKey(due, 3));
    assert.equal(e2.totalDue, 0); assert.equal(e2.tranches.find(t => t.hid === 'h').since, due);
});
test('selling: what you put in keeps its year, the profit starts a new one', () => {
    const e = run(budget({ invTx: [tx('b', 'buy', '2026-02-10', 100, 200), tx('s', 'sell', '2026-07-01', 50, 300)] }), '2026-07-02');
    assert.equal(e.wealth, 80000 + 15000 + 50 * 300);
    assert.equal(e.tranches.find(t => t.label === 'Sold Tech').amount, 10000);
    const p = e.tranches.find(t => t.label === 'Profit from Tech');
    assert.equal(p.amount, 5000); assert.equal(p.since, '2026-07-01');
});
test('US shares use the dollar rate; one zakat date covers everything', () => {
    const b = budget({ holdings: [{ id: 'h', market: 'US', name: 'US', cur: 'USD', intent: 'long' }], invTx: [{ ...tx('b', 'buy', '2026-02-10', 2, 100), amount: 16000, fx: 80 }] }, { mode: 'single' });
    const e = run(b, '2026-03-01');
    assert.equal(e.wealth, 100000); assert.equal(e.upcoming.length, 1); assert.equal(e.upcoming[0].zakat, 2500);
});
test('investing is not spending', () => {
    const m = Core.monthMoney(budget({ income: [{ id: 'i', date: ms('2026-02-01'), amount: 50000 }], invTx: [tx('b', 'buy', '2026-02-10', 10, 200)] }), '2026-02', keyOf);
    assert.equal(m.spent, 0); assert.equal(m.invested, 2000);
});
test('holdings sync item by item between devices', () => {
    const a = { holdings: [{ id: '1', updatedAt: 5, name: 'new' }], invTx: [{ id: 'x', updatedAt: 1 }] }, c = { holdings: [{ id: '1', updatedAt: 2, name: 'old' }], invTx: [{ id: 'y', updatedAt: 1 }] };
    const m = Core.mergeTree(a, c); assert.equal(m.holdings[0].name, 'new'); assert.equal(m.invTx.length, 2);
});

test('holding summary: oldest sold first', () => {
    const s = Inv.summariseHolding({ id: 'h', cur: 'INR' }, [tx('a', 'buy', '2026-01-11', 10, 100), tx('b', 'buy', '2026-02-11', 10, 200), tx('s', 'sell', '2026-03-11', 12, 250)], 300, 0);
    assert.equal(s.qty, 8); assert.equal(s.cost, 1600); assert.equal(s.realised, 12 * 250 - 1400); assert.equal(s.value, 2400);
});
test('SIP dates: month ends, weeks, and units shared out exactly', () => {
    assert.deepEqual(Inv.sipDates({ startKey: '2026-01-31', endKey: '2026-04-30', day: 31 }), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
    assert.deepEqual(Inv.sipDates({ startKey: '2026-01-10', endKey: '2026-03-04', day: 5 }), ['2026-02-05']);
    assert.equal(Inv.sipDates({ every: 'week', startKey: '2026-01-01', endKey: '2026-01-31' }).length, 5);
    const r = Inv.sipInstalments(['2026-01-05', '2026-02-05', '2026-03-05'], 1000, { totalQty: 10 });
    assert.ok(Math.abs(r.reduce((s, x) => s + x.qty, 0) - 10) < 1e-9);
    assert.equal(Inv.sipNext({ every: 'month', day: 5, startKey: '2026-01-05', lastKey: '2026-03-05' }, '2026-04-06').waiting, true);
    assert.equal(Inv.sipNext({ every: 'month', day: 5, startKey: '2026-01-05', lastKey: '2026-04-05' }, '2026-04-06').key, '2026-05-05');
});
test('dates', () => {
    for (const [v, o, k] of [['05-03-2026', 'dmy', '2026-03-05'], ['03/05/2026', 'mdy', '2026-03-05'], ['5 Mar 2026', 'dmy', '2026-03-05'], ['05-Mar-26', 'dmy', '2026-03-05'], ['Mar 5, 2026', 'dmy', '2026-03-05'], ['2026-03-05T10:00:00Z', 'dmy', '2026-03-05'], ['46086', 'dmy', '2026-03-05'], ['31/02/2026', 'dmy', ''], ['hello', 'dmy', '']]) assert.equal(Inv.parseDateCell(v, o), k, v);
    assert.equal(Inv.dateOrder(['13/02/2026', '01/02/2026']), 'dmy'); assert.equal(Inv.dateOrder(['02/13/2026']), 'mdy'); assert.equal(Inv.dateOrder(['02/03/2026']), 'unsure');
});
test('Indian trade history with lines above the header', () => {
    const t = Inv.readTable(Inv.parseCSV('Trade report,,,\nClient,ABC,,\nDate,Company,Scrip Code,Exchange,Segment,Side,Quantity,Price,Amount\n13-02-2026,"SAMPLE, LTD",SAMPLE-EQ,NSE,EQ,Buy,6,"1,560.50","9,363"\n14-02-2026,SAMPLE LTD,SAMPLE-EQ,NSE,EQ,Sell,2,1600,3200\n15-02-2026,NIFTY,NIFTY,NSE,FO,Buy,50,100,5000'));
    assert.equal(t.trades.length, 2); assert.equal(t.skipped, 1);
    assert.deepEqual([t.trades[0].symbol, t.trades[0].key, t.trades[0].price, t.trades[0].market], ['SAMPLE', '2026-02-13', 1560.5, 'IN']); assert.equal(t.trades[1].type, 'sell');
});
test('holdings list without dates keeps the date empty', () => {
    const t = Inv.readTable(Inv.parseCSV('Stock Name,ISIN,Quantity,Average buy price,Buy value,Closing price\nSample Ltd,INE000000001,5,100,500,120\nTotal,,5,,500,'));
    assert.equal(t.kind, 'holdings'); assert.equal(t.trades.length, 1); assert.deepEqual([t.trades[0].key, t.trades[0].price, t.trades[0].nowPrice], ['', 100, 120]);
});
test('US, crypto pairs and gains reports', () => {
    const us = Inv.readTable(Inv.parseCSV('Symbol,Transaction Type,Quantity,Price (USD),Date\nABCD,BUY,0.5,100,02/13/2026'));
    assert.deepEqual([us.trades[0].market, us.trades[0].cur, us.trades[0].key], ['US', 'USD', '2026-02-13']);
    const cr = Inv.readTable(Inv.parseCSV('Time,Pair,Side,Quantity,Price\n2026-02-13 10:00,BTC/INR,buy,0.002,8000000'));
    assert.deepEqual([cr.trades[0].market, cr.trades[0].symbol, cr.trades[0].cur], ['CRYPTO', 'BTC', 'INR']);
    const g = Inv.readTable(Inv.parseCSV('Scrip Name,Symbol,Quantity,Buy Date,Buy Price,Sell Date,Sell Price\nSample,SAMP,5,01-01-2026,100,20-02-2026,120'));
    assert.deepEqual(g.trades.map(t => t.type + t.key + t.price), ['buy2026-01-01100', 'sell2026-02-20120']);
});
test('PDF pieces line up under their headers, with empty cells kept empty', () => {
    const it = (x, y, s) => ({ x, y, w: s.length * 5, s });
    const rows = Inv.pdfRows([it(10, 100, 'Date'), it(80, 100, 'Symbol'), it(150, 100, 'Side'), it(200, 100, 'Quantity'), it(280, 100, 'Price'), it(10, 85, '13-02-2026'), it(80, 85, 'SAMPLE'), it(150, 85, 'Buy'), it(215, 85, '6'), it(280, 85, '1,560'), it(80, 70, 'OTHER'), it(150, 70, 'Buy'), it(215, 70, '3'), it(280, 70, '10')]);
    const t = Inv.readTable(rows); assert.deepEqual(t.trades.map(x => [x.symbol, x.key, x.qty]), [['SAMPLE', '2026-02-13', 6], ['OTHER', '', 3]]);
});
test('the same file twice adds nothing; two equal orders the first time are both kept', () => {
    const t = { market: 'IN', symbol: 'S', name: 'S', type: 'buy', key: '2026-02-13', qty: 5, price: 10 };
    assert.deepEqual(Inv.markDuplicates([t, t], [], [], keyOf).map(x => x.dup), [false, false]);
    const h = [{ id: 'h', market: 'IN', symbol: 'S' }], saved = [tx('a', 'buy', '2026-02-13', 5, 10)];
    assert.deepEqual(Inv.markDuplicates([t, t], h, saved, keyOf).map(x => x.dup), [true, false]);
});
test('halal check: limits, and missing figures are never a pass', () => {
    const ok = { business: 'pass', haramIncome: 5, revenue: 100, debt: 30, deposits: 10, marketValue: 100 };
    assert.equal(Inv.halalVerdict(ok).status, 'pass'); assert.equal(Inv.halalVerdict({ ...ok, debt: 31 }).status, 'fail');
    assert.equal(Inv.halalVerdict({ ...ok, haramIncome: null }).status, 'check'); assert.equal(Inv.halalVerdict({ ...ok, business: 'check' }).status, 'check');
    assert.equal(Inv.halalVerdict({ ...ok, business: 'fail', revenue: 0 }).status, 'fail'); assert.equal(Inv.halalVerdict({}).status, 'check');
});
console.log(`invest: ${n} tests passed`);
