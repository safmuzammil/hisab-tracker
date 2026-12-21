import os
import numpy as np
import pytest

from kitab.ingest.openiti import read_openiti
from kitab.ingest.chunk import make_chunks
from kitab.service.embed import HashEmbedder
from kitab.service.search import BM25, Glossary, Library, search
from kitab.service.store import Store

BOOK = """#META#Header#End#
### | باب الوضوء
# فروض الوضوء ستة: النية وغسل الوجه وغسل اليدين ومسح الرأس وغسل الرجلين والترتيب.
PageV01P010
### | باب الحيض
# أقل الحيض يوم وليلة وأكثره خمسة عشر يوما وغالبه ست أو سبع.
PageV01P011
"""


def lib_from(text, book_id="t"):
    emb = HashEmbedder()
    chunks = [c.to_dict() for c in make_chunks(read_openiti(text), book_id)]
    vecs = emb.encode([c["text"] for c in chunks])
    return Library.build([({"book_id": book_id, "title": "كتاب"}, chunks, vecs)], emb.model_name), emb


def test_glossary_matches_english_and_malayalam_forms():
    g = Glossary()
    assert "الوضوء" in g.expand("How many fard acts of wudu?")
    assert "الوضوء" in g.expand("വുദുവിന്റെ ഫർളുകൾ എത്ര")
    assert "الحيض" in g.expand("minimum period of menstruation")


def test_search_arabic_and_glossary_fallback():
    lib, emb = lib_from(BOOK)
    r = search(lib, emb, "أقل الحيض", glossary=Glossary())
    assert r["status"] == "ok" and r["results"][0]["page"] == 11
    r = search(lib, emb, "minimum menstruation days", glossary=Glossary())
    assert r["status"] == "ok" and r["results"][0]["page"] == 11


def test_not_found_for_unrelated_question():
    lib, emb = lib_from(BOOK)
    r = search(lib, emb, "قواعد كرة القدم الحديثة", glossary=Glossary())
    assert r["status"] == "not_found" and r["results"] == []


def test_store_roundtrip(tmp_path):
    st = Store(local_dir=str(tmp_path))
    v = np.random.rand(2, 4).astype(np.float32)
    st.write_book("b1", "v1", {"book_id": "b1"}, [{"id": 1}, {"id": 2}], v, [{"vol": 1, "page": 5, "text": "x", "matn_ranges": []}])
    st.set_current("b1", "v1", "m")
    meta, ch, vec = st.read_book("b1", "v1")
    assert len(ch) == 2 and vec.dtype == np.float16
    assert st.read_pages("b1", "v1")[(1, 5)]["text"] == "x"
    with pytest.raises(ValueError):
        st.set_current("b2", "v1", "other-model")
