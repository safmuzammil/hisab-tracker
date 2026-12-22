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
        assert.equal(opts.headers['X-Kitab-Key'], 'k');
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
console.log('kitab: helpers and API flow OK');
