// Kitab tab: ask the Shafi'i books in English, Arabic or Malayalam. Answers come only from the passages the
// book search finds, with book, volume and page; every Arabic quote was checked against the text on the server.
// Self-contained like radio.js: renders when #tab-kitab becomes active. Talks only to /api/kitab.
import { findQuote, normWithMap, normalizeArabic, detectLang } from './lib/kitab.js';
import { compareHtml } from './kitab-compare.js';

const HIST_KEY = 'hisab_kitab_history';
const BOOKS_KEY = 'hisab_kitab_books';
const BOOKS = [
    { id: 'kanz-raghibin', short: 'Kanz al-Raghibin', ar: 'كنز الراغبين', by: 'al-Mahalli, on Minhaj al-Talibin' },
    { id: 'fath-muin', short: "Fath al-Mu'in", ar: 'فتح المعين', by: 'Zayn al-Din al-Malibari' },
];
const EXAMPLES = [
    { q: 'What are the obligatory parts of wudu?', lang: 'en' },
    { q: 'ما أقل سن الحيض؟', lang: 'ar' },
    { q: 'സ്വർണ്ണത്തിന്റെ നിസാബ് എത്ര?', lang: 'ml' },
    { q: 'Can a traveller shorten Zuhr to two rakats, and from what distance?', lang: 'en' },
    { q: 'حكم الجماعة في الصلوات الخمس', lang: 'ar' },
];

const st = { el: null, busy: false, last: null, wake: 'unknown', book: localStorage.getItem(BOOKS_KEY) || '', pageView: null, wakeTimer: 0 };

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const langCls = s => { const l = detectLang(s); return l === 'ar' ? 'kb-ar' : l === 'ml' ? 'kb-ml' : ''; };
const dirOf = s => detectLang(s) === 'ar' ? 'rtl' : 'ltr';

function history() { try { const v = JSON.parse(localStorage.getItem(HIST_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
function remember(q) {
    const h = history().filter(x => x !== q); h.unshift(q);
    try { localStorage.setItem(HIST_KEY, JSON.stringify(h.slice(0, 12))); } catch (e) { }
}

async function api(path, opts = {}) {
    const go = async force => fetch(path, { ...opts, headers: { ...(opts.headers || {}), ...(await (window.hisabAuthHeaders ? window.hisabAuthHeaders(force) : {})) } });
    let r = await go(false);
    if (r.status === 401) r = await go(true);
    const j = await r.json().catch(() => ({ ok: false, error: `HTTP ${r.status}` }));
    if (r.status === 401) j.signin = true;
    return j;
}

// ---------- rendering ----------
function render() {
    const root = document.getElementById('kitab-body');
    if (!root) return;
    st.el = root;
    if (!root.dataset.built) {
        root.dataset.built = '1';
        root.innerHTML = `
        <div class="kb-hero">
            <div class="kb-hero-top"><span class="kb-wake" id="kb-wake"><i></i><span>Library</span></span><span class="kb-hero-ar" lang="ar">سَلِ الكُتُب</span></div>
            <h3 class="kb-hero-title">Ask the books</h3>
            <p class="kb-hero-sub">Questions in English, Arabic or Malayalam. The answer comes only from the text of the Shafi'i books below, with the page it is on.</p>
            <form class="kb-ask" id="kb-form" autocomplete="off">
                <textarea id="kb-q" rows="2" dir="auto" maxlength="600" placeholder="e.g. What breaks wudu? · ما نواقض الوضوء؟ · വുദു മുറിയുന്ന കാര്യങ്ങൾ?"></textarea>
                <div class="kb-ask-row">
                    <div class="kb-books" id="kb-books" role="radiogroup" aria-label="Which books"></div>
                    <button type="submit" class="kb-go" id="kb-go"><span>Ask</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg></button>
                </div>
            </form>
        </div>
        <div id="kb-out" aria-live="polite"></div>
        <div id="kb-masala"></div>
        <div id="kb-home"></div>
        <div class="kb-sheet" id="kb-sheet" hidden><div class="kb-sheet-card" role="dialog" aria-modal="true" aria-label="Book page"><div id="kb-sheet-body"></div></div></div>`;
        root.querySelector('#kb-form').addEventListener('submit', e => { e.preventDefault(); ask(root.querySelector('#kb-q').value); });
        root.querySelector('#kb-q').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(e.target.value); } });
        root.querySelector('#kb-q').addEventListener('input', e => { e.target.className = langCls(e.target.value); });
        root.addEventListener('click', onClick);
        root.querySelector('#kb-sheet').addEventListener('click', e => { if (e.target.id === 'kb-sheet') closePage(); });
        document.addEventListener('keydown', e => { if (e.key === 'Escape' && !root.querySelector('#kb-sheet').hidden) closePage(); });
    }
    drawBooks();
    if (!st.last) drawHome();
    if (!st.last && window.HisabMasala) window.HisabMasala.render();
    warm();
}

function drawBooks() {
    const opts = [{ id: '', short: 'All books' }, ...BOOKS, { id: 'compare', short: 'Side by side' }];
    st.el.querySelector('#kb-books').innerHTML = opts.map(b => `<button type="button" role="radio" aria-checked="${st.book === b.id}" class="kb-chip${st.book === b.id ? ' on' : ''}" data-book="${esc(b.id)}">${esc(b.short)}</button>`).join('');
}

function drawHome() {
    const h = history();
    st.el.querySelector('#kb-home').innerHTML = `
        <div class="kb-section-label">Try asking</div>
        <div class="kb-examples">${EXAMPLES.map(x => `<button type="button" class="kb-ex ${x.lang === 'ar' ? 'kb-ar' : x.lang === 'ml' ? 'kb-ml' : ''}" dir="${x.lang === 'ar' ? 'rtl' : 'ltr'}" data-ask="${esc(x.q)}">${esc(x.q)}</button>`).join('')}</div>
        ${h.length ? `<div class="kb-section-label">Your recent questions</div><div class="kb-recent">${h.map(q => `<button type="button" class="kb-recent-item ${langCls(q)}" dir="${dirOf(q)}" data-ask="${esc(q)}">${esc(q)}</button>`).join('')}</div>` : ''}
        <div class="kb-section-label">In the library</div>
        <div class="kb-shelf">${BOOKS.map(b => `<div class="kb-spine"><div class="kb-spine-ar" lang="ar" dir="rtl">${esc(b.ar)}</div><div class="kb-spine-en">${esc(b.short)}</div><div class="kb-spine-by">${esc(b.by)}</div></div>`).join('')}</div>
        <p class="kb-fine">Book texts from al-Maktaba al-Shamela via the OpenITI corpus (CC BY-NC-SA 4.0). Page numbers follow the printed editions.</p>`;
}

function setWake(state) {
    st.wake = state;
    const w = st.el && st.el.querySelector('#kb-wake');
    if (!w) return;
    w.dataset.state = state;
    w.querySelector('span').textContent = state === 'ready' ? 'Library open' : state === 'error' ? 'Library unavailable' : 'Opening the library…';
}

async function warm() {
    if (st.wake === 'ready' || !window.hisabSignedIn || !window.hisabSignedIn()) { if (st.wake !== 'ready') setWake('unknown'); return; }
    setWake('waking');
    clearTimeout(st.wakeTimer);
    const started = Date.now();
    const poll = async () => {
        const j = await api('/api/kitab?warm=1').catch(() => ({}));
        if (j.state === 'ready') return setWake('ready');
        if (j.state === 'error') return setWake('error');
        if (Date.now() - started < 120e3 && document.getElementById('tab-kitab')?.classList.contains('active')) st.wakeTimer = setTimeout(poll, 6000);
    };
    poll();
}

async function ask(q, opts = {}) {
    q = String(q || '').replace(/\s+/g, ' ').trim();
    if (q.length < 3 || st.busy) return;
    if (!window.hisabSignedIn || !window.hisabSignedIn()) { showMsg('Sign in on the Today tab to ask the books.'); return; }
    const box = st.el.querySelector('#kb-q');
    box.value = q; box.className = langCls(q);
    st.busy = true; st.el.querySelector('#kb-go').disabled = true;
    st.el.querySelector('#kb-home').innerHTML = '';
    st.el.querySelector('#kb-masala').innerHTML = ''; // the answer takes its place; the tile on Today brings it back
    const started = Date.now(), compare = opts.compare ?? st.book === 'compare';
    showLoading(q, false, compare);
    try {
        for (; ;) {
            const j = await api('/api/kitab', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(compare ? { q, compare: true, fresh: !!opts.fresh } : { q, books: st.book && st.book !== 'compare' ? [st.book] : [], fresh: !!opts.fresh }) });
            if (j.status === 'waking') {
                setWake('waking');
                if (Date.now() - started > 150e3) { showMsg('The library is taking too long to open. Try again in a minute.'); break; }
                showLoading(q, true, compare);
                await new Promise(ok => setTimeout(ok, 6000));
                continue;
            }
            if (!j.ok) { showMsg(j.error || 'Something went wrong.'); break; }
            setWake('ready');
            st.last = j; remember(q);
            drawResult(j);
            break;
        }
    } catch (e) { showMsg('Couldn’t reach Kitab. Check your connection.'); }
    st.busy = false; st.el.querySelector('#kb-go').disabled = false;
}

function showLoading(q, waking, compare) {
    st.el.querySelector('#kb-out').innerHTML = `<div class="kb-card kb-loading">
        <div class="kb-q-echo ${langCls(q)}" dir="${dirOf(q)}">${esc(q)}</div>
        <div class="kb-turning" aria-hidden="true"><i></i><i></i><i></i></div>
        <div class="kb-loading-text">${waking ? 'Opening the library. After a quiet spell this takes up to a minute…' : compare ? 'Reading each book on its own, then comparing them…' : 'Searching the books and reading the passages…'}</div></div>`;
}
function showMsg(m) { st.el.querySelector('#kb-out').innerHTML = `<div class="kb-card kb-msg">${esc(m)}</div>`; }

// Text with the matn (the base text being explained) and the checked quotes marked.
function markText(text, matn, quotes) {
    const n = text.length, cls = new Array(n).fill(0);
    for (const [a, b] of matn || []) for (let i = Math.max(0, a); i < Math.min(n, b); i++) cls[i] |= 1;
    for (const [a, b] of quotes || []) for (let i = Math.max(0, a); i < Math.min(n, b); i++) cls[i] |= 2;
    let out = '', i = 0;
    while (i < n) {
        let j = i; while (j < n && cls[j] === cls[i]) j++;
        const seg = esc(text.slice(i, j)).replace(/\n/g, '<br>');
        out += cls[i] === 0 ? seg : `<span class="${cls[i] & 2 ? 'kb-hl' : ''}${cls[i] & 1 ? ' kb-matn' : ''}">${seg}</span>`;
        i = j;
    }
    return out;
}

function cite(n, p) { return `<button type="button" class="kb-cite" data-jump="${n}" title="${esc(p ? p.ref : '')}">${esc(p ? p.ref : n)}</button>`; }

function drawResult(j) {
    const out = st.el.querySelector('#kb-out');
    const P = j.passages || [];
    const L = j.lang === 'ar' ? 'kb-ar' : j.lang === 'ml' ? 'kb-ml' : '';
    const dir = j.lang === 'ar' ? 'rtl' : 'ltr';
    let head = '';
    if (j.status === 'not_found') {
        head = `<div class="kb-card kb-none">
            <div class="kb-q-echo ${langCls(j.q)}" dir="${dirOf(j.q)}">${esc(j.q)}</div>
            <div class="kb-none-title">Not found in these books</div>
            <p>The search didn’t find a passage that clearly answers this. It won’t guess. Try other words, the Arabic term, or one book at a time.</p>
            ${(j.weak || []).length ? `<details class="kb-weak"><summary>Closest passages (they may not answer it)</summary>${j.weak.map((p, i) => passageCard(p, i + 1, [])).join('')}</details>` : ''}
        </div>`;
        out.innerHTML = head; return;
    }
    if (j.kind === 'compare') {
        out.innerHTML = compareHtml(j, { esc, cite, passageCard, refOf, langCls, dirOf, markDir: () => ({ L, dir }) });
        out.querySelector('.kb-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
    }
    const a = j.answer;
    const quotesBy = {};
    if (a) for (const q of a.quotes || []) (quotesBy[q.source] = quotesBy[q.source] || []).push([q.start, q.end]);
    if (j.mode === 'ai' && a) {
        head = `<article class="kb-card kb-answer">
            <div class="kb-q-echo ${langCls(j.q)}" dir="${dirOf(j.q)}">${esc(j.q)}</div>
            <div class="kb-answer-text ${L}" dir="${dir}">${esc(a.answer)}</div>
            ${a.points.length ? `<ol class="kb-points ${L}" dir="${dir}">${a.points.map(p => `<li><span>${esc(p.text)}</span> ${p.sources.map(n => cite(n, P[n - 1])).join(' ')}</li>`).join('')}</ol>` : ''}
            ${a.quotes.length ? `<div class="kb-quotes">${a.quotes.map(q => `<figure class="kb-quote"><blockquote lang="ar" dir="rtl">${esc(q.arabic)}</blockquote><figcaption>${cite(q.source, { ref: refOf(P[q.source - 1], q) })}<button type="button" class="kb-open" data-page="${q.source}|${q.vol}|${q.page}|${q.start}|${q.end}">Open page</button></figcaption></figure>`).join('')}</div>` : ''}
            ${a.views.length ? `<div class="kb-views"><div class="kb-sub-label">Views in the books</div>${a.views.map(v => `<div class="kb-view${v.preferred ? ' pref' : ''}"><div class="${L}" dir="${dir}">${esc(v.view)}${v.held_by ? ` <span class="kb-held">${esc(v.held_by)}</span>` : ''}</div><div>${v.preferred ? '<span class="kb-pref">The book’s preferred view</span>' : ''}${v.sources.map(n => cite(n, P[n - 1])).join(' ')}</div></div>`).join('')}</div>` : ''}
            <p class="kb-disclaimer ${L}" dir="${dir}">${esc(j.disclaimer)}</p>
            <div class="kb-made">Written by a free AI (Gemini) from the passages below. Every quote above was checked word for word against the book text.${j.cached ? ' Saved answer.' : ''} <button type="button" class="kb-link" data-fresh="1">Ask again</button> · <button type="button" class="kb-link" data-compare="1">See both books side by side</button></div>
        </article>`;
    } else {
        head = `<div class="kb-card kb-plain">
            <div class="kb-q-echo ${langCls(j.q)}" dir="${dirOf(j.q)}">${esc(j.q)}</div>
            <div class="kb-plain-title">${j.status === 'not_answered' ? 'The passages found don’t answer this directly' : 'Here is what the books say'}</div>
            <p>${j.status === 'not_answered' ? 'These are the closest passages. Read them, or ask in other words.' : esc(j.aiError || 'Read the passages below.')}</p>
            ${j.aiDetail ? `<details class="kb-why"><summary>Why</summary><code>${esc(j.aiDetail)}</code></details>` : ''}
            <p class="kb-disclaimer ${L}" dir="${dir}">${esc(j.disclaimer)}</p>
            ${j.mode === 'passages' ? '<div class="kb-made"><button type="button" class="kb-link" data-fresh="1">Try the summary again</button></div>' : ''}
        </div>`;
    }
    const used = new Set(a ? a.used || [] : P.map((_, i) => i + 1));
    out.innerHTML = head + `<div class="kb-section-label">${a ? 'Passages the answer uses' : 'Passages'} (${P.length ? [...used].length : 0})</div>`
        + P.map((p, i) => used.has(i + 1) ? passageCard(p, i + 1, quotesBy[i + 1] || []) : '').join('')
        + (a && P.length > used.size ? `<details class="kb-weak"><summary>Other passages the search found (${P.length - used.size})</summary>${P.map((p, i) => used.has(i + 1) ? '' : passageCard(p, i + 1, [])).join('')}</details>` : '');
    out.querySelector('.kb-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function refOf(p, q) { if (!p) return ''; return q && (q.vol !== p.vol || q.page !== p.page) ? p.ref.replace(/\d+:\d+$/, `${q.vol}:${q.page}`) : p.ref; }

function passageCard(p, n, quotes) {
    const trail = [p.kitab, p.bab, p.fasl].filter(Boolean).join(' › ');
    const range = p.page_end && (p.page_end !== p.page || p.vol_end !== p.vol) ? `–${p.vol_end === p.vol ? '' : p.vol_end + ':'}${p.page_end}` : '';
    return `<section class="kb-passage" id="kb-p-${n}" data-n="${n}">
        <header><span class="kb-pn">${n}</span><span class="kb-pref-ref">${esc(p.ref)}${esc(range)}</span><button type="button" class="kb-open" data-page="${n}|${p.vol}|${p.page}||">Open page</button></header>
        ${trail ? `<div class="kb-trail" lang="ar" dir="rtl">${esc(trail)}</div>` : ''}
        <div class="kb-ptext" lang="ar" dir="rtl">${markText(p.text, p.matn_ranges, quotes)}</div>
        <button type="button" class="kb-more" data-more="${n}">Show all</button>
    </section>`;
}

function onClick(e) {
    const t = e.target.closest('button');
    if (!t || !st.el.contains(t)) return;
    if (t.dataset.book !== undefined) { st.book = t.dataset.book; localStorage.setItem(BOOKS_KEY, st.book); drawBooks(); return; }
    if (t.dataset.ask) { ask(t.dataset.ask); return; }
    if (t.dataset.fresh) { ask(st.last?.q, { fresh: true, compare: st.last?.kind === 'compare' }); return; }
    if (t.dataset.compare) { ask(st.last?.q, { compare: true }); return; }
    if (t.dataset.jump) {
        const el = st.el.querySelector('#kb-p-' + t.dataset.jump);
        if (el) { el.closest('details')?.setAttribute('open', ''); el.classList.add('open', 'flash'); el.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => el.classList.remove('flash'), 1400); }
        return;
    }
    if (t.dataset.more) { const el = st.el.querySelector('#kb-p-' + t.dataset.more); el.classList.toggle('open'); t.textContent = el.classList.contains('open') ? 'Show less' : 'Show all'; return; }
    if (t.dataset.page) {
        const [n, vol, page, s, en] = t.dataset.page.split('|');
        const p = (st.last?.passages || [])[n - 1] || (st.last?.weak || [])[n - 1];
        const quote = p && s !== '' ? p.text.slice(+s, +en) : '';
        openPage(p ? p.book_id : '', +vol, +page, quote, p ? p.ref.replace(/\s\d+:\d+$/, '') : '');
        return;
    }
    if (t.dataset.go) { const [b, v, pg] = t.dataset.go.split('|'); openPage(b, +v, +pg, st.pageView?.quote || '', st.pageView?.name || ''); return; }
    if (t.dataset.close) closePage();
}

// ---------- page viewer: the whole printed page, with the quote marked ----------
async function openPage(book, vol, page, quote, name) {
    if (!book) return;
    st.pageView = { book, vol, page, quote, name };
    const sheet = st.el.querySelector('#kb-sheet'), body = st.el.querySelector('#kb-sheet-body');
    sheet.hidden = false; document.body.classList.add('kb-noscroll');
    body.innerHTML = `<div class="kb-page-head"><b>${esc(name)}</b> <span>vol ${vol}, page ${page}</span><button type="button" class="kb-x" data-close="1" aria-label="Close">×</button></div><div class="kb-turning" aria-hidden="true"><i></i><i></i><i></i></div>`;
    const view = st.pageView, started = Date.now();
    let j;
    for (; ;) { // after a quiet spell the library needs up to a minute to open
        j = await api(`/api/kitab?book=${encodeURIComponent(book)}&vol=${vol}&page=${page}`).catch(() => ({}));
        if (st.pageView !== view) return;
        if (j.status !== 'waking' || Date.now() - started > 150e3) break;
        if (!body.querySelector('.kb-opening')) body.insertAdjacentHTML('beforeend', '<p class="kb-loading-text kb-opening">Opening the library. After a quiet spell this takes up to a minute…</p>');
        await new Promise(ok => setTimeout(ok, 6000));
        if (st.pageView !== view) return;
    }
    if (!j.ok || !j.text) { body.querySelector('.kb-turning')?.remove(); body.querySelector('.kb-opening')?.remove(); body.innerHTML += `<p class="kb-msg">${j.signin ? 'Sign in on the Today tab to open the whole page.' : j.notFound ? 'This page isn’t in the index.' : esc(j.error || 'Couldn’t open the page.')}</p>`; return; }
    let hl = [];
    if (quote) { const f = findQuote({ text: j.text, vol, page }, quote); if (f.ok) hl = [[f.start, f.end]]; else hl = partialMark(j.text, quote); }
    body.innerHTML = `<div class="kb-page-head"><b>${esc(name || j.book)}</b> <span>vol ${vol}, page ${page}</span><button type="button" class="kb-x" data-close="1" aria-label="Close">×</button></div>
        <div class="kb-page-text" lang="ar" dir="rtl">${markText(j.text, j.matn_ranges, hl)}</div>
        <div class="kb-page-nav">${j.prev ? `<button type="button" data-go="${esc(book)}|${j.prev[0]}|${j.prev[1]}">‹ Page ${j.prev[1]}</button>` : '<span></span>'}<span class="kb-fine">Printed page ${page}</span>${j.next ? `<button type="button" data-go="${esc(book)}|${j.next[0]}|${j.next[1]}">Page ${j.next[1]} ›</button>` : '<span></span>'}</div>`;
    body.querySelector('.kb-hl')?.scrollIntoView({ block: 'center' });
}
// A quote that runs over the page break: mark the part of it that is on this page.
function partialMark(text, quote) {
    const words = normalizeArabic(quote).split(' ');
    const p = normWithMap(text);
    for (let k = words.length - 1; k >= 3; k--) {
        for (const part of [words.slice(0, k).join(' '), words.slice(words.length - k).join(' ')]) {
            const at = p.text.indexOf(part);
            if (at >= 0) return [[p.map[at], p.map[at + part.length - 1] + 1]];
        }
    }
    return [];
}
function closePage() { st.el.querySelector('#kb-sheet').hidden = true; st.pageView = null; document.body.classList.remove('kb-noscroll'); }

function watch() {
    const tab = document.getElementById('tab-kitab');
    if (!tab) return;
    let was = false;
    const maybe = () => { const on = tab.classList.contains('active'); if (on && !was) render(); was = on; };
    new MutationObserver(maybe).observe(tab, { attributes: true, attributeFilter: ['class'] });
    maybe();
}
window.HisabKitab = { render, ask, markText, openPage };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
