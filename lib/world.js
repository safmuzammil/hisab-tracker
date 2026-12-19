// "This week": feed parsing, topic lanes, story grouping and significance. No network, no Firebase —
// shared by /api/world, the app and the tests. Keeps ONLY title, link, date, source and a short intro.
import { INTRO_MAX, WORLD_TIMEZONE, WORLD_SOURCES, SIG_SINGLE, AI_MIN, KEEP_DAYS, MAX_PER_LANE } from './world-config.js';

// ---------- dates & ids ----------
export function dateKeyInTz(when = Date.now(), tz = WORLD_TIMEZONE) {
    const d = when instanceof Date ? when : new Date(Number(when) || 0);
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
// Monday (YYYY-MM-DD) of the week a moment falls in, in IST.
export function weekKeyOf(when = Date.now(), tz = WORLD_TIMEZONE) {
    const k = dateKeyInTz(when, tz), d = new Date(k + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return d.toISOString().slice(0, 10);
}
export function shiftWeek(weekKey, n) { const d = new Date(weekKey + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 7 * n); return d.toISOString().slice(0, 10); }
export function isWeekKey(k) { return /^\d{4}-\d{2}-\d{2}$/.test(String(k || '')) && new Date(k + 'T12:00:00Z').getUTCDay() === 1; }
export function hashId(s) { // FNV-1a, 32-bit, base36
    let h = 0x811c9dc5; s = String(s);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(36);
}

// ---------- feed parsing (RSS 2.0 and Atom) ----------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', eacute: 'é', middot: '·', bull: '•' };
export function decodeEntities(s) {
    let out = String(s || '');
    for (let i = 0; i < 2; i++) { // twice: some feeds double-encode (&amp;hellip;)
        out = out.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
            if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; }
            const v = ENT[e.toLowerCase()]; return v != null ? v : m;
        });
    }
    return out;
}
function unCdata(s) { return String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1'); }
export function stripHtml(s) {
    return decodeEntities(unCdata(s).replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/p>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}
function tag(block, names) {
    for (const n of names) {
        const m = block.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${n}>`, 'i'));
        if (m) return unCdata(m[1]).trim();
    }
    return '';
}
function atomLink(block) {
    const links = [...block.matchAll(/<link\b([^>]*)\/?>/gi)].map(m => m[1]);
    const attr = (a, n) => { const m = a.match(new RegExp(`\\b${n}\\s*=\\s*["']([^"']*)["']`, 'i')); return m ? m[1] : ''; };
    const alt = links.find(a => /rel\s*=\s*["']alternate["']/i.test(a)) || links.find(a => !/rel\s*=/i.test(a)) || links[0];
    return alt ? decodeEntities(attr(alt, 'href')) : '';
}
export function parseFeed(xml) {
    const s = String(xml || '');
    const isAtom = /<feed[\s>]/i.test(s) && !/<rss[\s>]/i.test(s);
    const blocks = [...s.matchAll(isAtom ? /<entry\b[\s\S]*?<\/entry>/gi : /<item\b[\s\S]*?<\/item>/gi)].map(m => m[0]);
    return blocks.map(b => {
        const title = stripHtml(tag(b, ['title']));
        let link = isAtom ? atomLink(b) : decodeEntities(tag(b, ['link']));
        if (!link) link = decodeEntities(tag(b, ['guid', 'id']));
        const date = tag(b, ['pubDate', 'published', 'dc:date', 'updated']);
        const desc = stripHtml(tag(b, ['description', 'summary', 'content:encoded', 'content']));
        const cats = [...b.matchAll(/<category\b[^>]*?(?:term=["']([^"']*)["'][^>]*)?>([\s\S]*?)<\/category>|<category\b[^>]*term=["']([^"']*)["'][^>]*\/>/gi)].map(m => stripHtml(m[2] || m[1] || m[3] || '')).filter(Boolean);
        return { title, link: link.trim(), date, desc, cats };
    }).filter(x => x.title && x.link);
}

export function cleanLink(link, hosts) {
    let u; try { u = new URL(String(link || '').trim()); } catch (e) { return ''; }
    if (!/^https?:$/.test(u.protocol)) return '';
    const h = u.hostname.toLowerCase();
    if (hosts && hosts.length && !hosts.some(x => h === x || h.endsWith('.' + x))) return '';
    u.protocol = 'https:';
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|ref$|src$|source$|cmpid$|ito$)/i.test(k)) u.searchParams.delete(k);
    u.hash = '';
    return u.toString();
}
export function shortIntro(text, max = INTRO_MAX) {
    const t = String(text || '').replace(/\s+/g, ' ').trim()
        .replace(/\s*(The post .* appeared first on .*|Continue reading.*|Read more.*)$/i, '').trim();
    if (t.length <= max) return t;
    const cut = t.slice(0, max), sp = cut.lastIndexOf(' ');
    return (sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,;:–—-]+$/, '') + '…';
}

// ---------- topics ----------
const RX = list => new RegExp(`\\b(?:${list.join('|')})\\b`, 'gi');
const WORLD_RX = RX(['wars?', 'conflicts?', 'ceasefire', 'truce', 'military', 'army', 'troops', 'missiles?', 'nuclear', 'nato', 'united nations', 'security council', 'sanctions?', 'geopolitic\\w*', 'diplomac\\w*', 'diplomat\\w*', 'summits?', 'treat(?:y|ies)', 'alliances?', 'borders?', 'invasion', 'occupation', 'coup', 'regimes?', 'elections?', 'president\\w*', 'prime minister', 'foreign policy', 'ukrain\\w*', 'russia\\w*', 'china', 'chinese', 'taiwan\\w*', 'iran\\w*', 'israel\\w*', 'gaza', 'palestin\\w*', 'syria\\w*', 'lebanon', 'yemen', 'houthis?', 'venezuela\\w*', 'north korea', 'pakistan\\w*', 'afghanistan', 'taliban', 'africa\\w*', 'sudan\\w*', 'europe\\w*', 'kremlin', 'white house', 'washington', 'beijing', 'moscow', 'trump', 'putin', 'xi jinping', 'g7', 'brics', 'asean', 'quad', 'indo-pacific', 'middle east', 'gulf states?', 'refugees?', 'terror\\w*', 'hamas', 'hezbollah', 'peace', 'democrac\\w*', 'authoritarian\\w*', 'geopolitical', 'superpowers?', 'great powers?', 'secretary-general', 'hegemony', 'arms', 'defen[cs]e', 'parliament', 'opposition', 'protests?']);
const ECON_RX = RX(['econom\\w*', 'inflation', 'interest rates?', 'central banks?', 'federal reserve', 'fed', 'rbi', 'monetary', 'fiscal', 'budgets?', 'gdp', 'growth', 'recession', 'trade', 'tariffs?', 'exports?', 'imports?', 'debt', 'deficits?', 'currenc(?:y|ies)', 'rupee', 'dollar', 'yuan', 'oil', 'opec', 'energy', 'markets?', 'invest\\w*', 'imf', 'world bank', 'wto', 'jobs', 'unemployment', 'wages?', 'supply chains?', 'manufactur\\w*', 'banks?', 'banking', 'tax\\w*', 'subsid\\w*', 'prices?', 'stocks?', 'finance', 'financial', 'capital', 'fdi', 'g20', 'commodit\\w*', 'industr\\w*', 'bonds?', 'crypto\\w*', 'stablecoins?', 'gst', 'sebi', 'pensions?', 'poverty', 'inequality', 'productivity']);
const TECH_RX = RX(['ai', 'a\\.i\\.', 'artificial intelligence', 'chips?', 'semiconductors?', 'tech', 'technolog\\w*', 'software', 'digital', 'data', 'cyber\\w*', 'internet', 'platforms?', 'startups?', 'apple', 'google', 'microsoft', 'openai', 'nvidia', 'amazon', '5g', '6g', 'cloud', 'algorithm\\w*', 'robot\\w*', 'quantum', 'smartphones?', 'apps?', 'online', 'social media', 'chatbots?', 'llms?', 'satellites?', 'space', 'upi', 'fintech', 'deepfakes?', 'privacy', 'tiktok', 'x\\.com', 'telecom\\w*']);
const IT_RX = /\bIT\b(?=\s+(?:sector|services|industry|firms?|companies|majors?|jobs|exports?|stocks?))/g; // "IT" as in Infosys/TCS — case-sensitive
const INDIA_RX = /\b(?:india|indian|indians|new delhi|delhi|modi|bharat)\b/i;
const NOT_ANALYSIS_RX = /\b(?:podcast|quiz|newsletter|live updates?|liveblog|live:|breaking|latest updates?|in pictures|photos?:|video:|watch:|most[- ]read|top \d+ (?:most|articles)|week in review|daily briefing|news ?wrap|at a glance|what we know|key takeaways|fact[- ]check|timeline:|explainer|explained:|webinar|book review|obituary|letters? to the editor|crossword|horoscope|recipe)(?!\w)/i;
// Words that mark a big event — they lift a story's significance.
const BIG_RX = RX(['wars?', 'invasion', 'ceasefire', 'nuclear', 'sanctions?', 'tariffs?', 'trade war', 'elections?', 'coup', 'summits?', 'recession', 'rate cuts?', 'rate hikes?', 'crisis', 'collapse', 'default', 'treaty', 'g20', 'g7', 'brics', 'opec', 'security council', 'escalat\\w*', 'attacks?', 'airstrikes?', 'strikes?', 'blockade', 'deal', 'agreement', 'export controls?', 'ban', 'budget', 'regulation', 'shutdown', 'impeach\\w*', 'conflicts? to watch', 'risks? of 20\\d\\d']);

function count(rx, s) { const m = String(s || '').match(rx); return m ? m.length : 0; }
// Which lane a piece belongs to (or null when it isn't about these topics).
export function laneOf(title, intro, src) {
    const t = String(title || ''), i = String(intro || '');
    const sc = {
        world: count(WORLD_RX, t) * 2 + count(WORLD_RX, i),
        econ: count(ECON_RX, t) * 2 + count(ECON_RX, i),
        tech: (count(TECH_RX, t) + count(IT_RX, t)) * 2 + count(TECH_RX, i) + count(IT_RX, i),
    };
    const allowed = src && src.lanes ? src.lanes : ['world', 'econ', 'tech'];
    let best = null, bv = 0;
    for (const l of ['world', 'econ', 'tech']) if (allowed.includes(l) && sc[l] > bv) { best = l; bv = sc[l]; }
    const home = src && src.lane && allowed.includes(src.lane) ? src.lane : null;
    if (home && sc[home] > 0 && sc[home] >= bv - 1) return home;   // a source's home lane wins a close call (Rest of World → tech)
    if (bv >= 2) return best;                                        // a topic word in the title, or two in the intro
    if (bv === 1 && home) return home;
    return null;
}

// Turn one parsed feed into stored items for a source. Returns { items, skipped }.
export function itemsFromFeed(parsed, src, now = Date.now()) {
    const out = [], skipped = { notAnalysis: 0, offTopic: 0, india: 0, old: 0, badLink: 0 };
    for (const p of parsed) {
        const link = cleanLink(p.link, src.hosts);
        if (!link) { skipped.badLink++; continue; }
        const path = new URL(link).pathname.toLowerCase();
        if (src.keep && !src.keep.some(k => path.includes(k))) { skipped.notAnalysis++; continue; }
        if (src.drop && src.drop.some(k => path.includes(k))) { skipped.notAnalysis++; continue; }
        if (/\/(?:video|videos|podcasts?|gallery|live|liveblog|news|latest-news|breaking-news)\//.test(path) && !/\/news-analysis\//.test(path) || NOT_ANALYSIS_RX.test(p.title)) { skipped.notAnalysis++; continue; }
        const at = Date.parse(p.date) || now;
        if (now - at > KEEP_DAYS * 864e5) { skipped.old++; continue; }
        const intro = shortIntro(p.desc);
        const lane = laneOf(p.title, intro + ' ' + (p.cats || []).join(' '), src);
        if (!lane) { skipped.offTopic++; continue; }
        if (lane === 'world' && INDIA_RX.test(p.title + ' ' + intro)) { skipped.india++; continue; }
        out.push({ id: hashId(link), src: src.id, title: p.title.slice(0, 300), link, at: Math.min(at, now), intro, lane });
    }
    return { items: out, skipped };
}

// ---------- grouping pieces about the same story ----------
const STOP = new Set('the a an and or but of to in on for with at by from as is are was were be been being it its this that these those has have had not no will would can could should may might than then there their they them his her he she we you our your who whom which what when where why how all any more most other some such only own same so too very just over after before about into through during against between under again further once also new says said say why how what us—'.split(/\s+/));
const KEEP2 = new Set(['eu', 'uk', 'un', 'ai', 'g7', 'us', 'it']);
const DEMONYM = { russian: 'russia', russians: 'russia', ukrainian: 'ukraine', ukrainians: 'ukraine', chinese: 'china', israeli: 'israel', israelis: 'israel', iranian: 'iran', iranians: 'iran', european: 'europe', europeans: 'europe', indian: 'india', indians: 'india', pakistani: 'pakistan', syrian: 'syria', palestinian: 'palestine', palestinians: 'palestine', japanese: 'japan', korean: 'korea', taiwanese: 'taiwan', venezuelan: 'venezuela', german: 'germany', french: 'france', saudi: 'saudi', turkish: 'turkey', african: 'africa', tariff: 'tariff', tariffs: 'tariff' };
export function tokens(text) {
    const s = String(text || '')
        .replace(/\bU\.S\.(?:A\.)?|\bUSA\b|\bUnited States\b|\bAmerica(?:n|ns)?\b/g, ' usa ')
        .replace(/\bU\.K\.|\bBritain\b|\bBritish\b/g, ' uk ')
        .replace(/\bA\.I\./g, ' ai ')
        .toLowerCase().replace(/[’']s\b/g, '').replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/-/g, ' ');
    const out = [];
    for (let w of s.split(/\s+/)) {
        if (!w || STOP.has(w) || (w.length < 3 && !KEEP2.has(w))) continue;
        if (w === 'us') continue;
        w = DEMONYM[w] || w;
        if (w.length > 4 && w.endsWith('ies')) w = w.slice(0, -3) + 'y';
        else if (w.length > 4 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1);
        out.push(w);
    }
    return out;
}
// Single-link grouping: two pieces are the same story when their titles (and the start of their intros)
// share enough rare words.
export function groupStories(items) {
    const docs = items.map(it => {
        const t = new Set(tokens(it.title)), all = new Set([...t, ...tokens(it.intro).slice(0, 30)]);
        return { it, t, all };
    });
    const df = new Map(); for (const d of docs) for (const w of d.all) df.set(w, (df.get(w) || 0) + 1);
    const N = Math.max(2, docs.length), idf = w => Math.log(1 + N / (df.get(w) || 1));
    const parent = docs.map((_, i) => i), find = i => parent[i] === i ? i : (parent[i] = find(parent[i]));
    for (let i = 0; i < docs.length; i++) for (let j = i + 1; j < docs.length; j++) {
        const a = docs[i], b = docs[j];
        if (a.it.src === b.it.src && a.it.link === b.it.link) { parent[find(j)] = find(i); continue; }
        if (Math.abs((a.it.at || 0) - (b.it.at || 0)) > 7 * 864e5) continue;
        let tShared = 0, tW = 0; for (const w of a.t) if (b.t.has(w)) { tShared++; tW += idf(w); }
        let aShared = 0, aW = 0; for (const w of a.all) if (b.all.has(w)) { aShared++; aW += idf(w); }
        const sumA = [...a.all].reduce((s, w) => s + idf(w), 0), sumB = [...b.all].reduce((s, w) => s + idf(w), 0);
        const overlap = aW / Math.max(1e-9, Math.min(sumA, sumB));
        const titleOverlap = tShared / Math.max(1, Math.min(a.t.size, b.t.size));
        if ((tShared >= 2 && titleOverlap >= 0.4 && (tW >= 3 || tShared >= 3)) || (aShared >= 4 && overlap >= 0.3 && tShared >= 1)) parent[find(j)] = find(i);
    }
    const groups = new Map();
    docs.forEach((d, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(d.it); });
    return [...groups.values()];
}

// ---------- significance ----------
const SRC = Object.fromEntries(WORLD_SOURCES.map(s => [s.id, s]));
export function srcName(id) { return (SRC[id] && SRC[id].name) || id; }
export function storyKey(group) { return group.map(x => x.id).sort()[0]; }
export function scoreStory(group) {
    const srcs = [...new Set(group.map(x => x.src))];
    const weight = Math.max(...srcs.map(s => (SRC[s] && SRC[s].weight) || 1));
    const big = new Set(); for (const x of group) for (const m of String(x.title).match(BIG_RX) || []) big.add(m.toLowerCase().replace(/s$/, ''));
    const score = 3 * (srcs.length - 1) + weight + Math.min(3, big.size) * 0.75;
    return { sources: srcs.length, weight, big: big.size, score: Math.round(score * 100) / 100 };
}
// Build the week's digest from stored items. ai: { [storyKey]: { s: 0–10, why } } from Gemini (optional).
export function buildDigest(items, ai = {}) {
    // Only sources still in the list count (items saved from a removed source are ignored).
    const stories = groupStories((items || []).filter(x => SRC[x.src])).map(g => {
        const lead = g.slice().sort((a, b) => (((SRC[b.src] || {}).weight || 1) - ((SRC[a.src] || {}).weight || 1)) || ((b.intro || '').length - (a.intro || '').length))[0];
        const lanes = {}; for (const x of g) lanes[x.lane] = (lanes[x.lane] || 0) + 1;
        const lane = Object.entries(lanes).sort((a, b) => b[1] - a[1] || (a[0] === lead.lane ? -1 : 1))[0][0];
        const sc = scoreStory(g), key = storyKey(g), r = ai ? (ai[key] || g.map(x => ai[x.id]).find(Boolean)) : null;
        const sig = r && Number.isFinite(Number(r.s)) ? Number(r.s) >= AI_MIN : (sc.sources >= 2 || sc.score >= SIG_SINGLE);
        return {
            key, lane, sig, score: r && Number.isFinite(Number(r.s)) ? Number(r.s) + sc.score / 10 : sc.score, sources: sc.sources, ai: r ? { s: Number(r.s), why: r.why || '' } : null,
            lead: { id: lead.id, src: lead.src, srcName: srcName(lead.src), title: lead.title, link: lead.link, intro: lead.intro, at: lead.at },
            also: g.filter(x => x !== lead).sort((a, b) => a.at - b.at).map(x => ({ id: x.id, src: x.src, srcName: srcName(x.src), title: x.title, link: x.link, at: x.at })),
            at: Math.max(...g.map(x => x.at || 0)),
        };
    });
    stories.sort((a, b) => (Number(b.sig) - Number(a.sig)) || (b.score - a.score) || (b.at - a.at));
    // Keep the list short: the top MAX_PER_LANE per lane stay important, the rest move to "Show all".
    const perLane = {};
    for (const s of stories) if (s.sig && (perLane[s.lane] = (perLane[s.lane] || 0) + 1) > MAX_PER_LANE) s.sig = false;
    stories.sort((a, b) => (Number(b.sig) - Number(a.sig)) || (b.score - a.score) || (b.at - a.at));
    return { stories, significant: stories.filter(s => s.sig).length, total: stories.length };
}

// Merge freshly fetched items into the stored ones (dedupe by id; keep the newest copy's text).
export function mergeItems(stored, fresh, now = Date.now()) {
    const m = new Map((stored || []).map(x => [x.id, x]));
    for (const x of fresh || []) m.set(x.id, Object.assign({}, m.get(x.id) || {}, x));
    return [...m.values()].filter(x => now - (x.at || 0) <= KEEP_DAYS * 864e5).sort((a, b) => b.at - a.at);
}

// Stories that Gemini hasn't rated yet (none of their pieces has a rating).
export function unratedStories(digest, ai = {}) {
    return digest.stories.filter(s => ![s.lead.id, ...s.also.map(a => a.id)].some(id => ai[id]));
}
export function geminiPrompt(stories) {
    const list = stories.map(s => ({ k: s.key, lane: s.lane, source: s.lead.srcName, title: s.lead.title, intro: s.lead.intro, alsoAnalysedBy: s.also.map(a => `${a.srcName}: ${a.title}`) }));
    return `You pick the week's must-read analysis for a reader in India who follows international politics, geopolitics, the economy (India and the world) and technology/IT (India and the world). Indian domestic politics is out of scope.

Rate how significant each story below is, from 0 to 10:
- 9–10: a historic or very major development (a war starting or ending, a major summit or deal, a global market shock, a landmark ruling or law).
- 7–8: one of the most important stories of the week; an informed person should understand it.
- 4–6: useful but niche, regional, or a long-term trend piece without a news hook.
- 0–3: minor, soft, lifestyle, or not really about these topics.
Several sources analysing the same story is a sign of importance.

For each, also write "why": one plain-English sentence (max 25 words) on why it matters, with the India angle when there is one.

Reply with only a JSON array: [{"k": "<k>", "s": <0-10>, "why": "<sentence>"}], one object per story, same k values.

Stories:
${JSON.stringify(list)}`;
}
export function parseGeminiReply(text) {
    let t = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
    const a = t.indexOf('['), b = t.lastIndexOf(']');
    if (a < 0 || b < a) return [];
    try { const arr = JSON.parse(t.slice(a, b + 1)); return Array.isArray(arr) ? arr.filter(x => x && x.k != null && Number.isFinite(Number(x.s))).map(x => ({ k: String(x.k), s: Math.max(0, Math.min(10, Number(x.s))), why: String(x.why || '').slice(0, 240) })) : []; }
    catch (e) { return []; }
}
