// node test/urdu.test.mjs — the 30 topics, answer checking, the daily order, and the conversation with Gemini faked.
import assert from 'node:assert';
import * as U from '../lib/urdu.js';
import { _test } from '../api/urdu.js';

// ---- Topics ----
const T = U.TOPICS;
assert.equal(T.length, 30); assert.equal(new Set(T.map(t => t.id)).size, 30);
const count = s => s.split(/\s+/).filter(w => /[\p{L}]/u.test(w)).length;
// The words that make one word in roman and Devanagari but two in Urdu: گا/گی/گے, and izafat.
const urCount = s => count(s.replace(/ (گا|گی|گے)(?=[\s۔؟،]|$)/g, 'X').replace(/طالبِ علم/g, 'X').replace(/دعائے خیر/g, 'X'));
for (const t of T) {
    assert.ok(t.title && t.urTitle && t.notes.length >= 2, t.id);
    assert.equal(t.examples.length, 4, t.id); assert.deepEqual(t.exercises.map(e => e.kind), ['choose', 'choose', 'choose', 'order', 'order', 'write'], t.id);
    const text = JSON.stringify(t);
    assert.ok(!/[يكةه٠-٩]/.test(text.replace(/في|على|الذي/g, '')), t.id + ': Arabic-keyboard letter instead of the Urdu one: ' + (text.match(/.{12}[يكةه].{8}/) || [''])[0]);
    for (const s of [...t.examples, ...t.exercises.filter(e => e.kind !== 'choose')]) {
        assert.ok(U.isUrdu(s.ur) && /^[a-z ,'.-]+$/.test(s.roman) && /[\u0900-\u097F]/.test(s.hi) && s.en, t.id + ': ' + s.ur);
        assert.match(s.ur, /[۔؟]$/, s.ur); assert.equal(/؟$/.test(s.ur), /\?/.test(s.en), 'question mark: ' + s.ur);
        assert.equal(urCount(s.ur), count(s.roman), `roman words: ${s.ur} / ${s.roman}`); assert.equal(count(s.roman), count(s.hi), `Devanagari words: ${s.roman} / ${s.hi}`);
        assert.ok(U.matches(s.ur, s) && U.matches(s.roman, s));
        if (s.kind === 'order') for (const a of s.alt) assert.deepEqual(U.wordsOf(a).sort(), U.wordsOf(s.ur).sort(), 'other order uses other words: ' + a);
    }
    for (const c of t.exercises.filter(e => e.kind === 'choose')) {
        assert.ok(c.gap.split('___').length === 2, c.gap); assert.ok(c.wrong.length === 2 && c.why.length > 10, c.gap);
        assert.equal(new Set([c.right, ...c.wrong]).size, 3, c.gap);
    }
}

// ---- Checking what was typed ----
const row = { ur: 'میں ٹھیک ہوں۔', roman: 'main theek hoon' };
for (const a of ['میں ٹھیک ہوں', 'ميں ٹھيک ہوں', 'mai thik hun', 'Main theek hoon.', 'main teek']) assert.equal(U.matches(a, row), a !== 'main teek', a);
assert.ok(!U.matches('woh achhe hai', { ur: 'وہ اچھے ہیں', roman: 'woh achhe hain' }));
assert.ok(!U.matches('larka', { ur: 'لڑکے', roman: 'larke' })); assert.ok(!U.matches('', row));
assert.deepEqual(U.markChanges('میں کتاب پڑھا', 'میں نے کتاب پڑھی').map(x => x.changed), [false, true, false, true]);
assert.ok(U.markChanges('mai thik hun', 'main theek hoon').every(x => !x.changed));

// ---- One topic a day ----
let done = {};
assert.equal(U.todayTopic(done, '2027-01-01').topic.id, T[0].id);
done[T[0].id] = { day: '2027-01-01', first: 6, of: 6 };
let d = U.todayTopic(done, '2027-01-01'); assert.ok(d.finished); assert.equal(d.topic.id, T[0].id); assert.equal(d.next.id, T[1].id);
d = U.todayTopic(done, '2027-01-05'); assert.ok(!d.finished); assert.equal(d.topic.id, T[1].id);
T.forEach((t, i) => done[t.id] = { day: '2027-01-' + String(i + 1).padStart(2, '0'), first: i === 9 ? 2 : 6, of: 6 });
d = U.todayTopic(done, '2027-02-15'); assert.ok(d.revision); assert.equal(d.topic.id, T[9].id);

// ---- Mistakes come back after 3, 7 and 16 days (1 day after a wrong answer) ----
const list = [];
U.addMistake(list, { said: 'میں کتاب پڑھا', right: 'میں نے کتاب پڑھی', why: 'نے' }, '2027-01-01'); U.addMistake(list, { said: 'x', right: 'میں نے کتاب پڑھی۔' }, '2027-01-02');
assert.equal(list.length, 1); assert.equal(list[0].times, 2); assert.equal(U.dueMistakes(list, '2027-01-02').length, 1);
const m = list[0], days = [];
let day = '2027-01-02'; while (!U.markMistake(list, m, true, day)) { days.push(m.due); day = m.due; }
assert.deepEqual(days, ['2027-01-05', '2027-01-12', '2027-01-28']); assert.equal(list.length, 0);

// ---- Checking the AI ----
const good = { corrected: 'میں نے کتاب پڑھی', corrected_en: 'I read a book', mistakes: [{ wrong: '', right: 'نے', why: 'needs ne' }, { wrong: 'پڑھا', right: 'پڑھی', why: 'book is feminine' }, { wrong: 'گیا', right: 'گئی', why: 'never typed' }], reply: { ur: 'بہت خوب! کون سی کتاب؟', roman: 'bahut khoob! kaun si kitaab', hi: 'बहुत ख़ूब! कौन सी किताब?', en: 'Very good! Which book?' }, hint: { ur: 'no urdu' } };
let c = U.checkTurn(good, 'میں کتاب پڑھا');
assert.ok(!c.fine); assert.deepEqual(c.mistakes.map(x => x.right), ['نے', 'پڑھی']); assert.equal(c.hint, null);
c = U.checkTurn({ ...good, corrected: 'main theek hoon', mistakes: [{ wrong: 'thik', right: 'theek', why: 'spelling' }] }, 'mai thik hun');
assert.ok(c.fine); assert.deepEqual(c.mistakes, []); // a roman spelling is never a mistake
assert.equal(U.checkTurn({ reply: { ur: 'hello' } }, 'x'), null); assert.equal(U.checkTurn(null, 'x'), null);

// ---- The conversation, with Gemini faked ----
const r = U.cleanRequest({ text: ' a "quote"\n', scene: '__proto__', level: 'x', who: 'f', topic: 'ne', history: [...Array(20)].map(() => ({ me: 1, text: 'ہاں' })) });
assert.equal(r.scene, 'free'); assert.equal(r.level, 'beginner'); assert.equal(r.history.length, 10); assert.match(U.turnPrompt(r), /a woman[\s\S]*He read a book: نے[\s\S]*"a \\"quote\\""/);
process.env.GEMINI_API_KEY = 'k'; process.env.URDU_DAILY_LIMIT = '3';
const store = {}; const db = { collection: () => ({ doc: id => ({ id }) }), runTransaction: f => f({ get: async x => ({ data: () => store[x.id] }), set: (x, v) => { store[x.id] = v; } }) };
let calls = [], replies = [];
globalThis.fetch = async (u) => { calls.push(u.match(/models\/([^:]+)/)[1]); const x = replies.shift(); return typeof x === 'number' ? { ok: false, status: x, text: async () => '{"message": "quota"}' } : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(x) }] } }] }) }; };
replies = [429, good]; let o = await _test.turn(db, { uid: 'u' }, { text: 'میں کتاب پڑھا' });
assert.ok(o.body.ok && !o.body.strong && o.body.mistakes.length === 2); assert.match(calls[0], /lite/);
calls = []; replies = [good]; o = await _test.turn(db, { uid: 'u' }, { text: 'میں کتاب پڑھا', strong: true }); assert.equal(calls[0], 'gemini-flash-latest'); assert.ok(o.body.strong);
replies = [429, 429, 429, 429, 429]; await assert.rejects(_test.turn(db, { uid: 'u' }, { text: 'ہاں' }), /reached its limit/);
assert.equal((await _test.turn(db, { uid: 'u' }, { text: 'ہاں' })).status, 429); assert.equal((await _test.turn(db, { uid: 'u' }, { text: ' ' })).status, 400);
console.log('urdu: 30 topics, answers, daily order and conversation OK');
