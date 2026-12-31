"""Rebuild test/fixtures/faraid-pages.json: the text of the printed pages that lib/faraid-rules.js cites.

Usage: python3 scripts/faraid-pages.py <kanz text> <fath text>   (the OpenITI files named in kitab/books.yaml)
Uses the same reader as the Kitab index, so page numbers match the page viewer.
"""
import json, sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from kitab.ingest.openiti import read_openiti  # noqa: E402

RANGES = {"K": (3, 135, 164), "F": (1, 423, 441)}
out = {}
for key, path in zip("KF", sys.argv[1:3]):
    vol, a, b = RANGES[key]
    pages = defaultdict(str)
    for para in read_openiti(Path(path).read_text(encoding="utf-8")).paragraphs:
        for run in para.runs:
            if run.vol == vol and a <= run.page <= b:
                pages[run.page] += run.text
        for p in para.pages:
            if p[0] == vol and a <= p[1] <= b:
                pages[p[1]] += " "
    out[key] = {f"{vol}:{p}": " ".join(pages[p].split()) for p in sorted(pages)}
(ROOT / "test/fixtures/faraid-pages.json").write_text(json.dumps(out, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
print({k: len(v) for k, v in out.items()})
