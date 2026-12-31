// Shafi'i inheritance (fara'id): who inherits, how much, and why. Fixed rules and exact fractions; no AI, no network.
// Follows al-Mahalli's Kanz al-Raghibin on the Minhaj (3:135-157) and Fath al-Mu'in (1:433-441). Where a rule comes
// from is in faraid-rules.js; `rules` below are keys into it.
//
//   solve({ husband: 1, mother: 1, fs: 2 })        → shares, blocked relatives, steps, 'awl / radd
//   settle({ estate, funeral, debts, bequest })    → what is left for the heirs, in minor units (BigInt)

// ---------- exact fractions ----------
const gcd = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };
const lcm = (a, b) => a / gcd(a, b) * b;
export function fr(n, d = 1n) {
    n = BigInt(n); d = BigInt(d);
    if (d === 0n) throw new Error('zero denominator');
    if (d < 0n) { n = -n; d = -d; }
    const g = gcd(n, d) || 1n;
    return { n: n / g, d: d / g };
}
export const add = (a, b) => fr(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a, b) => fr(a.n * b.d - b.n * a.d, a.d * b.d);
export const mul = (a, b) => fr(a.n * b.n, a.d * b.d);
export const div = (a, b) => fr(a.n * b.d, a.d * b.n);
export const cmp = (a, b) => { const x = a.n * b.d - b.n * a.d; return x < 0n ? -1 : x > 0n ? 1 : 0; };
export const same = (a, b) => cmp(a, b) === 0;
const min = (a, b) => cmp(a, b) <= 0 ? a : b;
const ZERO = fr(0), ONE = fr(1), HALF = fr(1, 2), THIRD = fr(1, 3), QUARTER = fr(1, 4), SIXTH = fr(1, 6), EIGHTH = fr(1, 8), TWO_THIRDS = fr(2, 3);
export const text = f => f.d === 1n ? String(f.n) : `${f.n}/${f.d}`;
const sum = list => list.reduce(add, ZERO);

// ---------- the heirs ----------
// id: [one, many, most there can be, Arabic, group, sex]
const H = {
    husband: ['husband', 'husband', 1, 'زوج', 'spouse', 'm'],
    wife: ['wife', 'wives', 4, 'زوجة', 'spouse', 'f'],
    son: ['son', 'sons', 20, 'ابن', 'child', 'm'],
    daughter: ['daughter', 'daughters', 20, 'بنت', 'child', 'f'],
    father: ['father', 'father', 1, 'أب', 'parent', 'm'],
    mother: ['mother', 'mother', 1, 'أم', 'parent', 'f'],
    ss: ['son’s son', 'son’s sons', 20, 'ابن ابن', 'grandchild', 'm'],
    sd: ['son’s daughter', 'son’s daughters', 20, 'بنت ابن', 'grandchild', 'f'],
    sss: ['son’s son’s son', 'son’s son’s sons', 20, 'ابن ابن ابن', 'grandchild', 'm'],
    ssd: ['son’s son’s daughter', 'son’s son’s daughters', 20, 'بنت ابن ابن', 'grandchild', 'f'],
    gf: ['father’s father', 'father’s father', 1, 'أبو الأب', 'grandparent', 'm'],
    ggf: ['father’s father’s father', 'father’s father’s father', 1, 'أبو أبي الأب', 'grandparent', 'm'],
    mm: ['mother’s mother', 'mother’s mother', 1, 'أم الأم', 'grandparent', 'f'],
    fm: ['father’s mother', 'father’s mother', 1, 'أم الأب', 'grandparent', 'f'],
    mmm: ['mother’s mother’s mother', 'mother’s mother’s mother', 1, 'أم أم الأم', 'grandparent', 'f'],
    fmm: ['father’s mother’s mother', 'father’s mother’s mother', 1, 'أم أم الأب', 'grandparent', 'f'],
    ffm: ['father’s father’s mother', 'father’s father’s mother', 1, 'أم أبي الأب', 'grandparent', 'f'],
    fb: ['full brother', 'full brothers', 20, 'أخ لأبوين', 'sibling', 'm'],
    fs: ['full sister', 'full sisters', 20, 'أخت لأبوين', 'sibling', 'f'],
    pb: ['paternal brother', 'paternal brothers', 20, 'أخ لأب', 'sibling', 'm'],
    ps: ['paternal sister', 'paternal sisters', 20, 'أخت لأب', 'sibling', 'f'],
    mb: ['maternal brother', 'maternal brothers', 20, 'أخ لأم', 'sibling', 'm'],
    ms: ['maternal sister', 'maternal sisters', 20, 'أخت لأم', 'sibling', 'f'],
    fbs: ['full brother’s son', 'full brother’s sons', 20, 'ابن أخ لأبوين', 'nephew', 'm'],
    pbs: ['paternal brother’s son', 'paternal brother’s sons', 20, 'ابن أخ لأب', 'nephew', 'm'],
    fbss: ['full brother’s son’s son', 'full brother’s son’s sons', 20, 'ابن ابن أخ لأبوين', 'nephew', 'm'],
    pbss: ['paternal brother’s son’s son', 'paternal brother’s son’s sons', 20, 'ابن ابن أخ لأب', 'nephew', 'm'],
    fu: ['father’s full brother', 'father’s full brothers', 20, 'عم لأبوين', 'uncle', 'm'],
    pu: ['father’s paternal brother', 'father’s paternal brothers', 20, 'عم لأب', 'uncle', 'm'],
    fus: ['son of father’s full brother', 'sons of father’s full brother', 20, 'ابن عم لأبوين', 'uncle', 'm'],
    pus: ['son of father’s paternal brother', 'sons of father’s paternal brother', 20, 'ابن عم لأب', 'uncle', 'm'],
    fuss: ['grandson of father’s full brother', 'grandsons of father’s full brother', 20, 'ابن ابن عم لأبوين', 'uncle', 'm'],
    puss: ['grandson of father’s paternal brother', 'grandsons of father’s paternal brother', 20, 'ابن ابن عم لأب', 'uncle', 'm'],
    gfu: ['grandfather’s full brother', 'grandfather’s full brothers', 20, 'عم الأب لأبوين', 'uncle', 'm'],
    gpu: ['grandfather’s paternal brother', 'grandfather’s paternal brothers', 20, 'عم الأب لأب', 'uncle', 'm'],
    gfus: ['son of grandfather’s full brother', 'sons of grandfather’s full brother', 20, 'ابن عم الأب لأبوين', 'uncle', 'm'],
    gpus: ['son of grandfather’s paternal brother', 'sons of grandfather’s paternal brother', 20, 'ابن عم الأب لأب', 'uncle', 'm'],
};
export const HEIRS = Object.fromEntries(Object.entries(H).map(([id, [one, many, max, ar, group, sex]]) => [id, { id, one, many, max, ar, group, sex }]));
export const IDS = Object.keys(HEIRS);
// Male line after the brothers, nearest first: each blocks everyone after it.
const AGNATES = ['fbs', 'pbs', 'fbss', 'pbss', 'fu', 'pu', 'fus', 'pus', 'fuss', 'puss', 'gfu', 'gpu', 'gfus', 'gpus'];
const LEVELS = [['son', 'daughter'], ['ss', 'sd'], ['sss', 'ssd']];
const ORDINAL = { '1/2': 'a half', '1/3': 'a third', '2/3': 'two thirds', '1/4': 'a quarter', '1/6': 'a sixth', '1/8': 'an eighth' };
const words = f => ORDINAL[text(f)] || text(f);

export function label(id, n = 1) { return n > 1 ? `${n} ${HEIRS[id].many}` : HEIRS[id].one; }
const cap = s => s[0].toUpperCase() + s.slice(1);
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const the = id => 'the ' + HEIRS[id].one;

// Clean input: whole numbers within range. Returns { heirs, errors }.
export function readHeirs(input) {
    const heirs = {}, errors = [];
    for (const [k, v] of Object.entries(input || {})) {
        if (!v) continue;
        if (!HEIRS[k]) { errors.push(`Unknown relative: ${k}`); continue; }
        const n = Number(v);
        if (!Number.isInteger(n) || n < 0) { errors.push(`${cap(HEIRS[k].many)}: use a whole number.`); continue; }
        if (n > HEIRS[k].max) { errors.push(`${cap(HEIRS[k].many)}: at most ${HEIRS[k].max}.`); continue; }
        heirs[k] = n;
    }
    if (heirs.husband && heirs.wife) errors.push('Enter either a husband or wives, not both.');
    return { heirs, errors };
}

// opts.treasury: true = the school's original position, a properly run bayt al-mal takes the remainder (no radd).
export function solve(input, opts = {}) {
    const { heirs: c, errors } = readHeirs(input);
    if (errors.length) return { ok: false, errors };
    if (!Object.keys(c).length) return { ok: false, errors: ['Add at least one heir.'] };
    const has = id => (c[id] || 0) > 0, n = id => c[id] || 0;
    const blocked = {};  // id → { by: [ids], rule, why }
    const fixed = [];    // { ids, share, rules }
    const rest = {};     // id → fraction of the estate taken as residue
    const notes = {};    // id → rules
    const steps = [];
    const block = (id, by, rule, why) => { if (has(id) && !blocked[id]) blocked[id] = { by, rule, why }; };
    const live = id => has(id) && !blocked[id];
    const note = (id, ...rules) => { notes[id] = [...new Set([...(notes[id] || []), ...rules])]; };
    const give = (ids, share, ...rules) => { ids = [].concat(ids); fixed.push({ ids, share, rules }); ids.forEach(i => note(i, ...rules)); };
    // Split `share` between ids; males count two and females one unless `equal`.
    const takeRest = (ids, share, rules, equal = false) => {
        const w = id => BigInt(n(id)) * (equal || HEIRS[id].sex === 'f' ? 1n : 2n);
        const total = ids.reduce((s, id) => s + w(id), 0n);
        for (const id of ids) { rest[id] = add(rest[id] || ZERO, mul(share, fr(w(id), total))); note(id, ...rules); }
    };

    const males = ['son', 'ss', 'sss'].filter(has), females = ['daughter', 'sd', 'ssd'].filter(has);
    const child = males.length + females.length > 0;
    const siblings = ['fb', 'fs', 'pb', 'ps', 'mb', 'ms'].reduce((s, id) => s + n(id), 0);
    const spouse = has('husband') ? 'husband' : has('wife') ? 'wife' : null;

    // ---------- 1. Who is blocked (hajb) ----------
    const topMale = LEVELS.findIndex(([m]) => has(m));
    if (topMale >= 0) for (const lv of LEVELS.slice(topMale + 1)) for (const id of lv) block(id, [LEVELS[topMale][0]], 'grandchild_blocked');
    if (has('father')) block('gf', ['father'], 'grandfather_blocked');
    if (has('father')) block('ggf', ['father'], 'grandfather_blocked'); else if (has('gf')) block('ggf', ['gf'], 'grandfather_blocked');
    const G = has('father') ? null : has('gf') ? 'gf' : has('ggf') ? 'ggf' : null; // the grandfather who inherits
    const GMS = ['mm', 'fm', 'mmm', 'fmm', 'ffm'];
    if (has('mother')) for (const id of GMS) block(id, ['mother'], 'gm_mother');
    if (has('father')) for (const id of ['fm', 'fmm', 'ffm']) block(id, ['father'], 'gm_father');
    if (has('gf')) block('ffm', ['gf'], 'gm_grandfather');
    if (has('mm')) { block('mmm', ['mm'], 'gm_near'); for (const id of ['fmm', 'ffm']) block(id, ['mm'], 'gm_near_m'); }
    if (has('fm')) for (const id of ['fmm', 'ffm']) block(id, ['fm'], 'gm_near');
    const upMale = [has('father') && 'father', ...males].filter(Boolean);
    if (upMale.length) for (const id of ['fb', 'fs']) block(id, upMale, 'sib_full_blocked');
    if (upMale.length) for (const id of ['pb', 'ps']) block(id, upMale, 'sib_pat_blocked');
    const matBy = [has('father') && 'father', G, ...males, ...females].filter(Boolean);
    if (matBy.length) for (const id of ['mb', 'ms']) block(id, matBy, 'mat_blocked');

    // ---------- 2. Fixed shares (furud) ----------
    if (spouse === 'husband') give('husband', child ? QUARTER : HALF, child ? 'husband_quarter' : 'husband_half');
    if (spouse === 'wife') give('wife', child ? EIGHTH : QUARTER, child ? 'wife_eighth' : 'wife_quarter');
    if (has('mother')) {
        if (child || siblings >= 2) give('mother', SIXTH, 'mother_sixth');
        else if (spouse && has('father')) give('mother', mul(THIRD, sub(ONE, fixed[0].share)), 'mother_rest');
        else { give('mother', THIRD, 'mother_third'); if (spouse && G) note('mother', 'grandfather_mother'); }
    }
    const gms = GMS.filter(live);
    if (gms.length) { give(gms, SIXTH, 'gm_sixth'); if (gms.includes('mmm') && gms.some(g => g === 'fm')) gms.forEach(g => note(g, 'gm_near_f')); }

    // Children and son's children. `quota` is the daughters' two thirds, level by level.
    let resid = [];      // ids that take the residue as one group
    let residRules = [];
    {
        let used = 0;    // how many levels of females have had a fixed share (0, 1 = half taken, 2 = all taken)
        const waiting = [];
        for (let i = 0; i < 3; i++) {
            const [m, f] = LEVELS[i];
            if (topMale >= 0 && i > topMale) break;
            if (i === topMale) {
                resid = [m, ...(has(f) ? [f] : []), ...waiting];
                residRules = i === 0 ? [has(f) ? 'son_daughter' : 'son'] : used ? ['grandchild_rest'] : ['grandchild_like'];
                if (waiting.length) residRules.push('grandchild_lower');
                break;
            }
            if (!has(f)) continue;
            if (used === 0) {
                give(f, n(f) > 1 ? TWO_THIRDS : HALF, n(f) > 1 ? 'daughters_two_thirds' : 'daughter_half', ...(i ? ['grandchild_like'] : []));
                used = n(f) > 1 ? 2 : 1;
            } else if (used === 1) { give(f, SIXTH, 'grandchild_sixth'); used = 2; }
            else waiting.push(f);
        }
        if (topMale < 0) for (const f of waiting) block(f, females.slice(0, females.indexOf(f)), 'grandchild_two');
    }

    const sibs = ['fb', 'fs', 'pb', 'ps'].filter(live);
    const matCount = (live('mb') ? n('mb') : 0) + (live('ms') ? n('ms') : 0);
    const mats = ['mb', 'ms'].filter(live);
    let jadd = null, shared = false, akdariyya = false;

    // Father, or grandfather when there are no brothers and sisters to share with
    const elder = has('father') ? 'father' : G;
    const withSiblings = G && sibs.length > 0;
    if (elder && !withSiblings) {
        const like = elder === 'father' ? [] : ['grandfather_like'];
        if (males.length) give(elder, SIXTH, 'father_sixth', ...like);
        else if (females.length) { give(elder, SIXTH, 'father_both', ...like); resid = [elder]; residRules = ['father_both', ...like]; }
        else { resid = [elder]; residRules = ['father_rest', ...like]; }
    }
    if (!elder && !males.length) {
        // Brothers and sisters
        if (mats.length) {
            const share = matCount > 1 ? THIRD : SIXTH;
            give(mats, share, matCount > 1 ? 'mat_third' : 'mat_sixth');
        }
        const withD = females.length > 0;
        if (live('fb')) { resid = ['fb', ...(live('fs') ? ['fs'] : [])]; residRules = ['sib_full']; }
        else if (live('fs')) {
            if (withD) { resid = ['fs']; residRules = ['sis_with_daughters']; }
            else give('fs', n('fs') > 1 ? TWO_THIRDS : HALF, n('fs') > 1 ? 'sisters_two_thirds' : 'sister_half');
        }
        if (live('fb')) { block('pb', ['fb'], 'sib_pat_blocked'); block('ps', ['fb'], 'sib_pat_blocked'); }
        else if (live('fs') && withD) { block('pb', ['fs'], 'sis_with_daughters_block'); block('ps', ['fs'], 'sis_with_daughters_block'); }
        else if (live('pb')) { resid = ['pb', ...(live('ps') ? ['ps'] : [])]; residRules = [live('fs') ? 'sib_pat_rest' : 'sib_pat']; }
        else if (live('ps')) {
            if (withD) { resid = ['ps']; residRules = ['sis_with_daughters']; }
            else if (n('fs') === 1) give('ps', SIXTH, 'sis_pat_sixth');
            else if (n('fs') > 1) block('ps', ['fs'], 'sis_pat_two');
            else give('ps', n('ps') > 1 ? TWO_THIRDS : HALF, n('ps') > 1 ? 'sisters_two_thirds' : 'sister_half');
        }
        // The Shared Case: nothing is left for the full brothers, so they join the maternal siblings' third.
        if (live('fb') && matCount > 1 && cmp(sum(fixed.map(f => f.share)), ONE) >= 0) shared = true;
    }

    // Further male line: only when nobody nearer takes the residue
    const nearer = [...(resid.length ? [resid[0]] : []), ...(withSiblings ? [G] : [])];
    let first = nearer[0] || males[0] || (elder ? elder : null);
    for (const id of AGNATES) {
        if (!has(id)) continue;
        if (first) block(id, [first], AGNATES.indexOf(id) < 4 ? (AGNATES.includes(first) ? 'agnates' : 'nephew_blocked') : AGNATES.includes(first) && AGNATES.indexOf(first) > 3 ? 'agnates' : 'uncle_blocked');
        else { first = id; resid = [id]; residRules = ['agnates']; }
    }

    // ---------- 3. The grandfather with brothers and sisters ----------
    if (withSiblings) {
        const before = sum(fixed.map(f => f.share)), left = sub(ONE, before);
        const hasFixed = fixed.length > 0;
        const units = sibs.reduce((s, id) => s + BigInt(n(id)) * (HEIRS[id].sex === 'm' ? 2n : 1n), 0n);
        const single = sibs.length === 1 && siblings === 1 && HEIRS[sibs[0]].sex === 'f' ? sibs[0] : null;
        if (single && has('husband') && has('mother') && !child) {
            akdariyya = true;
            give(G, SIXTH, 'akdariyya'); give(single, HALF, 'akdariyya');
        } else if (cmp(left, SIXTH) <= 0) {
            give(G, SIXTH, 'gf_sib_sixth');
            for (const id of sibs) block(id, [], 'gf_sib_sixth', 'only the grandfather’s sixth was left');
            jadd = { how: 'dropped', left };
        } else {
            const share = mul(left, fr(2n, units + 2n));
            const options = hasFixed ? [['a third of what is left', mul(left, THIRD), 'rest'], ['a sixth of the estate', SIXTH, 'sixth'], ['an equal share as a brother', share, 'brother']]
                : [['a third of the estate', THIRD, 'third'], ['an equal share as a brother', share, 'brother']];
            const best = options.reduce((a, b) => cmp(b[1], a[1]) > 0 ? b : a);
            jadd = { how: best[2], left, options: options.map(([name, f]) => ({ name, share: f })), best: best[0], share: best[1] };
            rest[G] = best[1]; note(G, hasFixed ? 'gf_sib_fixed' : 'gf_sib_open');
            const over = sub(left, best[1]);
            const full = ['fb', 'fs'].filter(live), pat = ['pb', 'ps'].filter(live);
            if (full.length && pat.length) {
                jadd.counted = true;
                if (live('fb')) { takeRest(full, over, ['sib_full', 'gf_sib_count']); for (const id of pat) block(id, ['fb'], 'gf_sib_count'); }
                else {
                    const upTo = min(over, n('fs') > 1 ? TWO_THIRDS : HALF), beyond = sub(over, upTo);
                    rest.fs = upTo; note('fs', 'gf_sib_count', 'gf_sib_sister');
                    if (beyond.n > 0n) takeRest(pat, beyond, ['gf_sib_sister']);
                    else for (const id of pat) block(id, ['fs'], 'gf_sib_sister', 'the full sister’s portion used up what was left');
                }
            } else takeRest(sibs, over, [hasFixed ? 'gf_sib_fixed' : 'gf_sib_open']);
        }
    }

    // ---------- 4. Add up: 'awl, residue, radd ----------
    if (shared) {
        const m = fixed.find(f => f.ids.some(i => i === 'mb' || i === 'ms'));
        m.ids = [...m.ids, 'fb', ...(live('fs') ? ['fs'] : [])]; m.rules = ['mushtaraka'];
        m.ids.forEach(i => { notes[i] = ['mushtaraka']; });
        resid = [];
    }
    const total = sum(fixed.map(f => f.share));
    const awl = cmp(total, ONE) > 0;
    let base = fixed.reduce((d, f) => lcm(d, f.share.d), 1n);
    const raisedTo = awl ? total.n * (base / total.d) : null;
    const got = {};
    const scale = awl ? div(ONE, total) : ONE;
    for (const f of fixed) {
        const heads = f.ids.reduce((s, id) => s + BigInt(n(id)), 0n);
        for (const id of f.ids) got[id] = add(got[id] || ZERO, mul(mul(f.share, scale), fr(n(id), heads))); // fixed shares split equally by head
    }
    if (akdariyya) {
        const s = sibs[0], pool = add(got[G], got[s]);
        got[G] = mul(pool, TWO_THIRDS); got[s] = mul(pool, THIRD);
    }
    let left = awl ? ZERO : sub(ONE, total);
    if (resid.length) {
        if (left.n > 0n) {
            if (!fixed.length) base = resid.reduce((s, id) => s + BigInt(n(id)) * (resid.length > 1 && HEIRS[id].sex === 'm' ? 2n : 1n), 0n);
            takeRest(resid, left, residRules);
        } else for (const id of resid) if (!got[id]) block(id, [], 'used_up', 'the fixed shares used up the estate');
        left = ZERO;
    } else if (jadd && jadd.how !== 'dropped') {
        if (!fixed.length) base = jadd.how === 'third' ? 3n : jadd.share.d;
        left = ZERO;
    }
    for (const id in rest) got[id] = add(got[id] || ZERO, rest[id]);

    let radd = null, remainder = null;
    if (left.n > 0n) {
        const back = fixed.filter(f => !f.ids.includes('husband') && !f.ids.includes('wife'));
        if (opts.treasury) remainder = { share: left, to: 'treasury', rules: ['treasury'] };
        else if (back.length) {
            const pool = sum(back.map(f => f.share));
            radd = { left, ids: back.flatMap(f => f.ids) };
            for (const id of radd.ids) { got[id] = mul(got[id], div(add(pool, left), pool)); note(id, 'radd'); }
        } else remainder = { share: left, to: 'distant', rules: spouse ? ['distant', 'distant_spouse'] : ['distant'] };
    }

    // ---------- 5. Shares per person ----------
    const shares = IDS.filter(has).map(id => {
        const b = blocked[id], share = got[id] || ZERO;
        return {
            id, count: n(id), share, each: div(share, fr(n(id))), blocked: !!b, by: b ? b.by : [], rules: b ? [b.rule] : notes[id] || [],
            why: b ? b.why || `blocked by ${list(b.by.map(the))}` : '',
            fixed: (fixed.find(f => f.ids.includes(id)) || {}).share || null, sharesWith: (fixed.find(f => f.ids.includes(id)) || { ids: [] }).ids.filter(x => x !== id), rest: !!rest[id],
        };
    });
    const start = awl ? raisedTo : base;
    // Radd is worked in its shortest form (al-ikhtisar), as al-Mahalli does; otherwise the final number is a multiple of the base.
    const final = [...shares.map(s => s.each), ...(remainder ? [remainder.share] : [])].reduce((d, f) => lcm(d, f.d), radd ? 1n : start);

    // ---------- 6. The working, in words ----------
    const alive = shares.filter(s => !s.blocked);
    const real = shares.filter(s => s.blocked && s.by.length);
    if (real.length) steps.push({ kind: 'hajb', title: 'Who is blocked (hajb)', lines: real.map(s => ({ text: `${cap(label(s.id, s.count))}: ${s.why}.`, rules: s.rules })) });
    else steps.push({ kind: 'hajb', title: 'Who is blocked (hajb)', lines: [{ text: 'Nobody here blocks anyone else completely.', rules: [] }] });
    if (fixed.length) steps.push({
        kind: 'furud', title: 'Fixed shares (furud)',
        lines: fixed.map(f => ({ text: `${cap(list(f.ids.map(id => label(id, n(id)))))}: ${f.rules.includes('mother_rest') ? `a third of what the ${spouse} leaves, which is ${text(f.share)} of the estate` : words(f.share)}${f.ids.reduce((s, id) => s + n(id), 0) > 1 ? ', shared equally' : ''}.`, rules: f.rules })),
    });
    if (shared) steps.push({ kind: 'special', title: 'The Shared Case (al-Mushtaraka)', lines: [{ text: 'The fixed shares leave nothing for the full brother, so the full and maternal brothers and sisters share the third equally.', rules: ['mushtaraka'] }] });
    if (jadd) {
        if (jadd.how === 'dropped') steps.push({ kind: 'jadd', title: 'Grandfather with brothers and sisters', lines: [{ text: `${left0(jadd.left)} He has his sixth, and the brothers and sisters get nothing.`, rules: ['gf_sib_sixth'] }] });
        else {
            const lines = [{ text: `He takes the best of: ${list(jadd.options.map(o => `${o.name} (${text(o.share)})`))}. Best for him: ${jadd.best}.`, rules: [fixed.length ? 'gf_sib_fixed' : 'gf_sib_open'] }];
            if (jadd.counted) lines.push({ text: 'The paternal brothers and sisters are counted against him first. What he leaves then goes to the full ones before them.', rules: live('fb') ? ['gf_sib_count'] : ['gf_sib_count', 'gf_sib_sister'] });
            steps.push({ kind: 'jadd', title: 'Grandfather with brothers and sisters', lines });
        }
    }
    if (awl) steps.push({ kind: 'awl', title: `The case is raised (‘awl) from ${base} to ${raisedTo}`, lines: [{ text: `The fixed shares add up to ${raisedTo} parts out of ${base}, more than the estate. So it is divided into ${raisedTo} parts instead, and everyone’s share shrinks in proportion.`, rules: ['awl'] }] });
    if (akdariyya) steps.push({ kind: 'special', title: 'The Akdariyya', lines: [{ text: 'The grandfather and the sister now put their shares together and split them two to one.', rules: ['akdariyya'] }] });
    const takers = resid.filter(id => rest[id]);
    if (takers.length) steps.push({ kind: 'rest', title: fixed.length ? 'What is left (‘asaba)' : 'Takes everything (‘asaba)', lines: [{ text: `${fixed.length ? `${cap(words(sub(ONE, total)))} is left. It goes` : 'There is no fixed share. The estate goes'} to ${list(takers.map(id => label(id, n(id)).replace(/^(?!\d)/, 'the ')))}${takers.length > 1 ? ', each man getting twice a woman’s share' : takers.some(id => n(id) > 1) ? ', shared equally' : ''}.`, rules: residRules }] });
    const none = shares.filter(s => s.blocked && !s.by.length && s.rules[0] === 'used_up');
    if (none.length) steps.push({ kind: 'rest', title: 'Nothing is left', lines: none.map(s => ({ text: `${cap(label(s.id, s.count))}: only takes what is left, and ${s.why}.`, rules: s.rules })) });
    if (radd) steps.push({ kind: 'radd', title: 'The remainder is returned (radd)', lines: [{ text: `${cap(words(radd.left))} is left and nobody takes the rest. It is returned to ${list(radd.ids.map(id => label(id, n(id)).replace(/^(?!\d)/, 'the ')))}${radd.ids.length > 1 ? ' in proportion to their shares' : ''}${spouse ? `. The ${n(spouse) > 1 ? 'wives do' : spouse + ' does'} not receive any of it` : ''}.`, rules: ['radd'] }] });
    if (remainder) steps.push({ kind: 'left', title: remainder.to === 'treasury' ? 'The remainder goes to the public treasury' : 'The remainder goes to the distant relatives', lines: [{ text: remainder.to === 'treasury' ? `${cap(words(left))} is left and nobody takes the rest, so it goes to the bayt al-mal.` : `${cap(words(left))} is left. A ${spouse} does not receive a return, so it goes to the distant relatives (dhawu al-arham) if there are any. One of them alone takes all of it. How several share it is not set out in these two books, so ask a scholar.`, rules: remainder.rules }] });
    steps.push({ kind: 'base', title: 'The numbers', lines: [{ text: radd ? `Base ${base}. After the return, the case works out from ${final}.` : `Base ${base}${awl ? `, raised to ${raisedTo}` : ''}.${final !== start ? ` To give each person whole parts, it is multiplied to ${final}.` : ' Everyone gets whole parts.'}`, rules: ['base'] }] });

    return { ok: true, heirs: c, shares, alive, steps, base, raisedTo, final, awl, radd: !!radd, remainder, shared, akdariyya, jadd, total };
}
const left0 = f => f.n <= 0n ? 'Nothing is left after the fixed shares.' : `Only ${words(f)} is left after the fixed shares.`;

// ---------- money ----------
// Amounts are BigInt minor units (paise, cents). `complete`: the heirs entered take the whole estate, so they can consent.
export function settle({ estate = 0n, attached = 0n, funeral = 0n, debts = 0n, bequest = 0n, bequestHeir = 0n, consent = false }, complete = true) {
    const out = { estate, lines: [], notes: [] };
    let left = estate;
    const pay = (key, want, rules) => {
        const paid = want < left ? want : left; left -= paid;
        if (want > 0n) out.lines.push({ key, want, paid, short: want - paid, rules });
        return paid;
    };
    pay('attached', attached, ['attached']); pay('funeral', funeral, ['order']); pay('debts', debts, ['order']);
    out.beforeBequests = left;
    const third = left / 3n; out.third = third;
    const ok = consent && complete;
    const wantH = ok ? bequestHeir : 0n;
    const limit = ok ? left : third;
    const asked = bequest + wantH;
    let toOther = bequest, toHeir = wantH;
    if (asked > limit) { toOther = asked ? limit * bequest / asked : 0n; toHeir = wantH ? limit - toOther : 0n; }
    if (bequest > 0n) out.lines.push({ key: 'bequest', want: bequest, paid: toOther, short: bequest - toOther, rules: ok ? ['bequest_third', 'bequest_partial'] : complete ? ['bequest_third'] : ['bequest_third', 'bequest_noheir'] });
    if (bequestHeir > 0n) out.lines.push({ key: 'bequestHeir', want: bequestHeir, paid: toHeir, short: bequestHeir - toHeir, rules: ['bequest_heir'] });
    left -= toOther + toHeir;
    out.net = left;
    return out;
}
// Each person's amount, rounded down to a whole minor unit; `over` is the few units the rounding leaves.
export function amounts(result, net) {
    const each = {}; let used = 0n;
    for (const s of result.shares) { each[s.id] = net * s.each.n / s.each.d; used += each[s.id] * BigInt(s.count); }
    const rem = result.remainder ? net * result.remainder.share.n / result.remainder.share.d : 0n;
    return { each, remainder: rem, over: net - used - rem };
}
export function toMinor(v) {
    const s = String(v == null ? '' : v).replace(/[,\s₹]/g, '');
    if (!s) return 0n;
    const m = /^(\d{1,15})(?:\.(\d{0,2}))?$/.exec(s);
    return m ? BigInt(m[1]) * 100n + BigInt((m[2] || '').padEnd(2, '0')) : null;
}

// ---------- practice ----------
export function parseFraction(v) {
    const s = String(v == null ? '' : v).trim().replace(/\s+/g, '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
    let m = /^(\d{1,9})$/.exec(s); if (m) return fr(m[1]);
    m = /^(\d{1,9})[/⁄÷](\d{1,9})$/.exec(s); return m && BigInt(m[2]) ? fr(m[1], m[2]) : null;
}
// answers: { id: 'fraction' } for each heir group. Returns what was right, group by group.
export function grade(result, answers, turn) {
    const rows = result.shares.map(s => {
        const a = parseFraction(answers[s.id]);
        return { id: s.id, answer: a, right: !!a && same(a, s.share), share: s.share, perPerson: !!a && s.count > 1 && !same(a, s.share) && same(a, s.each), beforeAwl: !!a && result.awl && !!s.fixed && !same(a, s.share) && same(a, s.fixed) };
    });
    const want = result.awl ? 'awl' : result.radd ? 'radd' : 'fits';
    return { rows, turn: want, turnRight: turn === want, all: rows.every(r => r.right) && turn === want };
}
// Cases the books themselves work through, or name.
export const BOOK_CASES = [
    { name: 'Al-Mimbariyya', note: '‘Ali answered this one from the pulpit in Kufa', heirs: { wife: 1, father: 1, mother: 1, daughter: 2 }, src: ['F', 1, 441], level: 2 },
    { name: 'The Akdariyya', note: 'The one case where a sister has a fixed share beside the grandfather', heirs: { husband: 1, mother: 1, gf: 1, fs: 1 }, src: ['K', 3, 149], level: 3 },
    { name: 'The Shared Case', note: 'Al-Mushtaraka', heirs: { husband: 1, mother: 1, mb: 2, fb: 1 }, src: ['K', 3, 145], level: 3 },
    { name: 'Husband and both parents', note: 'One of the two ‘Umar cases', heirs: { husband: 1, father: 1, mother: 1 }, src: ['F', 1, 436], level: 1 },
    { name: 'Wife and both parents', note: 'One of the two ‘Umar cases', heirs: { wife: 1, father: 1, mother: 1 }, src: ['F', 1, 436], level: 1 },
    { name: 'Husband, mother and daughter', note: '', heirs: { husband: 1, mother: 1, daughter: 1 }, src: ['K', 3, 138], level: 2 },
    { name: 'A case raised to ten', note: '', heirs: { husband: 1, mother: 1, fs: 2, mb: 2 }, src: ['K', 3, 154], level: 2 },
    { name: 'Counting the paternal side', note: 'Al-Mu‘adda', heirs: { gf: 1, fs: 1, pb: 1, ps: 2 }, src: ['K', 3, 148], level: 3 },
    { name: 'The question put to Ibn Mas‘ud', note: '', heirs: { daughter: 1, sd: 1, fs: 1 }, src: ['K', 3, 146], level: 2 },
    { name: 'Two sides of grandmothers', note: '', heirs: { mm: 1, fm: 1, ps: 3, pu: 1 }, src: ['K', 3, 156], level: 2 },
];
const POOL = {
    1: { ids: ['husband', 'wife', 'son', 'daughter', 'father', 'mother', 'fb', 'mb', 'ms', 'mm'], size: [2, 4] },
    2: { ids: ['husband', 'wife', 'son', 'daughter', 'daughter', 'father', 'mother', 'ss', 'sd', 'mm', 'fm', 'fb', 'fs', 'fs', 'pb', 'ps', 'mb', 'ms', 'fu'], size: [3, 5] },
    3: { ids: ['husband', 'wife', 'daughter', 'mother', 'gf', 'gf', 'gf', 'sd', 'ss', 'ssd', 'sss', 'fm', 'mmm', 'fb', 'fs', 'pb', 'ps', 'mb', 'ms', 'fbs', 'pu'], size: [4, 6] },
};
export function randomCase(level, rand = Math.random) {
    const p = POOL[level] || POOL[1];
    for (let t = 0; t < 400; t++) {
        const heirs = {}, size = p.size[0] + Math.floor(rand() * (p.size[1] - p.size[0] + 1));
        while (Object.keys(heirs).length < size) {
            const id = p.ids[Math.floor(rand() * p.ids.length)];
            if ((id === 'husband' && heirs.wife) || (id === 'wife' && heirs.husband)) continue;
            heirs[id] = HEIRS[id].max === 1 ? 1 : 1 + Math.floor(rand() * (id === 'wife' ? 2 : 3));
        }
        const r = solve(heirs);
        if (!r.ok || r.remainder || r.final > (level === 1 ? 72n : 432n) || r.alive.length < 2) continue;
        const odd = r.awl || r.radd || r.shares.some(s => s.blocked);
        if (level === 1 && (r.awl || r.radd || r.shares.filter(s => s.blocked).length > 1)) continue;
        if (level === 2 && !odd) continue;
        if (level === 3 && !(r.jadd || r.akdariyya || r.shared || heirs.ssd || heirs.sss)) continue;
        return heirs;
    }
    return BOOK_CASES.find(b => b.level === level).heirs;
}
