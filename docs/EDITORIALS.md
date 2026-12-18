# Editorials

A daily page (menu → **Editorials**) with The Hindu Editorial, The Hindu Op-Ed and Madhyamam's editorial:
headline, a 2-line RSS intro, the date, **Read Full Article**, and a **Free Summary** menu for The Hindu items.

Only the headline, link, publish date, source and the RSS description cut to 200 characters are stored.
No full articles, no full summaries, no paywall workarounds.

## Where things are
| File | What it does |
|---|---|
| `lib/editorials-config.js` | **Edit this** — feed URLs, sections, and the Free Summary links |
| `lib/editorials.js` | RSS parsing: strips HTML, decodes entities (Malayalam safe), trims intros |
| `api/editorials.js` | Server: reads the cache, admin refresh, daily scheduled refresh |
| `vercel.json` | Vercel Cron: runs the refresh daily at 01:00 UTC (6:30 AM IST) |
| `scripts/test-editorials.mjs` | Live check of the real feeds — prints sample output, writes nothing |

Data lives in Firestore: `editorials/{YYYY-MM-DD}` and `editorialsMeta/status`. Only the server (Admin SDK)
reads or writes them; `firestore.rules` already blocks clients from both, so no rules change is needed.

## Turn it on
1. **Vercel → Project → Settings → Environment Variables**
   - `ADMIN_EMAILS` = your Google sign-in email (comma-separate several). Only these accounts see **Refresh**.
   - `CRON_SECRET` and `FIREBASE_SERVICE_ACCOUNT` — already set for reminders; nothing new.
2. Push to GitHub; Vercel deploys. The `vercel.json` cron is picked up automatically
   (check **Vercel → Project → Settings → Cron Jobs**). Vercel sends `Authorization: Bearer <CRON_SECRET>` itself.
   - On the Hobby plan Vercel runs a daily cron at some point **within** the hour, i.e. 6:30–7:29 AM IST.
3. Want exactly 6:30 AM? Use cron-job.org like the reminders instead (and delete `vercel.json`, or keep both — it's harmless):
   - URL: `https://hisab-tracker.vercel.app/api/editorials?cron=1`
   - Header `Authorization: Bearer <CRON_SECRET>` (or append `&key=<CRON_SECRET>`)
   - Schedule: every day 06:30, time zone Asia/Kolkata.
4. First fill: open Editorials and press **Refresh** (or open the cron URL above once).

## Check the feeds
`npm run test:editorials` (Node 18+). Prints the first 3 items of each feed, or the error.

## If a feed breaks
The last saved items stay on screen with "Couldn't update this feed — last updated: …".
If The Hindu changes a URL, find the new one at thehindu.com/rssfeeds and edit `rss:` in the config.
Madhyamam has no editorial RSS feed, so it shows the **Open Madhyamam Editorial** link; if a feed appears,
put its URL in that section's `rss: []` and it will be fetched like the others.
