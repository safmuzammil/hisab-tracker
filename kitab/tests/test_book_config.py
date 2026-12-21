"""book_config merges books.yaml with Firestore, which may hold only the indexing status."""
from types import SimpleNamespace

import pytest

from kitab.service.index_book import book_config


class FakeDb:
    def __init__(self, docs):
        self.docs = docs

    def collection(self, _name):
        return self

    def document(self, book_id):
        d = self.docs.get(book_id)
        return SimpleNamespace(get=lambda: SimpleNamespace(exists=d is not None, to_dict=lambda: d))


def test_status_only_doc_keeps_yaml_details():
    cfg = book_config("kanz-raghibin", FakeDb({"kanz-raghibin": {"index": {"state": "failed"}}}))
    assert cfg["source"] == "openiti" and cfg["openiti"] and cfg["title"]


def test_firestore_overrides_yaml_and_adds_books():
    db = FakeDb({"fath-muin": {"title": "New"}, "added": {"source": "openiti", "openiti": "x"}})
    assert book_config("fath-muin", db)["title"] == "New"
    assert book_config("added", db)["openiti"] == "x"


def test_unknown_book():
    with pytest.raises(KeyError):
        book_config("nope", FakeDb({"nope": {"index": {"state": "failed"}}}))