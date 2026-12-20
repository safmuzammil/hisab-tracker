// Editorials: RSS parsing and cleaning helpers. No network, no Firebase — shared by the API and tests.
// Keeps ONLY title, link, publish date, source and a short intro. Never full article text.
import { INTRO_MAX, EDITORIALS_TIMEZONE, MAX_ITEMS_PER_DAY, EDITION_ROLLOVER_HOUR } from './editorials-config.js';

// YYYY-MM-DD for a moment in a time zone (default IST).
export function dateKeyInTz(when = Date.now(), tz = EDITORIALS_TIMEZONE) {
    const d = when instanceof Date ? when : new Date(when);
    const p = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
    const get = t => p.find(x => x.type === t).value;
    return `${get('year')}-${get('month')}-${get('day')}`;
}
export const isDateKey = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…', zwj: '\u200D', zwnj: '\u200C' };
export function decodeEntities(s) {
    return String(s || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
        if (e[0] === '#') {
            const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
            try { return Number.isFinite(n) && n > 0 ? String.fromCodePoint(n) : m; } catch { return m; }
        }
        return NAMED[e.toLowerCase()] ?? m;
    });
}
const unCdata = s => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
const stripTags = s => s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ');

// Plain text from an RSS field: CDATA, HTML (even entity-escaped HTML) and entities removed; Malayalam kept as is.
export function cleanText(raw) {
    let s = stripTags(unCdata(raw));
    s = decodeEntities(s);
    if (/<[a-z/!][^>]*>/i.test(s)) s = decodeEntities(stripTags(s)); // description was escaped HTML
    return s.replace(/[\u00A0\s]+/g, ' ').trim();
}

// Cut to max characters at a word boundary (never mid-word, so Malayalam conjuncts stay intact).
export function trimIntro(text, max = INTRO_MAX) {
    const s = String(text || '').trim();
    if (s.length <= max) return s;
    let cut = s.slice(0, max);
    const sp = cut.lastIndexOf(' ');
    if (sp > max * 0.5) cut = cut.slice(0, sp);
    return cut.replace(/[\s,;:.\-–—]+$/, '') + '…';
}

function tag(block, name) {
    const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, 'i'));
    return m ? m[1] : '';
}

export function safeLink(raw, allowedHosts = []) {
    try {
        const u = new URL(cleanText(raw));
        if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
        const host = u.hostname.toLowerCase();
        if (allowedHosts.length && !allowedHosts.some(h => host === h || host.endsWith('.' + h))) return '';
        u.protocol = 'https:';
        return u.toString();
    } catch { return ''; }
}

// Parse RSS 2.0 or Atom. Returns [{ title, link, pubDate (ISO|null), source, intro }].
// Does a link belong to the source's own section (its linkPattern, if it has one)?
export function linkFits(link, source) {
    if (!source) return true;
    let path; try { path = new URL(link).pathname; } catch { return false; }
    const want = [].concat(source.linkPattern || []), skip = [].concat(source.linkExclude || []);
    if (want.length && !want.some(p => path.includes(p))) return false;
    return !skip.some(p => path.includes(p));
}
// Is this edition date (YYYY-MM-DD) one of the source's days? Sources without onlyDays appear every day.
export function onSourceDay(dateKey, source) {
    if (!source || !(source.onlyDays || []).length) return true;
    return source.onlyDays.includes(new Date(dateKey + 'T00:00:00Z').getUTCDay());
}
const titleKey = t => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim();

export function parseFeed(xml, source) {
    const text = String(xml || '');
    const blocks = [...text.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)].map(m => m[0]);
    const atom = !blocks.length ? [...text.matchAll(/<entry[\s>][\s\S]*?<\/entry>/gi)].map(m => m[0]) : [];
    if (!blocks.length && !atom.length && !/<(rss|feed|rdf:RDF)[\s>]/i.test(text)) throw new Error('Response is not an RSS/Atom feed');
    const out = [];
    for (const b of blocks.length ? blocks : atom) {
        let title = cleanText(tag(b, 'title'));
        if (source.titleStrip) title = title.replace(new RegExp(source.titleStrip, 'i'), '').trim();
        title = title.slice(0, 300);
        if (source.titleMatch && !title.includes(source.titleMatch)) continue;
        let linkRaw = tag(b, 'link');
        if (!linkRaw) { const h = b.match(/<link[^>]*href="([^"]+)"/i); linkRaw = h ? h[1] : ''; }
        if (!linkRaw) { const g = tag(b, 'guid'); if (/^\s*(<!\[CDATA\[)?\s*https?:/i.test(g)) linkRaw = g; }
        const link = safeLink(linkRaw, source.allowedHosts || []);
        if (!title || !link || !linkFits(link, source)) continue;
        const dRaw = cleanText(tag(b, 'pubDate') || tag(b, 'published') || tag(b, 'updated') || tag(b, 'dc:date'));
        const d = dRaw ? new Date(dRaw) : null;
        const intro = trimIntro(cleanText(tag(b, 'description') || tag(b, 'summary')));
        if (out.some(o => titleKey(o.title) === titleKey(title))) continue;   // same story listed twice
        out.push({ title, link, pubDate: d && !isNaN(d) ? d.toISOString() : null, source: source.id, intro });
    }
    return out;
}

// Decode a fetched body using the charset from the header or XML prolog (UTF-8 by default).
export function decodeBody(buf, contentType = '') {
    const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    let cs = (/charset=([\w-]+)/i.exec(contentType) || [])[1];
    if (!cs) cs = (/<\?xml[^>]*encoding=["']([\w-]+)["']/i.exec(new TextDecoder('latin1').decode(bytes.slice(0, 200))) || [])[1];
    try { return new TextDecoder((cs || 'utf-8').toLowerCase()).decode(bytes); }
    catch { return new TextDecoder('utf-8').decode(bytes); }
}

// The paper's date an item belongs to: its IST publish date, or the next day if posted late in the evening.
export function editionKey(pubDate, rolloverHour = EDITION_ROLLOVER_HOUR) {
    const t = Date.parse(pubDate);
    return dateKeyInTz(t + (24 - rolloverHour) * 3600e3);
}

// Group items by edition date (IST); items without a date go to fallbackKey.
export function groupByDate(items, fallbackKey) {
    const by = {};
    for (const it of items) {
        const k = it.pubDate ? editionKey(it.pubDate) : fallbackKey;
        (by[k] ||= []).push(it);
    }
    return by;
}

// Merge new items into stored ones for a day: dedupe by link (newer copy wins), newest first, capped.
export function mergeItems(existing = [], incoming = []) {
    const map = new Map(existing.map(i => [i.link, i]));
    for (const i of incoming) {
        const twin = [...map.values()].find(o => o.link !== i.link && titleKey(o.title) === titleKey(i.title));
        if (twin) map.delete(twin.link);   // same headline under a new link: keep the newer copy
        map.set(i.link, { ...map.get(i.link), ...i });
    }
    return [...map.values()]
        .sort((a, b) => String(b.pubDate || '').localeCompare(String(a.pubDate || '')))
        .slice(0, MAX_ITEMS_PER_DAY);
}

// ---------- Pages without a feed (Madhyamam) ----------
// Article links on a section page, in page order (newest first), deduplicated.
export function listPageLinks(html, src) {
    const base = new URL(src.listPage);
    const out = [];
    for (const m of String(html || '').matchAll(/href="([^"#?]+)"/g)) {
        let u; try { u = new URL(decodeEntities(m[1]), base); } catch { continue; }
        if (!u.pathname.includes(src.listPattern) || !/-\d{5,}\/?$/.test(u.pathname)) continue;
        const link = safeLink(u.origin + u.pathname, src.allowedHosts || []);
        if (link && !out.includes(link)) out.push(link);
    }
    return out;
}
// The NewsArticle JSON-LD of an article page: { title, pubDate, intro, body } (body is plain text).
export function articleMeta(html) {
    for (const m of String(html || '').matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
        let j; try { j = JSON.parse(m[1]); } catch { continue; }
        for (const x of [].concat(j['@graph'] || j)) {
            if (!x || !/Article/.test(String(x['@type']))) continue;
            const title = cleanText(x.headline || '').replace(/\s*\|\s*Madhyamam\s*$/i, '');
            const d = x.datePublished ? new Date(x.datePublished) : null;
            if (!title) continue;
            return { title, pubDate: d && !isNaN(d) ? d.toISOString() : null, intro: trimIntro(cleanText(x.description || '')), body: cleanText(x.articleBody || '') };
        }
    }
    return null;
}
// One stored item (title, link, date, short intro) for an article page.
export function itemFromArticle(html, link, src) {
    const a = articleMeta(html);
    if (!a) return null;
    return { title: a.title.slice(0, 300), link, pubDate: a.pubDate, source: src.id, intro: a.intro || trimIntro(a.body) };
}
// The article's paragraphs, for the in-app reader only (never stored). Takes <p>/<blockquote> blocks
// whose text is part of the article body, so menus and scripts on the page are left out.
export function articleParagraphs(html, body) {
    const norm = s => s.replace(/[\s\u200c\u200d]+/g, '');
    const nb = norm(body || '');
    const out = [];
    // Scripts on the page can contain "<p>" in their text, so drop them first.
    const page = String(html || '').replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, ' ');
    for (const m of page.matchAll(/<(p|blockquote)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)) {
        const t = cleanText(m[2]);
        if (t.length < 2) continue;
        const k = norm(t).slice(0, 60);
        if (nb && k && nb.includes(k) && !out.includes(t)) out.push(t);
    }
    // A pull quote repeats part of a paragraph: keep only the full paragraph.
    const full = out.filter((x, i) => !out.some((y, j) => j !== i && y.length > x.length && norm(y).includes(norm(x))));
    if (full.length) return full;
    // Fallback: split the plain body into paragraphs of a few sentences.
    const sentences = String(body || '').split(/(?<=[.!?])\s+/);
    for (let i = 0; i < sentences.length; i += 4) out.push(sentences.slice(i, i + 4).join(' '));
    return out.filter(Boolean);
}
