// Ibarah tab: read a passage from the fiqh books without harakat, then reveal the vowels, meaning and i'rab.
// Self-contained like kitab.js: renders when #tab-ibarah becomes active. The passages ship with the app (lib/ibarah.js),
// so this works offline and signed out. Only "Open the book page" uses the network. Progress stays on this device.
import { PASSAGES, LEVELS, BOOK_NAMES, bare, byId, refOf, irabOf, cleanState, gradePassage, toggleMissed, nextPassage, counts } from './lib/ibarah.js';

const KEY = 'hisab_ibarah';
const LEVEL_KEY = 'hisab_ibarah_level';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Arabic words inside an English note get their own direction and font.
const withArabic = s => esc(s).replace(/[\u0600-\u06FF][\u0600-\u06FF\s…]*[\u0600-\u06FF]|[\u0600-\u06FF]/g, m => `<bdi lang="ar">${m}</bdi>`);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

function load() { try { return cleanState(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) { return cleanState(null); } }
function save(s) { st.data = s; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { } }

const st = { el: null, data: null, level: Number(localStorage.getItem(LEVEL_KEY)) || 0, p: null, shown: false, vowels: false, peeked: new Set(), word: -1, graded: '' };

function render() {
    const root = document.getElementById('ibarah-body');
    if (!root) return;
    st.el = root; st.data = load();
    if (!root.dataset.built) {
        root.dataset.built = '1';
        root.innerHTML = '<div id="ib-bar"></div><div id="ib-card"></div><div id="ib-more"></div><div class="ib-sheet" id="ib-sheet" hidden><div class="ib-sheet-card" role="dialog" aria-modal="true" aria-label="Book page" id="ib-sheet-body"></div></div>';
        root.addEventListener('click', onClick);
        root.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset.w) { e.preventDefault(); e.target.click(); } });
        document.addEventListener('keydown', e => { if (e.key === 'Escape') closePage(); });
    }
    if (!st.p) open(nextPassage(st.data, today(), st.level));
    else draw();
}

function open(p) {
    Object.assign(st, { p, shown: false, vowels: false, peeked: new Set(), word: -1, graded: '' });
    draw();
}

function draw() { drawBar(); drawCard(); drawMore(); }

function drawBar() {
    const c = counts(st.data, today());
    st.el.querySelector('#ib-bar').innerHTML = `
        <div class="ib-counts"><span><b>${c.read}</b> of ${c.total} read</span><span><b>${c.due}</b> to reread today</span><span><b>${c.solid}</b> solid</span></div>
        <div class="ib-levels" role="radiogroup" aria-label="Level">${[[0, 'All'], ...Object.entries(LEVELS)].map(([k, n]) => `<button type="button" role="radio" aria-checked="${Number(k) === st.level}" class="ib-pill${Number(k) === st.level ? ' on' : ''}" data-level="${k}">${n}</button>`).join('')}</div>`;
}

// The words of a passage. Bracketed words in Kanz are Nawawi's own text (matn), so they are set in colour.
function wordsHtml(p) {
    let matn = false;
    return p.words.map((w, i) => {
        if (p.book === 'kanz-raghibin' && w.ar.includes('(')) matn = true;
        const cls = ['ib-w', matn ? 'matn' : '', st.peeked.has(i) ? 'peek' : '', st.word === i ? 'on' : '', st.data.missed[p.id + '#' + i] ? 'missed' : ''].filter(Boolean).join(' ');
        if (w.ar.includes(')')) matn = false;
        return `<span class="${cls}" role="button" tabindex="0" data-w="${i}">${esc(st.vowels || st.peeked.has(i) ? w.ar : bare(w.ar))}</span>`;
    }).join(' ');
}

function drawCard() {
    const box = st.el.querySelector('#ib-card'), p = st.p;
    if (!p) {
        const due = Object.values(st.data.seen).map(x => x.due).sort()[0];
        box.innerHTML = `<div class="ib-panel ib-done"><h3>Nothing to read right now</h3><p>You have read every passage${st.level ? ' at this level' : ''}.${due ? ` The next reread is on ${esc(due)}.` : ''} You can open any passage from the list below.</p></div>`;
        return;
    }
    box.innerHTML = `
        <article class="ib-paper">
            <header><span class="ib-tag">${LEVELS[p.level]}</span><span class="ib-ref">${esc(refOf(p))}</span><button type="button" class="ib-link" data-page="1">Open the book page</button></header>
            <div class="ib-text${st.vowels ? ' voweled' : ''}" lang="ar" dir="rtl">${wordsHtml(p)}</div>
            <p class="ib-hint">${st.shown ? 'Tap a word for its meaning and i\'rab.' : `${esc(p.topic)}. Read it aloud first. Stuck on a word? Tap it to see its harakat.${st.peeked.size ? ` <b>${st.peeked.size} shown.</b>` : ''}`}</p>
        </article>
        ${st.shown ? answerHtml(p) : '<button type="button" class="ib-main" data-reveal="1">Show harakat, meaning and grammar</button>'}`;
}

function answerHtml(p) {
    const g = [['good', 'Read it right'], ['some', 'A few mistakes'], ['hard', 'Couldn\'t read it']];
    const due = st.data.seen[p.id]?.due;
    return `
        <div id="ib-word">${wordHtml(p)}</div>
        <div class="ib-tools"><button type="button" class="ib-ghost" data-vowels="1">${st.vowels ? 'Hide harakat and try again' : 'Show harakat'}</button></div>
        <section class="ib-panel"><h3>${esc(p.title)}</h3><p class="ib-meaning">${esc(p.meaning)}</p></section>
        <section class="ib-panel"><h4>Grammar notes</h4><ul class="ib-notes">${p.notes.map(n => `<li>${withArabic(n)}</li>`).join('')}</ul></section>
        <section class="ib-panel ib-grade"><h4>${st.graded ? 'Saved' : 'How did you read it?'}</h4>
            <div class="ib-grades">${g.map(([k, n]) => `<button type="button" class="ib-g ${k}${st.graded === k ? ' on' : ''}" data-grade="${k}"${st.graded ? ' disabled' : ''}>${n}</button>`).join('')}</div>
            ${st.graded ? `<p class="ib-hint">This passage comes back on ${esc(due)}.</p><button type="button" class="ib-main" data-next="1">Next passage</button>` : ''}
        </section>
        <p class="ib-fine">The books' digital text has no harakat. The harakat, meaning and grammar here were written by Claude. The wording was matched to the cited page, and the harakat were checked by computer against a dictionary and the stated i'rab. No scholar has reviewed them, so if an ending looks wrong to you, ask your teacher.</p>`;
}

function wordHtml(p) {
    const w = p.words[st.word];
    if (!w) return '';
    const r = irabOf(w), k = p.id + '#' + st.word;
    return `<div class="ib-word"><div class="ib-word-top"><span class="ib-word-ar" lang="ar" dir="rtl">${esc(w.ar.replace(/[(){}«»:،.\-]/g, ''))}</span><span class="ib-word-en">${esc(w.en)}</span></div>
        <div class="ib-word-irab"><span lang="ar" dir="rtl">${esc(r.ar)}</span><span>${esc(r.en)}</span></div>
        ${w.note ? `<p>${withArabic(w.note)}</p>` : ''}
        <button type="button" class="ib-ghost${st.data.missed[k] ? ' on' : ''}" data-miss="${esc(k)}" aria-pressed="${!!st.data.missed[k]}">${st.data.missed[k] ? 'Marked as misread. Undo' : 'I misread this word'}</button></div>`;
}

function drawMore() {
    const miss = Object.keys(st.data.missed).map(k => { const [id, i] = k.split('#'), p = byId(id); return p && p.words[i] ? { id, i, p, w: p.words[i] } : null; }).filter(Boolean);
    const t = today();
    const row = p => { const s = st.data.seen[p.id]; return `<button type="button" class="ib-row" data-open="${p.id}"><span class="ib-dot ${s ? s.grade : ''}"></span><span class="ib-row-t"><b>${esc(p.title)}</b><small>${esc(refOf(p))}</small></span><small>${s ? (s.due <= t ? 'reread' : 'read') : 'new'}</small></button>`; };
    st.el.querySelector('#ib-more').innerHTML = `
        ${miss.length ? `<h4 class="ib-label">Words you misread</h4><div class="ib-missed">${miss.map(m => `<button type="button" class="ib-chip" data-openword="${m.id}#${m.i}"><span lang="ar" dir="rtl">${esc(m.w.ar.replace(/[(){}«»:،.\-]/g, ''))}</span><small>${esc(m.w.en)}</small></button>`).join('')}</div>` : ''}
        ${Object.entries(LEVELS).filter(([k]) => !st.level || Number(k) === st.level).map(([k, n]) => `<h4 class="ib-label">${n}</h4><div class="ib-list">${PASSAGES.filter(p => p.level === Number(k)).map(row).join('')}</div>`).join('')}
        <p class="ib-fine">Texts: ${Object.values(BOOK_NAMES).join(' and ')}, from al-Maktaba al-Shamela through the OpenITI corpus (CC BY-NC-SA 4.0). Page numbers follow the printed editions.</p>`;
}

function onClick(e) {
    if (e.target.id === 'ib-sheet') return closePage();
    const t = e.target.closest('[data-w],button');
    if (!t || !st.el.contains(t)) return;
    const d = t.dataset;
    if (d.w !== undefined) {
        const i = Number(d.w);
        if (!st.shown) { if (st.peeked.has(i)) st.peeked.delete(i); else st.peeked.add(i); }
        else st.word = st.word === i ? -1 : i;
        drawCard();
        st.el.querySelector(`[data-w="${i}"]`)?.focus({ preventScroll: true });
        return;
    }
    if (d.level !== undefined) { st.level = Number(d.level); localStorage.setItem(LEVEL_KEY, String(st.level)); open(nextPassage(st.data, today(), st.level)); return; }
    if (d.reveal) {
        // Words looked at early count as not known yet.
        let s = st.data; for (const i of st.peeked) { const k = st.p.id + '#' + i; if (!s.missed[k]) s = toggleMissed(s, k); }
        if (s !== st.data) save(s);
        Object.assign(st, { shown: true, vowels: true, peeked: new Set() }); draw(); return;
    }
    if (d.vowels) { st.vowels = !st.vowels; st.word = -1; drawCard(); st.el.querySelector('.ib-paper').scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
    if (d.miss) { save(toggleMissed(st.data, d.miss)); draw(); return; }
    if (d.grade) { save(gradePassage(st.data, st.p.id, d.grade, today())); st.graded = d.grade; draw(); return; }
    if (d.next) { open(nextPassage(st.data, today(), st.level, st.p.id)); toTop(); return; }
    if (d.open) { open(byId(d.open)); toTop(); return; }
    if (d.openword) { const [id, i] = d.openword.split('#'); open(byId(id)); Object.assign(st, { shown: true, vowels: true, word: Number(i) }); drawCard(); toTop(); return; }
    if (d.page) return void openPage(st.p);
    if (d.close) closePage();
}
function toTop() { st.el.querySelector('#ib-card').scrollIntoView({ block: 'start', behavior: 'smooth' }); }

// ---------- the printed page, from the Kitab library ----------
async function openPage(p) {
    const sheet = st.el.querySelector('#ib-sheet'), body = st.el.querySelector('#ib-sheet-body');
    const head = `<div class="ib-sheet-head"><b>${esc(BOOK_NAMES[p.book])}</b><span>vol ${p.vol}, page ${p.page}</span><button type="button" class="ib-ghost" data-close="1">Close</button></div>`;
    const say = m => { body.innerHTML = head + `<p>${esc(m)}</p>`; };
    sheet.hidden = false; st.page = p.id;
    if (!window.hisabSignedIn || !window.hisabSignedIn()) return say('Sign in on the Today tab to open book pages.');
    say('Opening the page. After a quiet spell this can take up to a minute.');
    try {
        const { findQuote } = await import('./lib/kitab.js');
        for (let n = 0; n < 12; n++) {
            const r = await fetch(`/api/kitab?book=${encodeURIComponent(p.book)}&vol=${p.vol}&page=${p.page}`, { headers: await window.hisabAuthHeaders() });
            const j = await r.json().catch(() => ({}));
            if (st.page !== p.id) return;
            if (j.ok && j.text) {
                // An editor's reference in the middle of a passage breaks the match: then mark as many words from the start as match.
                const ws = p.words.map(w => bare(w.ar)), at = n => findQuote({ text: j.text, vol: p.vol, page: p.page }, ws.slice(0, n).join(' '));
                let k = ws.length, f = at(k); while (!f.ok && k > 4) f = at(--k);
                const a = f.ok ? f.start : 0, b = f.ok ? f.end : 0;
                body.innerHTML = head + `<div class="ib-page" lang="ar" dir="rtl">${esc(j.text.slice(0, a))}<mark>${esc(j.text.slice(a, b))}</mark>${esc(j.text.slice(b))}</div>`;
                body.querySelector('mark')?.scrollIntoView({ block: 'center' });
                return;
            }
            if (j.status !== 'waking') return say(j.error || 'Couldn’t open the page.');
            await new Promise(ok => setTimeout(ok, 6000));
        }
        say('The library is taking too long to open. Try again in a minute.');
    } catch (e) { if (st.page === p.id) say('Couldn’t reach the library. Check your connection.'); }
}
function closePage() { st.page = null; const s = st.el && st.el.querySelector('#ib-sheet'); if (s) s.hidden = true; }

function watch() {
    const tab = document.getElementById('tab-ibarah');
    if (!tab) return;
    let was = false;
    const maybe = () => { const on = tab.classList.contains('active'); if (on && !was) render(); was = on; };
    new MutationObserver(maybe).observe(tab, { attributes: true, attributeFilter: ['class'] });
    maybe();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
