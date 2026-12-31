// node test/kitab.test.mjs — Kitab helpers and the /api/kitab flow with the search server and Gemini faked.
import assert from 'node:assert';
import * as K from '../lib/kitab.js';

// Same normalization as kitab/ingest/normalize.py (cases produced by the Python function).
for (const [raw, want] of [
    ['قَالَ: (وَأَقَلُّ سِنِّ الْحَيْضِ تِسْعُ سِنِينَ) قَمَرِيَّةً.', 'قال واقل سن الحيض تسع سنين قمريه'],
    ['إِلَى الصَّلَاةِ؛ فَاغْسِلُوا وُجُوهَكُمْ ـــ ١٢٣', 'الي الصلاه فاغسلوا وجوهكم 123'],
    ['آمنَ بِاللهِ ٱلعظيم مُوسَى', 'امن بالله العظيم موسي'],
    ["Wudu: What's the RULE? ﻻ ﺍﻟﻠﻪ", 'wudu what s the rule لا الله'],
]) assert.equal(K.normalizeArabic(raw), want, raw);

assert.equal(K.detectLang('What is wudu?'), 'en');
assert.equal(K.detectLang('ما أقل سن الحيض؟'), 'ar');
assert.equal(K.detectLang('വുദു എന്താണ്?'), 'ml');

const P = {
    id: 'kanz-1', book_id: 'kanz-raghibin', book: 'كنز', vol: 1, page: 111, vol_end: 1, page_end: 112,
    page_starts: [[0, 1, 111], [40, 1, 112]],
    text: 'فَصْلٌ فِي الْحَيْضِ وَالِاسْتِحَاضَةِ. قَالَ: (أَقَلُّ سِنِّهِ تِسْعُ سِنِينَ) قَمَرِيَّةً تَقْرِيبًا، وَأَقَلُّهُ يَوْمٌ وَلَيْلَةٌ',
};
// A quote without vowel marks is found, and its page comes from page_starts.
let f = K.findQuote(P, 'أقل سنه تسع سنين قمرية');
assert.ok(f.ok);
assert.equal(P.text.slice(f.start, f.end), 'أَقَلُّ سِنِّهِ تِسْعُ سِنِينَ) قَمَرِيَّةً');
assert.deepEqual([f.vol, f.page], [1, 112]);
assert.equal(K.findQuote(P, 'أقل سنه عشر سنين').ok, false);

// The AI reply is checked: invented quotes and bad passage numbers are dropped.
const reply = JSON.stringify({
    found: true, answer: 'The youngest age is nine lunar years.',
    points: [{ text: 'Nine lunar years, approximately.', sources: [1, 7] }, { text: 'No source', sources: [] }],
    quotes: [{ source: 1, arabic: 'أَقَلُّ سِنِّهِ تِسْعُ سِنِينَ' }, { source: 1, arabic: 'هذا ليس في النص أبدا' }],
    views: [],
});
const a = K.checkAnswer(reply, [P]);
assert.equal(a.found, true);
assert.equal(a.points.length, 1);
assert.deepEqual(a.points[0].sources, [1]);
assert.equal(a.quotes.length, 1);
assert.equal(a.droppedQuotes, 1);
assert.equal(K.checkAnswer('{"found": false}', [P]).found, false);
assert.equal(K.checkAnswer('not json', [P]), null);
assert.equal(K.checkAnswer(JSON.stringify({ found: true, answer: 'x', points: [{ text: 'y', sources: [9] }] }), [P]), null);
assert.deepEqual(K.parseKeywords('```json\n{"question_ar":"ما أقل سن الحيض","keywords":["الحيض","أقل سن","hello"]}\n```'), { question_ar: 'ما أقل سن الحيض', keywords: ['الحيض', 'أقل سن'] });

// ---- the API flow, with Firestore, the search server and Gemini faked ----
process.env.KITAB_SERVICE_URL = 'https://svc.test';
process.env.KITAB_SERVICE_KEY = 'k';
process.env.GEMINI_API_KEY = 'g';
const { _test } = await import('../api/kitab.js');
function fakeDb() {
    const data = new Map(), adds = [];
    const doc = (c, id) => ({ get: async () => ({ data: () => data.get(c + '/' + id) }), set: async v => data.set(c + '/' + id, v), _k: c + '/' + id });
    return {
        data, adds,
        collection: c => ({ doc: id => doc(c, id), add: async v => adds.push([c, v]) }),
        runTransaction: async fn => fn({ get: async r => ({ data: () => data.get(r._k) }), set: (r, v) => data.set(r._k, v) }),
    };
}
let calls = [];
let searchReply = { status: 'ok', results: [P], index: { books: { 'kanz-raghibin': 'v1' } } };
let geminiReplies = [];
globalThis.fetch = async (url, opts) => {
    calls.push(String(url));
    if (String(url).startsWith('https://svc.test/search')) {
        if (searchReply === 503) return new Response('{}', { status: 503 });
        assert.equal(opts.headers['X-Kitab-Key'], 'k'); assert.equal(JSON.parse(opts.body).follow, true, 'passages are joined with the next');
        return new Response(JSON.stringify(searchReply), { status: 200 });
    }
    if (String(url).includes('generativelanguage')) {
        const r = geminiReplies.shift();
        if (typeof r === 'number') return new Response('{}', { status: r });
        return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: r }] } }] }), { status: 200 });
    }
    throw new Error('unexpected fetch ' + url);
};
const user = { uid: 'u1', email: 'x@y.z' };

// English question: keywords, search, answer, cached.
let db = fakeDb();
geminiReplies = ['{"question_ar":"ما أقل سن الحيض","keywords":["الحيض"]}', reply];
let out = await _test.ask(db, user, 'What is the youngest age for menstruation?', [], false);
assert.equal(out.status, 'ok'); assert.equal(out.mode, 'ai'); assert.equal(out.lang, 'en');
assert.equal(out.answer.quotes.length, 1); assert.deepEqual(out.keywords, ['الحيض']);
const again = await _test.ask(db, user, 'What is the youngest age for menstruation?', [], false);
assert.equal(again.cached, true);

// Gemini over its free limit: passages only, never an error.
db = fakeDb(); calls = [];
geminiReplies = [429, 429, 429, 429, 429, 429, 429, 429];
out = await _test.ask(db, user, 'ما أقل سن الحيض؟', [], false);
assert.equal(out.mode, 'passages'); assert.equal(out.passages.length, 1); assert.match(out.aiError, /limit/);
assert.ok(!calls.some(u => u.includes('anthropic')), 'no paid AI is called');

// Not found: no AI call, the gap is logged.
db = fakeDb(); calls = [];
searchReply = { status: 'not_found', results: [], weak_results: [P], best_dense: 0.3 };
out = await _test.ask(db, user, 'ما حكم الطيران إلى المريخ؟', [], false);
assert.equal(out.status, 'not_found'); assert.equal(out.weak.length, 1);
assert.ok(!calls.some(u => u.includes('generativelanguage')));
assert.equal(db.adds[0][0], 'kitabGaps');

// Sleeping server: "waking", so the app retries.
searchReply = 503;
await assert.rejects(_test.ask(fakeDb(), user, 'ما نواقض الوضوء؟', [], false), e => e.waking === true);

// Daily limit.
process.env.KITAB_DAILY_LIMIT = '1';
db = fakeDb(); searchReply = { status: 'ok', results: [P] }; geminiReplies = [reply, reply];
await _test.ask(db, user, 'ما أقل سن الحيض؟', [], false);
await assert.rejects(_test.ask(db, user, 'ما أكثر الحيض؟', [], false), e => e.limit === true);
// ---- side by side (lib/khilaf.js), on the books' real words about congregational prayer ----
const C = await import('../lib/khilaf.js');
const M = { id: 'k1', book_id: 'kanz-raghibin', book: 'كنز', vol: 1, page: 253, vol_end: 1, page_end: 254, page_starts: [[0, 1, 253], [70, 1, 254]],
    text: '(هي) أي الجماعة (في الفرائض غير الجمعة سنة مؤكدة) (وقيل: فرض كفاية للرجال) (قلت الأصح المنصوص أنها فرض كفاية) كما صححه في أصل الروضة (والله أعلم)' };
const F = { id: 'f1', book_id: 'fath-muin', book: 'فتح', vol: 1, page: 170, vol_end: 1, page_end: 170, page_starts: [[0, 1, 170]],
    text: 'صلاة الجماعة في أداء مكتوبة لا جمعة سنة مؤكدة للخبر المتفق عليه. قال النووي: والأصح أنها فرض كفاية للرجال البالغين الأحرار المقيمين في المؤاداة فقط' };
const PP = [M, F];
const mq = { source: 1, arabic: 'الأصح المنصوص أنها فرض كفاية' }, fq = { source: 2, arabic: 'صلاة الجماعة في أداء مكتوبة لا جمعة سنة مؤكدة' };
const cmpReply = (over = {}) => ({
    mahalli: { found: true, answer: 'A communal duty.', quotes: [mq], views: [{ view: 'An emphasised sunnah', held_by: 'the first statement', preferred: false, source: 1, arabic: 'غير الجمعة سنة مؤكدة' }] },
    fath: { found: true, answer: 'An emphasised sunnah.', quotes: [fq], views: [] },
    rows: [{ aspect: 'Ruling', mahalli: { text: 'Communal duty', ...mq }, fath: { text: 'Emphasised sunnah', ...fq }, relation: 'differ' }], ...over,
});
const verifyReply = (c, pair, no = []) => { const l = C.claimList(c); return { claims: Object.fromEntries(l.claims.map(x => [x.id, no.includes(x.id) ? 'no' : 'yes'])), pairs: Object.fromEntries(l.pairs.map(x => [x.id, pair])) }; };
const judge = (reply, pair, no) => { const c = C.checkCompare(reply, PP); if (pair) assert.equal(C.applyVerify(c, verifyReply(c, pair, no)), true); return C.settle(c); };

// A difference is reported only when both quotes are in their own books AND the second reading agrees.
let c = judge(cmpReply(), 'differ');
assert.equal(c.verdict, 'differ'); assert.equal(c.rows[0].relation, 'differ'); assert.equal(c.rows[0].mahalli.quote.page, 254);
assert.equal(judge(cmpReply(), 'same').verdict, 'unclear', 'the readings disagree');
assert.equal(judge(cmpReply(), 'unsure').verdict, 'unclear');
assert.equal(judge(cmpReply()).verdict, 'unclear', 'no second reading: never "differ"');
// The other way round too: "same" that the second reading calls a difference is not shown as agreement.
const sameRow = { aspect: 'Ruling', mahalli: { text: 'x', ...mq }, fath: { text: 'y', ...fq }, relation: 'same' };
assert.equal(judge(cmpReply({ rows: [sameRow] }), 'differ').verdict, 'unclear');
assert.equal(judge(cmpReply({ rows: [sameRow] }), 'same').verdict, 'agree');
const oneRow = { aspect: 'Who', mahalli: null, fath: { text: 'Free resident men', source: 2, arabic: 'للرجال البالغين الأحرار المقيمين' }, relation: 'same' };
c = judge(cmpReply({ rows: [sameRow, oneRow] }), 'same');
assert.equal(c.verdict, 'agree_detail'); assert.equal(c.rows[1].relation, 'one'); assert.equal(c.rows[1].mahalli, undefined);
assert.equal(judge(cmpReply({ rows: [oneRow] }), 'same').verdict, 'unclear', 'nothing was compared, so no "agree"');
// A quote from the wrong book is refused, even though the words are real, and the half row is not shown as silence.
c = judge(cmpReply({ rows: [{ ...sameRow, relation: 'differ', mahalli: { text: 'Sunnah', ...fq } }, sameRow] }), 'same');
assert.equal(c.rows.length, 1); assert.equal(c.verdict, 'unclear', 'a lost difference must not become agreement'); assert.ok(!('lostDiffer' in c));
// A claim its passage doesn't state (real quote, wrong ruling) is removed.
c = judge(cmpReply(), 'differ', ['mahalli-answer', 'row0-mahalli']);
assert.equal(c.sides.mahalli.status, 'unverified'); assert.equal(c.rows.length, 0); assert.equal(c.verdict, 'unclear');
assert.equal(judge(cmpReply(), 'differ', ['mahalli-view0']).sides.mahalli.views.length, 0);
// Nothing found in one book, or in either.
c = judge(cmpReply({ fath: { found: false }, rows: [{ ...oneRow, mahalli: { text: 'Communal duty', ...mq }, fath: null }] }), 'same');
assert.equal(c.verdict, 'one_book'); assert.equal(c.only, 'mahalli');
assert.equal(judge({ mahalli: { found: false }, fath: { found: false }, rows: [] }).verdict, 'none');
c = C.settle(C.checkCompare(cmpReply({ rows: [] }), [M])); // Fath had no passages at all, whatever the AI says about it
assert.equal(c.sides.fath.status, 'no_passages'); assert.equal(c.verdict, 'one_book');
// Unusable or incomplete replies.
assert.equal(C.checkCompare('sorry', PP), null); assert.equal(C.checkCompare('{"rows": []}', PP), null);
c = C.checkCompare(cmpReply(), PP); const partial = verifyReply(c, 'differ'); delete partial.claims['fath-answer'];
assert.equal(C.applyVerify(c, partial), false); assert.equal(c.checked, false);
// The second reading isn't told what the first one concluded; each book's passages sit under its own name.
assert.ok(!/relation|\bdiffer"?: true/.test(JSON.stringify(C.claimList(c))));
const cp = C.comparePrompt('q', 'en', PP);
assert.ok(cp.indexOf('=== BOOK A') < cp.indexOf('[1]') && cp.indexOf('[1]') < cp.indexOf('=== BOOK B') && cp.indexOf('=== BOOK B') < cp.indexOf('[2]'));
assert.match(C.comparePrompt('q', 'en', [M]), /no passages in this book/);

// The API flow: each book searched alone, three free AI calls for English, cached apart from the normal answer.
process.env.KITAB_DAILY_LIMIT = '40';
const faked = globalThis.fetch; let searched = [];
let perBook = { 'kanz-raghibin': { status: 'ok', follow: true, results: [M] }, 'fath-muin': { status: 'ok', follow: true, results: [F] } };
globalThis.fetch = async (url, opts) => {
    if (!String(url).startsWith('https://svc.test/search')) return faked(url, opts);
    const b = JSON.parse(opts.body); assert.equal(b.follow, true); searched.push(b.books); return new Response(JSON.stringify(perBook[b.books[0]]), { status: 200 });
};
const V = JSON.stringify(verifyReply(C.checkCompare(cmpReply(), PP), 'differ'));
const kwReply = '{"question_ar":"حكم صلاة الجماعة","keywords":["الجماعة"]}';
db = fakeDb(); calls = []; geminiReplies = [kwReply, JSON.stringify(cmpReply()), V];
out = await _test.compare(db, user, 'What is the ruling of praying in congregation?', false);
assert.deepEqual(searched, [['kanz-raghibin'], ['fath-muin']]);
assert.equal(out.kind, 'compare'); assert.equal(out.compare.verdict, 'differ'); assert.equal(calls.length, 3);
assert.equal((await _test.compare(db, user, 'What is the ruling of praying in congregation?', false)).cached, true);
assert.equal(calls.length, 3);
// The second reading fails: no difference is claimed, and the answer is tried again after an hour, not kept a month.
db = fakeDb(); geminiReplies = [JSON.stringify(cmpReply()), 429, 429, 429, 429, 429, 429];
out = await _test.compare(db, user, 'ما حكم صلاة الجماعة؟', false);
assert.equal(out.compare.checked, false); assert.equal(out.compare.verdict, 'unclear');
const kept = [...db.data].find(([k]) => k.startsWith('kitabCache/')); kept[1].at -= 2 * 3600e3;
geminiReplies = [JSON.stringify(cmpReply()), V];
assert.equal((await _test.compare(db, user, 'ما حكم صلاة الجماعة؟', false)).compare.verdict, 'differ');
// The AI is over its limit: both books' passages, no verdict.
db = fakeDb(); geminiReplies = [429, 429, 429, 429, 429, 429];
out = await _test.compare(db, user, 'ما حكم صلاة الجماعة؟', false);
assert.equal(out.mode, 'passages'); assert.equal(out.passages.length, 2); assert.equal(out.compare, undefined);
// A search server that hasn't been updated yet is refused rather than trusted.
perBook['fath-muin'].follow = undefined;
await assert.rejects(_test.compare(fakeDb(), user, 'ما حكم صلاة الجماعة؟', false), /updated search server/);
// Neither book has anything: the AI isn't called.
db = fakeDb(); calls = []; perBook = { 'kanz-raghibin': { status: 'not_found', results: [], weak_results: [M] }, 'fath-muin': { status: 'not_found', results: [] } };
out = await _test.compare(db, user, 'ما حكم الطيران إلى المريخ؟', false);
assert.equal(out.status, 'not_found'); assert.equal(out.weak.length, 1); assert.equal(calls.length, 0);

console.log('kitab: helpers, API flow and side by side OK');
