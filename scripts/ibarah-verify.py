"""Check the Ibarah passages (lib/ibarah.js) against the book text and an Arabic morphological dictionary.

  node -e "import('./lib/ibarah.js').then(m=>console.log(JSON.stringify(m.PASSAGES)))" > /tmp/ibarah.json
  python scripts/ibarah-verify.py /tmp/ibarah.json <fath-muin OpenITI file> <kanz-raghibin OpenITI file>

Needs: pip install camel-tools, then: camel_data -i morphology-db-msa-r13
1. Every passage, with its vowels removed, must be on the printed page it cites, word for word.
2. Every word is looked up in the CALIMA dictionary. A word is confirmed when the dictionary lists exactly this
   vowelling with the stated case or mood. Anything else is printed for a person to look at; it is not always an error.
"""
import json, re, sys, warnings
from pathlib import Path
warnings.filterwarnings("ignore")
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from kitab.ingest.normalize import normalize_arabic  # the same rules the app uses

MARKS = re.compile("[\u064b-\u0652\u0670]")


def pages(path):
    t = Path(path).read_text(encoding="utf-8").split("#META#Header#End#")[1]
    t = re.sub(r"\n~~", " ", t)
    t = re.sub(r"\bms\d+\b|<[^>]+>|\[[^\]]*\d[^\]]*\]|^#+( \|)?", " ", t, flags=re.M)  # tags, editor's numbered references
    parts = re.split(r"PageV(\d+)P(\d+)", t)
    return {(int(parts[i + 1]), int(parts[i + 2])): normalize_arabic(parts[i]) for i in range(0, len(parts) - 2, 3)}


def simplify(w):
    """One spelling for the same reading: no sukun, no fatha before a long alif, no shadda after al-."""
    w = re.sub("[\u0652\u0670\u0640]", "", w).replace("\u0671", "ا")
    w = re.sub("\u0651([\u064b-\u0650])", "\\1\u0651", w)             # vowel first, then shadda
    w = re.sub("\u064b(\u0651?)([اى])", "\\1\\2\u064b", w)             # tanwin fath after its alif
    w = re.sub("\u064e(\u0651?)(?=[اى])", r"\1", w)
    w = re.sub("^((?:[وفبك][\u064e\u0650]|ل\u0650)?)ا[\u064e-\u0650]", r"\1ا", w)  # vowel of a joining alif
    w = re.sub("^((?:[وفبك][\u064e\u0650])?ال|ل\u0650ل)(.)([\u064e-\u0650]?)\u0651", r"\1\2\3", w)
    w = re.sub("^((?:[وفبك][\u064e\u0650])?ال)[\u064e-\u0650]ا[\u064e-\u0650]?", r"\1ا", w)  # الِاعتكاف
    return w


# Small words the dictionary spells its own way, and the vowel that joins a word to the next one (مِنَ الْ).
KNOWN = {"مِنَ", "وَمِنَ", "وَعَنِ", "أَيِ", "ذَلِكَ", "بِذَلِكَ", "هَذِهِ", "اللَّهُ", "اللَّهِ", "مِمَّا", "إِلَّا", "وَإِلَّا", "بِكَذَا"}
DIPTOTES = {"رَمَضَانَ", "شَعْبَانَ", "بِآخَرَ"}  # fatha stands for jarr

# Not in the dictionary with this vowelling, looked at one by one (Dec 2026) and kept: classical forms it lacks
# (قَبول, عَجَزَ, جُنُب, سَلَم, مُؤْجِر), endings it leaves off (شيء), and spelling differences.
REVIEWED = set("""
    مُفْتَتَحَةٌ وَسُمِّيَتْ لِاشْتِمَالِهَا وَالنَّمَاءُ مُفْطِرٍ شَيْءٍ بِشَيْءٍ قَبْلَ
    وَاصْطِلَاحًا وَاسْتِمْدَادُهُ وَالسُّنَّةِ وَاجْتِنَابُ نَوَاهِيهِ يُؤْخَذُ الْمُحْدِثُ
    وَالْجُنُبُ وَالنُّفَسَاءُ وَيُعَبَّرُ بِنَوَاقِضِ قُبُلِهِ الْمُتَوَضِّئِ دُبُرِهِ
    الْعَشْرِ الِاعْتِكَافِ كَالنَّذْرِ ظُفْرَهُ عَشْرِ يَذْبَحَهَا لِيَحْفَظَهَا عَجَزَ
    قَبُولُهَا كُرِهَ الْمُؤْجِرِ وَكُرِهَ لِعِظَمِ ثِنْتَا تَسَحُّرٌ مَاءٍ الِانْتِفَاعُ مَعَ
    وَصَى الشَّيْءَ الْمُوصِيَ دُنْيَاهُ عُقْبَاهُ أَمْكَنَهُ بِظَاءٍ وَالثَّانِي كَالسَّفَرِ
    الْجُمُعَةِ السَّلَمِ
""".split())


def end(w):
    """Without the last vowel: the dictionary leaves the mood vowel off many verbs."""
    return re.sub("[\u064b-\u0650]?(\u0651?)$", r"\1", simplify(w))


def main(js, fath, kanz):
    from camel_tools.morphology.analyzer import Analyzer
    from camel_tools.morphology.database import MorphologyDB
    an = Analyzer(MorphologyDB.builtin_db("calima-msa-r13"))
    books = {"fath-muin": pages(fath), "kanz-raghibin": pages(kanz)}
    data, bad, ok, stem, seen, look = json.loads(Path(js).read_text(encoding="utf-8")), 0, 0, 0, 0, []
    for p in data:
        text = normalize_arabic(" ".join(w["ar"] for w in p["words"]))
        found = text in books[p["book"]].get((p["vol"], p["page"]), "")
        bad += not found
        if not found:
            print("NOT ON PAGE", p["id"], p["vol"], p["page"], text)
        for w in p["words"]:
            v = re.sub("[^\u0621-\u0652\u0670\u0671]|\u0640", "", w["ar"])
            res = an.analyze(MARKS.sub("", v))
            same = [a for a in res if simplify(a["diac"]) == simplify(v)]
            c = w["case"]
            want = {"n": ("n", "i"), "a": ("a", "s"), "g": ("g",), "j": ("j",)}.get(c)
            fits = [a for a in same if not want or c == "b" or a["cas"] in want or a["mod"] in want or "u" in (a["cas"], a["mod"])]
            verb = w["role"].startswith("v") and any(end(a["diac"]) == end(v) and a["pos"] == "verb" for a in res)
            if fits or v in KNOWN or v in DIPTOTES:
                ok += 1
            elif verb:
                stem += 1  # the ending of these is checked in test/ibarah.test.mjs
            elif v in REVIEWED:
                seen += 1
            else:
                look.append((p["id"], v, w["role"], c, "case?" if same else "not listed", sorted({a["diac"] for a in res})[:7]))
    for x in look:
        print("LOOK", *x)
    print(f"{len(data)} passages, {bad} not on their page. {ok} words confirmed, {stem} verbs confirmed up to the last vowel, {seen} reviewed by hand, {len(look)} to look at.")
    return bad


if __name__ == "__main__":
    sys.exit(1 if main(*sys.argv[1:4]) else 0)
