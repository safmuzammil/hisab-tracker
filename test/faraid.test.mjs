// node test/faraid.test.mjs — the inheritance rules: every quote is on the page it names, the books' own worked
// examples come out as the books say, and a second, separately written solver agrees on thousands of cases.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { solve, settle, amounts, toMinor, grade, randomCase, parseFraction, readHeirs, text, fr, add, cmp, same, HEIRS, IDS, BOOK_CASES } from '../lib/faraid.js';
import { RULES, BOOKS } from '../lib/faraid-rules.js';
import { findQuote } from '../lib/kitab.js';

let passed = 0;
const check = (name, fn) => { fn(); passed++; };
const PAGES = JSON.parse(readFileSync(new URL('./fixtures/faraid-pages.json', import.meta.url), 'utf8'));
const S = (heirs, opts) => { const r = solve(heirs, opts); assert.ok(r.ok, JSON.stringify([heirs, r.errors])); return r; };
const got = r => Object.fromEntries(r.shares.map(s => [s.id, text(s.share)]));
// parts(heirs, final number, { heir: parts for the whole group })
const parts = (heirs, final, want, opts) => check(JSON.stringify(heirs), () => {
    const r = S(heirs, opts), have = Object.fromEntries(r.shares.map(s => [s.id, Number(s.share.n * r.final / s.share.d)]));
    assert.equal(Number(r.final), final, JSON.stringify(heirs) + ' works out from ' + r.final);
    assert.deepEqual(have, { ...Object.fromEntries(r.shares.map(s => [s.id, 0])), ...want }, JSON.stringify(heirs));
    return r;
});

// ---------- the sources ----------
check('every quote is on its page', () => {
    for (const [k, rule] of Object.entries(RULES)) {
        assert.ok(rule.en && rule.src.length, k);
        for (const [b, v, p, q] of rule.src) {
            assert.ok(BOOKS[b], k);
            assert.ok(PAGES[b][`${v}:${p}`], `${k}: page ${v}:${p}`);
            assert.ok(findQuote({ text: PAGES[b][`${v}:${p}`] }, q).ok, `${k}: “${q}” is not on ${b} ${v}:${p}`);
        }
    }
    const at = (b, p, q) => assert.ok(findQuote({ text: PAGES[b][p] }, q).ok, p + ' ' + q);
    at('F', '1:441', 'بالمنبرية'); at('K', '3:149', 'وهي زوج وأم وجد'); at('K', '3:145', 'إلا في المشركة'); at('K', '3:138', 'ففي بنت وأم وزوج');
    at('F', '1:436', 'فإن كانت مع زوج وأب فالمسألة من ستة'); at('K', '3:154', 'وإلى عشرة كهم وآخر لأم'); at('K', '3:148', 'مثاله جد وأخت لأبوين وأخ وأختان لأب');
    at('K', '3:146', 'سئل عن بنت وبنت ابن وأخت'); at('K', '3:156', 'مثاله جدتان وثلاث أخوات لأب وعم لأب');
});

// ---------- worked examples in Kanz al-Raghibin, with the numbers it gives ----------
parts({ husband: 1, mother: 1, daughter: 1 }, 16, { husband: 4, daughter: 9, mother: 3 });              // 3:138-139 radd
parts({ wife: 1, mother: 1, daughter: 1 }, 32, { wife: 4, daughter: 21, mother: 7 });                   // 3:139
parts({ mother: 1, daughter: 1 }, 4, { daughter: 3, mother: 1 });                                       // 3:139
parts({ daughter: 1 }, 1, { daughter: 1 }); parts({ daughter: 2 }, 2, { daughter: 2 });                 // 3:139
parts({ gf: 1, fs: 1, pb: 1, ps: 2 }, 24, { gf: 8, fs: 12, pb: 2, ps: 2 });                             // 3:148-149
parts({ husband: 1, mother: 1, gf: 1, fs: 1 }, 27, { husband: 9, mother: 6, gf: 8, fs: 4 });            // 3:149 Akdariyya
parts({ husband: 1, mother: 1, gf: 1, ps: 1 }, 27, { husband: 9, mother: 6, gf: 8, ps: 4 });
parts({ husband: 1, mother: 1, gf: 1, fb: 1 }, 6, { husband: 3, mother: 2, gf: 1 });                    // 3:149 a brother instead: he drops
parts({ husband: 1, mother: 1, gf: 1, fs: 2 }, 12, { husband: 6, mother: 2, gf: 2, fs: 2 });            // 3:149 two sisters: mother a sixth, theirs the remaining sixth
parts({ daughter: 2, mother: 1, husband: 1, gf: 1, fb: 1 }, 15, { daughter: 8, mother: 2, husband: 3, gf: 2 }); // 3:148 from 12 to 13, then 15
parts({ daughter: 2, husband: 1, gf: 1, fb: 1 }, 13, { daughter: 8, husband: 3, gf: 2 });               // 3:148
parts({ daughter: 2, mother: 1, gf: 1, fb: 2 }, 6, { daughter: 4, mother: 1, gf: 1 });                  // 3:148
parts({ husband: 1, pb: 1 }, 2, { husband: 1, pb: 1 }); parts({ husband: 1, ps: 1 }, 2, { husband: 1, ps: 1 }); // 3:153
parts({ mother: 1, mb: 2, pb: 1 }, 6, { mother: 1, mb: 2, pb: 3 });                                     // 3:153
parts({ mother: 1, wife: 1, son: 1 }, 24, { mother: 4, wife: 3, son: 17 });                             // 3:153
parts({ mother: 1, wife: 1, pb: 1 }, 12, { mother: 4, wife: 3, pb: 5 });                                // 3:154
parts({ husband: 1, fs: 2 }, 7, { husband: 3, fs: 4 });                                                 // 3:154 to 7
parts({ husband: 1, fs: 2, mother: 1 }, 8, { husband: 3, fs: 4, mother: 1 });                           // to 8
parts({ husband: 1, ps: 2, mother: 1, mb: 1 }, 9, { husband: 3, ps: 4, mother: 1, mb: 1 });             // to 9
parts({ husband: 1, fs: 2, mother: 1, mb: 2 }, 10, { husband: 3, fs: 4, mother: 1, mb: 2 });            // to 10
parts({ wife: 1, mother: 1, fs: 2 }, 13, { wife: 3, mother: 2, fs: 8 });                                // 12 to 13
parts({ wife: 1, mother: 1, fs: 2, mb: 1 }, 15, { wife: 3, mother: 2, fs: 8, mb: 2 });                  // to 15
parts({ wife: 1, mother: 1, fs: 2, mb: 1, ms: 1 }, 17, { wife: 3, mother: 2, fs: 8, mb: 2, ms: 2 });    // to 17
parts({ wife: 1, father: 1, mother: 1, daughter: 2 }, 27, { wife: 3, father: 4, mother: 4, daughter: 16 }); // 24 to 27
parts({ husband: 1, son: 3 }, 4, { husband: 1, son: 3 });                                               // 3:155
parts({ husband: 1, pb: 2 }, 4, { husband: 2, pb: 2 });
parts({ husband: 1, ps: 5 }, 35, { husband: 15, ps: 20 });
parts({ mother: 1, pu: 4 }, 6, { mother: 2, pu: 4 });
parts({ husband: 1, father: 1, mother: 1, daughter: 6 }, 45, { husband: 9, father: 6, mother: 6, daughter: 24 });
parts({ mother: 1, mb: 6, ps: 12 }, 21, { mother: 3, mb: 6, ps: 12 });
parts({ mother: 1, mb: 8, ps: 8 }, 28, { mother: 4, mb: 8, ps: 16 });
parts({ mother: 1, mb: 12, ps: 16 }, 84, { mother: 12, mb: 24, ps: 48 });
parts({ mother: 1, mb: 6, ps: 8 }, 42, { mother: 6, mb: 12, ps: 24 });
parts({ daughter: 3, pb: 3 }, 9, { daughter: 6, pb: 3 }); parts({ daughter: 3, pb: 6 }, 18, { daughter: 12, pb: 6 });
parts({ daughter: 9, pb: 6 }, 54, { daughter: 36, pb: 18 }); parts({ daughter: 3, pb: 2 }, 18, { daughter: 12, pb: 6 });
parts({ daughter: 6, pb: 3 }, 9, { daughter: 6, pb: 3 }); parts({ daughter: 4, pb: 4 }, 12, { daughter: 8, pb: 4 });
parts({ daughter: 8, pb: 6 }, 36, { daughter: 24, pb: 12 }); parts({ daughter: 4, pb: 3 }, 18, { daughter: 12, pb: 6 });
parts({ mm: 1, fm: 1, ps: 3, pu: 1 }, 36, { mm: 3, fm: 3, ps: 24, pu: 6 });                             // 3:156
parts({ wife: 1, son: 3, daughter: 1 }, 8, { wife: 1, son: 6, daughter: 1 });                           // 3:157
parts({ mm: 1, fm: 1, fs: 1, ps: 1, ms: 1 }, 12, { mm: 1, fm: 1, fs: 6, ps: 2, ms: 2 });                // 3:157
parts({ husband: 1, father: 1, son: 1 }, 12, { husband: 3, father: 2, son: 7 });

// ---------- worked examples and named cases elsewhere in the two books ----------
parts({ husband: 1, father: 1, mother: 1 }, 6, { husband: 3, father: 2, mother: 1 });                   // Fath 1:436
parts({ wife: 1, father: 1, mother: 1 }, 4, { wife: 1, father: 2, mother: 1 });
parts({ husband: 1, gf: 1, mother: 1 }, 6, { husband: 3, gf: 1, mother: 2 });                           // Kanz 3:144 the grandfather doesn't reduce her
parts({ husband: 1, mother: 1, mb: 2, fb: 1 }, 18, { husband: 9, mother: 3, mb: 4, fb: 2 });            // Kanz 3:145 Mushtaraka
parts({ husband: 1, mother: 1, mb: 1, ms: 1, fb: 1, fs: 1 }, 12, { husband: 6, mother: 2, mb: 1, ms: 1, fb: 1, fs: 1 });
parts({ husband: 1, mother: 1, mb: 2, pb: 1 }, 6, { husband: 3, mother: 1, mb: 2 });                    // a paternal brother drops
parts({ daughter: 1, sd: 1, fs: 1 }, 6, { daughter: 3, sd: 1, fs: 2 });                                 // Kanz 3:146
parts({ daughter: 2, sd: 1, ss: 1 }, 9, { daughter: 6, sd: 1, ss: 2 });
parts({ daughter: 2, sd: 1, sss: 1 }, 9, { daughter: 6, sd: 1, sss: 2 });                               // a lower male brings her in
parts({ daughter: 1, sd: 1, sss: 1 }, 6, { daughter: 3, sd: 1, sss: 2 });                               // she already has her sixth
parts({ daughter: 2, sd: 1, fb: 1 }, 3, { daughter: 2, fb: 1 });
parts({ fs: 2, ps: 1, pbs: 1 }, 3, { fs: 2, pbs: 1 }); parts({ fs: 2, ps: 1, pb: 1 }, 9, { fs: 6, ps: 1, pb: 2 }); // Kanz 3:146: a nephew doesn't bring his aunt in
parts({ father: 1, daughter: 1 }, 6, { father: 3, daughter: 3 });
parts({ father: 1, mother: 1, fb: 2 }, 6, { father: 5, mother: 1 });                                    // blocked brothers still reduce her
parts({ gf: 1, mother: 1, mb: 2 }, 6, { gf: 5, mother: 1 });
parts({ mother: 1, fbs: 2 }, 3, { mother: 1, fbs: 2 });                                                 // nephews don't
parts({ husband: 1, mother: 1, gf: 1, fu: 1 }, 6, { husband: 3, mother: 2, gf: 1 });                    // Kanz 3:143
// Zayd's four cases (al-Zaydiyyat): the paternal side is counted against the grandfather
parts({ gf: 1, fs: 1, pb: 1 }, 10, { gf: 4, fs: 5, pb: 1 }); parts({ gf: 1, fs: 1, ps: 2 }, 20, { gf: 8, fs: 10, ps: 2 });
parts({ mother: 1, gf: 1, fs: 1, pb: 1, ps: 1 }, 54, { mother: 9, gf: 15, fs: 27, pb: 2, ps: 1 });
parts({ mother: 1, gf: 1, fs: 1, pb: 2, ps: 1 }, 90, { mother: 15, gf: 25, fs: 45, pb: 4, ps: 1 });
parts({ gf: 1, fs: 2, pb: 1 }, 3, { gf: 1, fs: 2 }); parts({ gf: 1, fb: 1, pb: 1, ps: 1 }, 3, { gf: 1, fb: 2 }); // Kanz 3:148
parts({ gf: 1, fb: 1, fs: 1 }, 5, { gf: 2, fb: 2, fs: 1 }); parts({ gf: 1, fb: 2, fs: 1 }, 15, { gf: 5, fb: 8, fs: 2 }); // Kanz 3:147
check('which of the three is best for the grandfather, as Kanz 3:148 says', () => {
    assert.equal(S({ daughter: 2, gf: 1, fb: 2, fs: 1 }).jadd.how, 'sixth'); assert.equal(got(S({ daughter: 2, gf: 1, fb: 2, fs: 1 })).gf, '1/6');
    assert.equal(S({ wife: 1, mother: 1, gf: 1, fb: 2, fs: 1 }).jadd.how, 'rest'); assert.equal(S({ daughter: 1, gf: 1, fb: 1, fs: 1 }).jadd.how, 'brother');
});
check('grandmothers', () => {
    const live = h => S(h).alive.filter(s => HEIRS[s.id].group === 'grandparent' && s.id !== 'gf').map(s => s.id).join();
    assert.equal(live({ mm: 1, fmm: 1, son: 1 }), 'mm'); assert.equal(live({ fm: 1, mmm: 1, son: 1 }), 'fm,mmm'); assert.equal(live({ fm: 1, ffm: 1, son: 1 }), 'fm');
    assert.equal(live({ father: 1, fm: 1, mmm: 1 }), 'mmm'); assert.equal(live({ gf: 1, fm: 1, ffm: 1, son: 1 }), 'fm'); assert.equal(live({ mmm: 1, fmm: 1, ffm: 1, son: 1 }), 'mmm,fmm,ffm');
    assert.equal(live({ mother: 1, mm: 1, fm: 1, son: 1 }), ''); assert.equal(live({ gf: 1, fmm: 1, ffm: 1, son: 1 }), 'fmm');
});
check('Kanz 3:138: if every man, or every woman, or everyone possible were alive', () => {
    const men = Object.fromEntries(IDS.filter(i => HEIRS[i].sex === 'm').map(i => [i, 1]));
    assert.deepEqual(S(men).alive.map(s => s.id).sort(), ['father', 'husband', 'son']);
    const women = Object.fromEntries(IDS.filter(i => HEIRS[i].sex === 'f' && i !== 'ssd').map(i => [i, 1]));
    assert.deepEqual(S(women).alive.map(s => s.id).sort(), ['daughter', 'fs', 'mother', 'sd', 'wife']);
    const all = Object.fromEntries(IDS.filter(i => i !== 'wife').map(i => [i, 1]));
    assert.deepEqual(S(all).alive.map(s => s.id).sort(), ['daughter', 'father', 'husband', 'mother', 'son']);
});
check('the remainder: radd by default, the treasury in the original position, distant relatives beside a spouse', () => {
    let r = S({ mother: 1, daughter: 1 }, { treasury: true }); assert.equal(r.radd, false); assert.equal(text(r.remainder.share), '1/3'); assert.equal(got(r).mother, '1/6');
    r = S({ wife: 1 }); assert.equal(r.remainder.to, 'distant'); assert.equal(text(r.remainder.share), '3/4');
    r = S({ husband: 1, mm: 1 }); assert.deepEqual(got(r), { husband: '1/2', mm: '1/2' });
});

// ---------- a second solver, written on its own in plain parts of 1 (floating point), directly from the chapter order ----------
function second(c) {
    const n = k => c[k] || 0, o = {}, put = (k, v) => { o[k] = (o[k] || 0) + v; };
    const boys = n('son') ? 1 : n('ss') ? 2 : n('sss') ? 3 : 0, girlsAbove = [n('daughter'), boys !== 1 ? n('sd') : 0, boys !== 1 && boys !== 2 ? n('ssd') : 0];
    const anyChild = boys || n('daughter') || n('sd') || n('ssd'), brothersEtc = n('fb') + n('fs') + n('pb') + n('ps') + n('mb') + n('ms');
    const grand = n('father') ? '' : n('gf') ? 'gf' : n('ggf') ? 'ggf' : '', dad = n('father') ? 'father' : grand;
    const F = [];  // [who, amount]
    if (n('husband')) F.push(['husband', anyChild ? 1 / 4 : 1 / 2]);
    if (n('wife')) F.push(['wife', anyChild ? 1 / 8 : 1 / 4]);
    const sp = F.length ? F[0][1] : 0;
    if (n('mother')) F.push(['mother', anyChild || brothersEtc > 1 ? 1 / 6 : sp && n('father') ? (1 - sp) / 3 : 1 / 3]);
    else {
        let ms = n('mm') ? ['mm'] : n('mmm') ? ['mmm'] : [], fs = n('father') ? [] : n('fm') ? ['fm'] : n('mm') ? [] : ['fmm', 'ffm'].filter(k => n(k) && !(k === 'ffm' && n('gf')));
        if (ms.length + fs.length) F.push([[...ms, ...fs].join('+'), 1 / 6]);
    }
    // women of the descending line
    let quota = 0, spare = [], hasGirls = false;
    ['daughter', 'sd', 'ssd'].forEach((k, i) => {
        if (!girlsAbove[i] || boys === i + 1 || (boys && i + 1 > boys)) return;
        hasGirls = true;
        if (quota === 0) { F.push([k, girlsAbove[i] > 1 ? 2 / 3 : 1 / 2]); quota = girlsAbove[i] > 1 ? 2 : 1; } else if (quota === 1) { F.push([k, 1 / 6]); quota = 2; } else spare.push(k);
    });
    const sum = () => F.reduce((s, f) => s + f[1], 0), eps = 1e-9;
    let residue = null; // [[who, weight], ...]
    const W = (m, f) => [[m, 2 * n(m)], [f, n(f)]].filter(x => x[1]);
    const later = () => { const k = ['fbs', 'pbs', 'fbss', 'pbss', 'fu', 'pu', 'fus', 'pus', 'fuss', 'puss', 'gfu', 'gpu', 'gfus', 'gpus'].find(n); return k ? [[k, 1]] : null; };
    if (boys) { residue = [...W(['son', 'ss', 'sss'][boys - 1], ['daughter', 'sd', 'ssd'][boys - 1]), ...spare.map(k => [k, n(k)])]; if (dad) F.push([dad, 1 / 6]); }
    else if (dad && !(grand && n('fb') + n('fs') + n('pb') + n('ps'))) { if (hasGirls) F.push([dad, 1 / 6]); residue = [[dad, 1]]; }
    else if (grand) {
        const R = 1 - sum(), count = 2 * n('fb') + n('fs') + 2 * n('pb') + n('ps'), lone = brothersEtc === 1 && n('fs') + n('ps') === 1;
        if (lone && n('husband') && n('mother') && !anyChild) { const s = n('fs') ? 'fs' : 'ps'; return { husband: 9 / 27, mother: 6 / 27, [grand]: 8 / 27, [s]: 4 / 27 }; }
        if (R < 1 / 6 + eps) F.push([grand, 1 / 6]);
        else {
            const g = F.length ? Math.max(1 / 6, R / 3, 2 * R / (count + 2)) : Math.max(1 / 3, 2 / (count + 2)), rem = R - g;
            put(grand, g);
            const sh = (k1, k2, v) => { const w = W(k1, k2), t = w.reduce((s, x) => s + x[1], 0); w.forEach(([k, x]) => put(k, v * x / t)); };
            if (n('fb')) sh('fb', 'fs', rem); else if (!n('fs')) sh('pb', 'ps', rem);
            else { const cap = n('pb') + n('ps') ? Math.min(rem, n('fs') > 1 ? 2 / 3 : 1 / 2) : rem; put('fs', cap); if (n('pb') + n('ps') && rem - cap > eps) sh('pb', 'ps', rem - cap); }
            F.forEach(([k, v]) => k.split('+').forEach((x, _, a) => put(x, v / a.length))); return o;
        }
    } else {
        const m = n('mb') + n('ms');
        if (m && !anyChild) F.push([['mb', 'ms'].filter(n).join('+') + '#', m > 1 ? 1 / 3 : 1 / 6]);
        if (n('fb')) {
            residue = W('fb', 'fs');
            if (m > 1 && !anyChild && sum() > 1 - eps) { F.pop(); F.push([['mb', 'ms', 'fb', 'fs'].filter(n).join('+') + '#', 1 / 3]); residue = []; }
        } else if (hasGirls && n('fs')) residue = [['fs', 1]];
        else if (hasGirls && (n('pb') || n('ps'))) residue = W('pb', 'ps');
        else {
            if (n('fs')) F.push(['fs', n('fs') > 1 ? 2 / 3 : 1 / 2]);
            if (n('pb')) residue = W('pb', 'ps');
            else { if (n('ps') && n('fs') < 2) F.push(['ps', n('fs') ? 1 / 6 : n('ps') > 1 ? 2 / 3 : 1 / 2]); residue = later(); }
        }
        if (!residue) residue = later();
    }
    const T = sum(), left = 1 - T;
    const spread = ([k, v], f) => { if (k.endsWith('#')) { const ks = k.slice(0, -1).split('+'), h = ks.reduce((s, x) => s + n(x), 0); ks.forEach(x => put(x, v * f * n(x) / h)); } else k.split('+').forEach((x, _, a) => put(x, v * f / a.length)); };
    if (left < -eps) F.forEach(f => spread(f, 1 / T));
    else if (left < eps) F.forEach(f => spread(f, 1));
    else if (residue && residue.length) { F.forEach(f => spread(f, 1)); const t = residue.reduce((s, x) => s + x[1], 0); residue.forEach(([k, w]) => put(k, left * w / t)); }
    else { const back = F.filter(f => f[0] !== 'husband' && f[0] !== 'wife'), t = back.reduce((s, f) => s + f[1], 0); F.forEach(f => spread(f, back.includes(f) ? (t + left) / t : 1)); }
    return o;
}
let seed = 20261231; const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const compare = c => {
    const r = S(c), o = second(c);
    let sum = r.remainder ? r.remainder.share : fr(0);
    for (const s of r.shares) {
        sum = add(sum, s.share);
        assert.ok(s.share.n >= 0n);
        assert.ok(Math.abs(Number(s.share.n) / Number(s.share.d) - (o[s.id] || 0)) < 1e-9, `${JSON.stringify(c)} ${s.id}: ${text(s.share)} vs ${o[s.id] || 0}`);
        assert.equal(s.blocked, s.share.n === 0n, `${JSON.stringify(c)} ${s.id} blocked/none`);
        assert.equal(r.final % s.each.d, 0n); assert.ok(s.rules.length && s.rules.every(k => RULES[k]), `${JSON.stringify(c)} ${s.id} has no rule`);
        if (s.blocked) assert.ok(s.why);
    }
    assert.ok(same(sum, fr(1)), JSON.stringify(c) + ' adds to ' + text(sum));
    for (const st of r.steps) for (const l of st.lines) { assert.ok(!/undefined|null|NaN/.test(l.text), l.text); for (const k of l.rules) assert.ok(RULES[k], k); }
    return r;
};
check('both solvers agree: every mix of 0, 1 and 2 of the near relatives', () => {
    let cases = 0;
    const near = [['husband', 'wife'], ['daughter'], ['sd'], ['ss'], ['father', 'gf'], ['mother', 'mm'], ['fb'], ['fs'], ['pb'], ['ps'], ['mb']];
    const two = new Set(['daughter', 'sd', 'fs', 'ps', 'mb']);
    const go = (i, c) => {
        if (i === near.length) { if (Object.keys(c).length) { compare(c); cases++; } return; }
        go(i + 1, c);
        for (const id of near[i]) { go(i + 1, { ...c, [id]: 1 }); if (two.has(id)) go(i + 1, { ...c, [id]: 2 }); }
    };
    go(0, {}); console.log(`    ${cases} cases`);
});
check('both solvers agree: random mixes of all relatives', () => {
    const seen = { awl: 0, radd: 0, jadd: 0, shared: 0, akdariyya: 0 };
    for (let i = 0; i < 40000; i++) {
        const c = {}, size = 1 + Math.floor(rand() * 8);
        for (let k = 0; k < size; k++) { const id = IDS[Math.floor(rand() * IDS.length)]; if ((id === 'husband' && c.wife) || (id === 'wife' && c.husband)) continue; c[id] = 1 + Math.floor(rand() * Math.min(HEIRS[id].max, 5)); }
        const r = compare(c); for (const k in seen) if (r[k]) seen[k]++;
    }
    assert.ok(seen.awl > 100 && seen.radd > 100 && seen.jadd > 100, JSON.stringify(seen));
});

// ---------- money ----------
const M = v => toMinor(String(v));
check('burial, debts and bequests come first', () => {
    let s = settle({ estate: M(1000000), funeral: M(20000), debts: M(80000), bequest: M(400000) });
    assert.equal(s.beforeBequests, M(900000)); assert.equal(s.net, M(600000)); assert.equal(s.lines[2].short, M(100000));
    s = settle({ estate: M(1000000), funeral: M(20000), debts: M(80000), bequest: M(400000), consent: true }); assert.equal(s.net, M(500000));
    s = settle({ estate: M(1000000), bequest: M(400000), consent: true }, false); assert.equal(s.lines[0].paid, 33333333n); // nobody can consent
    s = settle({ estate: M(900), bequest: M(100), bequestHeir: M(100) }); assert.equal(s.net, M(800)); assert.equal(s.lines[1].paid, 0n);
    s = settle({ estate: M(900), bequest: M(100), bequestHeir: M(100), consent: true }); assert.equal(s.net, M(700));
    s = settle({ estate: M(100), funeral: M(30), debts: M(200), bequest: M(50) }); assert.equal(s.net, 0n); assert.equal(s.lines[1].short, M(130)); assert.equal(s.lines[2].paid, 0n);
});
check('amounts add up to the last paisa', () => {
    for (const c of [{ son: 3 }, { husband: 1, mother: 1, gf: 1, fs: 1 }, { wife: 3, daughter: 7 }, { wife: 1 }]) {
        const r = S(c), a = amounts(r, M('100000.01'));
        assert.equal(r.shares.reduce((t, s) => t + a.each[s.id] * BigInt(s.count), 0n) + a.remainder + a.over, M('100000.01')); assert.ok(a.over >= 0n && a.over < 30n);
    }
    assert.equal(toMinor('12,34,567.5'), 123456750n); assert.equal(toMinor('abc'), null); assert.equal(toMinor('-5'), null); assert.equal(toMinor(''), 0n);
});
check('bad input is refused', () => {
    assert.ok(!solve({}).ok); assert.ok(!solve({ husband: 1, wife: 1 }).ok); assert.ok(!solve({ wife: 5 }).ok); assert.ok(!solve({ son: 1.5 }).ok); assert.ok(!solve({ son: -1 }).ok); assert.ok(!solve({ cousin: 1 }).ok);
    assert.deepEqual(readHeirs({ son: '2', daughter: 0, wife: '' }).heirs, { son: 2 });
});

// ---------- practice ----------
check('practice cases are solvable, and marking is exact', () => {
    for (const level of [1, 2, 3]) for (let i = 0; i < 150; i++) {
        const r = compare(randomCase(level, rand)), turn = r.awl ? 'awl' : r.radd ? 'radd' : 'fits';
        const g = grade(r, Object.fromEntries(r.shares.map(s => [s.id, `${s.share.n * 3n}/${s.share.d * 3n}`])), turn); assert.ok(g.all);
        assert.ok(!grade(r, {}, turn).all);
    }
    for (const b of BOOK_CASES) assert.ok(S(b.heirs) && PAGES[b.src[0]][`${b.src[1]}:${b.src[2]}`], b.name);
    const g = grade(S({ husband: 1, fs: 2 }), { husband: '1/2', fs: '2/7' }, 'fits');
    assert.ok(g.rows[0].beforeAwl && g.rows[1].perPerson && !g.turnRight);
    assert.equal(parseFraction('1/0'), null); assert.equal(text(parseFraction(' 2 / 6 ')), '1/3'); assert.equal(text(parseFraction('0')), '0');
    assert.equal(cmp(parseFraction('1'), fr(1)), 0);
});
console.log(`faraid: ${passed} checks passed`);
