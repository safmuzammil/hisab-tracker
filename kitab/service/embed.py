"""Multilingual embeddings (BGE-M3 by default), loaded once per process."""
from __future__ import annotations

import hashlib
import threading

import numpy as np

from . import config


class Embedder:
    def __init__(self, model_name: str = ""):
        self.model_name = model_name or config.EMBED_MODEL
        self._model = None
        self._lock = threading.Lock()

    def load(self):
        with self._lock:
            if self._model is None:
                from sentence_transformers import SentenceTransformer
                self._model = SentenceTransformer(self.model_name, device="cpu")
                self._model.max_seq_length = config.EMBED_MAX_TOKENS
        return self._model

    @property
    def version(self) -> str:
        return self.model_name

    def encode(self, texts: list[str], batch_size: int = 16, progress=None) -> np.ndarray:
        model = self.load()
        out = []
        for i in range(0, len(texts), batch_size):
            part = model.encode(texts[i: i + batch_size], normalize_embeddings=True,
                                convert_to_numpy=True, show_progress_bar=False)
            out.append(part.astype(np.float32))
            if progress:
                progress(min(i + batch_size, len(texts)), len(texts))
        return np.vstack(out) if out else np.zeros((0, 1024), np.float32)


class HashEmbedder(Embedder):
    """Deterministic stand-in for tests: no model download, words -> buckets."""

    def __init__(self, dims: int = 256):
        super().__init__("test-hash")
        self.dims = dims

    def load(self):
        return self

    def encode(self, texts, batch_size: int = 16, progress=None):
        from kitab.ingest.normalize import tokens
        m = np.zeros((len(texts), self.dims), np.float32)
        for i, t in enumerate(texts):
            for w in tokens(t):
                m[i, int(hashlib.md5(w.encode()).hexdigest(), 16) % self.dims] += 1
        n = np.linalg.norm(m, axis=1, keepdims=True)
        return m / np.where(n == 0, 1, n)
