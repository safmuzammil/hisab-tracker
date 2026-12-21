// node test/play.test.mjs — daily Sudoku and the news crossword (logic + the API handler with stubbed feeds).
import assert from 'node:assert';
import * as S from '../lib/sudoku.js';
import * as C from '../lib/crossword.js';

// ---------- Sudoku ----------
const week = ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26'];
const clues = {};
for (const d of week) {
    const p = S.dailySudoku(d);
    assert.equal(S.countSolutions(p.puzzle, 2), 1, d + ' has exactly one answer');
    assert.ok(S.isSolved(S.solve(p.puzzle), p.solution));
    assert.equal(S.conflicts(p.solution).size, 0);
    p.puzzle.forEach((v, i) => { if (v) assert.equal(v, p.solution[i]); });
    clues[p.level] = p.clues;
}
assert.equal(S.dailySudoku('2026-12-21').level, 'Medium', 'Monday is Medium');
assert.ok(clues.Medium > clues.Hard && clues.Hard > clues.Expert && clues.Expert > clues.Master, 'harder through the week: ' + JSON.stringify(clues));
assert.equal(S.dailySudoku('2026-12-22').puzzle.join(''), S.dailySudoku('2026-12-22').puzzle.join(''), 'same puzzle for the same day');
assert.notEqual(S.dailySudoku('2026-12-22').puzzle.join(''), S.dailySudoku('2026-12-29').puzzle.join(''));
const g = S.dailySudoku('2026-12-21').solution.slice(); [g[0], g[1]] = [g[1], g[0]];
assert.ok(S.conflicts(g).has(0));
console.log('sudoku OK', clues);

// ---------- crossword helpers ----------
assert.equal(C.normAnswer('New Delhi'), 'NEWDELHI'); assert.equal(C.enumOf('New Delhi'), '3,5'); assert.equal(C.enumOf('Erdoğan'), '7');
assert.ok(!C.validEntry({ answer: 'Modi', clue: 'PM Modi visits Japan' }), 'answer inside clue');
assert.ok(C.isKerala('Kochi metro extended')); assert.ok(!C.isKerala('Kolkata metro extended'));

function checkGrid(p) {
    const cells = C.gridCells(p);
    // every run of 2+ letters across or down must be an entry (no accidental words)
    const words = new Set(p.entries.map(e => e.dir + ':' + e.row + ':' + e.col));
    for (let r = 0; r < p.rows; r++) for (let c = 0; c < p.cols; c++) {
        if (!cells[r][c]) continue;
        if ((c === 0 || !cells[r][c - 1]) && cells[r][c + 1]) assert.ok(words.has(`across:${r}:${c}`), `stray across run at ${r},${c}`);
        if ((r === 0 || !cells[r - 1][c]) && cells[r + 1]?.[c]) assert.ok(words.has(`down:${r}:${c}`), `stray down run at ${r},${c}`);
    }
    for (const e of p.entries) for (let i = 0; i < e.answer.length; i++) {
        const cell = cells[e.dir === 'down' ? e.row + i : e.row][e.dir === 'across' ? e.col + i : e.col];
        assert.equal(cell.letter, e.answer[i]);
    }
    assert.ok(p.rows <= C.CW_MAX_SIZE && p.cols <= C.CW_MAX_SIZE);
}
const sample = [['Jaishankar', 'india'], ['Ukraine', 'world'], ['ISRO', 'india'], ['Gaganyaan', 'india'], ['Netanyahu', 'world'], ['Brazil', 'world'], ['Sebi', 'india'], ['Tariff', 'world'], ['Monsoon', 'india'], ['Kremlin', 'world'], ['Repo rate', 'india'], ['Taiwan', 'world'], ['Lok Sabha', 'india'], ['Sudan', 'world']]
    .map(([a, s]) => ({ answer: C.normAnswer(a), enumr: C.enumOf(a), clue: 'Clue for ' + s, scope: s }));
const p1 = C.buildPuzzle(sample, '2026-12-20');
checkGrid(p1);
assert.ok(p1.entries.length >= 10, 'most words placed: ' + p1.entries.length);
const nI = p1.entries.filter(e => e.scope === 'india').length;
assert.ok(Math.abs(nI - (p1.entries.length - nI)) <= 2, 'India/world balanced');
assert.deepEqual(C.buildPuzzle(sample, '2026-12-20'), p1, 'same layout for the same day');
console.log('crossword layout OK', p1.rows + 'x' + p1.cols, p1.entries.length, 'answers');

// ---------- the API handler, with stubbed feeds, Gemini and Firestore ----------
const now = Date.parse('2026-12-20T03:00:00Z'); // Sunday 8:30 IST
const hrs = h => new Date(now - h * 3600e3).toUTCString();
const rss = items => `<rss version="2.0"><channel>${items.map(([t, l, d, h]) => `<item><title>${t}</title><link>${l}</link><pubDate>${hrs(h || 3)}</pubDate><description>${d}</description></item>`).join('')}</channel></rss>`;
const FEEDS = {
    'www.thehindu.com/news/national': rss([['Jaishankar to visit Japan for strategic dialogue', 'https://www.thehindu.com/news/national/a1.ece', 'External Affairs Minister will hold talks.'], ['ISRO readies Gaganyaan uncrewed flight', 'https://www.thehindu.com/news/national/a2.ece', 'The mission tests the crew module.'], ['Kerala cabinet approves new budget', 'https://www.thehindu.com/news/national/kerala/a3.ece', 'Kerala news.'], ['Old story about Punjab farmers', 'https://www.thehindu.com/news/national/a4.ece', 'old', 90], ['Six killed as tourist bus collides with truck in Rajasthan', 'https://www.thehindu.com/news/national/a5.ece', 'Accident.'], ['Jharkhand mine explosion LIVE: two more arrested', 'https://www.thehindu.com/news/national/a6.ece', 'Live.']]),
    'indianexpress.com': rss([['Lok Sabha passes insurance Bill', 'https://indianexpress.com/article/india/x1/', 'The Bill raises FDI limits.'], ['Assam floods displace thousands', 'https://indianexpress.com/article/india/x2/', 'Heavy rain in the northeast.'], ['Watch: Video of the day', 'https://indianexpress.com/videos/v/', '']]),
    'www.thehindu.com/business': rss([['RBI keeps repo rate unchanged', 'https://www.thehindu.com/business/Economy/b1.ece', 'Monetary policy committee holds rates.'], ['Gujarat gets new semiconductor plant', 'https://www.thehindu.com/business/Economy/b2.ece', 'Investment in chips.']]),
    'www.thehindu.com/news/international': rss([['Mark Carney | The search for a third way', 'https://www.thehindu.com/news/international/p1.ece', 'Profile.'], ['Ukraine and Russia agree to prisoner swap', 'https://www.thehindu.com/news/international/i1.ece', 'Talks in Istanbul.'], ['Brazil hosts climate talks follow-up', 'https://www.thehindu.com/news/international/i2.ece', 'COP follow-up.']]),
    'feeds.bbci.co.uk': rss([['Netanyahu faces coalition revolt', 'https://www.bbc.com/news/articles/n1', 'Israel politics.'], ['Taiwan holds military drills', 'https://www.bbc.com/news/articles/n2', 'Exercises near the strait.'], ['Sudan ceasefire collapses', 'https://www.bbc.com/news/articles/n3', 'Fighting resumes.']]),
    'www.aljazeera.com': rss([['Kremlin rejects new sanctions', 'https://www.aljazeera.com/news/2026/12/19/k1', 'Moscow responds to the EU.'], ['Canada and Mexico respond to US tariffs', 'https://www.aljazeera.com/news/2026/12/19/k2', 'Trade dispute.']]),
};
let gemini = 0, tfCalls = 0, geminiMode = 'ok';
globalThis.fetch = async (url, opt) => {
    const u = String(url);
    if (u.includes('generativelanguage.googleapis.com')) {
        const ptext = JSON.parse(opt.body).contents[0].parts[0].text;
        if (/True or False/.test(ptext)) {
            tfCalls++;
            if (geminiMode !== 'ok') return new Response('{}', { status: Number(geminiMode) });
            const news = JSON.parse(ptext.slice(ptext.indexOf('News:') + 5));
            const tf = news.slice(0, 12).map((x, k) => ({ s: (k % 2 ? 'It is false that ' : 'It is true that ') + x.title, a: !(k % 2), why: 'Because.', topic: 'Economy', scope: x.scope, src: x.n }));
            return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(tf) }] } }] }), { status: 200 });
        }
        gemini++;
        if (geminiMode === '429') return new Response('{}', { status: 429 });
        if (geminiMode === '503first' && u.includes('gemini-2.5-flash:')) return new Response('{}', { status: 503 });
        if (geminiMode === '402') return new Response('{}', { status: 402 });
        const prompt = JSON.parse(opt.body).contents[0].parts[0].text;
        assert.ok(!/Kerala cabinet/.test(prompt), 'Kerala news is not sent');
        assert.ok(!/bus collides|LIVE|\| The search/.test(prompt), 'accidents, live blogs and profiles are not sent');
        const news = JSON.parse(prompt.slice(prompt.indexOf('News:') + 5));
        const n = word => (news.find(x => x.title.includes(word)) || { n: 99 }).n;
        const reply = [
            { answer: 'Tokyo', clue: 'Capital where India’s foreign minister heads for a strategic dialogue', explain: 'x', topic: 'International Relations', scope: 'india', src: n('Jaishankar') },
            { answer: 'Gaganyaan', clue: 'India’s human spaceflight mission readying an uncrewed test', explain: 'x', topic: 'Science & Tech', scope: 'india', src: n('Gaganyaan') },
            { answer: 'Insurance', clue: 'Sector whose FDI limit rises under a Bill passed by the Lower House', explain: 'x', topic: 'Economy', scope: 'india', src: n('Lok Sabha') },
            { answer: 'Repo rate', clue: 'Key policy rate the central bank left unchanged', explain: 'x', topic: 'Economy', scope: 'india', src: n('repo rate') },
            { answer: 'Istanbul', clue: 'City hosting talks that led to a prisoner swap', explain: 'x', topic: 'International Relations', scope: 'world', src: n('prisoner swap') },
            { answer: 'Israel', clue: 'Country whose PM faces a coalition revolt', explain: 'x', topic: 'International Relations', scope: 'world', src: n('Netanyahu') },
            { answer: 'Sanctions', clue: 'Russia rejects new ones from the EU', explain: 'x', topic: 'International Relations', scope: 'world', src: n('Kremlin') },
            { answer: 'Tariffs', clue: 'Canada and Mexico respond to these US trade measures', explain: 'x', topic: 'Economy', scope: 'world', src: n('tariffs') },
            { answer: 'Israel', clue: 'duplicate answer is dropped', explain: '', scope: 'world', src: n('Netanyahu') },
            { answer: 'Taiwan', clue: 'Taiwan holds drills', explain: '', scope: 'world', src: n('Taiwan') },
        ];
        return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(reply) }] } }] }), { status: 200 });
    }
    const k = Object.keys(FEEDS).find(h => u.includes(h));
    return k ? new Response(FEEDS[k], { status: 200 }) : new Response('no', { status: 503 });
};
const FEEDS_TEXT = Object.values(FEEDS).join(' ');
const store = new Map();
const db = { collection: () => ({ doc: id => ({
    get: async () => ({ data: () => store.get(id) }),
    set: async d => { store.set(id, JSON.parse(JSON.stringify(d))); },
    create: async d => { if (store.has(id)) throw new Error('ALREADY_EXISTS'); store.set(id, JSON.parse(JSON.stringify(d))); },
}) }) };
const { getOrMake, makePuzzle } = await import('../api/crossword.js');

// No key: headline clues.
delete process.env.GEMINI_API_KEY;
const today = C.dateKeyInTz(now);
assert.equal(today, '2026-12-20');
const a = await getOrMake(db, today, today, now);
assert.equal(a.made, 'headlines'); checkGrid(a.puzzle);
assert.ok(a.puzzle.entries.every(e => e.clue.includes('___') && e.link), 'headline clues with links');
assert.ok(!a.puzzle.entries.some(e => /KERALA|PUNJAB|RAJASTHAN|JHARKHAND|CARNEY/.test(e.answer)), 'no Kerala, old news, accidents, live blogs or profiles');
assert.equal(a.v, C.CW_VERSION);
// A puzzle made by an older version is remade today (once).
store.set(today, { ...store.get(today), v: 1, puzzle: { rows: 1, cols: 3, entries: [] } });
const a2 = await getOrMake(db, today, today, now);
assert.equal(a2.v, C.CW_VERSION); assert.ok(a2.puzzle.entries.length > 4);
assert.ok(a.puzzle.entries.some(e => e.scope === 'india') && a.puzzle.entries.some(e => e.scope === 'world'));
assert.equal(a.tfMade, 'headlines'); assert.ok(a.tf.length >= 6, 'headline true/false: ' + a.tf.length);
assert.ok(a.tf.some(x => x.a) && a.tf.some(x => !x.a), 'both true and false statements');
for (const x of a.tf.filter(x => !x.a)) assert.ok(!FEEDS_TEXT.includes(x.s), 'a false statement is not a real headline: ' + x.s);
console.log('headline puzzle:', a.puzzle.entries.map(e => e.answer).join(' '));
// Past days are never made up.
assert.equal(await getOrMake(db, '2026-12-18', today, now), null);

// Key added: today's puzzle is remade once with Gemini.
process.env.GEMINI_API_KEY = 'test';
const b = await getOrMake(db, today, today, now);
assert.equal(b.made, 'gemini'); assert.equal(gemini, 1); checkGrid(b.puzzle);
assert.equal(b.tfMade, 'gemini'); assert.equal(b.tf.length, 12); assert.ok(b.tf[0].link, 'statement links to its story');
// A stored puzzle without True or False gets it added, crossword untouched.
store.set('2026-12-20', (({ tf, tfMade, tfAt, ...rest }) => rest)(store.get('2026-12-20')));
const bt = await getOrMake(db, today, today, now + 500);
assert.ok(bt.tf && bt.tf.length === 12); assert.deepEqual(bt.puzzle, b.puzzle);
assert.ok(!b.puzzle.entries.some(e => e.answer === 'TAIWAN'), 'answer inside its clue is dropped');
assert.equal(b.puzzle.entries.filter(e => e.answer === 'ISRAEL').length, 1);
assert.ok(b.puzzle.entries.find(e => e.answer === 'INSURANCE')?.link.includes('indianexpress.com/article/india/x1'), 'clue links to its story');
const c = await getOrMake(db, today, today, now + 1000);
assert.equal(gemini, 1, 'stored puzzle is reused'); assert.deepEqual(c.puzzle, b.puzzle);

// Key set but Gemini refuses (402: billed project with no credit): retried every 15 minutes, puzzle kept until it works.
store.set(today, { ...store.get(today), aiOn: false, made: 'headlines', upgraded: true, aiTry: now, aiError: 'Gemini HTTP 402' });
const before = JSON.stringify(store.get(today).puzzle);
geminiMode = '402';
const r1 = await getOrMake(db, today, today, now + 5 * 60e3);
assert.equal(r1.aiTry, now, 'no retry within 15 minutes');
const r2 = await getOrMake(db, today, today, now + 20 * 60e3);
assert.equal(JSON.stringify(r2.puzzle), before, 'failed retry keeps the puzzle'); assert.equal(r2.aiTry, now + 20 * 60e3); assert.match(r2.aiError, /402/);
geminiMode = 'ok';
const r3 = await getOrMake(db, today, today, now + 40 * 60e3);
assert.equal(r3.made, 'gemini', 'fixed key → Gemini clues');

// Gemini over its free limit: headline clues, and the error is kept.
// The main model busy (503): retried, then the next model writes the clues.
geminiMode = '503first'; gemini = 0;
const busy = await makePuzzle(db, '2026-12-18', now);
assert.equal(busy.made, 'gemini', 'busy model → next model'); assert.equal(gemini, 3, 'two tries on the busy model, then the next one');
geminiMode = '429';
const d = await makePuzzle(db, '2026-12-19', now);
assert.equal(d.made, 'headlines'); assert.match(d.aiError, /429/);
geminiMode = 'ok';

// Sunday recap from the week's stored puzzles.
store.clear();
for (const [k, day] of ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19'].entries()) {
    store.set(day, { date: day, puzzle: C.buildPuzzle(sample.slice(k, k + 6).map(e => ({ ...e, answer: e.answer })), day) });
}
const sun = await makePuzzle(db, '2026-12-20', now);
assert.ok(sun.recap && sun.recap.entries.length >= 5, 'Sunday recap made'); checkGrid(sun.recap);
assert.ok(sun.recap.entries.every(e => e.day), 'recap answers remember their day');
console.log('crossword api OK; recap answers:', sun.recap.entries.length);

// Sunday weekly quiz and month-end quiz, built from stored days.
{
    const { withBigQuiz } = await import('../api/crossword.js');
    store.clear();
    const days = Array.from({ length: 31 }, (_, k) => C.shiftDay('2026-12-01', k));
    days.forEach((day, k) => store.set(day, { date: day, puzzle: C.buildPuzzle(sample.slice(k % 6, (k % 6) + 6), day), tf: [{ s: 'Statement ' + day, a: k % 2 === 0, why: 'w', topic: 'Economy', scope: 'india' }] }));
    const sunDoc = await withBigQuiz(db, null, store.get('2026-12-27'), '2026-12-27');
    assert.ok(sunDoc.weekly.length >= 8 && sunDoc.weekly.length <= 15, 'weekly quiz ' + sunDoc.weekly.length);
    for (const q of sunDoc.weekly) { assert.ok(q.opts.length === 4 || q.opts.length === 2); assert.ok(q.a >= 0 && q.a < q.opts.length); assert.equal(new Set(q.opts).size, q.opts.length, 'options differ'); assert.ok(q.day >= '2026-12-21' && q.day <= '2026-12-27'); }
    assert.ok(!sunDoc.monthly, 'no month quiz on a normal Sunday');
    const endDoc = await withBigQuiz(db, null, store.get('2026-12-31'), '2026-12-31');
    assert.ok(endDoc.monthly.length >= 15 && endDoc.monthly.length <= 40, 'month quiz ' + endDoc.monthly.length); assert.ok(!endDoc.weekly);
    const mon = await withBigQuiz(db, null, store.get('2026-12-21'), '2026-12-21'); assert.ok(!mon.weekly && !mon.monthly);
    assert.equal(C.answerText({ answer: 'REPORATE', enumr: '4,4' }), 'Repo Rate');
    console.log('big quiz OK: weekly', sunDoc.weekly.length, 'monthly', endDoc.monthly.length);
}
