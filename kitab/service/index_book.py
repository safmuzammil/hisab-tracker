"""Build (or rebuild) the search index for one book.

Runs as a Cloud Run job, or on a PC:
    python -m kitab.service.index_book kanz-raghibin
    python -m kitab.service.index_book kanz-raghibin --local ./index --test-embedder

Book details come from Firestore `kitabBooks/<id>` when it exists (books added
in the admin panel), otherwise from books.yaml.
"""
from __future__ import annotations

import argparse
import datetime as dt
import sys
import time
import urllib.request

import yaml

from kitab.ingest.chunk import make_chunks
from kitab.ingest.openiti import read_openiti
from . import config
from .store import Store

OPENITI_RAW = "https://raw.githubusercontent.com/OpenITI/RELEASE/master/data/"


def book_config(book_id: str, db=None) -> dict:
    """books.yaml details with the Firestore ones on top. Firestore may hold only the
    indexing status (Status writes it there for every book), so it can't stand alone."""
    data = yaml.safe_load(open(config.BOOKS_PATH, encoding="utf-8")) or {}
    cfg = next((dict(b) for b in data.get("books", []) if b["id"] == book_id), {})
    if db is not None:
        snap = db.collection("kitabBooks").document(book_id).get()
        if snap.exists:
            cfg.update(snap.to_dict() or {})
    if not cfg.get("source"):
        raise KeyError(f"unknown book {book_id}")
    return {**cfg, "id": book_id}

def fetch_text(cfg: dict) -> str:
    if cfg.get("source") == "openiti":
        url = OPENITI_RAW + cfg["openiti"].strip("/")
        for attempt in range(3):
            try:
                with urllib.request.urlopen(url, timeout=120) as r:
                    return r.read().decode("utf-8")
            except Exception:
                if attempt == 2:
                    raise
                time.sleep(5 * (attempt + 1))
    raise NotImplementedError(f"source {cfg.get('source')!r} is not supported yet")


class Status:
    """Progress written to Firestore so the admin panel can show it."""

    def __init__(self, db, book_id: str):
        self.ref = db.collection("kitabBooks").document(book_id) if db is not None else None

    def __call__(self, state: str, **extra):
        print(f"[{dt.datetime.now():%H:%M:%S}] {state} {extra}", flush=True)
        if self.ref is not None:
            self.ref.set({"index": {"state": state, "updated": dt.datetime.now(dt.timezone.utc), **extra}}, merge=True)


def page_texts(book) -> list[dict]:
    """Full text of every printed page, for the in-app page viewer."""
    pages: dict[tuple[int, int], dict] = {}
    for para in book.paragraphs:
        seen_on = set()
        for run in para.runs:
            key = (run.vol, run.page)
            pg = pages.setdefault(key, {"vol": run.vol, "page": run.page, "text": "", "matn_ranges": []})
            if pg["text"] and key not in seen_on:
                pg["text"] = pg["text"].rstrip() + "\n"
            seen_on.add(key)
            start = len(pg["text"])
            pg["text"] += run.text
            if run.matn:
                pg["matn_ranges"].append([start, len(pg["text"])])
    return [pages[k] for k in sorted(pages)]


def build(book_id: str, store: Store, embedder, db=None) -> dict:
    status = Status(db, book_id)
    cfg = book_config(book_id, db)
    status("fetching")
    raw = fetch_text(cfg)
    status("reading")
    book = read_openiti(raw)
    chunks = [c.to_dict() for c in make_chunks(book, book_id)]
    if not chunks:
        raise ValueError("no text found in the book")
    status("embedding", done=0, total=len(chunks))
    last = [0.0]

    def progress(done, total):
        if time.time() - last[0] > 15 or done == total:
            last[0] = time.time()
            status("embedding", done=done, total=total)

    vectors = embedder.encode([c["text"] for c in chunks], progress=progress)
    version = dt.datetime.now(dt.timezone.utc).strftime("v%Y%m%d-%H%M%S")
    pages = sorted({tuple(map(int, p.split(":"))) for c in chunks for p in c["pages"]})
    meta = {
        "book_id": book_id, "version": version,
        "title": cfg.get("title", ""), "title_en": cfg.get("title_en", ""),
        "author": cfg.get("author", ""), "author_en": cfg.get("author_en", ""),
        "language": cfg.get("language", "ar"), "madhhab": cfg.get("madhhab", ""),
        "edition": cfg.get("edition", ""), "source": cfg.get("source", ""), "openiti": cfg.get("openiti", ""),
        "pdf": cfg.get("pdf", ""), "page_offset": cfg.get("page_offset", 0),
        "model": embedder.version, "dims": int(vectors.shape[1]), "chunks": len(chunks),
        "pages": len(pages), "volumes": len({v for v, _ in pages}),
        "headings": [h for h in book.headings if h["level"] <= 3],
        "built_at": dt.datetime.now(dt.timezone.utc).isoformat(),
    }
    status("uploading")
    store.write_book(book_id, version, meta, chunks, vectors, page_texts(book))
    store.set_current(book_id, version, embedder.version)
    status("ready", version=version, chunks=len(chunks), pages=len(pages), model=embedder.version)
    return meta


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("book_id")
    ap.add_argument("--local", help="write the index to this folder instead of Firebase Storage")
    ap.add_argument("--test-embedder", action="store_true", help="tiny fake embeddings, for testing only")
    ap.add_argument("--no-firestore", action="store_true")
    a = ap.parse_args(argv)
    from .embed import Embedder, HashEmbedder
    embedder = HashEmbedder() if a.test_embedder else Embedder()
    db = None
    if not a.no_firestore and not a.local:
        from google.cloud import firestore
        db = firestore.Client()
    try:
        build(a.book_id, Store(local_dir=a.local or ""), embedder, db)
    except Exception as e:  # report the failure to the admin panel, then fail the job
        Status(db, a.book_id)("failed", error=str(e)[:500])
        raise


if __name__ == "__main__":
    sys.exit(main())
