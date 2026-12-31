import os
import numpy as np
import pytest

from kitab.ingest.openiti import read_openiti
from kitab.ingest.chunk import make_chunks
from kitab.service.embed import HashEmbedder
from kitab.service.search import BM25, Glossary, Library, blend, search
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


def test_glossary_english_word_endings():
    g = Glossary()
    assert "ولغ" in g.expand("a pot the dog licked")          # licked -> lick
    assert "المسافر" in g.expand("when travelling")           # travelling -> travel
    assert "الحيض" in g.expand("when can a girl menstruate")  # menstruate ~ menstruation
    assert g.expand("What's the rule? Don't") == []


def test_glossary_malayalam_inflections_keep_vowel_signs():
    from kitab.service.search import gloss_norm
    # Malayalam vowel signs are not \w: they must survive, or words fall apart into letters.
    assert gloss_norm("വുദുവിന്റെ") == "വുദുവിന്റെ"
    g = Glossary()
    assert "العصر" in g.expand("അസ്വർ നമസ്കാരത്തിന്റെ സമയം")     # ം ending inflected
    assert "الصلاة" in g.expand("നമസ്കാരത്തിന്റെ സമയം")
    assert "الزكاة" in g.expand("സകാത്തിന്റെ നിസാബ്")            # ് ending inflected
    assert "الوتر" in g.expand("വിത്റിന്റെ റക്അത്തുകൾ")
    # old (ര്) and new (ർ) spellings of final r are the same word
    assert g.expand("നിര്ബന്ധം") == g.expand("നിർബന്ധം")
    # no stray matches from single letters
    assert "الانتقال" not in g.expand("സാക്ഷികളില്ലാതെ നിക്കാഹ് സാധുവാകുമോ?")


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


def test_exact_words_win_when_meaning_search_misses_the_passage():
    # Real scores (meaning, keyword) for "say the movement takbirs aloud so followers can hear":
    # Fath al-Mu'in 1:108-109 has the ruling but was outside the meaning top 50, so it ranked 16th.
    top = [(0.5578, 12.7), (0.5176, 12.4), (0.5456, 9.0), (0.5436, 9.1), (0.5142, 10.6),
           (0.5337, 7.6), (0.5194, 8.4), (0.499, 11.5), (0.5206, 7.6), (0.5116, 8.4)]
    others = [(0.5, 0.0)] * 50                # close in meaning, none of the words
    word_only = [(0.36, 6.0)] * 30            # some of the words, another topic
    ruling = (0.4715, 33.3)
    dense, bm = np.array(top + others + word_only + [ruling]).T
    s = blend(dense, bm, 50, 0.5)
    assert max(s, key=s.get) == len(dense) - 1


def test_blend_without_keywords_follows_meaning():
    s = blend(np.array([0.1, 0.5, 0.3]), np.zeros(3), 3, 0.5)
    assert sorted(s, key=lambda i: -s[i]) == [1, 2, 0]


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


def test_follow_joins_the_correction_in_the_next_passage():
    from kitab.service.search import with_next
    base = {"book_id": "t", "kitab": "ك", "bab": "", "fasl": "", "sub": ""}
    a = {**base, "text": "الجماعة سنة مؤكدة. وقيل نعم.", "vol": 1, "page": 253, "vol_end": 1, "page_end": 254,
         "pages": ["1:253", "1:254"], "page_starts": [[0, 1, 253], [19, 1, 254]], "matn_ranges": [[0, 18]]}
    b = {**base, "text": "وقيل نعم. (قلت الأصح أنها فرض كفاية) والله أعلم.", "vol": 1, "page": 254, "vol_end": 1, "page_end": 255,
         "pages": ["1:254", "1:255"], "page_starts": [[0, 1, 254], [37, 1, 255]], "matn_ranges": [[10, 36]]}
    m = with_next([a, b], 0)
    assert m["text"] == "الجماعة سنة مؤكدة. وقيل نعم. (قلت الأصح أنها فرض كفاية) والله أعلم."  # the shared sentence once
    assert [m["text"][x:y] for x, y in m["matn_ranges"]] == ["الجماعة سنة مؤكدة.", b["text"][10:36]]
    off = m["page_starts"][-1]
    assert off[1:] == [1, 255] and m["text"][off[0]:] == b["text"][37:]
    assert (m["page"], m["page_end"], m["pages"]) == (253, 255, ["1:253", "1:254", "1:255"])
    assert with_next([a, {**b, "bab": "x"}], 0) is a and with_next([a], 0) is a


def test_follow_does_not_list_the_joined_passage_twice():
    lib, emb = lib_from(BOOK)
    plain = search(lib, emb, "أقل الحيض", glossary=Glossary())
    r = search(lib, emb, "أقل الحيض", glossary=Glossary(), follow=True)
    assert r["follow"] is True and plain["follow"] is False
    assert r["results"][0]["text"] == plain["results"][0]["text"]  # another section is never joined
