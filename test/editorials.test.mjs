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
const { EDITORIAL_SOURCES: ALL } = await import('../lib/editorials-config.js');
const allKnown = Object.fromEntries(ALL.map(s => [s.id, {}]));
assert.equal(needsRefresh({ updatedAt: iso(now - 3600e3) }, { lastRun: iso(now - 3600e3), sources: allKnown }, now), false, 'fresh today → keep');
assert.equal(needsRefresh({ updatedAt: iso(now - 3600e3) }, { lastRun: iso(now - 3600e3), sources: { 'hindu-editorial': {}, 'hindu-oped': {} } }, now), true, 'a new source → fetch now');
assert.equal(needsRefresh({ updatedAt: iso(now - 7 * 3600e3) }, { lastRun: iso(now - 7 * 3600e3), sources: allKnown }, now), true, 'stale → refresh');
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
// (The list-page scraper stays for pages that allow it; Madhyamam itself now comes from Google News.)
const mad = { id: 'madhyamam-editorial', listPage: 'https://www.madhyamam.com/opinion/editorial', listPattern: '/opinion/editorial/', allowedHosts: ['madhyamam.com'] };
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

// Firestore NOT_FOUND explained in plain words
const { notFoundHelp } = await import('../api/editorials.js');
assert.match(notFoundHelp({ projectId: 'other-proj', databaseId: '(default)', envOverrides: [], rest: { status: 404, message: 'The database (default) does not exist for project other-proj' } }), /project "other-proj", which has no Firestore database/);
assert.match(notFoundHelp({ projectId: 'hisab-1127d', databaseId: '(default)', envOverrides: ['GOOGLE_CLOUD_PROJECT'], rest: { status: 404, message: 'x' } }), /remove GOOGLE_CLOUD_PROJECT/);
console.log('editorials: NOT_FOUND help OK');

// The Hindu feeds sometimes carry a /videos/ copy of an editorial: keep only the section's own links.
{
    const ed = EDITORIAL_SOURCES.find(s => s.id === 'hindu-editorial');
    const rss = `<rss><channel>
<item><title>Safety undermined | The Hindu Editorial</title><link>https://www.thehindu.com/videos/safety-undermined-the-hindu-editorial/article71834227.ece</link><pubDate>Sat, 19 Dec 2026 11:32:09 +0530</pubDate></item>
<item><title>Safety undermined</title><link>https://www.thehindu.com/opinion/editorial/safety-undermined/article71831576.ece</link><pubDate>Fri, 18 Dec 2026 23:50:14 +0530</pubDate></item>
</channel></rss>`;
    assert.deepEqual(E.parseFeed(rss, ed).map(i => i.title), ['Safety undermined']);
    const { cleanItems } = await import('../api/editorials.js');
    assert.deepEqual(cleanItems({ 'hindu-editorial': [{ link: 'https://www.thehindu.com/videos/x/article1.ece' }, { link: 'https://www.thehindu.com/opinion/editorial/y/article2.ece' }] })['hindu-editorial'].length, 1);
    console.log('editorials: video copies dropped');
}

// Madhyamam via Google News: strip the " | Madhyamam - Madhyamam" ending and drop the duplicate listing.
{
    const src = EDITORIAL_SOURCES.find(s => s.id === 'madhyamam-editorial');
    const rss = `<rss><channel>
<item><title>ഇന്ത്യ-ഇ.യു വ്യാപാരകരാർ നിലവിൽ വരുമ്പോൾ | Madhyamam - Madhyamam</title><link>https://news.google.com/rss/articles/CBMiAAA?oc=5</link><pubDate>Sat, 19 Dec 2026 00:30:00 GMT</pubDate></item>
<item><title>ഇന്ത്യ-ഇ.യു വ്യാപാരകരാർ നിലവിൽ വരുമ്പോൾ | Madhyamam - Madhyamam</title><link>https://news.google.com/rss/articles/CBMiBBB?oc=5</link><pubDate>Sat, 19 Dec 2026 00:30:00 GMT</pubDate></item>
<item><title>നെതന്യാഹുവിന്റെ അവസാനത്തെ അടവ് | Madhyamam - Madhyamam</title><link>https://news.google.com/rss/articles/CBMiCCC?oc=5</link><pubDate>Tue, 15 Dec 2026 00:30:00 GMT</pubDate></item>
<item><title>Elsewhere</title><link>https://evil.example/x</link><pubDate>Tue, 15 Dec 2026 00:30:00 GMT</pubDate></item>
</channel></rss>`;
    const got = E.parseFeed(rss, src);
    assert.deepEqual(got.map(i => i.title), ['ഇന്ത്യ-ഇ.യു വ്യാപാരകരാർ നിലവിൽ വരുമ്പോൾ', 'നെതന്യാഹുവിന്റെ അവസാനത്തെ അടവ്']);
    assert.equal(E.editionKey(got[0].pubDate), '2026-12-19');
    assert.equal(E.mergeItems([{ title: got[0].title, link: 'https://news.google.com/rss/articles/OLD', pubDate: got[0].pubDate }], [got[0]]).length, 1, 'same headline, new link → one item');
    console.log('editorials: Madhyamam via Google News OK');
}

// The Hindu Sunday profile: only "Name | angle" articles, filed under Sunday.
{
    const src = EDITORIAL_SOURCES.find(s => s.id === 'hindu-profile');
    const rss = `<rss><channel>
<item><title>Doral Declaration | No consensus</title><link>https://www.thehindu.com/news/international/doral-declaration-no-consensus/article71836113.ece</link><pubDate>Sat, 19 Dec 2026 22:45:00 +0530</pubDate></item>
<item><title>Mark Carney | The search for a liberal 'third way'</title><link>https://www.thehindu.com/news/international/mark-carney-the-search-for-a-liberal-third-way/article71836102.ece</link><pubDate>Sat, 19 Dec 2026 22:45:00 +0530</pubDate></item>
<item><title>Shashi Kapoor's son Karan revisits a lost Goa | photos</title><link>https://www.thehindu.com/profile/photographers/karan/article71830000.ece</link><pubDate>Fri, 18 Dec 2026 10:00:00 +0530</pubDate></item>
<item><title>Wanted to set the record straight, says Sonia Gandhi</title><link>https://www.thehindu.com/books/sonia/article71400000.ece</link><pubDate>Mon, 16 Nov 2026 10:00:00 +0530</pubDate></item>
<item><title>Nihang Sikhs | The warrior tradition</title><link>https://www.thehindu.com/profile/nihang-sikhs-the-warrior-tradition/article70000000.ece</link><pubDate>Sat, 15 Aug 2026 22:45:00 +0530</pubDate></item>
<item><title>The digital recruiter | Shahzad Bhatti</title><link>https://www.thehindu.com/news/national/the-digital-recruiter-shahzad-bhatti/article71485789.ece</link><pubDate>Thu, 12 Nov 2026 10:00:00 +0530</pubDate></item>
</channel></rss>`;
    const got = E.parseFeed(rss, src);
    assert.deepEqual(got.map(i => i.title), ['Doral Declaration | No consensus', "Mark Carney | The search for a liberal 'third way'", 'Nihang Sikhs | The warrior tradition', 'The digital recruiter | Shahzad Bhatti']);
    const days = Object.keys(E.groupByDate(got, '2026-12-20')).filter(k => E.onSourceDay(k, src));
    assert.deepEqual(days.sort(), ['2026-08-16', '2026-12-20'], 'Sunday editions only; a Thursday piece is skipped');
    assert.equal(E.onSourceDay('2026-12-21', src), false);
    assert.equal(E.onSourceDay('2026-12-21', EDITORIAL_SOURCES[0]), true);
    console.log('editorials: Hindu Sunday profile OK');
}
