// Daily masala: the list is well formed and the day / question logic holds.
import assert from 'node:assert/strict';
import { MASAIL, masalaFor, questionFor, pastMasail, optionOrder, score } from '../lib/masala.js';
import { normalizeArabic } from '../lib/kitab.js';
import { READER_CFG, mergeTree } from '../lib/core.js';

const ids = new Set();
for (const m of MASAIL) {
    assert.ok(!ids.has(m.id), 'duplicate id ' + m.id); ids.add(m.id);
    assert.ok(['fath-muin', 'kanz-raghibin'].includes(m.book), m.id);
    assert.match(m.at, /^[1-4]:\d+$/, m.id); if (m.book === 'fath-muin') assert.match(m.at, /^1:/, m.id);
    if (m.ref) { // the quoted page lies inside the range shown
        const [, v, a, b] = m.ref.match(/^(\d):(\d+)-(\d+)$/), [qv, qp] = m.at.split(':').map(Number);
        assert.ok(+v === qv && +a <= qp && qp <= +b && +b - +a === 1, m.id + ' range');
    }
    for (const k of ['title', 'say', 'ar', 'en', 'q', 'topic']) assert.ok(m[k] && m[k].trim() === m[k], m.id + ' ' + k);
    assert.ok(normalizeArabic(m.ar).split(' ').length >= 3, m.id + ' quote too short');
    assert.equal(m.o.length, 3, m.id); assert.equal(new Set(m.o).size, 3, m.id);
    assert.deepEqual([...optionOrder(m)].sort(), [0, 1, 2], m.id);
}
const firsts = [0, 0, 0]; for (const m of MASAIL) firsts[optionOrder(m).indexOf(0)]++;
assert.ok(Math.min(...firsts) > MASAIL.length / 5, 'the right answer moves around: ' + firsts);

// One a day, no repeat until the list is done, then again; works before the start day and across a year end.
const day = i => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10);
assert.equal(new Set(MASAIL.map((_, i) => masalaFor(day(i)).id)).size, MASAIL.length);
assert.equal(masalaFor(day(MASAIL.length)), masalaFor(day(0)));
assert.equal(masalaFor('2026-12-31'), MASAIL[MASAIL.length - 1]);

// The question is on the last masala read before today, once.
const a = masalaFor('2027-01-01'), b = masalaFor('2027-01-02');
let s = { 's:2027-01-01': a.id };
assert.equal(questionFor(s, '2027-01-01'), null, 'none on the first day');
assert.equal(questionFor(s, '2027-01-02').m, a);
assert.equal(questionFor(s, '2027-01-09').date, '2027-01-01', 'a week away: still asked');
s['a:2027-01-01'] = { id: a.id, c: 2, on: '2027-01-02' }; s['s:2027-01-02'] = b.id;
assert.equal(questionFor(s, '2027-01-02').answer.c, 2, 'stays visible on the day it is answered');
assert.equal(questionFor(s, '2027-01-03').m, b);
s['a:2027-01-02'] = { id: b.id, c: 0, on: '2027-01-03' };
assert.equal(questionFor(s, '2027-01-04'), null, 'nothing read in between: nothing to ask');
assert.deepEqual(score(s), { right: 1, total: 2 });
assert.deepEqual(pastMasail(s, '2027-01-03').map(x => x.date), ['2027-01-02', '2027-01-01']);
assert.equal(questionFor({ 's:2027-01-01': 'gone' }, '2027-01-02'), null);

// Two devices: both answers survive a sync.
const m = mergeTree({ masala: { 's:1': 'x', _stamps: { 's:1': 5 } }, _stamps: {} }, { masala: { 'a:1': { c: 0 }, _stamps: { 'a:1': 6 } }, _stamps: {} }, () => false, '', READER_CFG);
assert.ok(m.masala['s:1'] && m.masala['a:1']);
console.log(`masala: ${MASAIL.length} entries ok`);
