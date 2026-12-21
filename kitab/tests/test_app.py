import time

from fastapi.testclient import TestClient

from kitab.service import app as appmod, config
from kitab.service.embed import HashEmbedder
from kitab.service.index_book import build
from kitab.service.store import Store
from kitab.tests.test_service import BOOK


def test_app_end_to_end(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "SERVICE_KEY", "k" * 32)
    monkeypatch.setattr("kitab.service.index_book.fetch_text", lambda cfg: BOOK)
    monkeypatch.setattr("kitab.service.index_book.book_config", lambda b, db=None: {"id": b, "title": "تجربة", "source": "openiti"})
    store, emb = Store(local_dir=str(tmp_path)), HashEmbedder()
    build("t1", store, emb)
    appmod.S.store, appmod.S.embedder = store, emb
    monkeypatch.setattr(appmod, "Embedder", lambda name="": emb)
    with TestClient(appmod.app) as c:
        for _ in range(50):
            if c.get("/health").json()["state"] != "loading":
                break
            time.sleep(0.05)
        h = c.get("/health").json()
        assert h["state"] == "ready" and h["chunks"] == 2, h
        assert c.post("/search", json={"q": "الحيض"}).status_code == 401
        hdr = {"X-Kitab-Key": "k" * 32}
        r = c.post("/search", json={"q": "أقل الحيض وأكثره"}, headers=hdr).json()
        assert r["status"] == "ok" and r["results"][0]["page"] == 11
        p = c.get("/page", params={"book": "t1", "vol": 1, "page": 11}, headers=hdr).json()
        assert p["text"].startswith("أقل الحيض") and p["prev"] == [1, 10]
        assert c.get("/books", headers=hdr).json()["books"][0]["title"] == "تجربة"
