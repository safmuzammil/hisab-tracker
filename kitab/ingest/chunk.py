"""Split a parsed book into search passages ("chunks").

Rules (from the brief):
- Group sentences into passages of about TARGET_WORDS words.
- Never start a passage in one section (kitab/bab/fasl) and end it in another.
- A passage may run over a page break, but then it records every page it covers.
- Small overlap: the last short sentence of a passage also opens the next one.
- Keep where the base text (matn) is, as character ranges in the passage text.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field

from .normalize import normalize_arabic
from .openiti import Book

TARGET_WORDS = 160
MAX_WORDS = 320
OVERLAP_MAX_WORDS = 35
SENTENCE_SPLIT = re.compile(r"(?<=[.؟!:])\s+")


@dataclass
class Fragment:
    text: str
    vol: int
    page: int
    matn: bool
    para: int
    heading: dict

    @property
    def words(self) -> int:
        return len(self.text.split())


@dataclass
class Chunk:
    book_id: str
    n: int
    text: str
    pages: list[tuple[int, int]]
    heading: dict
    matn_ranges: list[tuple[int, int]] = field(default_factory=list)
    page_starts: list[tuple[int, int, int]] = field(default_factory=list)  # (offset, vol, page)

    @property
    def id(self) -> str:
        return f"{self.book_id}:{self.n:05d}"

    @property
    def norm(self) -> str:
        return normalize_arabic(self.text)

    @property
    def kind(self) -> str:
        if not self.matn_ranges:
            return "sharh"
        matn_len = sum(b - a for a, b in self.matn_ranges)
        return "matn" if matn_len > 0.9 * len(self.text) else "mixed"

    def to_dict(self) -> dict:
        (v0, p0), (v1, p1) = self.pages[0], self.pages[-1]
        return {
            "id": self.id, "book_id": self.book_id, "n": self.n,
            "vol": v0, "page": p0, "vol_end": v1, "page_end": p1,
            "pages": [f"{v}:{p}" for v, p in self.pages],
            "kitab": self.heading.get("kitab", ""), "bab": self.heading.get("bab", ""),
            "fasl": self.heading.get("fasl", ""), "sub": self.heading.get("sub", ""),
            "kind": self.kind, "matn_ranges": [list(r) for r in self.matn_ranges],
            "page_starts": [list(p) for p in self.page_starts],
            "text": self.text, "norm": self.norm,
        }


def fragments(book: Book) -> list[Fragment]:
    out: list[Fragment] = []
    for i, para in enumerate(book.paragraphs):
        for run in para.runs:
            pieces = SENTENCE_SPLIT.split(run.text)
            for j, piece in enumerate(pieces):
                if not piece.strip():
                    continue
                # Keep the space that followed a sentence so joined text reads naturally.
                text = piece if j == len(pieces) - 1 else piece + " "
                out.append(Fragment(text, run.vol, run.page, run.matn, i, para.heading))
    return out


def _heading_key(h: dict) -> tuple:
    return (h.get("kitab"), h.get("bab"), h.get("fasl"), h.get("sub"))


def make_chunks(book: Book, book_id: str) -> list[Chunk]:
    frags = fragments(book)
    chunks: list[Chunk] = []
    cur: list[Fragment] = []

    def words(fs):
        return sum(f.words for f in fs)

    def emit():
        nonlocal cur
        if not cur or not "".join(f.text for f in cur).strip():
            cur = []
            return
        text, ranges, last_para = "", [], cur[0].para
        starts: list[tuple[int, int, int]] = []
        for f in cur:
            piece = f.text
            if f.para != last_para:
                text = text.rstrip() + "\n"
                last_para = f.para
            start = len(text)
            if not starts or (starts[-1][1], starts[-1][2]) != (f.vol, f.page):
                starts.append((start, f.vol, f.page))
            text += piece
            if f.matn:
                ranges.append((start, len(text.rstrip())))
        pages = []
        for f in cur:
            if (f.vol, f.page) not in pages:
                pages.append((f.vol, f.page))
        merged = []
        for a, b in ranges:
            if merged and a <= merged[-1][1] + 1:
                merged[-1] = (merged[-1][0], max(b, merged[-1][1]))
            else:
                merged.append((a, b))
        lead = len(text) - len(text.lstrip())
        body = text.strip()
        shift = lambda o: max(0, min(len(body), o - lead))
        chunks.append(Chunk(book_id, len(chunks) + 1, body, pages, dict(cur[0].heading),
                            [(shift(a), shift(b)) for a, b in merged],
                            [(shift(o), v, p) for o, v, p in starts]))
        # Overlap: carry the last fragment forward when it is short.
        tail = cur[-1]
        cur = [tail] if tail.words <= OVERLAP_MAX_WORDS and len(cur) > 1 else []

    for f in frags:
        if cur and _heading_key(f.heading) != _heading_key(cur[0].heading):
            emit()
            cur = []  # no overlap across sections
        if cur and words(cur) + f.words > MAX_WORDS:
            emit()
        cur.append(f)
        if words(cur) >= TARGET_WORDS and f.text.rstrip()[-1:] in ".؟!:":
            emit()
    emit()
    # Drop passages that are only the carried-over overlap.
    return [c for c in chunks if len(c.text.split()) >= 8 or len(chunks) == 1]
