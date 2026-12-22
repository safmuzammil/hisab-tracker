# Kitab Q&A

Ask questions about fiqh books in English, Arabic or Malayalam and get the
matching passages with book, volume and printed page. Answers are written by
Gemini's free tier (`GEMINI_API_KEY` on Vercel); when it is busy or over its
daily limit the app shows the passages themselves. No paid AI is used, and the
search itself needs no AI at all.

**Cost.** Everything is meant to stay inside free tiers: the server image is
small (under Artifact Registry's free 0.5 GB, and only the newest image is
kept), the model and the index live in the Storage bucket (free 5 GB in
us-east1), and the server sleeps when nobody asks. Each wake-up keeps it on
for about 15 minutes; Cloud Run's free allowance covers roughly 100 of those a
month.

## Parts

| Part | Where it runs | What it does |
| --- | --- | --- |
| Kitab tab and admin panel | Hisab on Vercel | Questions, answers, references, corrections |
| `kitab-search` | Google Cloud Run, us-east1 | Finds passages: BGE-M3 meaning search + keyword search |
| The model | Firebase Storage `kitab/models/bge-m3-onnx/` | BGE-M3 as ONNX, mounted into Cloud Run at `/models` |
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

**Put the model in Storage (once).** On a PC with Python 3.12:
`py -3.12 -m pip install -r kitab\requirements-export.txt` then
`py -3.12 -m kitab.tools.export_onnx --upload`. It checks the ONNX copy gives
the same vectors as the original before uploading.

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
| `KITAB_EMBED_BACKEND` | `onnx` in the image | `torch` uses sentence-transformers instead (PC) |
| `KITAB_ONNX_DIR` | `/models/kitab/models/bge-m3-onnx` | Folder with `model.onnx`, `model.onnx_data`, `tokenizer.json` |
| `KITAB_MIN_DENSE` | `0.42` | Below this similarity, with no keyword match, answer "not found" |
| `KITAB_DENSE_WEIGHT` | `0.5` | Share of the meaning score in the ranking; the rest is keywords |
| `KITAB_TOP_K` | `8` | Passages returned |
| `KITAB_RERANK` | `0` | `1` turns on the bge-reranker (slower on CPU) |
| `KITAB_RATE_PER_MIN` | `30` | Requests per minute per caller |
| `KITAB_INDEX_JOB` | set by deploy | Cloud Run job used by the admin panel's Index button |

## Sources and licence

Arabic texts come from [OpenITI](https://github.com/OpenITI/RELEASE) (taken
from al-Maktaba al-Shamela), licensed CC BY-NC-SA 4.0: free for
non-commercial use with attribution. Page numbers are those of the printed
edition named in `books.yaml`. Always verify rulings with a qualified scholar.
