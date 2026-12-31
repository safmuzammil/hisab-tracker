// Daily masala card in the Kitab tab, and its tile on Today. The rulings are in lib/masala.js, so this works
// signed out and offline. What was read and answered is kept in readerData.masala (synced) through window.hisabMasalaStore.
import { masalaFor, questionFor, pastMasail, optionOrder, score } from './lib/masala.js';
import { BOOK_SHORT } from './lib/kitab.js';

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const keyOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => keyOf(new Date());
const store = () => window.hisabMasalaStore ? window.hisabMasalaStore.get() : {};
const save = (k, v) => { if (window.hisabMasalaStore) window.hisabMasalaStore.set(k, v); };
function whenText(date) {
    const d = new Date(date + 'T12:00:00'), y = new Date(); y.setDate(y.getDate() - 1);
    return date === keyOf(y) ? 'yesterday' : d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
}
const refText = m => `${BOOK_SHORT[m.book]} ${m.ref || m.at}`;

function rulingHTML(m) {
    return `<p class="ms-say">${esc(m.say)}</p>
        <figure class="kb-quote"><blockquote lang="ar" dir="rtl">${esc(m.ar)}</blockquote>
            <p class="ms-en">${esc(m.en)}</p>
            <figcaption><span class="ms-ref">${esc(refText(m))}</span><button type="button" class="kb-open" data-ms-page="${esc(m.id)}">Open page</button></figcaption></figure>`;
}
function questionHTML(x) {
    const a = x.answer;
    return `<section class="kb-card ms-quiz" aria-labelledby="ms-q">
        <div class="ms-kicker">Question from ${esc(whenText(x.date))}</div>
        <h3 id="ms-q">${esc(x.m.q)}</h3>
        <div class="ms-opts">${optionOrder(x.m).map(i => {
        const cls = !a ? '' : i === 0 ? ' right' : i === a.c ? ' wrong' : ' off';
        const mark = !a ? '' : i === 0 ? '<b>Right answer</b>' : i === a.c ? '<b>Your answer</b>' : '';
        return `<button type="button" class="ms-opt${cls}" ${a ? 'disabled' : ''} data-ms-pick="${i}"><span>${esc(x.m.o[i])}</span>${mark}</button>`;
    }).join('')}</div>
        <div role="status">${a ? `<p class="ms-verdict ${a.c === 0 ? 'right' : 'wrong'}">${a.c === 0 ? 'Correct.' : 'Not quite.'} ${esc(x.m.title)}:</p>${rulingHTML(x.m)}` : ''}</div>
    </section>`;
}

let shown = '';
function render() {
    const box = document.getElementById('kb-masala');
    if (!box) return;
    const t = today(), m = masalaFor(t);
    if (store()['s:' + t] !== m.id) save('s:' + t, m.id);
    const s = store(), q = questionFor(s, t), past = pastMasail(s, t), sc = score(s);
    shown = t;
    const open = !!box.querySelector('.ms-past[open]');
    box.innerHTML = `${q ? questionHTML(q) : ''}
        <article class="kb-card ms-today" aria-labelledby="ms-t">
            <div class="ms-kicker">Today’s masala, Shafi’i madhhab <span>${esc(m.topic)}</span></div>
            <h3 id="ms-t">${esc(m.title)}</h3>
            ${rulingHTML(m)}
            <p class="ms-fine">A question on this comes tomorrow. Chosen and translated by AI and checked against the page. For your own case, ask a scholar.</p>
        </article>
        ${past.length ? `<details class="ms-past"${open ? ' open' : ''}><summary>Earlier masalas (${past.length})${sc.total ? `<span>${sc.right} of ${sc.total} right</span>` : ''}</summary>
            ${past.slice(0, 60).map(p => `<details class="ms-old"><summary><span>${esc(p.m.title)}</span><small>${esc(whenText(p.date))}${p.answer ? (p.answer.c === 0 ? ' · right' : ' · missed') : ''}</small></summary>${rulingHTML(p.m)}</details>`).join('')}</details>` : ''}`;
    if (!box.dataset.wired) { box.dataset.wired = '1'; box.addEventListener('click', onClick); }
    tile();
}
function onClick(e) {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.msPick !== undefined) {
        const t = today(), q = questionFor(store(), t);
        if (!q || q.answer) return render();
        save('a:' + q.date, { id: q.m.id, c: Number(b.dataset.msPick), on: t });
        render();
    } else if (b.dataset.msPage) {
        const all = [masalaFor(shown), ...[questionFor(store(), shown)].filter(Boolean).map(x => x.m), ...pastMasail(store(), shown).map(x => x.m)];
        const m = all.find(x => x.id === b.dataset.msPage);
        if (m && window.HisabKitab) { const [v, p] = m.at.split(':').map(Number); window.HisabKitab.openPage(m.book, v, p, m.ar, BOOK_SHORT[m.book]); }
    }
}
// The tile on Today: the title, and whether a question is waiting.
function tile() {
    const el = document.getElementById('tile-masala'); if (!el) return;
    const t = today(), s = store(), q = questionFor(s, t);
    el.querySelector('b').textContent = masalaFor(t).title;
    el.querySelector('small').textContent = q && !q.answer ? `Question from ${whenText(q.date)} is waiting` : s['s:' + t] ? 'Read today ✓' : 'One short Shafi’i ruling from the books';
}
function open() {
    window.switchTab('kitab');
    setTimeout(() => { render(); document.getElementById('kb-masala')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 120);
}
// A new day while the app stays open.
document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (shown && shown !== today() && document.getElementById('tab-kitab')?.classList.contains('active')) render(); else tile();
});
window.HisabMasala = { render, tile, open };
tile();
if (document.getElementById('kb-masala')) render();
