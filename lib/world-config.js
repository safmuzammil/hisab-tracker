// "This week" — analysis and opinion on world politics, the economy and tech.
// Used by the server (/api/world) and the app (Read → This week).
//
// RULES (do not change): only headlines, a short intro (≤ INTRO_MAX chars) and links are stored.
// Never store full article text, and never bypass a paywall.
//
// Lanes:
//   world — international politics & geopolitics. Pieces mainly about India are left out
//           (The Hindu editorials cover India).
//   econ  — the economy, trade, sanctions, energy: India and the world.
//   tech  — IT, AI, chips, the internet: India and the world.

export const WORLD_TIMEZONE = 'Asia/Kolkata';
export const INTRO_MAX = 220;
export const KEEP_DAYS = 15;          // items older than this are dropped
export const STALE_MINUTES = 180;     // the server refetches the feeds when the week's data is older than this

export const LANES = [
    { id: 'world', name: 'World politics & geopolitics', icon: '🌍' },
    { id: 'econ', name: 'Economy, trade & energy', icon: '💹' },
    { id: 'tech', name: 'Tech & IT', icon: '💻' },
];

// Sources. Every one publishes analysis/opinion, or is filtered to its analysis sections with `keep`.
//   rss     — feed URLs tried in order
//   hosts   — article links must be on one of these hosts (safety check)
//   keep    — only links whose path contains one of these (analysis sections); omit to keep all
//   drop    — links whose path contains one of these are skipped
//   weight  — how much one piece from this source counts toward a story's significance
//   lanes   — only these lanes are taken from this source (omit for all)
//   lane    — when the topic words are unclear, put pieces in this lane
//   note    — shown under the source name in the app
export const WORLD_SOURCES = [
    { id: 'ps', name: 'Project Syndicate', rss: ['https://www.project-syndicate.org/rss'], hosts: ['project-syndicate.org'], weight: 2, note: 'a few free articles a month' },
    // CFR: expert articles and reports only (backgrounders and In Briefs are explainers of the news).
    { id: 'cfr', name: 'Council on Foreign Relations', rss: ['https://www.cfr.org/feed'], hosts: ['cfr.org'], weight: 2,
        keep: ['/articles/', '/reports/', '/blog/', '/expert-brief/'], drop: ['/podcasts/', '/event/', '/news-releases/', '/backgrounders/', '/in-brief/'] },
    { id: 'lowy', name: 'Lowy Institute – The Interpreter', rss: ['https://www.lowyinstitute.org/the-interpreter/rss.xml'], hosts: ['lowyinstitute.org'], weight: 1.5 },
    { id: 'conv', name: 'The Conversation', rss: ['https://theconversation.com/global/articles.atom'], hosts: ['theconversation.com'], weight: 1 },
    { id: 'aje', name: 'Al Jazeera – Opinion & analysis', rss: ['https://www.aljazeera.com/xml/rss/all.xml'], hosts: ['aljazeera.com'], weight: 1,
        keep: ['/opinions/', '/news-analysis/'] },
    // Rest of World was removed (Dec 2026): it is mostly reporting, and Saf wants analysis and opinion only.
    // India: economy and tech opinion only. (Indian Express Explained was removed: explainers of the news, not analysis.)
    { id: 'bl', name: 'BusinessLine – Opinion', rss: ['https://www.thehindubusinessline.com/opinion/feeder/default.rss'], hosts: ['thehindubusinessline.com'], weight: 1, lanes: ['econ', 'tech'], lane: 'econ' },
    { id: 'mint', name: 'Mint – Opinion', rss: ['https://www.livemint.com/rss/opinion'], hosts: ['livemint.com'], weight: 1, lanes: ['econ', 'tech'], lane: 'econ' },
];

// Only the most important analysis is shown (Saf: "only very important").
// A story counts when two or more sources analyse it in the same week, or when one strong source
// covers a big event (score ≥ SIG_SINGLE). With a Gemini key on the server, Gemini's 0–10 rating
// decides instead (≥ AI_MIN). At most MAX_PER_LANE stories per lane are shown; the rest go under "Show all".
export const SIG_SINGLE = 4;
export const AI_MIN = 8;
export const MAX_PER_LANE = 4;
