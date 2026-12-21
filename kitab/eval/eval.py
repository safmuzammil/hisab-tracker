"""Retrieval accuracy: is an expected page in the top 3 / top 5 passages?

Against the live service:
    python -m kitab.eval.eval --url https://kitab-search-...run.app --key-file kitab/.service-key
Against a local index folder (no service):
    python -m kitab.eval.eval --local ./index
Add --keywords "q1=kw kw;q2=..." is not needed: the glossary is used for
non-Arabic questions, the same as when Claude is unavailable.
"""
from __future__ import annotations

import argparse
import json
import os
import time
import urllib.error
import urllib.request

import yaml

HERE = os.path.dirname(__file__)


def hit_rank(results: list[dict], expect: list[str]) -> int | None:
    want = set(expect)
    for i, r in enumerate(results):
        pages = {f"{r['book_id']} {p}" for p in r.get("pages", [f"{r['vol']}:{r['page']}"])}
        if pages & want:
            return i + 1
    return None


def remote_search(url: str, key: str):
    def run(q: str) -> dict:
        body = json.dumps({"q": q, "top_k": 5}).encode()
        for attempt in range(20):
            req = urllib.request.Request(url.rstrip("/") + "/search", body,
                                         {"Content-Type": "application/json", "X-Kitab-Key": key})
            try:
                with urllib.request.urlopen(req, timeout=120) as r:
                    return json.loads(r.read())
            except urllib.error.HTTPError as e:
                if e.code == 503:  # waking up
                    time.sleep(5)
                    continue
                raise
        raise RuntimeError("service did not wake up")
    return run


def local_search(folder: str):
    from kitab.service.embed import Embedder
    from kitab.service.search import Glossary, Library, search
    from kitab.service.store import Store
    st = Store(local_dir=folder)
    cur = st.current()
    lib = Library.build([st.read_book(b, v) for b, v in cur["books"].items()], cur["model"])
    emb, gl = Embedder(cur["model"]), Glossary()
    return lambda q: search(lib, emb, q, glossary=gl, top_k=5)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--url"); ap.add_argument("--key-file"); ap.add_argument("--local")
    ap.add_argument("--questions", default=os.path.join(HERE, "questions.yaml"))
    a = ap.parse_args(argv)
    run = local_search(a.local) if a.local else remote_search(a.url, open(a.key_file).read().strip())
    qs = yaml.safe_load(open(a.questions, encoding="utf-8"))["questions"]
    by_lang: dict[str, list[int | None]] = {}
    for item in qs:
        out = run(item["q"])
        res = out.get("results") or out.get("weak_results") or []
        rank = hit_rank(res, item["expect"])
        by_lang.setdefault(item["lang"], []).append(rank)
        mark = f"#{rank}" if rank else ("NOT FOUND" if out.get("status") == "not_found" else "miss")
        top = ", ".join(f"{r['book_id']} {r['vol']}:{r['page']}" for r in res[:3])
        print(f"{mark:>9}  [{item['lang']}] {item['q'][:60]}\n           got: {top}")
    print("\nlanguage  questions  top-3  top-5")
    allr = []
    for lang, ranks in sorted(by_lang.items()):
        allr += ranks
        t3 = sum(1 for r in ranks if r and r <= 3); t5 = sum(1 for r in ranks if r and r <= 5)
        print(f"{lang:<9} {len(ranks):>9}  {t3:>5}  {t5:>5}")
    t3 = sum(1 for r in allr if r and r <= 3); t5 = sum(1 for r in allr if r and r <= 5)
    print(f"{'all':<9} {len(allr):>9}  {t3:>5}  {t5:>5}   ({100 * t3 / len(allr):.0f}% / {100 * t5 / len(allr):.0f}%)")


if __name__ == "__main__":
    main()
