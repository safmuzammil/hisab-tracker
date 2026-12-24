// node test/core.test.mjs — shared logic used by the app and the server.
import assert from 'node:assert';
import * as C from '../lib/core.js';
let n = 0; const ok = (name, fn) => { fn(); n++; };

ok('hijri: every day converts both ways, months 29–30 days', () => {
    C.setHijriMonthStarts({});
    for (let i = 0; i < 800; i++) {
        const k = C.addDaysKey('2026-01-01', i), h = C.hijriParts(k);
        assert.equal(C.gregFromHijri(h.y, h.m, h.d), k, k);
    }
    for (let m = 1; m <= 12; m++) assert.ok([29, 30].includes(C.hijriMonthLength(1448, m)));
});

ok('hijri: a sighted month moves the dates, neighbours stay 29–30 days', () => {
    C.setHijriMonthStarts({});
    const calc = C.hijriMonthStart(1448, 7);
    for (const shift of [-2, -1, 1, 2]) {
        C.setHijriMonthStarts({ '1448-07': C.addDaysKey(calc, shift) });
        assert.equal(C.hijriLabel(C.addDaysKey(calc, shift)), '1 Rajab 1448');
        for (let m = 1; m <= 12; m++) assert.ok([29, 30].includes(C.hijriMonthLength(1448, m)), `shift ${shift} month ${m}`);
        for (let i = 0; i < 500; i++) { const k = C.addDaysKey('2026-06-01', i), h = C.hijriParts(k); assert.equal(C.gregFromHijri(h.y, h.m, h.d), k); }
    }
    C.setHijriMonthStarts({});
});

ok('hijri: impossible sightings are refused', () => {
    C.setHijriMonthStarts({ '1449-03': '2027-08-02' });
    assert.ok(C.checkHijriMonthStart(1449, 5, '2027-10-02'), '61 days for 2 months must be refused');
    assert.equal(C.checkHijriMonthStart(1449, 4, '2027-09-01'), '');
    C.setHijriMonthStarts({});
});

ok('history merge: a stripped copy cannot erase the original link', () => {
    const stripped = [{ id: '1', title: 'Dhikr: Swalath', amount: 100, category: 'deen', actionType: 'complete', taskType: '' }];
    const full = [{ id: '1', title: 'Dhikr: Swalath', amount: 100, category: 'deen', actionType: 'complete', taskId: 'dhikr-0', dhikrId: 'dk1' }];
    for (const [a, b] of [[stripped, full], [full, stripped]]) {
        const m = C.mergeHistory(a, b);
        assert.equal(m.length, 1); assert.equal(m[0].taskId, 'dhikr-0'); assert.equal(m[0].dhikrId, 'dk1');
    }
});

ok('deen totals: dhikr logs count toward Swalath even without their link', () => {
    const key = '2026-12-07', keyOf = () => key;
    const r = C.deenTotalsForDay([
        { id: 'a', title: 'Dhikr: Swalath', amount: 100, category: 'deen', actionType: 'complete', timestamp: 1 },
        { id: 'b', title: 'Dhikr: Swalath', amount: 50, category: 'deen', actionType: 'complete', taskId: 'dhikr-1', timestamp: 1 },
        { id: 'c', actionType: 'deen_hizb', category: 'deen', amount: 1, timestamp: 1 },
    ], key, keyOf);
    assert.deepEqual(r, { hizb: 1, swalath: 150, dhikr: 150 });
});

ok('summaries: morning lists what is due, night what is left', () => {
    const ctx = C.ctxFromLocalDate(new Date(2026, 11, 12, 21, 0));
    const keyOf = ms => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    const data = {
        tasks: [{ id: 'a', title: 'Mulk', type: 'daily', baseTarget: 1, currentTarget: 9 }, { id: 'b', title: 'Waqia', type: 'daily', baseTarget: 1, currentTarget: 9 }, { id: 'x', title: 'Lying', type: 'bad', currentTarget: 1 }],
        history: [{ id: '1', taskId: 'a', actionType: 'complete', amount: 1, fulfilledDateKey: ctx.todayKey, timestamp: Date.now() }],
        extra: { goals: { swalath: 100 } }, budget: {},
    };
    const am = C.daySummary('morning', data, ctx, keyOf), pm = C.daySummary('night', data, ctx, keyOf);
    assert.match(am.title, /Good morning — 1 task today/); assert.match(am.body, /Waqia/); assert.doesNotMatch(am.body, /Lying/);
    assert.match(pm.title, /1 task still pending/); assert.match(pm.body, /Waqia/); assert.doesNotMatch(pm.body, /Mulk/);
});

ok('monthFlow: one month, own money only, same income as monthMoney', () => {
    const keyOf = ms => new Date(ms).toISOString().slice(0, 10), at = k => Date.parse(k + 'T12:00:00Z');
    const b = {
        income: [{ amount: 13000, date: at('2026-11-01') }, { amount: 6000, date: at('2026-12-01') }],
        expenses: [{ amount: 900, date: at('2026-12-31') }, { amount: 50, date: at('2027-01-01') }],
        debts: [{ type: 'lent', amount: 500, date: at('2026-11-02'), repaid: 200, payments: [{ amount: 200, date: at('2026-12-03') }] }, { type: 'borrowed', amount: 700, forName: 'X', date: at('2026-12-04') }, { type: 'borrowed', amount: 300, repaid: 100, date: at('2026-12-05') }],
        invTx: [{ type: 'buy', amount: 1000, accountId: 'a', date: at('2026-12-06') }, { type: 'buy', amount: 9999, accountId: '', date: at('2026-12-06') }],
        zakat: { payments: [{ amount: 40, date: at('2026-12-07') }], adjust: [{ key: '2026-12-08', amount: -10 }] },
    };
    const f = C.monthFlow(b, '2026-12', keyOf);
    assert.deepEqual(Object.fromEntries(f.lines.map(l => [l.k, l.amount])), { income: 6000, gotBack: 200, borrowed: 300, spent: -900, invested: -1000, paidBack: -100, zakat: -40, fixes: -10 });
    assert.equal(f.net, 4450); assert.equal(f.lines[0].amount, C.monthMoney(b, '2026-12', keyOf).income);
    assert.deepEqual(C.monthFlow({}, '2026-12', keyOf).lines.map(l => l.k), ['income', 'spent']);
});

console.log(`core: ${n} checks passed`);
