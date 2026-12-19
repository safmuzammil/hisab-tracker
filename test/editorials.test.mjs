// node test/editorials.test.mjs — the Editorials read path: look-back dates and when to refresh on read.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { previousDateKeys, needsRefresh } from '../api/editorials.js';

const src = readFileSync(new URL('../api/editorials.js', import.meta.url), 'utf8');
assert.ok(!/orderBy\(FieldPath\.documentId\(\),\s*'desc'\)/.test(src), 'Firestore refuses descending document-id scans');

assert.deepEqual(previousDateKeys('2026-03-01', 3), ['2026-02-28', '2026-02-27', '2026-02-26']);
assert.equal(previousDateKeys('2026-12-19').length, 14);

const now = Date.parse('2026-12-19T10:00:00Z'), iso = ms => new Date(ms).toISOString();
assert.equal(needsRefresh(null, {}, now), true, 'nothing stored → refresh');
assert.equal(needsRefresh(null, { lastRun: iso(now - 5 * 60e3) }, now), false, 'refreshed 5 min ago → wait');
assert.equal(needsRefresh({ updatedAt: iso(now - 3600e3) }, { lastRun: iso(now - 3600e3) }, now), false, 'fresh today → keep');
assert.equal(needsRefresh({ updatedAt: iso(now - 7 * 3600e3) }, { lastRun: iso(now - 7 * 3600e3) }, now), true, 'stale → refresh');
console.log('editorials: 7 checks passed');

// Edition dates: late-evening posts belong to the next morning's paper.
const { editionKey, groupByDate } = await import('../lib/editorials.js');
const { summaryUrl } = await import('../lib/editorials-config.js');
assert.equal(editionKey('2026-12-18T23:57:13+05:30'), '2026-12-19', 'posted 11:57 PM → next day');
assert.equal(editionKey('2026-12-19T11:32:09+05:30'), '2026-12-19', 'posted in the morning → same day');
assert.equal(editionKey('2026-12-19T19:59:00+05:30'), '2026-12-19');
assert.deepEqual(Object.keys(groupByDate([{ pubDate: '2026-12-18T23:57:13+05:30' }, { pubDate: null }], '2026-12-17')).sort(), ['2026-12-17', '2026-12-19']);
assert.equal(summaryUrl('https://x.test/a-{d}-{month}-{yyyy}/', '2026-12-08'), 'https://x.test/a-8-december-2026/');
assert.equal(summaryUrl('https://x.test/list/', '2026-12-08'), 'https://x.test/list/');
console.log('editorials: edition dates and summary links OK');
