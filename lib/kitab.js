// Kitab Q&A helpers shared by api/kitab.js and the tests. No network, no Firebase.
// The answer is written by a free AI (Gemini) from the passages the book search returns.
// Every Arabic quote is checked against the passage text here, in code, and dropped if it isn't there.

// ---- Arabic normalization: must match kitab/ingest/normalize.py ----
const TASHKEEL = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED]/;
const ALEF = /[\u0622\u0623\u0625\u0671]/;
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹';
const WORD = /[\p{L}\p{N}_]/u;

function normChar(c) {
    if (TASHKEEL.test(c) || c === '\u0640') return '';
    if (ALEF.test(c)) return '\u0627';
    if (c === '\u0649') return '\u064A';
    if (c === '\u0629') return '\u0647';
    const d = AR_DIGITS.indexOf(c);
    if (d >= 0) return String(d % 10);
    if (!WORD.test(c)) return ' ';
    return c.toLowerCase();
}

// Normalized text plus, for each normalized character, the index of the raw character it came from.
export function normWithMap(raw) {
    const s = String(raw || '');
    let out = '';
    const map = [];
    let i = 0;
    for (const ch of s) {
        for (const c of ch.normalize('NFKC')) {
            for (const cc of normChar(c)) {
                if (cc === ' ' && (out === '' || out.endsWith(' '))) continue;
                out += cc; map.push(i);
            }
        }
        i += ch.length;
    }
    if (out.endsWith(' ')) { out = out.slice(0, -1); map.pop(); }
    return { text: out, map };
}
export function normalizeArabic(s) { return normWithMap(s).text; }

export const isArabic = s => /[\u0600-\u06FF]/.test(String(s || ''));
export const isMalayalam = s => /[\u0D00-\u0D7F]/.test(String(s || ''));
export function detectLang(q) {
    const s = String(q || '');
    const ar = (s.match(/[\u0600-\u06FF]/g) || []).length, ml = (s.match(/[\u0D00-\u0D7F]/g) || []).length;
    const lat = (s.match(/[A-Za-z]/g) || []).length;
    if (ml && ml >= ar) return 'ml';
    if (ar && ar >= lat) return 'ar';
    return 'en';
}

// Which printed page a character offset of a passage falls on. page_starts = [[offset, vol, page], ...].
export function pageAt(passage, offset) {
    const ps = passage.page_starts || [];
    let best = [passage.vol, passage.page];
    for (const [off, v, p] of ps) { if (off <= offset) best = [v, p]; else break; }
    return { vol: best[0], page: best[1] };
}

// Find a quote in a passage, ignoring vowel marks, alef forms and punctuation.
// Returns { ok, start, end, vol, page } with raw-text offsets, or { ok: false }.
export function findQuote(passage, quote) {
    const q = normalizeArabic(quote);
    if (q.length < 6) return { ok: false };
    const p = normWithMap(passage.text);
    const at = p.text.indexOf(q);
    if (at < 0) return { ok: false };
    const start = p.map[at];
    let end = p.map[at + q.length - 1] + 1;
    while (end < passage.text.length && (TASHKEEL.test(passage.text[end]) || passage.text[end] === '\u0640')) end++; // keep the last letter's vowel marks
    return { ok: true, start, end, ...pageAt(passage, start) };
}

export const BOOK_SHORT = { 'kanz-raghibin': 'Kanz al-Raghibin', 'fath-muin': "Fath al-Mu'in" };
export function refLabel(bookId, bookTitle, vol, page) {
    const name = BOOK_SHORT[bookId] || bookTitle || bookId;
    return `${name} ${vol}:${page}`;
}

// ---- Prompts ----
export const ANSWER_VERSION = 'joined-1'; // part of the cache key: raise it so answers saved before a change to the search or prompt are not reused
export function keywordPrompt(question) {
    return `You help search classical Shafi'i fiqh books written in Arabic (al-Mahalli's Kanz al-Raghibin on Minhaj al-Talibin, Fath al-Mu'in).
A user asked this question (in English or Malayalam, maybe transliterated):
"""${String(question).slice(0, 600)}"""
Return JSON only: {"question_ar": "<the question in clear classical Arabic, as a faqih would phrase it>", "keywords": ["<3 to 8 Arabic fiqh terms that would appear in the book's text on this topic, e.g. الحيض, أقل سن, النصاب>"]}
Use the technical terms of the Shafi'i books. No explanations.`;
}
export function parseKeywords(text) {
    const j = parseJson(text);
    if (!j) return { question_ar: '', keywords: [] };
    const kws = (Array.isArray(j.keywords) ? j.keywords : []).map(k => String(k || '').trim()).filter(k => isArabic(k) && k.length <= 40).slice(0, 10);
    const qa = isArabic(j.question_ar) ? String(j.question_ar).trim().slice(0, 400) : '';
    return { question_ar: qa, keywords: kws };
}

const LANG_NAME = { en: 'English', ar: 'Arabic', ml: 'Malayalam' };
export function answerPrompt(question, lang, passages) {
    const blocks = passages.map((p, i) => `[${i + 1}] ${refLabel(p.book_id, p.book, p.vol, p.page)}${p.page_end && (p.page_end !== p.page || p.vol_end !== p.vol) ? `–${p.vol_end}:${p.page_end}` : ''}${p.bab ? ' | ' + p.bab : ''}\n${p.text}`).join('\n\n');
    return `You answer questions about Shafi'i fiqh using ONLY the numbered passages below, taken from classical books. You are not a mufti.

Rules:
- Use only what the passages say. Do not add anything from your own knowledge, even if you know it.
- If the passages do not answer the question, set "found" to false and leave the rest empty.
- Write "answer" and every "text" in ${LANG_NAME[lang] || 'English'}, simply, for an ordinary reader. Keep the Arabic fiqh term in brackets where useful.
- Every point must list the passage numbers it comes from in "sources".
- "quotes": 1 to 4 short Arabic quotes (5 to 25 words each) that support the answer, copied EXACTLY, letter for letter, from one passage. Never paraphrase inside a quote.
- If the passages give more than one view (e.g. الأصح, الصحيح, وقيل, والثاني, قول, وجه), put each in "views" with who or what the text says holds it, and which one the book prefers.
- In Kanz al-Raghibin the words in parentheses are al-Nawawi's Minhaj. Where it says (قلت) ... (والله أعلم), that correction overrides the ruling stated before it: the corrected ruling is the book's own.
- No rulings beyond the text, no fatwa wording, no advice to the user.

Question (${LANG_NAME[lang] || 'English'}): ${String(question).slice(0, 800)}

Passages:
${blocks}

Return JSON only:
{"found": true, "answer": "2 to 5 sentences", "points": [{"text": "...", "sources": [1]}], "quotes": [{"source": 1, "arabic": "..."}], "views": [{"view": "...", "held_by": "...", "preferred": false, "sources": [2]}]}`;
}

export function parseJson(text) {
    if (!text) return null;
    let t = String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    try { return JSON.parse(t); } catch { }
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch { } }
    return null;
}

const srcList = (v, n) => [...new Set((Array.isArray(v) ? v : [v]).map(x => parseInt(x, 10)).filter(x => x >= 1 && x <= n))];
const clean = (s, max) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max);

// Check the AI's reply against the passages: only real passage numbers survive, and only quotes that
// are actually in the passage. Returns null when nothing usable is left (caller shows passages only).
export function checkAnswer(reply, passages) {
    const j = typeof reply === 'string' ? parseJson(reply) : reply;
    if (!j || typeof j !== 'object') return null;
    const n = passages.length;
    if (j.found === false) return { found: false };
    const points = (Array.isArray(j.points) ? j.points : []).map(p => ({ text: clean(p && p.text, 700), sources: srcList(p && p.sources, n) })).filter(p => p.text && p.sources.length).slice(0, 8);
    const views = (Array.isArray(j.views) ? j.views : []).map(v => ({ view: clean(v && v.view, 500), held_by: clean(v && v.held_by, 200), preferred: !!(v && v.preferred), sources: srcList(v && v.sources, n) })).filter(v => v.view && v.sources.length).slice(0, 6);
    const quotes = [], dropped = [];
    for (const q of (Array.isArray(j.quotes) ? j.quotes : []).slice(0, 6)) {
        const s = srcList(q && q.source, n)[0];
        const ar = clean(q && q.arabic, 400);
        if (!ar) continue;
        // Try the named passage first, then the others (the AI sometimes gives the wrong number).
        const order = s ? [s, ...passages.map((_, i) => i + 1).filter(i => i !== s)] : passages.map((_, i) => i + 1);
        let hit = null;
        for (const k of order) { const f = findQuote(passages[k - 1], ar); if (f.ok) { hit = { source: k, ...f }; break; } }
        if (hit) quotes.push({ source: hit.source, arabic: passages[hit.source - 1].text.slice(hit.start, hit.end), start: hit.start, end: hit.end, vol: hit.vol, page: hit.page });
        else dropped.push(ar);
    }
    const answer = clean(j.answer, 1500);
    const used = new Set([...points.flatMap(p => p.sources), ...views.flatMap(v => v.sources), ...quotes.map(q => q.source)]);
    if (!answer || !used.size) return null;
    return { found: true, answer, points, views, quotes, droppedQuotes: dropped.length, used: [...used].sort((a, b) => a - b) };
}

// What the app gets back for each passage (no scores, no internal ids beyond what the viewer needs).
export function slimPassage(p) {
    return {
        id: p.id, book_id: p.book_id, book: p.book, ref: refLabel(p.book_id, p.book, p.vol, p.page),
        vol: p.vol, page: p.page, vol_end: p.vol_end, page_end: p.page_end, page_starts: p.page_starts || [],
        kitab: p.kitab || '', bab: p.bab || '', fasl: p.fasl || '', matn_ranges: p.matn_ranges || [], text: p.text,
    };
}

export function cacheKeyText(q, books) {
    return normalizeArabic(q) + '|' + [...(books || [])].sort().join(',');
}

export const DISCLAIMER = {
    en: 'This is a summary of what the books say, made by a computer. It can be wrong. Check the quoted pages and ask a qualified scholar before acting on it.',
    ar: 'هذا تلخيص آلي لما في الكتب وقد يخطئ. راجع الصفحات المذكورة واسأل عالماً مؤهلاً قبل العمل به.',
    ml: 'ഇത് ഗ്രന്ഥങ്ങളിൽ പറഞ്ഞതിന്റെ കമ്പ്യൂട്ടർ തയ്യാറാക്കിയ ചുരുക്കമാണ്. തെറ്റാവാം. പ്രവർത്തിക്കുന്നതിന് മുമ്പ് പേജുകൾ നോക്കുകയും യോഗ്യനായ പണ്ഡിതനോട് ചോദിക്കുകയും ചെയ്യുക.',
};
