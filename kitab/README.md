# Kitab Q&A

Ask questions about fiqh books in English, Arabic or Malayalam and get the
matching passages with book, volume and printed page. Answers are written by
Claude when an API key is set, by Gemini when that is set, and otherwise the
app shows the passages themselves. Search never needs Claude.

## Parts

| Part | Where it runs | What it does |
| --- | --- | --- |
| Kitab tab and admin panel | Hisab on Vercel | Questions, answers, references, corrections |
| `kitab-search` | Google Cloud Run, us-east1 | Finds passages: BGE-M3 meaning search + keyword search |
| `kitab-index` | Google Cloud Run job | Downloads a book, splits it into passages, builds its index |
| Index files | Firebase Storage `kitab/index/` | One folder per book and version, `current.json` says which are live |
| Books list, corrections, logs | Firestore `kitabBooks`, `kitabCorrections`, ... | Written by the app |

## Everyday tasks

**Add an Arabic book from OpenITI / Shamela.** Admin panel > Books > Add, pick
it from the catalogue, press Index. Or add it to `books.yaml` and run
`.\kitab\index-book.ps1 <book-id>`. Indexing takes a few minutes per volume;
the search picks it up within 2 minutes after it finishes.

**Re-index a book** (after fixing its details): run the same command again.
The old version stays in Storage; to roll back, put its version back in
`kitab/index/current.json`.

**Edit the glossary.** `kitab/glossary.yaml` maps English and Malayalam words
to Arabic search words. Add a line, then redeploy (`.\kitab\deploy.ps1`).

**Check search quality.** After any change:
`python -m kitab.eval.eval --url <service url> --key-file kitab\.service-key`
It prints, per language, how many test questions have the right page in the
top 3 and top 5. Fix expected pages in `kitab/eval/questions.yaml` if a book
edition changes.

**Deploy or update the search service.** `.\kitab\deploy.ps1` (needs the
Google Cloud CLI signed in). It prints the URL to put on Vercel as
`KITAB_SERVICE_URL`; `KITAB_SERVICE_KEY` is the text in `kitab\.service-key`
(never commit that file).

**Move to another host** (Oracle, Hugging Face, a PC). Build the same
`Dockerfile`, set the environment variables below, and change
`KITAB_SERVICE_URL` on Vercel. Nothing else changes.

## Settings (environment variables of the search service)

| Variable | Default | Meaning |
| --- | --- | --- |
| `KITAB_SERVICE_KEY` | (required) | Shared secret; Vercel sends it as `X-Kitab-Key` |
| `KITAB_ALLOWED_ORIGINS` | `https://hisab-tracker.vercel.app` | Browser origins allowed by CORS |
| `KITAB_BUCKET` | `hisab-1127d.firebasestorage.app` | Storage bucket with the index |
| `KITAB_EMBED_MODEL` | `BAAI/bge-m3` | Changing it means re-indexing every book |
| `KITAB_MIN_DENSE` | `0.42` | Below this similarity, with no keyword match, answer "not found" |
| `KITAB_TOP_K` | `8` | Passages returned |
| `KITAB_RERANK` | `0` | `1` turns on the bge-reranker (slower on CPU) |
| `KITAB_RATE_PER_MIN` | `30` | Requests per minute per caller |
| `KITAB_INDEX_JOB` | set by deploy | Cloud Run job used by the admin panel's Index button |

## Sources and licence

Arabic texts come from [OpenITI](https://github.com/OpenITI/RELEASE) (taken
from al-Maktaba al-Shamela), licensed CC BY-NC-SA 4.0: free for
non-commercial use with attribution. Page numbers are those of the printed
edition named in `books.yaml`. Always verify rulings with a qualified scholar.
