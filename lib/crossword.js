// Daily news crossword: clues from the day's India and world news, answers laid out in a grid.
// Pure functions shared by api/crossword.js, the app and the tests.
import { rng, seedOf, shuffle } from './sudoku.js';

export const CW_TIMEZONE = 'Asia/Kolkata';
export const CW_TARGET = 12;      // answers in a day's grid (half India, half world when possible)
export const CW_MAX_SIZE = 15;    // the grid never gets wider or taller than this
export const NEWS_HOURS = 40;     // news older than this isn't used for the day's clues
export const CW_VERSION = 2;      // bump to remake today's puzzle after a change in how puzzles are made

// Straight news feeds (not opinion). India = national news; world = international news.
export const CW_SOURCES = [
    { id: 'hindu-national', name: 'The Hindu', scope: 'india', rss: ['https://www.thehindu.com/news/national/feeder/default.rss'], hosts: ['thehindu.com'] },
    { id: 'ie-india', name: 'Indian Express', scope: 'india', rss: ['https://indianexpress.com/section/india/feed/'], hosts: ['indianexpress.com'] },
    { id: 'hindu-business', name: 'The Hindu Business', scope: 'india', rss: ['https://www.thehindu.com/business/Economy/feeder/default.rss'], hosts: ['thehindu.com'] },
    { id: 'hindu-intl', name: 'The Hindu', scope: 'world', rss: ['https://www.thehindu.com/news/international/feeder/default.rss'], hosts: ['thehindu.com'] },
    { id: 'bbc-world', name: 'BBC News', scope: 'world', rss: ['https://feeds.bbci.co.uk/news/world/rss.xml'], hosts: ['bbc.co.uk', 'bbc.com'] },
    { id: 'aje', name: 'Al Jazeera', scope: 'world', rss: ['https://www.aljazeera.com/xml/rss/all.xml'], hosts: ['aljazeera.com'] },
];

export function dateKeyInTz(when = Date.now(), tz = CW_TIMEZONE) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(when));
}
export const isDateKey = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
export function shiftDay(key, n) { const d = new Date(key + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

// ---------- news items ----------
// Saf asked for no Kerala news.
const KERALA_RX = /\b(?:kerala\w*|thiruvananthapuram|trivandrum|kochi|cochin|ernakulam|kozhikode|calicut|kannur|thrissur|kollam|palakkad|malappuram|alappuzha|kottayam|idukki|wayanad|kasaragod|pathanamthitta|sabarimala|malayalam|ldf|udf|cpi\(m\) kerala|pinarayi|satheesan)\b/i;
export const isKerala = (...t) => KERALA_RX.test(t.join(' '));
const NOT_NEWS_RX = /(?:\blive\b|liveblog|\bwatch:|\bvideo:|in pictures|\bphotos?:|podcast|\bquiz\b|crossword|horoscope|recipe|\bopinion\b|editorial|letters? to the editor|obituary|sudoku|wordle|today'?s paper|morning digest|evening wrap|news wrap|top news|headlines of the day|news today|\bexplained\b|\bexplainer\b|\bfaqs?\b|\bdata point\b|\banalysis\b|\binterview\b)/i;
// Crime, accidents and local incidents aren't general-awareness news.
const SMALL_RX = /\b(?:killed|kills?|dead|deaths?|dies|died|injured|hurt|accident|crash(?:es|ed)?|collides?|collision|mishap|murder\w*|rape\w*|molest\w*|arrest\w*|fir|bail|police|cops?|robbery|theft|thie(?:f|ves)|stabb\w*|shot|suicide|kidnap\w*|abduct\w*|fire|blaze|drown\w*|elephant|leopard|tiger|liquor|hooch|gang\w*|custody|chargesheet\w*|remand\w*|lynch\w*|assault\w*|clash(?:es)?|stampede|landslide|bodies|body|missing|probe|raid\w*|seiz\w*|smuggl\w*|drugs?|ganja|cheat\w*|fraud|dowry|honour killing|wild animal|stray dog|temple festival|devotees|hc|high court)\b/i;
// Words that mark the day's big news.
const BIG_RX = /\b(?:summit|elections?|polls?|parliament|lok sabha|rajya sabha|supreme court|cabinet|bill|act|amendment|policy|rbi|repo|gdp|inflation|budget|tariffs?|trade|deal|agreement|pact|treaty|sanctions?|ceasefire|truce|war|invasion|president|prime minister|pm|minister|isro|nasa|mission|launch\w*|satellite|united nations|un|nato|g20|g7|brics|asean|quad|imf|world bank|wto|who|record|nobel|award|olympics?|world cup|championship|final|cop\d*|climate|census|gst|sebi|economy|exports?|imports?|scheme|reform|nuclear|missile|defence|army|navy|air force|visit|talks|bilateral|diplomat\w*|embassy|resign\w*|sworn|appoint\w*|chief justice|governor|chief minister|verdict|ruling|historic|first)\b/gi;
// World news about wars and attacks matters, so abroad only everyday crime and accidents are dropped.
const SMALL_WORLD_RX = /\b(?:accident|crash(?:es|ed)?|collides?|collision|mishap|murder\w*|rape\w*|robbery|theft|stabb\w*|kidnap\w*|drown\w*|stampede|bail|celebrity|royal baby)\b/i;
export function isSmallNews(title, scope = 'india') { return (scope === 'world' ? SMALL_WORLD_RX : SMALL_RX).test(String(title || '')); }
export function importance(it) {
    const big = (String(it.title).match(BIG_RX) || []).length + (String(it.intro || '').match(BIG_RX) || []).length * 0.3;
    return (it.alsoIn || 0) * 3 + Math.min(big, 4) * 2;
}

export function newsItems(parsed, src, now = Date.now(), cleanLink = x => x) {
    const out = [];
    for (const p of parsed || []) {
        const at = Date.parse(p.date || '') || 0;
        if (!at || now - at > NEWS_HOURS * 3600e3 || at - now > 3600e3) continue;
        const title = String(p.title || '').trim(), intro = String(p.desc || '').replace(/\s+/g, ' ').trim().slice(0, 400);
        if (!title || NOT_NEWS_RX.test(title) || /\/(?:videos?|opinion|photos?|live|profile|explainers?)\//i.test(p.link || '')) continue;
        if (/\s\|\s/.test(title) || /\?\s*$/.test(title)) continue; // profiles ("Name | angle") and question headlines
        if (isSmallNews(title, src.scope)) continue;
        if (isKerala(title, intro, p.link || '')) continue;
        const link = cleanLink(p.link, src.hosts);
        if (!link) continue;
        out.push({ title, intro, link, at, src: src.id, srcName: src.name, scope: src.scope });
    }
    return out;
}
// Merge near-duplicate headlines (same story in two feeds): the story counts as more important.
export function dedupeNews(items) {
    const seen = [], out = [];
    const toks = t => new Set(String(t).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 3));
    for (const it of [...items].sort((a, b) => b.at - a.at)) {
        const t = toks(it.title + ' ' + (it.intro || '').slice(0, 120));
        const k = seen.findIndex(s => { let n = 0; for (const w of t) if (s.has(w)) n++; return n >= Math.max(4, Math.min(t.size, s.size) * 0.45); });
        if (k >= 0) { out[k].alsoIn = (out[k].alsoIn || 0) + (out[k].src !== it.src ? 1 : 0); continue; }
        seen.push(t); out.push({ ...it });
    }
    return out;
}
// The day's most important stories first.
export function rankNews(items) { return [...items].sort((a, b) => importance(b) - importance(a) || b.at - a.at); }

// ---------- answers ----------
export function normAnswer(a) {
    return String(a || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z]/g, '');
}
// "New Delhi" → "3,5"; "Modi" → "4"
export function enumOf(a) {
    const parts = String(a || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[\s-]+/).map(w => w.replace(/[^A-Za-z]/g, '').length).filter(Boolean);
    return parts.join(',');
}
const answerInClue = (clue, ans) => {
    const c = normAnswer(clue);
    return ans.length >= 4 && c.includes(ans);
};
export function validEntry(e) {
    const ans = normAnswer(e.answer);
    return ans.length >= 3 && ans.length <= 13 && String(e.clue || '').trim().length >= 8 && !answerInClue(e.clue, ans);
}

// ---------- Gemini ----------
export function geminiCrosswordPrompt(items, dateKey) {
    const list = items.map((x, i) => ({ n: i + 1, scope: x.scope, source: x.srcName, title: x.title, intro: x.intro.slice(0, 260) }));
    return `You write a daily current-affairs crossword for a general reader in India (general awareness, not exam trivia). Date: ${dateKey}.

From the news below, write 16 crossword entries: 8 with scope "india" (national news; no Kerala state news) and 8 with scope "world" (international news).
Rules:
- "answer": a well-known name or term at the heart of the story: a country, city, person's surname, organisation, scheme, law, mission, or key word. 3–12 letters, at most two words. Plain English letters only. No abbreviations that are hard to guess unless very famous (ISRO, NATO, RBI are fine).
- "clue": max 18 words, written like a crossword clue from that news item. It must NOT contain the answer or an obvious form of it. Facts must come from the item.
- "explain": one plain sentence (max 30 words) on what happened and why it matters.
- "hint": a second, easier clue (max 14 words) for someone who is stuck, e.g. a related fact or category. It must NOT contain the answer.
- "topic": one of Polity, Economy, International Relations, Science & Tech, Environment, Sports, Society, Defence.
- "src": the n of the item it comes from. Use each item at most once. Use ONLY the day's most important national and international stories, the kind a well-informed person is expected to know (government decisions, Parliament, courts' landmark rulings, economy, diplomacy, summits, elections, science and space, major sports results). Skip crime, accidents, local incidents, celebrity news and minor political spats.
- Vary the answer lengths (some short, some long) so they fit a grid.

Reply with only a JSON array: [{"answer":"…","clue":"…","explain":"…","hint":"…","topic":"…","scope":"india|world","src":<n>}]

News:
${JSON.stringify(list)}`;
}
export function parseCrosswordReply(text, items) {
    let t = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
    const a = t.indexOf('['), b = t.lastIndexOf(']');
    if (a < 0 || b < a) return [];
    let arr; try { arr = JSON.parse(t.slice(a, b + 1)); } catch (e) { return []; }
    if (!Array.isArray(arr)) return [];
    const out = [], used = new Set();
    for (const x of arr) {
        if (!x || typeof x !== 'object') continue;
        const it = items[Number(x.src) - 1];
        const e = {
            answer: normAnswer(x.answer), enumr: enumOf(x.answer), clue: String(x.clue || '').trim().slice(0, 200),
            explain: String(x.explain || '').trim().slice(0, 300), hint: String(x.hint || '').trim().slice(0, 160), topic: String(x.topic || '').trim().slice(0, 40),
            scope: x.scope === 'world' ? 'world' : x.scope === 'india' ? 'india' : (it ? it.scope : 'india'),
            link: it ? it.link : '', source: it ? it.srcName : '', headline: it ? it.title : '',
        };
        if (e.hint && normAnswer(e.hint).includes(e.answer)) e.hint = '';
        if (!validEntry(e) || used.has(e.answer) || isKerala(e.clue, e.explain)) continue;
        used.add(e.answer); out.push(e);
    }
    return out;
}

// ---------- fallback without AI: a headline with a well-known name blanked out ----------
const COUNTRIES = 'Afghanistan Albania Algeria Argentina Armenia Australia Austria Azerbaijan Bahrain Bangladesh Belarus Belgium Bhutan Bolivia Bosnia Brazil Bulgaria Cambodia Cameroon Canada Chile China Colombia Congo Croatia Cuba Cyprus Czechia Denmark Ecuador Egypt Estonia Ethiopia Finland France Georgia Germany Ghana Greece Greenland Guatemala Haiti Honduras Hungary Iceland Indonesia Iran Iraq Ireland Israel Italy Jamaica Japan Jordan Kazakhstan Kenya Kuwait Kyrgyzstan Laos Latvia Lebanon Libya Lithuania Malaysia Maldives Mali Malta Mauritius Mexico Moldova Mongolia Montenegro Morocco Mozambique Myanmar Namibia Nepal Netherlands Nicaragua Niger Nigeria Norway Oman Pakistan Panama Paraguay Peru Philippines Poland Portugal Qatar Romania Russia Rwanda Senegal Serbia Singapore Slovakia Slovenia Somalia Spain Sudan Sweden Switzerland Syria Taiwan Tajikistan Tanzania Thailand Tunisia Turkey Turkmenistan Uganda Ukraine Uruguay Uzbekistan Venezuela Vietnam Yemen Zambia Zimbabwe'.split(' ')
    .concat(['Sri Lanka', 'Saudi Arabia', 'South Africa', 'South Korea', 'North Korea', 'New Zealand', 'Gaza', 'Palestine', 'Britain']);
const IN_PLACES = 'Assam Bihar Chhattisgarh Goa Gujarat Haryana Jharkhand Karnataka Ladakh Maharashtra Manipur Meghalaya Mizoram Nagaland Odisha Punjab Rajasthan Sikkim Telangana Tripura Uttarakhand Delhi Mumbai Chennai Kolkata Bengaluru Hyderabad Pune Ahmedabad Jaipur Lucknow Patna Bhopal Chandigarh Srinagar Guwahati Varanasi Ayodhya Amritsar Surat Indore Nagpur Visakhapatnam Bhubaneswar Ranchi Dehradun Shimla Jammu Kashmir Puducherry Lakshadweep'.split(' ')
    .concat(['Andhra Pradesh', 'Arunachal Pradesh', 'Himachal Pradesh', 'Madhya Pradesh', 'Uttar Pradesh', 'Tamil Nadu', 'West Bengal', 'New Delhi', 'Andaman']);
const WORLD_PLACES = 'Washington Moscow Beijing London Paris Berlin Tokyo Kyiv Tehran Islamabad Kabul Dhaka Colombo Kathmandu Brussels Geneva Davos Dubai Riyadh Doha Jerusalem Ankara Seoul Pyongyang Canberra Ottawa Brasilia Cairo Nairobi Manila Jakarta Bangkok Hanoi Taipei Caracas Havana Rafah Crimea Donbas Kursk Kharkiv Odesa Hezbollah Hamas Houthis Taliban Kremlin Pentagon'.split(' ')
    .concat(['White House', 'Hong Kong', 'Red Sea', 'West Bank', 'South China Sea']);
const ORGS = 'NATO ASEAN BRICS OPEC IMF WHO WTO UNESCO UNICEF Interpol Europol ISRO NASA DRDO SEBI RBI NITI CBI NIA BCCI ICC FIFA IPL GST UPI Aadhaar Lokpal Rajya Sabha Lok Sabha Supreme Court Election Commission Parliament SpaceX Tesla Nvidia OpenAI Google Apple Microsoft Amazon Meta'.split(' ')
    .concat(['Rajya Sabha', 'Lok Sabha', 'Supreme Court', 'Election Commission', 'World Bank', 'European Union', 'United Nations', 'Security Council', 'Federal Reserve', 'Gaganyaan', 'Chandrayaan']);
const PEOPLE = 'Modi Gandhi Shah Rajnath Jaishankar Sitharaman Kharge Yogi Nadda Kejriwal Mamata Stalin Naidu Fadnavis Siddaramaiah Murmu Dhankhar Trump Putin Zelensky Netanyahu Macron Starmer Merz Carney Albanese Erdogan Khamenei Pezeshkian Sharif Munir Yunus Dissanayake Oli Lula Milei Sheinbaum Guterres Musk Altman Kohli Rohit Gill Bumrah Pant'.split(' ');
const KINDS = [['place in India', IN_PLACES, 'india'], ['country', COUNTRIES, ''], ['world city, region or group', WORLD_PLACES, 'world'], ['organisation or institution', ORGS, ''], ['person in the news', PEOPLE, '']];
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function fallbackEntries(items) {
    const out = [], used = new Set();
    for (const it of items) {
        let hit = null;
        for (const [kind, list] of KINDS) {
            for (const name of [...list].sort((a, b) => b.length - a.length)) {
                const m = it.title.match(new RegExp(`(^|[^A-Za-z])(${esc(name)})(?:['’]s)?(?=[^A-Za-z]|$)`));
                if (m) { hit = { name, kind }; break; }
            }
            if (hit) break;
        }
        if (!hit) continue;
        const ans = normAnswer(hit.name);
        if (used.has(ans) || ans.length < 3 || ans.length > 13) continue;
        const blanked = it.title.replace(new RegExp(`(^|[^A-Za-z])${esc(hit.name)}`), `$1${'_'.repeat(3)}`);
        const clue = `${blanked} (${hit.kind})`;
        if (answerInClue(clue, ans)) continue;
        used.add(ans);
        out.push({ answer: ans, enumr: enumOf(hit.name), clue, explain: it.intro ? it.intro.slice(0, 240) : it.title, topic: '', scope: it.scope, link: it.link, source: it.srcName, headline: it.title });
    }
    return out;
}

// ---------- grid layout ----------
// Place words so each new word crosses one already on the grid; try several orders, keep the best.
export function layoutCrossword(entries, seedKey = '', { tries = 40, maxSize = CW_MAX_SIZE, want = CW_TARGET } = {}) {
    const rand = rng(seedOf('hisab-cw:' + seedKey));
    const words = entries.map((e, i) => ({ i, w: normAnswer(e.answer) })).filter(x => x.w.length >= 3);
    let best = null;
    for (let t = 0; t < tries; t++) {
        const order = words.map(x => ({ ...x, k: x.w.length + (t ? rand() * 5 : 0) - x.i * 0.01 })).sort((a, b) => b.k - a.k);
        const res = tryLayout(order, maxSize, want, rand);
        const score = res.placed.length * 1000 - res.area + res.crossings * 5 + balanceScore(res.placed.map(p => entries[p.i]));
        if (!best || score > best.score) best = { ...res, score };
    }
    if (!best || !best.placed.length) return null;
    // Normalise to 0-based coordinates and number the starts.
    const minR = Math.min(...best.placed.map(p => p.r)), minC = Math.min(...best.placed.map(p => p.c));
    const placed = best.placed.map(p => ({ ...p, r: p.r - minR, c: p.c - minC }));
    const rows = Math.max(...placed.map(p => p.r + (p.dir === 'down' ? p.w.length : 1))), cols = Math.max(...placed.map(p => p.c + (p.dir === 'across' ? p.w.length : 1)));
    const starts = [...new Set(placed.map(p => p.r * 100 + p.c))].sort((a, b) => a - b);
    const num = new Map(starts.map((k, n) => [k, n + 1]));
    const out = placed.map(p => ({ ...entries[p.i], answer: p.w, row: p.r, col: p.c, dir: p.dir, num: num.get(p.r * 100 + p.c) }))
        .sort((a, b) => (a.dir === b.dir ? a.num - b.num : a.dir === 'across' ? -1 : 1));
    return { rows, cols, entries: out };
}
function balanceScore(es) { const i = es.filter(e => e.scope === 'india').length; return -Math.abs(i - (es.length - i)) * 30; }
function tryLayout(order, maxSize, want, rand) {
    const cells = new Map(); // "r,c" → letter
    const placed = [];
    let crossings = 0, minR = 0, maxR = 0, minC = 0, maxC = 0;
    const at = (r, c) => cells.get(r + ',' + c);
    const put = (w, r, c, dir) => {
        for (let k = 0; k < w.length; k++) { const rr = dir === 'down' ? r + k : r, cc = dir === 'across' ? c + k : c; cells.set(rr + ',' + cc, w[k]); }
        minR = Math.min(minR, r); minC = Math.min(minC, c);
        maxR = Math.max(maxR, dir === 'down' ? r + w.length - 1 : r); maxC = Math.max(maxC, dir === 'across' ? c + w.length - 1 : c);
    };
    const fits = (w, r, c, dir) => {
        const dr = dir === 'down' ? 1 : 0, dc = dir === 'across' ? 1 : 0;
        if (at(r - dr, c - dc) || at(r + dr * w.length, c + dc * w.length)) return -1;
        let cross = 0;
        for (let k = 0; k < w.length; k++) {
            const rr = r + dr * k, cc = c + dc * k, cur = at(rr, cc);
            if (cur) { if (cur !== w[k]) return -1; cross++; continue; }
            if (at(rr + dc, cc + dr) || at(rr - dc, cc - dr)) return -1; // side neighbours of a new letter
        }
        const nMinR = Math.min(minR, r), nMinC = Math.min(minC, c);
        const nMaxR = Math.max(maxR, r + dr * (w.length - 1)), nMaxC = Math.max(maxC, c + dc * (w.length - 1));
        if (nMaxR - nMinR + 1 > maxSize || nMaxC - nMinC + 1 > maxSize) return -1;
        if (cross === w.length) return -1;
        return cross;
    };
    for (const { i, w } of order) {
        if (placed.length >= want) break;
        if (!placed.length) {
            if (w.length > maxSize) continue;
            put(w, 0, 0, 'across'); placed.push({ i, w, r: 0, c: 0, dir: 'across' }); continue;
        }
        let bestP = null;
        for (const p of placed) for (let a = 0; a < p.w.length; a++) for (let b = 0; b < w.length; b++) {
            if (p.w[a] !== w[b]) continue;
            const dir = p.dir === 'across' ? 'down' : 'across';
            const r = p.dir === 'across' ? p.r - b : p.r + a, c = p.dir === 'across' ? p.c + a : p.c - b;
            const x = fits(w, r, c, dir);
            if (x < 1) continue;
            const area = (Math.max(maxR, r + (dir === 'down' ? w.length - 1 : 0)) - Math.min(minR, r) + 1) * (Math.max(maxC, c + (dir === 'across' ? w.length - 1 : 0)) - Math.min(minC, c) + 1);
            const sc = x * 50 - area + rand();
            if (!bestP || sc > bestP.sc) bestP = { r, c, dir, sc, x };
        }
        if (bestP) { put(w, bestP.r, bestP.c, bestP.dir); placed.push({ i, w, r: bestP.r, c: bestP.c, dir: bestP.dir }); crossings += bestP.x; }
    }
    return { placed, crossings, area: (maxR - minR + 1) * (maxC - minC + 1) };
}

// Pick the day's entries: alternate India and world so both halves make it into the grid.
export function interleave(entries) {
    const ind = entries.filter(e => e.scope === 'india'), wld = entries.filter(e => e.scope !== 'india'), out = [];
    while (ind.length || wld.length) { if (ind.length) out.push(ind.shift()); if (wld.length) out.push(wld.shift()); }
    return out;
}
export function buildPuzzle(entries, seedKey) {
    const list = interleave(entries).slice(0, 24);
    return layoutCrossword(list, seedKey);
}

// Sunday recap: a crossword from the week's answers (Monday–Saturday).
export function recapEntries(weekDocs, seedKey) {
    const all = [];
    for (const d of weekDocs) for (const e of (d && d.puzzle && d.puzzle.entries) || []) {
        const { row, col, dir, num, ...rest } = e; all.push({ ...rest, day: d.date });
    }
    const seen = new Set();
    const uniq = shuffle(all, rng(seedOf('recap:' + seedKey))).filter(e => !seen.has(e.answer) && seen.add(e.answer));
    return uniq;
}

// Grid helpers for the app.
export function gridCells(p) {
    const g = Array.from({ length: p.rows }, () => new Array(p.cols).fill(null));
    p.entries.forEach((e, k) => {
        for (let i = 0; i < e.answer.length; i++) {
            const r = e.dir === 'down' ? e.row + i : e.row, c = e.dir === 'across' ? e.col + i : e.col;
            const cell = g[r][c] || (g[r][c] = { letter: e.answer[i], entries: [] });
            cell.entries.push(k);
            if (i === 0) cell.num = e.num;
        }
    });
    return g;
}

// ---------- 60-second True or False on the day's news ----------
export const TF_COUNT = 12;
function findEntity(title) {
    for (const [kind, list, scope] of KINDS) {
        for (const name of [...list].sort((a, b) => b.length - a.length)) {
            if (new RegExp(`(^|[^A-Za-z])${esc(name)}(?:['’]s)?(?=[^A-Za-z]|$)`).test(title)) return { name, kind, list, scope };
        }
    }
    return null;
}
// Without AI: the real headline is "true"; the same headline with its place/country/person swapped is "false".
export function fallbackTrueFalse(items, seedKey = '') {
    const rand = rng(seedOf('hisab-tf:' + seedKey));
    const out = [];
    for (const it of items) {
        if (out.length >= TF_COUNT) break;
        const hit = findEntity(it.title);
        if (!hit) continue;
        const truth = rand() < 0.5;
        let s = it.title;
        if (!truth) {
            const others = hit.list.filter(x => x !== hit.name && !it.title.includes(x));
            const swap = others[Math.floor(rand() * others.length)];
            if (!swap) continue;
            s = it.title.replace(new RegExp(`(^|[^A-Za-z])${esc(hit.name)}`), `$1${swap}`);
        }
        out.push({ s, a: truth, why: truth ? 'This was in the news.' : `It was ${hit.name}: “${it.title}”`, scope: it.scope, topic: '', link: it.link, source: it.srcName });
    }
    return out;
}
export function geminiTrueFalsePrompt(items, dateKey) {
    const list = items.map((x, i) => ({ n: i + 1, scope: x.scope, title: x.title, intro: x.intro.slice(0, 260) }));
    return `Write a quick current-affairs "True or False" game for a general reader in India, from the news below (date ${dateKey}).
Write ${TF_COUNT} short statements (max 18 words each): about half about India (national news) and half about the world. About half must be true and half false.
- A true statement states a fact from an item.
- A false statement changes one key fact of an item (a number, place, country, person, direction like rise/fall), so it is clearly wrong to someone who read the news. Never make it a trick about wording.
- Use only the day's important news (government, Parliament, economy, diplomacy, science, major sports). No crime, accidents or celebrity news. No Kerala state news.
- "why": one sentence with the correct fact.
- "topic": one of Polity, Economy, International Relations, Science & Tech, Environment, Sports, Society, Defence.
Reply with only a JSON array: [{"s":"…","a":true|false,"why":"…","topic":"…","scope":"india|world","src":<n>}]

News:
${JSON.stringify(list)}`;
}
export function parseTrueFalseReply(text, items) {
    let t = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
    const a = t.indexOf('['), b = t.lastIndexOf(']');
    if (a < 0 || b < a) return [];
    let arr; try { arr = JSON.parse(t.slice(a, b + 1)); } catch (e) { return []; }
    if (!Array.isArray(arr)) return [];
    return arr.filter(x => x && typeof x.s === 'string' && x.s.trim().length > 10 && typeof x.a === 'boolean' && !isKerala(x.s)).slice(0, TF_COUNT).map(x => {
        const it = items[Number(x.src) - 1];
        return { s: x.s.trim().slice(0, 220), a: x.a, why: String(x.why || '').trim().slice(0, 260), topic: String(x.topic || '').slice(0, 40), scope: x.scope === 'world' ? 'world' : 'india', link: it ? it.link : '', source: it ? it.srcName : '' };
    });
}

// ---------- Sunday weekly quiz and month-end quiz ----------
// Multiple choice, built from the crossword answers and True or False statements stored for each day.
export function answerText(e) { // "REPORATE" with enumr "4,4" -> "Repo Rate"
    const parts = String(e.enumr || e.answer.length).split(/[,\s]+/).map(Number).filter(Boolean);
    let k = 0; const words = parts.length > 1 ? parts.map(n => { const w = e.answer.slice(k, k + n); k += n; return w; }) : [e.answer];
    return words.map(w => w[0] + w.slice(1).toLowerCase()).join(' ');
}
export function buildBigQuiz(docs, count, seedKey) {
    const R = rng(seedOf('bigquiz:' + seedKey));
    const ents = [], tfs = [], seen = new Set();
    for (const d of docs) {
        if (!d) continue;
        for (const e of (d.puzzle && d.puzzle.entries) || []) if (!seen.has(e.answer)) { seen.add(e.answer); ents.push({ ...e, day: d.date }); }
        for (const t of d.tf || []) tfs.push({ ...t, day: d.date });
    }
    const out = [];
    const nTf = Math.min(tfs.length, Math.round(count / 4));
    const pickE = shuffle(ents, R).slice(0, count - nTf);
    for (const e of pickE) {
        const pool = shuffle(ents.filter(x => x.answer !== e.answer), R);
        const same = pool.filter(x => x.scope === e.scope), rest = pool.filter(x => x.scope !== e.scope);
        const wrong = [...same, ...rest].slice(0, 3).map(answerText);
        if (wrong.length < 3) continue;
        const opts = shuffle([answerText(e), ...wrong], R);
        out.push({ q: e.clue, opts, a: opts.indexOf(answerText(e)), why: e.explain || '', hint: e.hint || '', topic: e.topic || '', scope: e.scope || '', link: e.link || '', source: e.source || '', day: e.day });
    }
    for (const t of shuffle(tfs, R).slice(0, count - out.length)) out.push({ q: t.s, opts: ['True', 'False'], a: t.a ? 0 : 1, why: t.why || '', hint: '', topic: t.topic || '', scope: t.scope || '', link: t.link || '', source: t.source || '', day: t.day, tf: 1 });
    return shuffle(out, R);
}
export function isMonthEnd(dateKey) { return shiftDay(dateKey, 1).slice(8) === '01'; }
export function isSundayKey(dateKey) { return new Date(dateKey + 'T12:00:00Z').getUTCDay() === 0; }
