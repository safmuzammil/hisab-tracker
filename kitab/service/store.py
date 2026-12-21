"""Reads and writes the index files, in Firebase Storage or a local folder.

Layout (under INDEX_PREFIX):
  current.json                         {"model": ..., "books": {book_id: version}}
  books/<book_id>/<version>/meta.json   title, author, edition, model, counts, built_at
  books/<book_id>/<version>/chunks.jsonl.gz
  books/<book_id>/<version>/vectors.npy  float16, one row per chunk, L2-normalized
Old versions stay until deleted, so a bad rebuild can be rolled back by
editing current.json.
"""
from __future__ import annotations

import gzip
import io
import json
import os

import numpy as np

from . import config


class Store:
    def __init__(self, local_dir: str = "", bucket: str = "", prefix: str = ""):
        self.local = local_dir or config.LOCAL_INDEX_DIR
        self.prefix = (prefix or config.INDEX_PREFIX).strip("/")
        self._bucket = None
        if not self.local:
            from google.cloud import storage  # imported here so tests need no cloud libs
            self._bucket = storage.Client().bucket(bucket or config.BUCKET)

    # -- raw bytes ---------------------------------------------------------
    def _path(self, rel: str) -> str:
        return f"{self.prefix}/{rel}" if self.prefix else rel

    def read(self, rel: str) -> bytes | None:
        if self.local:
            p = os.path.join(self.local, self._path(rel))
            return open(p, "rb").read() if os.path.exists(p) else None
        blob = self._bucket.blob(self._path(rel))
        return blob.download_as_bytes() if blob.exists() else None

    def write(self, rel: str, data: bytes, content_type: str = "application/octet-stream") -> None:
        if self.local:
            p = os.path.join(self.local, self._path(rel))
            os.makedirs(os.path.dirname(p), exist_ok=True)
            with open(p, "wb") as f:
                f.write(data)
            return
        self._bucket.blob(self._path(rel)).upload_from_string(data, content_type=content_type)

    # -- typed helpers -----------------------------------------------------
    def read_json(self, rel: str, default=None):
        raw = self.read(rel)
        return json.loads(raw) if raw else default

    def write_json(self, rel: str, obj) -> None:
        self.write(rel, json.dumps(obj, ensure_ascii=False, indent=1).encode("utf-8"), "application/json")

    def write_book(self, book_id: str, version: str, meta: dict, chunks: list[dict], vectors: np.ndarray,
                   pages: list[dict] | None = None) -> None:
        base = f"books/{book_id}/{version}"
        if pages is not None:
            raw = "\n".join(json.dumps(p, ensure_ascii=False) for p in pages).encode("utf-8")
            self.write(f"{base}/pages.jsonl.gz", gzip.compress(raw))
        lines = "\n".join(json.dumps(c, ensure_ascii=False) for c in chunks).encode("utf-8")
        self.write(f"{base}/chunks.jsonl.gz", gzip.compress(lines))
        buf = io.BytesIO()
        np.save(buf, vectors.astype(np.float16))
        self.write(f"{base}/vectors.npy", buf.getvalue())
        self.write_json(f"{base}/meta.json", meta)  # written last: marks the version complete

    def read_book(self, book_id: str, version: str) -> tuple[dict, list[dict], np.ndarray]:
        base = f"books/{book_id}/{version}"
        meta = self.read_json(f"{base}/meta.json")
        if not meta:
            raise FileNotFoundError(f"index for {book_id} {version} is incomplete")
        raw = gzip.decompress(self.read(f"{base}/chunks.jsonl.gz")).decode("utf-8")
        chunks = [json.loads(l) for l in raw.splitlines() if l.strip()]
        vectors = np.load(io.BytesIO(self.read(f"{base}/vectors.npy")))
        if len(chunks) != len(vectors):
            raise ValueError(f"{book_id} {version}: {len(chunks)} chunks but {len(vectors)} vectors")
        return meta, chunks, vectors

    def read_pages(self, book_id: str, version: str) -> dict:
        raw = self.read(f"books/{book_id}/{version}/pages.jsonl.gz")
        if not raw:
            return {}
        out = {}
        for line in gzip.decompress(raw).decode("utf-8").splitlines():
            if line.strip():
                p = json.loads(line)
                out[(p["vol"], p["page"])] = p
        return out

    def current(self) -> dict:
        return self.read_json("current.json", {"model": config.EMBED_MODEL, "books": {}})

    def set_current(self, book_id: str, version: str | None, model: str) -> dict:
        cur = self.current()
        if cur.get("model") and cur["model"] != model and cur.get("books"):
            raise ValueError(f"index uses {cur['model']}; re-index every book to switch to {model}")
        cur["model"] = model
        if version is None:
            cur["books"].pop(book_id, None)
        else:
            cur["books"][book_id] = version
        self.write_json("current.json", cur)
        return cur
