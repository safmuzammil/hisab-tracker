// Kitab, side by side: draws the answer of POST /api/kitab {compare: true}. Used by kitab.js, which owns the
// tab, the clicks and the page viewer; h = its helpers. The verdict is decided on the server (lib/khilaf.js).
export const SIDES = [
    { key: 'mahalli', id: 'kanz-raghibin', name: 'Mahalli', full: 'Mahalli, Kanz al-Raghibin', ar: 'كنز الراغبين' },
    { key: 'fath', id: 'fath-muin', name: "Fath al-Mu'in", full: "Fath al-Mu'in", ar: 'فتح المعين' },
];
const nameOf = key => SIDES.find(s => s.key === key).name;

const VERDICT = {
    agree: ['same', 'Both books say the same', 'On the points found, the two books give the same ruling.'],
    agree_detail: ['same', 'Both agree, one says more', 'The ruling is the same. Some details were found in only one of the two books.'],
    differ: ['differ', 'The books differ here', 'They hold different positions on at least one point below. Read both quotes before relying on this.'],
    unclear: ['unclear', 'Not certain whether they agree', 'Some of the comparison didn’t pass the checks. Compare the quotes and passages yourself.'],
    none: ['unclear', 'No direct answer in either book', 'The passages found don’t answer this directly. Try other words or the Arabic term.'],
};
const RELATION = { same: 'Same', differ: 'Differ', unclear: 'Not certain' };

export function verdictText(c) {
    if (c.verdict !== 'one_book') return VERDICT[c.verdict] || VERDICT.unclear;
    const other = c.only === 'mahalli' ? 'fath' : 'mahalli';
    return ['one', `Found only in ${nameOf(c.only)}`, `Nothing answering this was found in ${nameOf(other)}. That doesn’t mean the book is silent on it: the search can miss a page.`];
}

export function compareHtml(j, h) {
    const { esc, cite, passageCard, markDir } = h;
    const P = j.passages || [], c = j.compare;
    const { L, dir } = markDir(j.lang);
    const echo = `<div class="kb-q-echo ${h.langCls(j.q)}" dir="${h.dirOf(j.q)}">${esc(j.q)}</div>`;
    const quoteCite = q => cite(q.source, { ref: h.refOf(P[q.source - 1], q) });
    const quote = q => `<figure class="kb-quote"><blockquote lang="ar" dir="rtl">${esc(q.arabic)}</blockquote><figcaption>${quoteCite(q)}<button type="button" class="kb-open" data-page="${q.source}|${q.vol}|${q.page}|${q.start}|${q.end}">Open page</button></figcaption></figure>`;

    // Every checked quote, so it is marked in its passage below.
    const marks = {}, mark = q => { (marks[q.source] = marks[q.source] || []).push([q.start, q.end]); };
    if (c) {
        for (const s of SIDES) { const x = c.sides[s.key]; (x.quotes || []).forEach(mark); (x.views || []).forEach(v => mark(v.quote)); }
        for (const r of c.rows) for (const s of SIDES) if (r[s.key]) mark(r[s.key].quote);
    }

    const cell = (r, s) => {
        const x = r[s.key];
        return `<div class="kb-vs-cell${x ? '' : ' none'}"><div class="kb-vs-who">${esc(s.name)}</div>${x ? `<div class="${L}" dir="${dir}">${esc(x.text)}</div>${quoteCite(x.quote)}` : '<div>Not in the passages found</div>'}</div>`;
    };
    const rowHtml = r => `<section class="kb-vs-row" data-rel="${esc(r.relation)}">
        <header><b class="${L}" dir="${dir}">${esc(r.aspect)}</b>${RELATION[r.relation] ? `<span class="kb-vs-tag">${RELATION[r.relation]}</span>` : ''}</header>
        <div class="kb-vs-cells">${SIDES.map(s => cell(r, s)).join('')}</div>
        <details class="kb-vs-ar"${r.relation === 'differ' || r.relation === 'unclear' ? ' open' : ''}><summary>Arabic text</summary><div class="kb-vs-cells">${SIDES.map(s => r[s.key] ? `<blockquote lang="ar" dir="rtl">${esc(r[s.key].quote.arabic)}</blockquote>` : '<span></span>').join('')}</div></details>
    </section>`;

    let head;
    if (c) {
        const [tone, title, line] = verdictText(c);
        head = `<article class="kb-card kb-vs" data-verdict="${esc(c.verdict)}">${echo}
            <div class="kb-vs-verdict" data-tone="${tone}"><b>${esc(title)}</b><span>${esc(line)}</span></div>
            ${c.rows.map(rowHtml).join('')}
            <p class="kb-disclaimer ${L}" dir="${dir}">${esc(j.disclaimer)}</p>
            <div class="kb-made">Written by a free AI (Gemini) from the passages below. Every quote was checked word for word against its own book${c.checked ? ', and a second reading checked each point.' : '. <b>The second reading couldn’t run this time</b>, so treat this as a first draft.'}${c.dropped ? ` ${c.dropped === 1 ? 'One statement was' : c.dropped + ' statements were'} left out for failing a check.` : ''}${j.cached ? ' Saved answer.' : ''} <button type="button" class="kb-link" data-fresh="1">Ask again</button></div>
        </article>`;
    } else {
        head = `<div class="kb-card kb-plain">${echo}
            <div class="kb-plain-title">Here is what each book says</div><p>${esc(j.aiError || 'Read the passages below.')}</p>
            ${j.aiDetail ? `<details class="kb-why"><summary>Why</summary><code>${esc(j.aiDetail)}</code></details>` : ''}
            <div class="kb-made"><button type="button" class="kb-link" data-fresh="1">Try the comparison again</button></div></div>`;
    }

    const side = s => {
        const own = P.map((p, i) => [p, i + 1]).filter(([p]) => p.book_id === s.id);
        const x = c ? c.sides[s.key] : null;
        let body = '';
        if (x && x.status === 'answered') {
            body = `<div class="kb-answer-text ${L}" dir="${dir}">${esc(x.answer)}</div><div class="kb-quotes">${x.quotes.map(quote).join('')}</div>
                ${x.views.length ? `<div class="kb-views"><div class="kb-sub-label">Views this book reports</div>${x.views.map(v => `<div class="kb-view${v.preferred ? ' pref' : ''}"><div class="${L}" dir="${dir}">${esc(v.view)}${v.held_by ? ` <span class="kb-held">${esc(v.held_by)}</span>` : ''}</div><div>${v.preferred ? '<span class="kb-pref">The book’s preferred view</span>' : ''}${quoteCite(v.quote)}</div></div>`).join('')}</div>` : ''}`;
        } else if (!own.length) body = '<p class="kb-vs-empty">Nothing was found on this in this book. The search can miss a page, so try the Arabic term too.</p>';
        else if (x) body = `<p class="kb-vs-empty">${x.status === 'unverified' ? 'The summary of this book didn’t pass the checks, so it isn’t shown. Read its passages instead.' : 'The passages found in this book don’t answer this directly. These are the closest ones.'}</p>`;
        const showAll = !x || x.status !== 'answered';
        return `<section class="kb-vs-book"><header><b>${esc(s.full)}</b><span lang="ar" dir="rtl">${esc(s.ar)}</span></header>${body}
            ${own.length ? `<details class="kb-weak"${showAll ? ' open' : ''}><summary>Passages found in this book (${own.length})</summary>${own.map(([p, n]) => passageCard(p, n, marks[n] || [])).join('')}</details>` : ''}</section>`;
    };
    return `${head}<div class="kb-vs-books">${SIDES.map(side).join('')}</div>`;
}
