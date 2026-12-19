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

// Madhyamam (no feed): links from the section page, article details from JSON-LD, paragraphs for the reader
const E = await import('../lib/editorials.js');
const { EDITORIAL_SOURCES } = await import('../lib/editorials-config.js');
const mad = EDITORIAL_SOURCES.find(s => s.id === 'madhyamam-editorial');
const list = `<a href="/opinion/editorial/first-piece-1583274">A</a><a href="https://www.madhyamam.com/opinion/editorial/first-piece-1583274">dup</a>
<a href="/opinion/editorial">section</a><a href="/news/kerala/other-1583000">news</a><a href="https://evil.example/opinion/editorial/x-1234567">x</a>
<a href="/opinion/editorial/second-piece-1582938">B</a>`;
assert.deepEqual(E.listPageLinks(list, mad), ['https://www.madhyamam.com/opinion/editorial/first-piece-1583274', 'https://www.madhyamam.com/opinion/editorial/second-piece-1582938']);
const body = 'ഒന്നാം ഖണ്ഡിക ഇവിടെ തുടങ്ങുന്നു, ഇത് ലേഖനത്തിന്റെ ആദ്യ ഭാഗമാണ്. രണ്ടാം ഖണ്ഡിക ഇവിടെ, ഇതും ലേഖനത്തിന്റെ ഭാഗമാണ്.';
const art = `<script type="application/ld+json">{"@type":"NewsMediaOrganization","name":"Madhyamam"}</script>
<script type="application/ld+json">${JSON.stringify({ '@type': 'NewsArticle', headline: 'തലക്കെട്ട് | Madhyamam', datePublished: '2026-12-19T06:15:51+05:30', description: 'ചുരുക്കം', articleBody: body })}</script>
<script>// reset all <p> tags
</script><nav><p>Menu item</p></nav>
<div class="story"><blockquote>രണ്ടാം ഖണ്ഡിക ഇവിടെ</blockquote><p>ഒന്നാം ഖണ്ഡിക ഇവിടെ തുടങ്ങുന്നു, ഇത് ലേഖനത്തിന്റെ ആദ്യ ഭാഗമാണ്.</p><div></div><p>രണ്ടാം ഖണ്ഡിക ഇവിടെ, ഇതും ലേഖനത്തിന്റെ ഭാഗമാണ്.</p></div>`;
const item = E.itemFromArticle(art, 'https://www.madhyamam.com/opinion/editorial/first-piece-1583274', mad);
assert.deepEqual([item.title, item.pubDate, item.intro, item.source], ['തലക്കെട്ട്', '2026-12-19T00:45:51.000Z', 'ചുരുക്കം', 'madhyamam-editorial']);
assert.ok(!('body' in item), 'full text is never part of a stored item');
const paras = E.articleParagraphs(art, E.articleMeta(art).body);
assert.equal(paras.length, 2, 'scripts, menus and the pull quote are left out: ' + JSON.stringify(paras));
console.log('editorials: Madhyamam list, article details and reader paragraphs OK');
