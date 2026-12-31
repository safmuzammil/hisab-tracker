// Side by side: one question, what Kanz al-Raghibin (al-Mahalli) and Fath al-Mu'in each say.
// No network, no Firebase. The AI never decides whether the books agree on its own word:
//  - each book's side may only use that book's passages, and every claim needs a quote found in that book;
//  - a second AI pass reads the claims against the passages without being told what the first pass concluded;
//  - the verdict ("agree", "differ", ...) is worked out here, in code, from the rows that survive both.
// "Differ" needs a checked quote from each book and the second pass agreeing. Anything short of that is "unclear".
import { findQuote, parseJson, refLabel } from './kitab.js';

export const PAIR = [{ key: 'mahalli', id: 'kanz-raghibin' }, { key: 'fath', id: 'fath-muin' }];
export const COMPARE_VERSION = 'side-by-side-1'; // part of the cache key: raise it when the prompts or checks change
export const PER_BOOK = 8;

const LANG_NAME = { en: 'English', ar: 'Arabic', ml: 'Malayalam' };
const NAME = { mahalli: "BOOK A (Kanz al-Raghibin, al-Mahalli's commentary on Minhaj al-Talibin)", fath: "BOOK B (Fath al-Mu'in)" };
const clean = (s, max) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max);
const block = (p, n) => `[${n}] ${refLabel(p.book_id, p.book, p.vol, p.page)}${p.bab ? ' | ' + p.bab : ''}\n${p.text}`;
const bookKey = p => (PAIR.find(b => b.id === (p && p.book_id)) || {}).key;

// passages: both books in one list, numbered from 1.
export function comparePrompt(question, lang, passages) {
    const part = b => { const t = passages.map((p, i) => p.book_id === b.id ? block(p, i + 1) : '').filter(Boolean).join('\n\n'); return `=== ${NAME[b.key]} ===\n${t || '(the search found no passages in this book)'}`; };
    const L = LANG_NAME[lang] || 'English';
    return `You set out what two classical Shafi'i fiqh books each say on one question, using ONLY the numbered passages below. You are not a mufti.

Rules:
- Keep the books apart. "mahalli" may use only BOOK A's passages and "fath" only BOOK B's. Never fill in one book from the other, or from your own knowledge.
- If a book's passages do not answer the question, set its "found" to false and leave the rest of it empty. This is common and is the right answer when it is true.
- Both books belong to the same madhhab and usually agree. Do not look for a disagreement. Different wording, a different order, or one book giving more detail is NOT a difference.
- When a book reports several views (الأصح, الصحيح, وقيل, والثاني, وجه, قول), its position is the one it prefers. Compare positions with positions. A weaker view that one book only reports is not a difference between the books; put it in that book's "views".
- How these books mark their position: in BOOK A the words in parentheses are al-Nawawi's Minhaj; where it says (قلت) ... (والله أعلم), that correction overrides the ruling stated before it. الأصح، الصحيح، الأظهر، المذهب، المعتمد، الأوجه mark the preferred view; قيل، والثاني، وفي وجه، وفي قول mark a weaker one. In BOOK B a view given only as "قال فلان" is reported from him unless the book adopts it.
- Make sure both passages speak about the same case (same act, same person, same conditions) before you put them in one row.
- Every "arabic" is a short quote (4 to 25 words) copied EXACTLY, letter for letter, from the passage whose number is in "source", and it must itself show the claim it stands beside.
- Write "answer", "aspect", "text" and "view" in ${L}, simply. Keep the Arabic fiqh term in brackets where useful. No fatwa wording and no advice.

"rows" compares the books point by point (1 to 5 rows, the point that answers the question first):
- "aspect": the point in 2 to 6 words.
- "mahalli" and "fath": what that book says on it, in at most 25 words, with its quote. Use null when that book's passages do not mention the point.
- "relation": "same" (same ruling), "differ" (both speak about the same case and their positions cannot both hold), or "one" (only one book mentions it).

Question (${L}): ${String(question).slice(0, 800)}

${PAIR.map(part).join('\n\n')}

Return JSON only:
{"mahalli": {"found": true, "answer": "1 to 3 sentences", "quotes": [{"source": 1, "arabic": "..."}], "views": [{"view": "...", "held_by": "...", "preferred": false, "source": 1, "arabic": "..."}]},
 "fath": {"found": true, "answer": "...", "quotes": [{"source": 9, "arabic": "..."}], "views": []},
 "rows": [{"aspect": "...", "mahalli": {"text": "...", "source": 1, "arabic": "..."}, "fath": {"text": "...", "source": 9, "arabic": "..."}, "relation": "same"}]}`;
}

// A quote counts only if it is in one of this book's passages. The numbered passage is tried first.
function quoteIn(passages, key, source, arabic) {
    const ar = clean(arabic, 400), s = parseInt(source, 10);
    if (!ar) return null;
    const own = passages.map((p, i) => i + 1).filter(n => bookKey(passages[n - 1]) === key);
    for (const n of own.includes(s) ? [s, ...own.filter(x => x !== s)] : own) {
        const f = findQuote(passages[n - 1], ar);
        if (f.ok) return { source: n, arabic: passages[n - 1].text.slice(f.start, f.end), start: f.start, end: f.end, vol: f.vol, page: f.page };
    }
    return null;
}

// First check, in code. Returns null when the reply can't be used at all.
export function checkCompare(reply, passages) {
    const j = typeof reply === 'string' ? parseJson(reply) : reply;
    if (!j || typeof j !== 'object' || !PAIR.some(b => j[b.key] && typeof j[b.key] === 'object')) return null;
    const out = { sides: {}, rows: [], dropped: 0, lostDiffer: false, checked: false };
    for (const b of PAIR) {
        const s = j[b.key] || {};
        if (!passages.some(p => p.book_id === b.id)) { out.sides[b.key] = { status: 'no_passages' }; continue; }
        if (s.found !== true) { out.sides[b.key] = { status: 'not_answered' }; continue; }
        const quotes = [], views = [];
        for (const q of (Array.isArray(s.quotes) ? s.quotes : []).slice(0, 4)) { const h = q && quoteIn(passages, b.key, q.source, q.arabic); if (h) quotes.push(h); else out.dropped++; }
        for (const v of (Array.isArray(s.views) ? s.views : []).slice(0, 5)) {
            const h = v && quoteIn(passages, b.key, v.source, v.arabic), view = clean(v && v.view, 400);
            if (h && view) views.push({ view, held_by: clean(v.held_by, 160), preferred: v.preferred === true, quote: h }); else out.dropped++;
        }
        const answer = clean(s.answer, 900);
        out.sides[b.key] = answer && quotes.length ? { status: 'answered', answer, quotes, views } : { status: 'unverified' };
    }
    for (const r of (Array.isArray(j.rows) ? j.rows : []).slice(0, 6)) {
        const aspect = clean(r && r.aspect, 90);
        if (!aspect) continue;
        const cells = {}; let bad = false;
        for (const b of PAIR) {
            const c = r[b.key], text = clean(c && c.text, 320);
            if (!text) continue;
            const h = quoteIn(passages, b.key, c.source, c.arabic);
            // A point may not contradict its own side: no cell for a book that was said to have nothing.
            if (h && out.sides[b.key].status !== 'not_answered') cells[b.key] = { text, quote: h }; else bad = true;
        }
        // Half a row would look like the other book is silent, so a row with a failed quote goes entirely.
        if (bad) { out.dropped++; if (r.relation === 'differ') out.lostDiffer = true; continue; }
        const n = Object.keys(cells).length;
        if (!n) continue;
        const relation = n === 1 ? 'one' : r.relation === 'same' || r.relation === 'differ' ? r.relation : 'unclear';
        out.rows.push({ aspect, ...cells, relation });
    }
    return out;
}

// ---- second pass ----
// Everything the first pass claimed, as a numbered list. The relation it chose is deliberately left out.
export function claimList(c) {
    const claims = [], pairs = [];
    for (const b of PAIR) {
        const s = c.sides[b.key];
        if (s.status !== 'answered') continue;
        claims.push({ id: `${b.key}-answer`, text: s.answer, sources: [...new Set(s.quotes.map(q => q.source))] });
        s.views.forEach((v, i) => claims.push({ id: `${b.key}-view${i}`, text: `${v.view}${v.held_by ? ` (${v.held_by})` : ''}${v.preferred ? " [said to be the book's preferred view]" : ''}`, sources: [v.quote.source] }));
    }
    c.rows.forEach((r, i) => {
        for (const b of PAIR) if (r[b.key]) claims.push({ id: `row${i}-${b.key}`, text: `${r.aspect}: ${r[b.key].text}`, sources: [r[b.key].quote.source], quote: r[b.key].quote.arabic });
        if (r.mahalli && r.fath) pairs.push({ id: `row${i}`, a: `row${i}-mahalli`, b: `row${i}-fath`, aspect: r.aspect });
    });
    return { claims, pairs };
}

export function verifyPrompt(question, passages, { claims, pairs }) {
    const used = [...new Set(claims.flatMap(c => c.sources))].sort((a, b) => a - b);
    return `You are a careful reader of classical Shafi'i fiqh texts in Arabic, checking someone else's notes. Mistakes are likely. Use ONLY the passages below, not your own knowledge.

In Kanz al-Raghibin, words in parentheses are al-Nawawi's Minhaj, and (قلت) ... (والله أعلم) is a correction that overrides the ruling before it. قيل، والثاني mark weaker views. In Fath al-Mu'in, "قال فلان" reports that person's view.

Question the notes answer: ${String(question).slice(0, 800)}

Passages:
${used.map(n => block(passages[n - 1], n)).join('\n\n')}

1. For each claim, say whether its passages really state it:
- "yes": the passage says this, for this case.
- "no": the passage says something else, the opposite, or it is about another case; or a weaker view is given as the book's own position; or a number, condition or ruling (واجب، سنة، مكروه، حرام) is wrong.
- "unsure": you cannot tell.
Claims:
${claims.map(c => `- ${c.id} [passage ${c.sources.join(', ')}] ${c.text}${c.quote ? ` «${c.quote}»` : ''}`).join('\n')}

2. For each pair, compare what the two PASSAGES hold on that point (not how the claims are worded):
- "same": the same ruling, even if worded differently or with more detail in one.
- "differ": both speak about the same case and their positions cannot both hold.
- "unsure": different cases, or you cannot tell.
Pairs:
${pairs.length ? pairs.map(p => `- ${p.id}: ${p.a} against ${p.b} (${p.aspect})`).join('\n') : '(none)'}

Return JSON only, with every id listed above:
{"claims": {"<claim id>": "yes"}, "pairs": {"<pair id>": "same"}}`;
}

// Apply the second pass. An incomplete reply counts as no check at all (returns false, nothing changed).
export function applyVerify(c, reply) {
    const j = typeof reply === 'string' ? parseJson(reply) : reply;
    const { claims, pairs } = claimList(c);
    if (!j || !j.claims || typeof j.claims !== 'object') return false;
    const okC = v => ['yes', 'no', 'unsure'].includes(v), okP = v => ['same', 'differ', 'unsure'].includes(v);
    if (!claims.every(x => okC(j.claims[x.id])) || !pairs.every(x => okP((j.pairs || {})[x.id]))) return false;
    const yes = id => j.claims[id] === 'yes';
    for (const b of PAIR) {
        const s = c.sides[b.key];
        if (s.status !== 'answered') continue;
        s.views = s.views.filter((v, i) => yes(`${b.key}-view${i}`));
        if (!yes(`${b.key}-answer`)) c.sides[b.key] = { status: 'unverified' };
    }
    c.rows = c.rows.filter((r, i) => {
        const bad = PAIR.some(b => r[b.key] && !yes(`row${i}-${b.key}`));
        if (bad) { c.dropped++; if (r.relation === 'differ' || (j.pairs || {})[`row${i}`] === 'differ') c.lostDiffer = true; return false; }
        if (r.mahalli && r.fath && j.pairs[`row${i}`] !== r.relation) r.relation = 'unclear'; // the two passes disagree
        return true;
    });
    c.checked = true;
    return true;
}

// The verdict, from what survived. Call last.
export function settle(c) {
    if (!c.checked) for (const r of c.rows) if (r.relation === 'differ') r.relation = 'unclear'; // never claim a difference on one reading
    const [a, b] = PAIR.map(x => c.sides[x.key].status);
    const got = [a, b].filter(s => s === 'answered').length;
    const has = r => c.rows.some(x => x.relation === r);
    if ([a, b].includes('unverified')) c.verdict = 'unclear';
    else if (!got) c.verdict = 'none';
    else if (got === 1) { c.verdict = 'one_book'; c.only = a === 'answered' ? 'mahalli' : 'fath'; }
    else if (has('differ')) c.verdict = 'differ';
    else if (has('unclear') || c.lostDiffer || !has('same')) c.verdict = 'unclear';
    else c.verdict = has('one') ? 'agree_detail' : 'agree';
    delete c.lostDiffer;
    return c;
}
