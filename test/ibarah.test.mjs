// node test/ibarah.test.mjs — the Ibarah passages: every word has a meaning and a role, every ending agrees with its i'rab,
// taking the vowels off never changes a letter, and the reread schedule works.
import assert from 'node:assert';
import { PASSAGES, ROLES, LEVELS, bare, bareText, fullText, irabOf, emptyState, cleanState, gradePassage, toggleMissed, nextPassage, counts } from '../lib/ibarah.js';
let n = 0; const t = (name, f) => { f(); n++; console.log('  ✓ ' + name); };

const core = s => s.replace(/[^\u0621-\u0652\u0670]/g, '');
const SUFFIX = /(هِمَا|هُمَا|هِمْ|هُمْ|هَا|هِ|هُ|هَ|نَا|كَ)$/;
const DIPTOTE = new Set(['شَعْبَانَ', 'رَمَضَانَ', 'بِآخَرَ']); // fatha stands for jarr
const OWN_HA = /(اللَّه|اللّه|الْوَجْه)[\u064E-\u0650]$/; // the ه is part of the word, not a pronoun
// Does the ending fit the case? Covers the vowel, dual and sound plural letters, and estimated endings.
function endingOk(word, c) {
    const w = core(word);
    const stem = OWN_HA.test(w) ? w : w.replace(SUFFIX, ''); // the case shows before a joined pronoun
    const ends = x => ({
        n: /[\u064F\u064C]\u0651?$|\u0651[\u064F\u064C]$|(انِ|ونَ|تَا)$/.test(x),
        a: /[\u064E\u064B]\u0651?$|\u064B[اى]$|\u0651[\u064E\u064B]$|(يْنِ|ِينَ)$/.test(x),
        g: /[\u0650\u064D]\u0651?$|\u0651[\u0650\u064D]$|(يْنِ|ِينَ|ذِي)$/.test(x),
        j: /\u0652$|\u0651\u064E$|\u064E\u0651$/.test(x),
        b: /[\u064E\u0650\u064F\u0652]\u0651?$|[اىو]$/.test(x),
    }[c]);
    if (c === 'g' && DIPTOTE.has(w)) return true;
    if (c === 'g' && /ِينَ$/.test(w)) return true;
    // Estimated: words ending in a long alif or ya carry no visible vowel (nasb does show on a ya).
    if (/(ى|\u064Eا)$/.test(stem) && 'nagj'.includes(c)) return true;
    if (/ِي$/.test(stem) && 'ng'.includes(c)) return true;
    return ends(stem);
}

t('24 passages, 12 from each book, 8 at each level, ids unique', () => {
    assert.equal(PASSAGES.length, 24);
    assert.equal(new Set(PASSAGES.map(p => p.id)).size, 24);
    for (const b of ['fath-muin', 'kanz-raghibin']) assert.equal(PASSAGES.filter(p => p.book === b).length, 12);
    for (const l of Object.keys(LEVELS)) assert.equal(PASSAGES.filter(p => p.level === Number(l)).length, 8);
});
t('every word has a meaning, a known role and a case where its role needs one', () => {
    for (const p of PASSAGES) {
        assert.ok(p.meaning && p.title && p.topic && p.notes.length >= 2, p.id);
        for (const w of p.words) {
            assert.ok(w.en && ROLES[w.role], `${p.id}: ${w.ar}`);
            if (['sf', 'at', 'tf'].includes(w.role)) assert.match(w.case, /^[nag]$/, `${p.id}: ${w.ar} needs a case`);
            assert.ok(irabOf(w).en);
        }
    }
});
t('every ending agrees with the stated case or mood', () => {
    const bad = [];
    for (const p of PASSAGES) for (const w of p.words) if (w.case !== '-' && !endingOk(w.ar, w.case)) bad.push(`${p.id}: ${w.ar} (${w.role}:${w.case})`);
    assert.deepEqual(bad, []);
});
t('the ending check does catch a wrong vowel', () => {
    for (const [w, c] of [['الْعِلْمِ', 'n'], ['الْبَيْعُ', 'a'], ['مَالٌ', 'g'], ['يُزِيلُ', 'a'], ['صَلَاتَهُ', 'n'], ['إِعَانَةٌ', 'a'], ['الْمُوصِي', 'a'], ['رَكْعَتَانِ', 'a']]) assert.ok(!endingOk(w, c), `${w} passed as ${c}`);
});
t('words that agree do so: an adjective copies the case of a noun before it', () => {
    for (const p of PASSAGES) p.words.forEach((w, i) => {
        if (!['sf', 'at'].includes(w.role)) return;
        const before = p.words.slice(0, i);
        assert.ok(before.some(x => x.case === w.case || ['pn', 'nm', 'pp', 'vip', 'zf'].includes(x.role)), `${p.id}: ${w.ar} has nothing to follow`);
    });
});
t('letters are never left without a vowel by accident', () => {
    // Every consonant carries a mark, except long vowels, the alif of ال, a lam before a doubled letter, and the ya or alif at the end.
    for (const p of PASSAGES) for (const w of p.words) {
        const c = core(w.ar);
        const naked = [...c.matchAll(/[بتثجحخدذرزسشصضطظعغفقكمنهةؤئء](?![\u064B-\u0652])/g)].map(m => m[0]);
        assert.deepEqual(naked, [], `${p.id}: ${w.ar}`);
    }
});
t('the unvowelled text has no marks and the same letters', () => {
    for (const p of PASSAGES) {
        assert.ok(!/[\u064B-\u0652\u0670]/.test(bareText(p)));
        assert.equal(bare(fullText(p)), bareText(p));
        assert.ok(!/\u0640|\u0671/.test(fullText(p)));
    }
});
t('reread schedule: right answers space out, mistakes bring it back, one step a day', () => {
    let s = emptyState();
    const p = nextPassage(s, '2026-12-31');
    assert.equal(p.id, PASSAGES[0].id);
    s = gradePassage(s, p.id, 'good', '2026-12-31'); assert.equal(s.seen[p.id].due, '2027-01-01');
    s = gradePassage(s, p.id, 'good', '2026-12-31'); assert.equal(s.seen[p.id].box, 0, 'a second go the same day does not move it on');
    s = gradePassage(s, p.id, 'good', '2027-01-01'); assert.equal(s.seen[p.id].due, '2027-01-04');
    assert.notEqual(nextPassage(s, '2027-01-03').id, p.id);
    assert.equal(nextPassage(s, '2027-01-04').id, p.id, 'due passages come first');
    s = gradePassage(s, p.id, 'hard', '2027-01-04'); assert.equal(s.seen[p.id].due, '2027-01-05'); assert.equal(s.seen[p.id].box, 0);
    s = gradePassage(s, p.id, 'some', '2027-02-28'); assert.equal(s.seen[p.id].due, '2027-03-01');
    assert.equal(counts(s, '2027-03-01').due, 1);
    let all = emptyState(); for (const x of PASSAGES) all = gradePassage(all, x.id, 'good', '2026-12-31');
    assert.equal(nextPassage(all, '2026-12-31'), null);
    assert.equal(nextPassage(emptyState(), '2026-12-31', 3).level, 3);
});
t('misread words toggle; damaged saved data starts clean', () => {
    let s = toggleMissed(emptyState(), 'f-bay#2'); assert.ok(s.missed['f-bay#2']);
    s = toggleMissed(s, 'f-bay#2'); assert.ok(!s.missed['f-bay#2']);
    assert.deepEqual(cleanState({ x: 1 }), emptyState()); assert.deepEqual(cleanState(null), emptyState());
});
console.log(`ibarah: ${n} checks passed`);
