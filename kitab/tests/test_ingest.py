from kitab.ingest.normalize import normalize_arabic, tokens
from kitab.ingest.openiti import read_openiti
from kitab.ingest.chunk import make_chunks

SAMPLE = """######OpenITI#
#META# 020.BookTITLE	:: كتاب تجربة
#META#Header#End#

### | كتاب الطهارة
# (يشترط لرفع الحدث) والنجس (ماء مطلق) وهو ما يقع عليه اسم ماء بلا قيد.
~~وهذا تمام الصفحة الأولى ms0001 من الكتاب.
PageV01P010
~~وهذه الصفحة الثانية (فصل) في المياه، والماء طهور1.
PageV01P011
"""


def test_normalize():
    assert normalize_arabic("الصَّلاةُ") == "الصلاه"
    assert normalize_arabic("إِلَى أَحْمَد") == "الي احمد"
    assert normalize_arabic("مـــاء") == "ماء"
    assert normalize_arabic("ﺍﻟﺼﻼﺓ") == "الصلاه"  # presentation forms from PDFs
    assert tokens("Wudu, الوضوء!") == ["wudu", "الوضوء"]


def test_pages_and_matn():
    book = read_openiti(SAMPLE)
    assert book.matn_style == "none"  # too few parentheses for detection in a tiny sample
    para = book.paragraphs[0]
    assert para.pages == [(1, 10), (1, 11)]
    assert "ms0001" not in para.text
    assert "طهور1" not in para.text and "طهور" in para.text
    assert para.heading["kitab"] == "كتاب الطهارة"


def test_chunks_record_every_page():
    book = read_openiti(SAMPLE)
    chunks = make_chunks(book, "t")
    assert len(chunks) == 1
    d = chunks[0].to_dict()
    assert d["pages"] == ["1:10", "1:11"]
    off = d["page_starts"][1][0]
    assert d["text"][off:].lstrip().startswith("وهذه الصفحة الثانية")
