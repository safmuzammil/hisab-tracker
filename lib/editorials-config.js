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
//   pageLink    — the site's own editorial page (shown on every section; the only thing shown if rss is empty)
//   summaries   — show the [Free Summary] menu on this section's items
export const EDITORIAL_SOURCES = [
    {
        id: 'hindu-editorial',
        name: 'The Hindu – Editorial',
        rss: ['https://www.thehindu.com/opinion/editorial/feeder/default.rss'],
        allowedHosts: ['thehindu.com'],
        pageLink: 'https://www.thehindu.com/opinion/editorial/',
        summaries: true,
    },
    {
        id: 'hindu-oped',
        name: 'The Hindu – Op-Ed',
        rss: ['https://www.thehindu.com/opinion/op-ed/feeder/default.rss'],
        allowedHosts: ['thehindu.com'],
        pageLink: 'https://www.thehindu.com/opinion/op-ed/',
        summaries: true,
    },
    {
        id: 'madhyamam-editorial',
        name: 'Madhyamam – Editorial',
        lang: 'ml',
        // No public RSS feed for Madhyamam's editorial section was found (Dec 2026).
        // If one appears, put its URL here and it will be fetched like the others.
        rss: [],
        allowedHosts: ['madhyamam.com'],
        pageLink: 'https://www.madhyamam.com/opinion/editorial',
        pageLinkLabel: 'Open Madhyamam Editorial',
        summaries: false,
    },
];

// Free summary sites shown in the [Free Summary] menu (The Hindu items only).
export const SUMMARY_LINKS = [
    { name: '99notes', url: 'https://www.99notes.in/current-affairs/the-hindu' },
    { name: 'CivilsDaily Op-ed', url: 'https://www.civilsdaily.com/type/oped-snap/' },
    { name: 'Vajiram Daily Editorial Analysis', url: 'https://vajiramandravi.com/current-affairs/' },
];
