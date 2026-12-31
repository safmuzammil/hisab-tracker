// Inheritance tab (fara'id / mirath, Shafi'i). A calculator and a practice mode.
// The shares come from lib/faraid.js: fixed rules and exact fractions, worked out on the phone, with no AI and no network.
// Only "Open the page" talks to the server (the Kitab book pages, /api/kitab), and the quote shows without it.
import { solve, settle, amounts, toMinor, grade, randomCase, text, label, HEIRS, IDS, BOOK_CASES } from './lib/faraid.js';
import { RULES, BOOKS } from './lib/faraid-rules.js';
import { findQuote } from './lib/kitab.js';

const CASE_KEY = 'hisab_mirath_case', PRACTICE_KEY = 'hisab_mirath_practice';
const GROUPS = [
    ['Children', ['son', 'daughter']], ['Parents', ['father', 'mother']], ['Full brothers and sisters', ['fb', 'fs'], 'Same father and mother'],
    ['Half brothers and sisters', ['pb', 'ps', 'mb', 'ms'], 'Paternal: same father only. Maternal: same mother only'],
];
const MORE = [
    ['Son’s children', ['ss', 'sd', 'sss', 'ssd']], ['Grandparents', ['gf', 'ggf', 'mm', 'fm', 'mmm', 'fmm', 'ffm'], 'Your mother’s father does not have a share'],
    ['Brothers’ sons', ['fbs', 'pbs', 'fbss', 'pbss'], 'Brothers’ daughters are distant relatives'],
    ['Uncles and their sons', ['fu', 'pu', 'fus', 'pus', 'fuss', 'puss', 'gfu', 'gpu', 'gfus', 'gpus'], 'On the father’s side only'],
];
const MONEY = [['estate', 'Everything they owned', ''], ['funeral', 'Burial costs', ''], ['debts', 'Debts', 'Include unpaid zakat, mahr and money owed for fidya or hajj'], ['bequest', 'Bequest (wasiyya)', 'To people or causes that are not heirs']];
const MONEY_MORE = [['attached', 'Claims on a particular item', 'For example a pledged item'], ['bequestHeir', 'Bequest to an heir', 'Only with the other heirs’ consent']];
const PAY_NAME = { attached: 'Claims on a particular item', funeral: 'Burial', debts: 'Debts', bequest: 'Bequest', bequestHeir: 'Bequest to an heir' };
const GLAZE = ['blue', 'saf', 'turq', 'brick', 'night'];
const TURNS = { fits: 'Neither', awl: '‘Awl (raised)', radd: 'Radd (returned)' };
const LEVELS = { 1: 'Easy', 2: 'Medium', 3: 'Hard', book: 'From the books' };

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = s => s[0].toUpperCase() + s.slice(1);
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v && typeof v === 'object' ? { ...d, ...v } : d; } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
const blank = () => ({ sex: 'm', heirs: {}, money: {}, consent: false, treasury: false });
const cs = load(CASE_KEY, blank());
const st = { el: null, view: 'calc', page: null, back: null, q: null, stats: load(PRACTICE_KEY, { level: '1', solved: 0, first: 0, streak: 0, best: 0, book: 0 }) };
const $ = s => st.el.querySelector(s);

export function rupees(minor) {
    const whole = minor / 100n, p = minor % 100n;
    return '₹' + whole.toLocaleString('en-IN') + (p ? '.' + String(p).padStart(2, '0') : '');
}
const spouseId = () => cs.sex === 'm' ? 'wife' : 'husband';

// ---------- page ----------
function render() {
    const root = document.getElementById('mirath-body');
    if (!root) return;
    st.el = root;
    if (root.dataset.built) return;
    root.dataset.built = '1';
    root.innerHTML = `
        <div class="filter-pills mr-views" role="group" aria-label="View">
            <button type="button" class="filter-pill active" data-view="calc" aria-pressed="true">Calculator</button>
            <button type="button" class="filter-pill" data-view="practice" aria-pressed="false">Practice</button>
        </div>
        <div id="mr-calc" class="mr-calc"><div id="mr-form"></div><div id="mr-out" aria-live="polite"></div></div>
        <div id="mr-practice" hidden></div>
        <div class="mr-sheet" id="mr-sheet" hidden><div class="mr-sheet-card" role="dialog" aria-modal="true" aria-label="Where this rule is from"><div id="mr-sheet-body"></div></div></div>`;
    root.addEventListener('click', onClick);
    root.addEventListener('input', onInput);
    root.addEventListener('submit', e => { e.preventDefault(); checkAnswers(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#mr-sheet').hidden) closeSheet(); });
    drawForm(); drawResult();
}

function tile(id, i) {
    const h = HEIRS[id], n = cs.heirs[id] || 0;
    const name = cap(n > 1 ? h.many : h.one);
    return `<div class="mr-tile${n ? ` on g-${GLAZE[i % GLAZE.length]}` : ''}" data-tile="${id}">
        <button type="button" class="mr-add" data-add="${id}" aria-pressed="${n > 0}" aria-label="${esc(name)}${n ? `, ${n}. ${h.max === 1 ? 'Remove' : 'Add one more'}` : '. Add'}"><b>${esc(name)}</b><span lang="ar" dir="rtl">${esc(h.ar)}</span></button>
        ${n && h.max > 1 ? `<div class="mr-step"><button type="button" data-less="${id}" aria-label="One fewer">−</button><output>${n}</output><button type="button" data-add="${id}" aria-label="One more"${n >= h.max ? ' disabled' : ''}>+</button></div>` : ''}
    </div>`;
}
function groups(gs, from) {
    let i = from;
    return gs.map(([title, ids, hint]) => `<div class="mr-group"><div class="mr-label">${esc(title)}${hint ? `<small>${esc(hint)}</small>` : ''}</div><div class="mr-wall">${ids.map(id => tile(id, i++)).join('')}</div></div>`).join('');
}
function field([key, name, hint]) {
    const v = cs.money[key] || '';
    return `<label class="mr-field"><span>${esc(name)}${hint ? `<small>${esc(hint)}</small>` : ''}</span><input type="text" inputmode="decimal" autocomplete="off" data-money="${key}" value="${esc(v)}" placeholder="₹0" aria-invalid="${toMinor(v) === null}"></label>`;
}
function drawForm() {
    const moreOpen = $('#mr-more')?.open || MORE.some(g => g[1].some(id => cs.heirs[id])), moneyOpen = $('#mr-money-more')?.open || cs.treasury || MONEY_MORE.some(m => cs.money[m[0]]);
    $('#mr-form').innerHTML = `
        <div class="mr-group"><div class="mr-label">Who died?</div>
            <div class="mr-seg" role="group" aria-label="Who died?"><button type="button" data-sex="m" aria-pressed="${cs.sex === 'm'}">A man</button><button type="button" data-sex="f" aria-pressed="${cs.sex === 'f'}">A woman</button></div></div>
        <p class="mr-hint">Tap each relative who was alive at the time of the death. Leave out anyone who is not Muslim, and anyone who caused the death: they do not inherit.${refs(['bar_religion', 'bar_killer'])}</p>
        ${groups([[cs.sex === 'm' ? 'Wife' : 'Husband', [spouseId()], 'Still married, or in the waiting period of a revocable divorce'], ...GROUPS], 0)}
        <details id="mr-more"${moreOpen ? ' open' : ''}><summary>More relatives</summary>${groups(MORE, 1)}</details>
        <div class="mr-group"><div class="mr-label">The money<small>Optional. Leave it empty to see only the shares</small></div>
            <div class="mr-money">${MONEY.map(field).join('')}</div>
            <label class="mr-check"><input type="checkbox" data-flag="consent"${cs.consent ? ' checked' : ''}><span>All the other heirs are adults of sound mind and, after the death, agreed to the bequest in full</span></label>
            <details id="mr-money-more"${moneyOpen ? ' open' : ''}><summary>Less common</summary><div class="mr-money">${MONEY_MORE.map(field).join('')}</div>
                <label class="mr-check"><input type="checkbox" data-flag="treasury"${cs.treasury ? ' checked' : ''}><span>Send any remainder to a properly run public treasury (bayt al-mal) instead of returning it to the heirs${refs(['treasury', 'radd'])}</span></label></details></div>
        <button type="button" class="mr-clear" data-clear="1">Clear everything</button>
        <button type="button" class="mr-jump" data-jump="1" hidden>See the shares</button>`;
}

function refs(rules) {
    const seen = new Set(), out = [];
    for (const k of rules) RULES[k].src.forEach(([b, v, p], i) => {
        const key = b + v + ':' + p; if (seen.has(key)) return; seen.add(key);
        out.push(`<button type="button" class="mr-ref" data-rule="${k}" data-src="${i}" aria-label="${esc(`Source: ${BOOKS[b].name}, volume ${v}, page ${p}`)}">${esc(BOOKS[b].name)} ${v}:${p}</button>`);
    });
    return out.length ? ` <span class="mr-refs">${out.join(' ')}</span>` : '';
}

// ---------- result ----------
function workings(r) {
    return `<div class="mr-steps">${r.steps.map(s => `<section class="mr-stepbox k-${s.kind}"><h4>${esc(s.title)}</h4>${s.lines.map(l => `<p>${esc(l.text)}${refs(l.rules)}</p>`).join('')}</section>`).join('')}</div>`;
}
function shareWall(r) {
    const live = r.alive, rem = r.remainder;
    const cell = (name, share, g, i) => `<div class="mr-slab g-${g}" style="flex-grow:${Math.max(1, Math.round(Number(share.n * 1000n / share.d)))}" title="${esc(name)}: ${text(share)}"><b>${text(share)}</b><span>${esc(name)}</span></div>`;
    return `<div class="mr-slabs" aria-hidden="true">${live.map((s, i) => cell(label(s.id, s.count), s.share, GLAZE[i % GLAZE.length], i)).join('')}${rem ? cell(rem.to === 'treasury' ? 'treasury' : 'distant relatives', rem.share, 'gold') : ''}</div>`;
}
function reason(s) {
    if (s.blocked) return cap(s.why);
    const bits = [];
    if (s.fixed) bits.push(`${text(s.fixed)} fixed share${s.sharesWith.length ? `, shared with ${s.sharesWith.map(x => HEIRS[x].many).join(' and ')}` : ''}`);
    if (s.rest) bits.push(s.fixed ? 'plus what is left' : 'takes from what is left');
    return cap(bits.join(', '));
}
function table(r, money) {
    const row = s => {
        const parts = s.share.n * (r.final / s.share.d);
        return `<li class="${s.blocked ? 'out' : ''}"><div class="mr-who"><b>${esc(cap(label(s.id, s.count)))}</b><small>${esc(reason(s))}</small></div>
            <div class="mr-what"><b>${s.blocked ? 'Nothing' : text(s.share)}</b>${s.blocked ? '' : `<small>${parts} of ${r.final}${s.count > 1 ? `, ${text(s.each)} each` : ''}</small>`}${money && !s.blocked ? `<strong>${rupees(money.each[s.id])}${s.count > 1 ? ' each' : ''}</strong>` : ''}</div></li>`;
    };
    const rem = r.remainder;
    return `<ul class="mr-table">${r.alive.map(row).join('')}${rem ? `<li><div class="mr-who"><b>${rem.to === 'treasury' ? 'Public treasury' : 'Distant relatives'}</b><small>What is left</small></div><div class="mr-what"><b>${text(rem.share)}</b>${money ? `<strong>${rupees(money.remainder)}</strong>` : ''}</div></li>` : ''}${r.shares.filter(s => s.blocked).map(row).join('')}</ul>`;
}
function readMoney() {
    const m = {}; let bad = false;
    for (const [k] of [...MONEY, ...MONEY_MORE]) { m[k] = toMinor(cs.money[k]); if (m[k] === null) bad = true; }
    return { m, bad };
}
function drawResult() {
    const out = $('#mr-out');
    const heirs = { ...cs.heirs }; delete heirs[cs.sex === 'm' ? 'husband' : 'wife'];
    save(CASE_KEY, cs); $('.mr-jump').hidden = !Object.keys(heirs).length;
    if (!Object.keys(heirs).length) { out.innerHTML = `<div class="mr-empty"><b>The shares appear here</b><p>Add the relatives and Hisab works out each share, step by step, with the page of the book it comes from.</p></div>${limits()}`; return; }
    const r = solve(heirs, { treasury: cs.treasury });
    if (!r.ok) { out.innerHTML = `<div class="mr-empty">${r.errors.map(e => `<p>${esc(e)}</p>`).join('')}</div>`; return; }
    const { m, bad } = readMoney();
    let money = null, lines = '';
    if (bad) lines = '<p class="mr-warn">One of the amounts is not a number. Use figures only, such as 250000 or 1,250.50.</p>';
    else if (m.estate > 0n) {
        const s = settle({ ...m, consent: cs.consent }, !r.remainder); money = amounts(r, s.net);
        const short = l => !l.short ? '' : l.key === 'bequest' ? `${rupees(l.short)} of it is over the limit and is not paid` : l.key === 'bequestHeir' ? (cs.consent && !r.remainder ? `${rupees(l.short)} of it can’t be covered` : 'Not paid without the other heirs’ consent') : `${rupees(l.short)} can’t be covered`;
        lines = `<div class="mr-ledger"><div><span>Estate</span><b>${rupees(m.estate)}</b></div>${s.lines.map(l => `<div><span>${PAY_NAME[l.key]}${refs(l.rules)}${l.short ? `<small>${short(l)}</small>` : ''}</span><b>− ${rupees(l.paid)}</b></div>`).join('')}<div class="net"><span>For the heirs</span><b>${rupees(s.net)}</b></div></div>
            ${s.lines.some(l => l.key === 'debts' && l.short) ? '<p class="mr-warn">The debts are more than the estate, so nothing is left for the heirs.</p>' : ''}
            ${money.over ? `<p class="mr-hint">Each amount is rounded down to a whole paisa, which leaves ${rupees(money.over)} over.</p>` : ''}`;
    } else if (['funeral', 'debts', 'bequest', 'attached', 'bequestHeir'].some(k => m[k] > 0n)) lines = '<p class="mr-warn">Enter what the estate is worth to see the amounts.</p>';
    out.innerHTML = `<div class="mr-result"><h3>${r.awl ? `Raised from ${r.base} to ${r.raisedTo} (‘awl)` : r.radd ? 'The remainder is returned (radd)' : r.remainder ? 'Part of the estate is left over' : 'The shares'}</h3>${shareWall(r)}${lines}${table(r, money)}</div>
        <h3 class="mr-h">How it is worked out</h3>${workings(r)}${limits()}`;
}
function limits() {
    return `<details class="mr-limits"><summary>When to ask a scholar instead</summary><ul>
        <li>${esc(RULES.unborn.en)}${refs(['unborn'])}</li><li>${esc(RULES.missing.en)}${refs(['missing'])}</li><li>${esc(RULES.together.en)}${refs(['together'])}</li>
        <li>${esc(RULES.second_death.en)}${refs(['second_death'])}</li><li>${esc(RULES.two_ties.en)}${refs(['two_ties'])}</li><li>${esc(RULES.intersex.en)}${refs(['intersex'])}</li><li>${esc(RULES.bequest_partial.en)}${refs(['bequest_partial'])}</li></ul>
        <p>Hisab does not work these out.</p></details>
        <p class="mr-fine">This follows the Shafi‘i school as set out in Kanz al-Raghibin and Fath al-Mu‘in. Before you divide a real estate, have a qualified scholar check the case. The law where you live may also apply.</p>`;
}

// ---------- practice ----------
function newCase() {
    const lv = st.stats.level;
    let heirs, book = null;
    if (lv === 'book') { book = BOOK_CASES[st.stats.book % BOOK_CASES.length]; st.stats.book = (st.stats.book + 1) % BOOK_CASES.length; heirs = book.heirs; }
    else heirs = randomCase(Number(lv));
    const r = solve(heirs), ids = Object.keys(r.heirs).sort((a, b) => IDS.indexOf(a) - IDS.indexOf(b));
    st.q = { r, ids, book, answers: {}, turn: '', tries: 0, marked: null, done: false };
    save(PRACTICE_KEY, st.stats);
}
function sentence(q) {
    const names = q.ids.map(id => { const n = q.r.heirs[id]; return n > 1 ? label(id, n) : HEIRS[id].max === 1 ? HEIRS[id].one : 'one ' + HEIRS[id].one; });
    const who = q.r.heirs.wife ? 'A man' : q.r.heirs.husband ? 'A woman' : 'Someone';
    return `${who} died and left: ${names.join(', ')}.`;
}
function drawPractice() {
    if (!st.q) newCase();
    const q = st.q, s = st.stats, mark = id => q.marked && q.marked.rows.find(x => x.id === id);
    const hint = m => !m || m.right ? '' : m.answer === null ? 'Write a fraction such as 1/6, or 0' : m.beforeAwl ? 'That is the share before the case is raised. What is it after ‘awl?' : m.perPerson ? 'That is one person’s share. Give the whole group’s' : 'Not this one';
    $('#mr-practice').innerHTML = `
        <div class="filter-pills" role="group" aria-label="Level">${Object.entries(LEVELS).map(([k, n]) => `<button type="button" class="filter-pill${s.level === k ? ' active' : ''}" data-level="${k}" aria-pressed="${s.level === k}">${n}</button>`).join('')}</div>
        <div class="mr-score"><span><b>${s.solved}</b> solved</span><span><b>${s.first}</b> first try</span><span><b>${s.streak}</b> in a row</span><span><b>${s.best}</b> best run</span></div>
        <form class="mr-q" autocomplete="off">
            ${q.book ? `<div class="mr-casename">${esc(q.book.name)}${q.book.note ? `<small>${esc(q.book.note)}</small>` : ''}</div>` : ''}
            <p class="mr-case">${esc(sentence(q))}</p>
            <p class="mr-hint">Give each group’s final share of the estate as a fraction. Write 0 if they get nothing. If something is left and nobody takes it, return it to the heirs.</p>
            <div class="mr-answers">${q.ids.map(id => {
        const m = mark(id), n = q.r.heirs[id];
        return `<label class="mr-ans${m ? m.right ? ' ok' : ' no' : ''}"><span>${esc(cap(label(id, n)))}${n > 1 ? '<small>all together</small>' : ''}${m ? `<em>${m.right ? 'Right' : esc(hint(m))}</em>` : ''}</span><input type="text" data-ans="${id}" value="${esc(q.answers[id] || '')}" placeholder="1/6" maxlength="19" autocapitalize="off"${q.done ? ' disabled' : ''}></label>`;
    }).join('')}</div>
            <div class="mr-label">Is the case raised, or is something returned?</div>
            <div class="mr-seg mr-turn${q.marked ? q.marked.turnRight ? ' ok' : ' no' : ''}" role="group" aria-label="Awl or radd">${Object.entries(TURNS).map(([k, n]) => `<button type="button" data-turn="${k}" aria-pressed="${q.turn === k}"${q.done ? ' disabled' : ''}>${n}</button>`).join('')}</div>
            <p class="mr-verdict" role="status">${q.done ? q.marked && q.marked.all ? 'All correct.' : 'Here is how it is worked out.' : q.marked ? `${q.marked.rows.filter(x => x.right).length} of ${q.marked.rows.length} shares right${q.marked.turnRight ? '' : q.turn ? '. Look again at ‘awl and radd' : '. Choose an answer for ‘awl and radd'}. Try again, or see the answer.` : ''}</p>
            <div class="mr-actions">${q.done ? '<button type="button" class="mr-main" data-next="1">Next case</button>' : '<button type="submit" class="mr-main">Check</button><button type="button" class="mr-second" data-show="1">Show the answer</button>'}</div>
        </form>
        ${q.done ? `<div class="mr-result">${shareWall(q.r)}${table(q.r, null)}${q.book ? `<p class="mr-hint">In the book: ${esc(BOOKS[q.book.src[0]].name)} ${q.book.src[1]}:${q.book.src[2]} <button type="button" class="mr-ref" data-open="${q.book.src.join('|')}">Open the page</button></p>` : ''}</div><h3 class="mr-h">How it is worked out</h3>${workings(q.r)}` : ''}`;
}
function checkAnswers() {
    const q = st.q; if (!q || q.done) return;
    q.tries++; q.marked = grade(q.r, q.answers, q.turn);
    if (q.marked.all) {
        q.done = true; const s = st.stats; s.solved++;
        if (q.tries === 1) { s.first++; s.streak++; s.best = Math.max(s.best, s.streak); } else s.streak = 0;
        save(PRACTICE_KEY, s);
    }
    drawPractice();
    if (q.done) $('[data-next]').focus({ preventScroll: true }); else $('.mr-ans.no input')?.focus();
}

// ---------- the source sheet: the book's words now, the whole page on request ----------
function openSheet(from) { st.back = from; $('#mr-sheet').hidden = false; document.body.classList.add('mr-noscroll'); }
function closeSheet() { $('#mr-sheet').hidden = true; st.page = null; document.body.classList.remove('mr-noscroll'); if (st.back && st.back.isConnected) st.back.focus(); }
const sheetHead = (b, v, p) => `<div class="mr-sheet-head"><b>${esc(BOOKS[b].name)}</b><span>volume ${v}, page ${p}</span><button type="button" data-close="1" aria-label="Close">×</button></div>`;
function showRule(key, i, from) {
    const rule = RULES[key], [b, v, p, q] = rule.src[i];
    $('#mr-sheet-body').innerHTML = `${sheetHead(b, v, p)}<p class="mr-rule">${esc(rule.en)}</p><blockquote lang="ar" dir="rtl">${esc(q)}</blockquote>
        ${rule.src.length > 1 ? `<p class="mr-hint">Also: ${rule.src.map((s, j) => j === i ? '' : `<button type="button" class="mr-ref" data-rule="${key}" data-src="${j}">${esc(BOOKS[s[0]].name)} ${s[1]}:${s[2]}</button>`).join(' ')}</p>` : ''}
        <div id="mr-page"><button type="button" class="mr-main" data-open="${b}|${v}|${p}" data-key="${key}" data-i="${i}">Open the page</button></div>`;
    if ($('#mr-sheet').hidden) openSheet(from);
    $('[data-close]').focus({ preventScroll: true });
}
async function api(url) {
    const go = async force => fetch(url, { headers: window.hisabAuthHeaders ? await window.hisabAuthHeaders(force) : {} });
    let r = await go(false); if (r.status === 401) r = await go(true);
    return r.json().catch(() => ({ ok: false, error: `HTTP ${r.status}` }));
}
async function openPage(b, v, p, quote, from) {
    const token = st.page = { b, v, p, quote };
    if ($('#mr-sheet').hidden) openSheet(from);
    const body = $('#mr-sheet-body'), show = html => { if (st.page === token) body.innerHTML = sheetHead(b, v, p) + html; };
    const words = quote ? `<blockquote lang="ar" dir="rtl">${esc(quote)}</blockquote>` : '';
    if (!window.hisabSignedIn || !window.hisabSignedIn()) return show(`${words}<p class="mr-hint">Sign in on the Today tab to open the whole page.</p>`);
    show(`${words}<p class="mr-hint">Opening the page…</p>`);
    let j = {};
    for (let t = 0; t < 20 && st.page === token; t++) { // the library sleeps when unused and takes up to a minute to open
        j = await api(`/api/kitab?book=${BOOKS[b].id}&vol=${v}&page=${p}`).catch(() => ({ error: 'Couldn’t reach the library. Check your connection.' }));
        if (j.status !== 'waking') break;
        show(`${words}<p class="mr-hint">Opening the library. After a quiet spell this takes up to a minute…</p>`);
        await new Promise(ok => setTimeout(ok, 5000));
    }
    if (!j.ok || !j.text) return show(`${words}<p class="mr-hint">${esc(j.notFound ? 'This page isn’t in the library.' : j.error || 'The library is taking too long. Try again in a minute.')}</p>`);
    const f = quote ? findQuote({ text: j.text, vol: v, page: p }, quote) : { ok: false };
    const br = s => esc(s).replace(/\n/g, '<br>');
    const nav = (to, name) => to ? `<button type="button" class="mr-second" data-open="${b}|${to[0]}|${to[1]}">${name} ${to[1]}</button>` : '<span></span>';
    show(`<div class="mr-pagetext" lang="ar" dir="rtl">${f.ok ? `${br(j.text.slice(0, f.start))}<mark>${br(j.text.slice(f.start, f.end))}</mark>${br(j.text.slice(f.end))}` : br(j.text)}</div><div class="mr-pagenav">${nav(j.prev, 'Page')}${nav(j.next, 'Page')}</div>`);
    if (st.page === token) body.querySelector('mark')?.scrollIntoView({ block: 'center' });
}

// ---------- events ----------
function setHeir(id, n) {
    if (n > 0) cs.heirs[id] = Math.min(n, HEIRS[id].max); else delete cs.heirs[id];
    const old = $(`[data-tile="${id}"]`), focus = document.activeElement?.dataset?.less ? 'less' : 'add', step = !!document.activeElement?.closest('.mr-step');
    const all = [...st.el.querySelectorAll('[data-tile]')], tmp = document.createElement('div');
    tmp.innerHTML = tile(id, all.indexOf(old)); old.replaceWith(tmp.firstElementChild);
    const next = $(`[data-tile="${id}"]`); (step && next.querySelector(`.mr-step [data-${focus}]:not([disabled])`) || next.querySelector('.mr-add')).focus({ preventScroll: true });
    drawResult();
}
function onClick(e) {
    if (e.target.id === 'mr-sheet') return closeSheet();
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.view) {
        st.view = d.view; $('#mr-calc').hidden = d.view !== 'calc'; $('#mr-practice').hidden = d.view === 'calc';
        st.el.querySelectorAll('[data-view]').forEach(x => { x.classList.toggle('active', x === b); x.setAttribute('aria-pressed', x === b); });
        if (d.view === 'practice') drawPractice();
    } else if (d.sex) { cs.sex = d.sex; delete cs.heirs[d.sex === 'm' ? 'husband' : 'wife']; drawForm(); $(`[data-sex="${d.sex}"]`).focus(); drawResult(); }
    else if (d.add) { const n = cs.heirs[d.add] || 0; setHeir(d.add, HEIRS[d.add].max === 1 ? (n ? 0 : 1) : n + 1); }
    else if (d.less) setHeir(d.less, (cs.heirs[d.less] || 0) - 1);
    else if (d.clear) { Object.assign(cs, blank()); $('#mr-more').open = false; $('#mr-money-more').open = false; drawForm(); drawResult(); st.el.scrollIntoView({ block: 'start' }); }
    else if (d.jump) $('#mr-out').scrollIntoView({ behavior: 'smooth', block: 'start' });
    else if (d.rule) { e.preventDefault(); showRule(d.rule, Number(d.src), b); }
    else if (d.open) { const [k, v, p] = d.open.split('|'); openPage(k, Number(v), Number(p), d.key ? RULES[d.key].src[Number(d.i)][3] : '', b); }
    else if (d.close) closeSheet();
    else if (d.level) { st.stats.level = d.level; newCase(); drawPractice(); $(`[data-level="${d.level}"]`).focus(); }
    else if (d.turn) { st.q.turn = d.turn; st.el.querySelectorAll('[data-turn]').forEach(x => x.setAttribute('aria-pressed', x === b)); }
    else if (d.show) { const q = st.q; q.marked = grade(q.r, q.answers, q.turn); q.done = true; st.stats.streak = 0; save(PRACTICE_KEY, st.stats); drawPractice(); }
    else if (d.next) { newCase(); drawPractice(); $('#mr-practice').scrollIntoView({ block: 'start' }); }
}
function onInput(e) {
    const d = e.target.dataset;
    if (d.money) { cs.money[d.money] = e.target.value; e.target.setAttribute('aria-invalid', toMinor(e.target.value) === null); drawResult(); }
    else if (d.flag) { cs[d.flag] = e.target.checked; drawResult(); }
    else if (d.ans && st.q) st.q.answers[d.ans] = e.target.value;
}

function watch() {
    const tab = document.getElementById('tab-mirath');
    if (!tab) return;
    const maybe = () => { if (tab.classList.contains('active')) render(); else if (st.page || (st.el && !$('#mr-sheet').hidden)) closeSheet(); };
    new MutationObserver(maybe).observe(tab, { attributes: true, attributeFilter: ['class'] });
    maybe();
}
window.HisabMirath = { render, solve, question: () => st.q };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
