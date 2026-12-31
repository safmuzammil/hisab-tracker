"""Kitab search service (FastAPI).

Endpoints (all but /health need the X-Kitab-Key header):
  GET  /health                 state: loading | ready | error, plus counts
  POST /search                 {q, keywords?, books?, top_k?, follow?} -> passages or not_found
  GET  /page?book=&vol=&page=  full text of one printed page (page viewer)
  GET  /books                  books in the index with their sections
  POST /admin/index            {book_id} -> starts the index job
  POST /admin/reload           reload the index from storage now
Run: uvicorn kitab.service.app:app --host 0.0.0.0 --port $PORT
"""
from __future__ import annotations

import hmac
import threading
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from . import config
from .embed import Embedder
from .search import Glossary, Library, search
from .store import Store

@asynccontextmanager
async def lifespan(_app):
    threading.Thread(target=_startup_load, daemon=True).start()
    yield


app = FastAPI(title="Kitab search", docs_url=None, redoc_url=None, lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=config.ALLOWED_ORIGINS, allow_methods=["GET", "POST"],
                   allow_headers=["X-Kitab-Key", "Content-Type"])


class State:
    state = "loading"
    error = ""
    lib: Library | None = None
    pages: dict = {}
    current: dict = {}
    loaded_at = 0.0
    checked_at = 0.0
    started = time.time()
    lock = threading.Lock()
    embedder: Embedder | None = None
    store: Store | None = None
    glossary: Glossary | None = None


S = State()


def load_library(force: bool = False) -> None:
    """Load every book listed in current.json. Keeps serving the old index until the new one is ready."""
    with S.lock:
        S.checked_at = time.time()
        cur = S.store.current()
        if not force and S.lib is not None and cur == S.current:
            return
        parts, pages = [], {}
        for book_id, version in sorted(cur.get("books", {}).items()):
            meta, chunks, vectors = S.store.read_book(book_id, version)
            parts.append((meta, chunks, vectors))
            pages[book_id] = S.store.read_pages(book_id, version)
        model = cur.get("model") or config.EMBED_MODEL
        if parts and model != S.embedder.model_name:
            S.embedder = Embedder(model)
        S.embedder.load()
        S.lib = Library.build(parts, model)
        S.pages, S.current, S.loaded_at = pages, cur, time.time()
        S.glossary = Glossary()
        S.state, S.error = "ready", ""


def _startup_load():
    try:
        S.store = S.store or Store()
        S.embedder = S.embedder or Embedder()
        load_library(force=True)
    except Exception as e:  # stay up so /health can explain what is wrong
        S.state, S.error = "error", f"{type(e).__name__}: {e}"[:500]


# -- security ---------------------------------------------------------------
_hits: dict[str, deque] = defaultdict(deque)


def guard(request: Request, x_kitab_key: str = Header(default="")):
    if not config.SERVICE_KEY or not hmac.compare_digest(x_kitab_key, config.SERVICE_KEY):
        raise HTTPException(401, "missing or wrong key")
    ip = (request.headers.get("x-forwarded-for", "") or (request.client.host if request.client else "?")).split(",")[0]
    q, now = _hits[ip], time.time()
    while q and now - q[0] > 60:
        q.popleft()
    if len(q) >= config.RATE_PER_MIN:
        raise HTTPException(429, "too many requests, wait a minute")
    q.append(now)


def ready():
    if S.state != "ready" or S.lib is None:
        raise HTTPException(503, {"state": S.state, "error": S.error, "message": "The book search is waking up. Please wait."})
    if time.time() - S.checked_at > 120:  # pick up newly indexed books
        threading.Thread(target=lambda: _safe_reload(False), daemon=True).start()


def _safe_reload(force: bool):
    try:
        load_library(force)
    except Exception as e:
        S.error = f"reload failed: {e}"[:500]


# -- endpoints --------------------------------------------------------------
@app.get("/health")
def health():
    lib = S.lib
    return {"state": S.state, "error": S.error, "uptime_s": int(time.time() - S.started),
            "books": len(lib.books) if lib else 0, "chunks": len(lib.chunks) if lib else 0,
            "model": lib.model if lib else config.EMBED_MODEL}


class SearchIn(BaseModel):
    q: str = Field(min_length=1, max_length=1000)
    keywords: list[str] = Field(default_factory=list, max_length=40)
    books: list[str] = Field(default_factory=list, max_length=50)
    top_k: int = Field(default=0, ge=0, le=30)
    follow: bool = False  # join each passage with the one after it


@app.post("/search", dependencies=[Depends(guard)])
def do_search(body: SearchIn):
    ready()
    t = time.time()
    out = search(S.lib, S.embedder, body.q, keywords=body.keywords, glossary=S.glossary,
                 books=body.books or None, top_k=body.top_k, follow=body.follow)
    out["ms"] = int((time.time() - t) * 1000)
    out["index"] = S.current
    return out


@app.get("/page", dependencies=[Depends(guard)])
def page(book: str, vol: int, page: int):
    ready()
    pages = S.pages.get(book, {})
    p = pages.get((vol, page))
    if not p:
        raise HTTPException(404, "page not in the index")
    keys = sorted(pages)
    i = keys.index((vol, page))
    return {**p, "book_id": book, "book": S.lib.books.get(book, {}).get("title", book),
            "prev": list(keys[i - 1]) if i > 0 else None, "next": list(keys[i + 1]) if i + 1 < len(keys) else None}


@app.get("/books", dependencies=[Depends(guard)])
def books():
    ready()
    return {"books": list(S.lib.books.values()), "index": S.current}


class IndexIn(BaseModel):
    book_id: str = Field(pattern=r"^[a-z0-9][a-z0-9-]{1,60}$")


@app.post("/admin/index", dependencies=[Depends(guard)])
def admin_index(body: IndexIn):
    if config.INDEX_JOB:
        from google.cloud import run_v2
        client = run_v2.JobsClient()
        req = run_v2.RunJobRequest(name=config.INDEX_JOB, overrides=run_v2.RunJobRequest.Overrides(
            container_overrides=[run_v2.RunJobRequest.Overrides.ContainerOverride(
                args=["-m", "kitab.service.index_book", body.book_id])]))
        op = client.run_job(request=req)
        return {"started": True, "mode": "job", "operation": op.operation.name}
    # No job configured (PC or a single VM): build in this process.
    from .index_book import build

    def run():
        try:
            from google.cloud import firestore
            db = firestore.Client()
        except Exception:
            db = None
        build(body.book_id, S.store, S.embedder, db)
        _safe_reload(True)

    threading.Thread(target=run, daemon=True).start()
    return {"started": True, "mode": "in-process"}


@app.post("/admin/reload", dependencies=[Depends(guard)])
def admin_reload():
    load_library(force=True)
    return health()
