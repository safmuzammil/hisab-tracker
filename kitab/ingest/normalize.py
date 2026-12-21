"""Arabic text normalization used for both indexing and querying.

The same function must run on book text and on questions, or keyword search
will miss. The original text is always kept separately; this is only for matching.
"""
import re
import unicodedata

# Harakat, tanween, shadda, sukun, dagger alef, Quranic annotation marks.
_TASHKEEL = re.compile(r"[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED]")
_TATWEEL = "\u0640"
_ALEF = re.compile(r"[\u0622\u0623\u0625\u0671]")  # آ أ إ ٱ -> ا
_PUNCT = re.compile(r"[^\w\s]", re.UNICODE)
_SPACES = re.compile(r"\s+")
_ARABIC_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")


def normalize_arabic(text: str, *, keep_punct: bool = False) -> str:
    """Return a matching form of `text`.

    - NFKC first, which turns Arabic presentation forms (common in PDF
      extraction) into ordinary letters.
    - Removes tashkeel and tatweel.
    - Unifies alef forms to ا, alef maqsura ى to ي, ta marbuta ة to ه.
    - Arabic-Indic digits to ASCII, punctuation to spaces (unless keep_punct).
    Non-Arabic text (English, Malayalam) passes through apart from case folding.
    """
    if not text:
        return ""
    t = unicodedata.normalize("NFKC", text)
    t = _TASHKEEL.sub("", t).replace(_TATWEEL, "")
    t = _ALEF.sub("\u0627", t)
    t = t.replace("\u0649", "\u064A").replace("\u0629", "\u0647")
    t = t.translate(_ARABIC_DIGITS)
    if not keep_punct:
        t = _PUNCT.sub(" ", t)
    return _SPACES.sub(" ", t).strip().casefold()


def tokens(text: str) -> list[str]:
    """Normalized word tokens for keyword (BM25) search."""
    return [w for w in normalize_arabic(text).split(" ") if w]


# Common Arabic function words (normalized), ignored when counting keyword
# matches so that "في" or "من" alone never counts as a hit.
STOPWORDS = set(normalize_arabic(
    "في من على إلى الى عن ما لا لم لن أن إن هل كيف ماذا متى أين هو هي هم ذلك هذا هذه التي الذي الذين "
    "أو او و ثم قد كان كانت يكون به بها له لها فيه فيها عليه عليها منه منها كل بعض غير بين عند إذا اذا "
    "مع أي اي حكم يجوز ما هو"
).split())


def keywords(text: str) -> list[str]:
    """Tokens without function words, for the keyword side of search."""
    return [w for w in tokens(text) if w not in STOPWORDS and len(w) > 1]


_PREFIXES = ("وال", "بال", "كال", "فال", "لل", "ال", "و", "ف", "ب", "ل")


def stem(word: str) -> str:
    """Very light Arabic stemmer for keyword search: drops one common prefix
    (wa-, fa-, bi-, li-, al- and their combinations). Applied the same way to
    book text and questions, so it only has to be consistent, not perfect."""
    if not ("\u0621" <= word[:1] <= "\u064A"):
        return word
    for p in _PREFIXES:
        if word.startswith(p) and len(word) - len(p) >= 3:
            return word[len(p):]
    return word
