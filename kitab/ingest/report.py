"""Print a check report for one OpenITI book: pages, sections, passages, samples.

Usage:  python -m kitab.ingest.report <openiti-text-file-or-url> <book_id> [samples]
"""
from __future__ import annotations

import random
import statistics
import sys
import urllib.request

from .chunk import make_chunks
from .openiti import read_openiti


def load(src: str) -> str:
    if src.startswith("http"):
        with urllib.request.urlopen(src, timeout=60) as r:
            return r.read().decode("utf-8")
    with open(src, encoding="utf-8") as f:
        return f.read()


def report(raw: str, book_id: str, samples: int = 8, seed: int = 7) -> tuple[str, list]:
    book = read_openiti(raw)
    chunks = make_chunks(book, book_id)
    pages = sorted({(r.vol, r.page) for p in book.paragraphs for r in p.runs})
    vols = sorted({v for v, _ in pages})
    words = [len(c.text.split()) for c in chunks]
    lines = [
        f"Book: {book.meta.get('BookTITLE', book_id)}",
        f"Author: {book.meta.get('AuthorNAME', '?')}",
        f"Edition: {book.meta.get('EdPUBLISHER', '?')} {book.meta.get('EdNUMBER', '')}".strip(),
        f"Volumes: {len(vols)}; printed pages with text: {len(pages)}",
        "Pages per volume: " + ", ".join(f"v{v}: {min(p for vv, p in pages if vv == v)}-{max(p for vv, p in pages if vv == v)}" for v in vols),
        f"Base text (matn) marking: {book.matn_style}",
        f"Sections found: kitab {sum(h['level'] == 1 for h in book.headings)}, bab {sum(h['level'] == 2 for h in book.headings)}, fasl {sum(h['level'] == 3 for h in book.headings)}",
        f"Passages: {len(chunks)}; words per passage median {statistics.median(words):.0f} (min {min(words)}, max {max(words)}); "
        f"over a page break: {sum(len(c.pages) > 1 for c in chunks)}",
    ]
    rnd = random.Random(seed)
    picked = sorted(rnd.sample(chunks, min(samples, len(chunks))), key=lambda c: c.n)
    return "\n".join(lines), [c.to_dict() for c in picked]


if __name__ == "__main__":
    src, bid = sys.argv[1], sys.argv[2]
    n = int(sys.argv[3]) if len(sys.argv) > 3 else 8
    summary, picked = report(load(src), bid, n)
    print(summary)
    for d in picked:
        where = ", ".join(f"vol {p.split(':')[0]} p. {p.split(':')[1]}" for p in d["pages"])
        print(f"\n--- {d['id']} | {where} | {d['kitab']} > {d['bab']} > {d['fasl']} | {d['kind']}")
        print(d["text"][:600])
