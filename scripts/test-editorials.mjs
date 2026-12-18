// Live check of the Editorials feeds — fetches and parses the real RSS feeds and prints what would be saved.
// Does NOT write to Firestore and needs no keys.   Run:  node scripts/test-editorials.mjs
import { EDITORIAL_SOURCES } from '../lib/editorials-config.js';
import { fetchSource } from '../api/editorials.js';
import { dateKeyInTz } from '../lib/editorials.js';

let failed = 0;
for (const src of EDITORIAL_SOURCES) {
    console.log(`\n=== ${src.name} ===`);
    if (!(src.rss || []).length) { console.log(`  (no RSS feed — app shows a link: ${src.pageLink})`); continue; }
    try {
        const { items, url } = await fetchSource(src);
        console.log(`  OK  ${url}  →  ${items.length} items`);
        for (const it of items.slice(0, 3)) {
            console.log(`  • [${it.pubDate ? dateKeyInTz(it.pubDate) : 'no date'}] ${it.title}`);
            console.log(`    ${it.intro || '(no intro)'}  (${it.intro.length} chars)`);
            console.log(`    ${it.link}`);
        }
    } catch (e) { failed++; console.log(`  FAILED  ${e.message}`); }
}
process.exit(failed ? 1 : 0);
