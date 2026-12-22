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
                if config.EMBED_BACKEND == "onnx":
                    self._model = OnnxModel(config.ONNX_DIR)
                else:
                    from sentence_transformers import SentenceTransformer
                    self._model = SentenceTransformer(self.model_name, device="cpu")
                    self._model.max_seq_length = config.EMBED_MAX_TOKENS
        return self._model

    @property
    def version(self) -> str:
        # The ONNX copy is the same model and gives the same vectors, so the index stays compatible.
        return self.model_name

    def encode(self, texts: list[str], batch_size: int = 16, progress=None) -> np.ndarray:
        model = self.load()
        if isinstance(model, OnnxModel):
            return model.encode(texts, batch_size, progress)
        out = []
        for i in range(0, len(texts), batch_size):
            part = model.encode(texts[i: i + batch_size], normalize_embeddings=True,
                                convert_to_numpy=True, show_progress_bar=False)
            out.append(part.astype(np.float32))
            if progress:
                progress(min(i + batch_size, len(texts)), len(texts))
        return np.vstack(out) if out else np.zeros((0, 1024), np.float32)


class OnnxModel:
    """BGE-M3 exported to ONNX: tokenizer.json + model.onnx (+ model.onnx_data) in one folder.
    Sentence embedding = the first ([CLS]) token of the last hidden state, L2-normalized,
    which is what sentence-transformers does for BGE-M3."""

    def __init__(self, folder: str):
        import os
        import onnxruntime as ort
        from tokenizers import Tokenizer
        self.tok = Tokenizer.from_file(os.path.join(folder, "tokenizer.json"))
        pad = self.tok.token_to_id("<pad>")
        self.pad = 1 if pad is None else pad
        so = ort.SessionOptions()
        so.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        self.sess = ort.InferenceSession(os.path.join(folder, "model.onnx"), so, providers=["CPUExecutionProvider"])
        self.inputs = {i.name for i in self.sess.get_inputs()}

    def _ids(self, text: str) -> list[int]:
        # Truncate like transformers does: keep the start and the closing special token.
        ids = list(self.tok.encode(text).ids)
        n = config.EMBED_MAX_TOKENS
        return ids if len(ids) <= n else ids[: n - 1] + ids[-1:]

    def encode(self, texts, batch_size: int = 16, progress=None) -> np.ndarray:
        if not texts:
            return np.zeros((0, 1024), np.float32)
        order = np.argsort([len(t) for t in texts])  # similar lengths together: less padding, faster
        out = np.zeros((len(texts), 1), np.float32)
        done = 0
        for i in range(0, len(texts), batch_size):
            idx = order[i: i + batch_size]
            ids = [self._ids(texts[j]) for j in idx]
            width = max(len(x) for x in ids)
            feed = {"input_ids": np.array([x + [self.pad] * (width - len(x)) for x in ids], np.int64),
                    "attention_mask": np.array([[1] * len(x) + [0] * (width - len(x)) for x in ids], np.int64)}
            if "token_type_ids" in self.inputs:
                feed["token_type_ids"] = np.zeros_like(feed["input_ids"])
            res = self.sess.run(None, {k: v for k, v in feed.items() if k in self.inputs})[0]
            vec = res[:, 0, :] if res.ndim == 3 else res
            vec = vec / np.maximum(np.linalg.norm(vec, axis=1, keepdims=True), 1e-12)
            if out.shape[1] != vec.shape[1]:
                out = np.zeros((len(texts), vec.shape[1]), np.float32)
            out[idx] = vec.astype(np.float32)
            done += len(idx)
            if progress:
                progress(done, len(texts))
        return out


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
