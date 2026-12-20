// Editorials feature — edit this file to change feeds or summary-site links.
// Used by both the server (/api/editorials) and the app (Editorials page).
//
// RULES (do not change): only headlines, a short RSS intro (≤ INTRO_MAX chars) and links are stored.
// Never store full article text or full summaries, and never bypass a paywall.

export const EDITORIALS_TIMEZONE = 'Asia/Kolkata';
export const INTRO_MAX = 200;          // characters kept from the RSS description (about 2 lines)
export const MAX_ITEMS_PER_DAY = 30;   // per section, per date

// Sections shown on the Editorials page, in order.
//   rss         — feed URLs tried in order; leave [] for a link-only section
//   allowedHosts— links from the feed must be on one of these hosts (safety check)
//   linkPattern — optional: keep only feed links whose path contains this (or one of these)
//   linkExclude — optional: drop feed links whose path contains any of these
//   titleMatch  — optional: keep only items whose title contains this
//   titleStrip  — optional: regex (source text) removed from titles, e.g. a " | Site" ending
//   onlyDays    — optional: weekdays the section appears on (0 = Sunday); hidden on other days
//   pageLink    — the site's own editorial page (shown on every section; the only thing shown if rss is empty)
//   summaries   — show the [Free Summary] menu on this section's items
//   listPage    — no feed: read article links from this page (links containing listPattern), newest maxNew
//   reader      — offer "Read here": the full text in Hisab's reader, fetched on request (admins only, never stored)
export const EDITORIAL_SOURCES = [
    {
        id: 'hindu-editorial',
        name: 'The Hindu – Editorial',
        rss: ['https://www.thehindu.com/opinion/editorial/feeder/default.rss'],
        allowedHosts: ['thehindu.com'],
        linkPattern: '/opinion/editorial/',
        pageLink: 'https://www.thehindu.com/opinion/editorial/',
        summaries: true,
    },
    {
        id: 'hindu-oped',
        name: 'The Hindu – Op-Ed',
        rss: ['https://www.thehindu.com/opinion/op-ed/feeder/default.rss'],
        allowedHosts: ['thehindu.com'],
        linkPattern: '/opinion/op-ed/',
        pageLink: 'https://www.thehindu.com/opinion/op-ed/',
        summaries: true,
    },
    {
        id: 'hindu-profile',
        name: 'The Hindu – Sunday Profile',
        // The weekly profiles ("Name | angle") go up on Saturday night for Sunday's paper. The feed also
        // carries author pages, photo stories, books and videos, so only "Name | angle" articles are kept.
        rss: ['https://www.thehindu.com/profile/feeder/default.rss'],
        allowedHosts: ['thehindu.com'],
        linkPattern: ['/news/', '/profile/'],
        linkExclude: ['/profile/photographers/', '/profile/author/', '/books/', '/videos/'],
        titleMatch: ' | ',
        onlyDays: [0],                 // Sunday only (0 = Sunday)
        pageLink: 'https://www.thehindu.com/profile/',
        summaries: false,
    },
    {
        id: 'madhyamam-editorial',
        name: 'Madhyamam – Editorial',
        lang: 'ml',
        // Madhyamam has no feed, and its site answers every automated fetch with Amazon's bot challenge
        // (an empty HTTP 202, checked Dec 2026), so headlines come from Google News' search feed for its
        // editorial section. Links open the story through Google News; there's no in-app reader.
        rss: ['https://news.google.com/rss/search?q=site:madhyamam.com/opinion/editorial&hl=ml&gl=IN&ceid=IN:ml'],
        allowedHosts: ['news.google.com'],
        titleStrip: '\\s*\\|\\s*Madhyamam(\\s*-\\s*Madhyamam)?\\s*$',
        pageLink: 'https://www.madhyamam.com/opinion/editorial',
        pageLinkLabel: 'Open on Madhyamam',
        summaries: false,
    },
];

// The Hindu posts the next morning's print editorials online late the night before (about 11:30 PM IST).
// Items posted at or after this hour (IST) are filed under the next day, so "Today" shows today's paper.
export const EDITION_ROLLOVER_HOUR = 20;

// Free summary sites shown in the [Free Summary] menu (The Hindu items only).
// In url, {d} {month} {yyyy} are filled with the edition date, e.g. 18 / december / 2026.
// Dated pages usually go up by mid-morning IST. Checked Dec 2026 (99notes was dropped: no posts since Jan 2025).
export const SUMMARY_LINKS = [
    { name: 'Vajiram Daily Editorial Analysis', url: 'https://vajiramandravi.com/current-affairs/daily-editorial-analysis-{d}-{month}-{yyyy}/' },
    { name: 'Legacy IAS Editorial Analysis', url: 'https://www.legacyias.com/editorials-opinions-analysis-for-upsc-{d}-{month}-{yyyy}/' },
    { name: 'CivilsDaily Op-ed', url: 'https://www.civilsdaily.com/type/oped-snap/' },
];

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
// Fill a summary-link template for an edition date (YYYY-MM-DD).
export function summaryUrl(template, dateKey) {
    const [y, m, d] = String(dateKey || '').split('-').map(Number);
    if (!y || !m || !d) return template.replace(/\{(d|month|yyyy)\}-?/g, '');
    return template.replace(/\{d\}/g, String(d)).replace(/\{month\}/g, MONTHS[m - 1]).replace(/\{yyyy\}/g, String(y));
}
