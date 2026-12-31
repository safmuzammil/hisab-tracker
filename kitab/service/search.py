"""Hybrid search: BM25 on normalized Arabic + embedding similarity, merged
by a weighted blend of the two scores."""
from __future__ import annotations

import math
import re
from collections import Counter, defaultdict
from dataclasses import dataclass

import unicodedata

import numpy as np
import yaml

from kitab.ingest.normalize import keywords as kw_tokens, normalize_arabic, stem, tokens
from . import config

ARABIC_RE = re.compile(r"[\u0600-\u06FF]")


class BM25:
    def __init__(self, docs: list[list[str]], k1: float = 1.5, b: float = 0.75):
        self.k1, self.b = k1, b
        self.n = len(docs)
        self.lens = np.array([len(d) for d in docs], np.float32)
        self.avg = float(self.lens.mean()) if self.n else 1.0
        post: dict[str, list[tuple[int, int]]] = defaultdict(list)
        for i, d in enumerate(docs):
            for w, c in Counter(d).items():
                post[w].append((i, c))
        self.post = {w: (np.array([i for i, _ in p], np.int32), np.array([c for _, c in p], np.float32))
                     for w, p in post.items()}

    def scores(self, q: list[str]) -> tuple[np.ndarray, np.ndarray]:
        """Returns (BM25 score, number of distinct query words matched) per doc."""
        s = np.zeros(self.n, np.float32)
        hits = np.zeros(self.n, np.int16)
        norm = self.k1 * (1 - self.b + self.b * self.lens / self.avg)
        for w in set(q):
            if w not in self.post:
                continue
            ids, tf = self.post[w]
            idf = math.log(1 + (self.n - len(ids) + 0.5) / (len(ids) + 0.5))
            s[ids] += idf * tf * (self.k1 + 1) / (tf + norm[ids])
            hits[ids] += 1
        return s, hits


LATIN_RE = re.compile(r"^[a-z'-]+$")
ML_RE = re.compile(r"[\u0D00-\u0D7F]")


def en_stem(word: str) -> str:
    """Rough English stem so "licked"/"lick", "travelling"/"travel", "menstruation"/"menstruate" meet."""
    w = word.lower().strip("'")
    if w.endswith("'s"):
        w = w[:-2]
    for _ in range(2):
        for suf, rep in (("ies", "y"), ("ation", "ate"), ("ion", ""), ("ing", ""), ("ed", ""), ("es", ""), ("s", ""), ("e", "")):
            if w.endswith(suf) and len(w) - len(suf) + len(rep) >= 3 and not w.endswith("ss"):
                w = w[: len(w) - len(suf)] + rep
                break
        else:
            break
    if len(w) >= 4 and w[-1] == w[-2] and w[-1] not in "aeiou":  # travell -> travel
        w = w[:-1]
    return w


_CHILLU = str.maketrans({"\u0D7A": "\u0D23\u0D4D", "\u0D7B": "\u0D28\u0D4D", "\u0D7C": "\u0D30\u0D4D",
                         "\u0D7D": "\u0D32\u0D4D", "\u0D7E": "\u0D33\u0D4D", "\u0D7F": "\u0D15\u0D4D",
                         "\u200C": None, "\u200D": None})


def gloss_norm(text: str) -> str:
    """Matching form for glossary words and non-Arabic questions. Unlike
    normalize_arabic it keeps Malayalam vowel signs (they are not \\w), and
    writes the old and new spellings of Malayalam final consonants the same way."""
    t = unicodedata.normalize("NFC", str(text)).translate(_CHILLU).casefold()
    t = "".join(c if c in "'-" or not unicodedata.category(c)[0] in "PSZC" else " " for c in t)
    return " ".join(normalize_arabic(w) if ARABIC_RE.search(w) else w for w in t.split())


def word_forms(word: str) -> str:
    """The form a glossary word and a question word are compared in."""
    return en_stem(word) if LATIN_RE.match(word) else word


def ml_prefix(key: str) -> str:
    """Malayalam inflects by changing the word's end: നമസ്കാരം -> നമസ്കാരത്തിന്റെ,
    സകാത്ത് -> സകാത്തിന്റെ. Match on the word without its last sign."""
    return key[:-1] if key[-1:] in ("\u0D02", "\u0D4D") and len(key) > 3 else key


class Glossary:
    """English / Malayalam / transliterated terms -> Arabic keywords."""

    def __init__(self, path: str = ""):
        self.map: dict[str, list[str]] = {}
        try:
            data = yaml.safe_load(open(path or config.GLOSSARY_PATH, encoding="utf-8")) or {}
        except FileNotFoundError:
            data = {}
        for entry in data.get("terms", []):
            arabic = entry.get("ar", [])
            arabic = [arabic] if isinstance(arabic, str) else arabic
            for key in entry.get("match", []):
                k = " ".join(word_forms(w) for w in gloss_norm(key).split())
                self.map.setdefault(k, [])
                self.map[k] += [a for a in arabic if a not in self.map[k]]

    def expand(self, question: str) -> list[str]:
        words = [word_forms(w) for w in gloss_norm(question).split()]
        q = " ".join(words)
        out: list[str] = []
        for key, ar in self.map.items():
            if " " in key:
                hit = f" {key} " in f" {q} "
            elif ML_RE.search(key):  # also longer forms: "വുദുവിന്റെ", "നമസ്കാരത്തിന്റെ"
                pre = ml_prefix(key)
                hit = any(w == key or w.startswith(pre) for w in words)
            else:
                hit = any(w == key or (len(key) >= 5 and w.startswith(key)) for w in words)
            if hit:
                out += [a for a in ar if a not in out]
        return out


@dataclass
class Library:
    chunks: list[dict]
    vectors: np.ndarray          # float32, normalized
    bm25: BM25
    books: dict                  # book_id -> meta
    model: str

    @classmethod
    def build(cls, parts: list[tuple[dict, list[dict], np.ndarray]], model: str) -> "Library":
        chunks, vecs, books = [], [], {}
        for meta, ch, v in parts:
            books[meta["book_id"]] = meta
            chunks += ch
            vecs.append(v.astype(np.float32))
        vectors = np.vstack(vecs) if vecs else np.zeros((0, 1), np.float32)
        return cls(chunks, vectors, BM25([[stem(w) for w in c["norm"].split()] for c in chunks]), books, model)


def blend(dense: np.ndarray, bm: np.ndarray, depth: int, weight: float) -> dict[int, float]:
    """Candidates are the best `depth` of each side; each gets weight * meaning + (1 - weight) * keyword,
    both scaled to 0..1. Blending scores rather than ranks lets a passage that is far ahead on keywords
    stay near the top even when the meaning search doesn't list it at all."""
    by_dense = np.argsort(-dense)[:depth]
    by_bm = np.argsort(-bm)[:depth]
    by_bm = by_bm[bm[by_bm] > 0]
    cand = np.union1d(by_dense, by_bm)
    d = dense[cand]
    d = (d - d.min()) / max(float(np.ptp(d)), 1e-9)
    if not len(by_bm):
        return {int(i): float(x) for i, x in zip(cand, d)}
    k = np.maximum(bm[cand], 0) / float(bm[by_bm[0]])
    return {int(i): float(x) for i, x in zip(cand, weight * d + (1 - weight) * k)}


def with_next(chunks: list[dict], i: int) -> dict:
    """Passage i with the one after it joined on, when both are in the same section. A ruling is often
    corrected a few lines later ("قلت الأصح ... والله أعلم"), and the cut between passages can fall
    between the two, so the first alone would give the weaker view as the book's own."""
    c = chunks[i]
    n = chunks[i + 1] if i + 1 < len(chunks) else None
    if n is None or any(c.get(k, "") != n.get(k, "") for k in ("book_id", "kitab", "bab", "fasl", "sub")):
        return c
    a, b = c["text"], n["text"]
    skip = next((k for k in range(min(len(a), len(b)), 0, -1) if a.endswith(b[:k])), 0)  # the sentence both share
    glue = "" if skip else "\n"
    shift = len(a) + len(glue) - skip
    starts = [list(p) for p in c.get("page_starts", [])]
    for off, v, p in n.get("page_starts", []):
        if not starts or [v, p] != starts[-1][1:]:
            starts.append([max(off + shift, len(a)), v, p])
    ranges = [list(r) for r in c.get("matn_ranges", [])]
    ranges += [[max(x + shift, len(a)), y + shift] for x, y in n.get("matn_ranges", []) if y + shift > len(a)]
    return {**c, "text": a + glue + b[skip:], "vol_end": n["vol_end"], "page_end": n["page_end"],
            "pages": c["pages"] + [p for p in n["pages"] if p not in c["pages"]],
            "page_starts": starts, "matn_ranges": ranges}


def search(lib: Library, embedder, question: str, *, keywords: list[str] | None = None,
           glossary: Glossary | None = None, books: list[str] | None = None,
           top_k: int = 0, depth: int = 50, reranker=None, follow: bool = False) -> dict:
    top_k = top_k or config.TOP_K
    if not lib.chunks:
        return {"status": "empty", "results": []}
    mask = np.ones(len(lib.chunks), bool)
    if books:
        allowed = set(books)
        mask = np.array([c["book_id"] in allowed for c in lib.chunks])
        if not mask.any():
            return {"status": "not_found", "results": [], "reason": "no such book"}

    # Keyword side: the question itself if it has Arabic, plus Arabic keywords
    # (from Claude when available, else from the glossary).
    extra = list(keywords or [])
    if glossary is not None and not ARABIC_RE.search(question):
        extra += glossary.expand(question)
    kw_terms = kw_tokens(question if ARABIC_RE.search(question) else "") + kw_tokens(" ".join(extra))
    bm, hits = lib.bm25.scores([stem(w) for w in kw_terms]) if kw_terms else (np.zeros(len(mask)), np.zeros(len(mask), np.int16))
    bm = np.where(mask, bm, -1)

    qv = embedder.encode([question])[0].astype(np.float32)
    dense = lib.vectors @ qv
    dense = np.where(mask, dense, -1)

    n = int(mask.sum())
    d = min(depth, n)
    dense_rank = np.argsort(-dense)[:d]
    bm_rank = np.argsort(-bm)[:d] if kw_terms and bm.max() > 0 else np.array([], int)
    fused = blend(dense, bm, d, config.DENSE_WEIGHT)
    order = sorted(fused, key=lambda i: (-fused[i], -bm[i], -dense[i]))

    if reranker is not None:
        order = reranker(question, [lib.chunks[i] for i in order[: 3 * top_k]], order[: 3 * top_k])

    best_dense = float(dense[dense_rank[0]]) if d else 0.0
    best_hits = int(hits[bm_rank[0]]) if len(bm_rank) else 0
    # Words of an Arabic question must match together; suggested keywords are
    # alternatives, so one of them is enough.
    arabic_q = bool(ARABIC_RE.search(question))
    want_hits = min(config.MIN_KEYWORD_HITS, max(1, len(set(kw_tokens(question))))) if arabic_q else 1
    found = best_dense >= config.MIN_DENSE or (len(bm_rank) and best_hits >= want_hits)

    if follow:  # a passage already joined onto a better-ranked one isn't listed again
        picked: list[int] = []
        for i in order:
            if len(picked) == top_k:
                break
            if not (i - 1 in picked and lib.chunks[i]["text"][-80:] in with_next(lib.chunks, i - 1)["text"]):
                picked.append(i)
        order = picked
    results = []
    for i in order[:top_k]:
        c = with_next(lib.chunks, i) if follow else lib.chunks[i]
        results.append({
            "id": c["id"], "book_id": c["book_id"], "book": lib.books.get(c["book_id"], {}).get("title", c["book_id"]),
            "vol": c["vol"], "page": c["page"], "vol_end": c["vol_end"], "page_end": c["page_end"],
            "pages": c["pages"], "page_starts": c.get("page_starts", []),
            "kitab": c.get("kitab", ""), "bab": c.get("bab", ""), "fasl": c.get("fasl", ""),
            "kind": c.get("kind", ""), "matn_ranges": c.get("matn_ranges", []),
            "text": c["text"], "score": round(fused[i], 5),
            "dense": round(float(dense[i]), 4), "keyword": round(float(bm[i]), 3),
        })
    return {
        "status": "ok" if found else "not_found",
        "best_dense": round(best_dense, 4), "keyword_terms": kw_terms[:40], "follow": follow,
        "results": results if found else [], "weak_results": [] if found else results[:3],
    }
