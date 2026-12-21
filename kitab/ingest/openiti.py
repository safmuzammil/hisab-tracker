"""Read an OpenITI mARkdown book into paragraphs with printed page numbers.

OpenITI texts (most of them from al-Maktaba al-Shamela) mark the printed
edition's pages with `PageV01P123`, placed at the END of each page. Every
piece of text therefore belongs to the next page marker that follows it.

Output: a list of Paragraph objects. Each paragraph is a list of Runs, and a
run carries its volume, printed page and whether it is base text (matn).
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field

HEADER_END = "#META#Header#End#"
PAGE_RE = re.compile(r"PageV(\d+)P(\d+)")
MILESTONE_RE = re.compile(r"\s*\bms\d+\b\s*")
FOOTNOTE_REF_RE = re.compile(r"(?<=[\u0621-\u064A\u0660-\u0669])\d{1,2}(?=[\s.,:;،؛)\]]|$)")
MATN_HR_RE = re.compile(r"<span[^>]*matn-hr[^>]*>\s*</span>")
MATN_OPEN_RE = re.compile(r'<span[^>]*class="matn"[^>]*>')
SPAN_CLOSE = "</span>"
TAG_RE = re.compile(r"<[^>]+>")
# Words that open a section heading, in order of level.
HEADING_WORDS = {"كتاب": 1, "باب": 2, "فصل": 3}
KITAB_LINE_RE = re.compile(r"^(كتاب|باب)\s+\S+")
HEADING_START_RE = re.compile(r"^[\(\[]?\s*(كتاب|باب|فصل)\b")

MATN_ON = "\u0001"   # internal markers, never stored
MATN_OFF = "\u0002"


@dataclass
class Run:
    text: str
    vol: int
    page: int
    matn: bool = False


@dataclass
class Paragraph:
    runs: list[Run] = field(default_factory=list)
    heading: dict = field(default_factory=dict)  # {"kitab":..., "bab":..., "fasl":..., "sub":...}

    @property
    def text(self) -> str:
        return "".join(r.text for r in self.runs)

    @property
    def pages(self) -> list[tuple[int, int]]:
        seen = []
        for r in self.runs:
            if r.text.strip() and (r.vol, r.page) not in seen:
                seen.append((r.vol, r.page))
        return seen


@dataclass
class Book:
    meta: dict
    paragraphs: list[Paragraph]
    headings: list[dict]          # every heading found, with level, title, vol, page
    matn_style: str               # "span", "parens" or "none"


def parse_meta(header_lines: list[str]) -> dict:
    meta = {}
    for line in header_lines:
        m = re.match(r"#META#\s*\d+\.(\w+)\s*::\s*(.*)", line)
        if m and m.group(2).strip() not in ("NODATA", "NOTGIVEN", "NOCODE"):
            meta[m.group(1)] = m.group(2).strip()
    return meta


def _clean_inline(s: str) -> str:
    s = MILESTONE_RE.sub(" ", s)
    s = FOOTNOTE_REF_RE.sub("", s)
    s = re.sub(r"0{5,}", " ", s)  # filler lines of zeros in some Shamela exports
    return s


def _detect_matn_style(body: str) -> str:
    if 'class="matn"' in body:
        return "span"
    # Shamela prints the base text of a sharh in parentheses. Treat a book as
    # "parens" style when parentheses are frequent.
    if body.count("(") > 2000 and body.count("(") / max(1, len(body)) > 0.002:
        return "parens"
    return "none"


def read_openiti(raw: str) -> Book:
    lines = raw.splitlines()
    try:
        end = next(i for i, l in enumerate(lines) if l.strip().startswith(HEADER_END))
    except StopIteration:
        end = -1
    meta = parse_meta(lines[: end + 1]) if end >= 0 else {}
    body_lines = lines[end + 1:]
    body = "\n".join(body_lines)
    style = _detect_matn_style(body)

    # 1. Lines -> logical paragraphs and heading events, markup simplified.
    events: list[tuple[str, str]] = []   # ("para", text) | ("head", text)
    cur: list[str] = []

    def flush():
        if cur:
            events.append(("para", " ".join(cur)))
            cur.clear()

    for line in body_lines:
        s = line.rstrip()
        if not s.strip():
            continue
        if s.startswith("### "):
            flush()
            events.append(("head", s.lstrip("#").strip().lstrip("|").strip()))
        elif s.startswith("# "):
            flush()
            cur.append(s[2:].strip())
        elif s.startswith("~~"):
            rest = s[2:].strip()
            # A book title like "كتاب الطهارة" often starts a wrapped line in
            # Shamela texts; start a new paragraph there when the previous
            # sentence has ended.
            prev = PAGE_RE.sub("", " ".join(cur[-2:])).rstrip() if cur else ""
            if KITAB_LINE_RE.match(rest) and (not prev or prev[-1] in ".:)]»"):
                flush()
            cur.append(rest)
        elif PAGE_RE.fullmatch(s.strip()):
            cur.append(s.strip())
        else:
            cur.append(s.strip())
    flush()

    # 2. Within paragraphs: matn markers, pages, runs. Text waits in `pending`
    #    until the next page marker tells us which page it was on.
    paragraphs: list[Paragraph] = []
    headings: list[dict] = []
    path: dict = {}
    pending: list[tuple[Paragraph, str, bool]] = []
    in_matn = False

    def assign(vol: int, page: int):
        for para, text, matn in pending:
            if para.runs and para.runs[-1].vol == vol and para.runs[-1].page == page and para.runs[-1].matn == matn:
                para.runs[-1].text += text
            else:
                para.runs.append(Run(text, vol, page, matn))
        pending.clear()

    def set_heading(level_word: str | None, title: str, para: Paragraph | None):
        title = re.sub(r"\s+", " ", TAG_RE.sub("", title)).strip(" ()[]:.-")
        if len(re.sub(r"[^\u0621-\u064A]", "", title)) < 3:
            return
        title = MILESTONE_RE.sub(" ", title).strip()
        if title.count("[") > title.count("]"):
            title = title.replace("[", "").strip()
        title = re.sub(r"\s+بالتنوين$", "", title).strip()
        level = HEADING_WORDS.get(level_word or "", 4)
        if any(h["level"] == level and h["title"] == title for h in headings[-3:]):
            return
        if level == 1:
            path.clear(); path["kitab"] = title
        elif level == 2:
            path.pop("fasl", None); path.pop("sub", None); path["bab"] = title
        elif level == 3:
            path.pop("sub", None); path["fasl"] = title
        else:
            path["sub"] = title
        headings.append({"level": level, "title": title, "para_index": len(paragraphs)})

    for kind, text in events:
        if kind == "head":
            first = text.strip("[( ").split(" ")[0] if text else ""
            set_heading(first if first in HEADING_WORDS else None, text, None)
            continue
        t = MATN_HR_RE.sub(" ", text)
        if style == "span":
            t = MATN_OPEN_RE.sub(MATN_ON, t).replace(SPAN_CLOSE, MATN_OFF)
            t = TAG_RE.sub("", t)
        else:
            t = TAG_RE.sub("", t)
        t = _clean_inline(t)

        # Heading detected at the start of a paragraph (e.g. "(باب الحيض)" or
        # "كتاب النكاح ..." or matn "فصل [في ...]").
        plain_start = t.replace(MATN_ON, "").replace(MATN_OFF, "").lstrip()
        m = HEADING_START_RE.match(plain_start)
        if m:
            word = m.group(1)
            if plain_start.startswith("("):
                title = plain_start[1: plain_start.find(")")] if ")" in plain_start[:80] else plain_start[:60]
            else:
                stop = re.search(r"[.:(،]|\s(أي|هي|هو|وهو|وهي|بضم|بفتح|بكسر|جمع|ذكر|تقدم|اسم|الأول|بالمعنى)(\s|$)", plain_start[4:80])
                title = plain_start[: 4 + stop.start()] if stop else plain_start[:80]
                title = " ".join(title.split(" ")[:5])
            if title.strip() == "باب":
                nxt = re.search(r"\(([^)]{2,40})\)", plain_start[len(title) + 2: len(title) + 50])
                if nxt:
                    title = "باب " + nxt.group(1)
            set_heading(word, title, None)

        para = Paragraph(heading=dict(path))
        paragraphs.append(para)
        pos = 0
        for pm in PAGE_RE.finditer(t):
            seg = t[pos: pm.start()]
            in_matn = _queue(pending, para, seg, in_matn, style)
            assign(int(pm.group(1)), int(pm.group(2)))
            pos = pm.end()
        in_matn = _queue(pending, para, t[pos:] + " ", in_matn, style)

    if pending:  # text after the last marker: give it the last page seen
        last = next((r for p in reversed(paragraphs) for r in reversed(p.runs)), None)
        assign(last.vol if last else 0, last.page if last else 0)

    for para in paragraphs:
        for r in para.runs:
            r.text = re.sub(r"[ \t]+", " ", r.text)
        while para.runs and not para.runs[0].text.strip():
            para.runs.pop(0)
        if para.runs:
            para.runs[0].text = para.runs[0].text.lstrip()
            para.runs[-1].text = para.runs[-1].text.rstrip()
    paragraphs = [p for p in paragraphs if p.text.strip()]
    # Give each heading the page of the paragraph it sits on.
    for h in headings:
        idx = min(h.pop("para_index"), len(paragraphs) - 1)
        if paragraphs:
            h["vol"], h["page"] = paragraphs[idx].pages[0] if paragraphs[idx].pages else (0, 0)
    return Book(meta=meta, paragraphs=paragraphs, headings=headings, matn_style=style)


def _queue(pending, para, seg: str, in_matn: bool, style: str) -> bool:
    """Split `seg` into matn / sharh pieces and queue them. Returns matn state."""
    if not seg:
        return in_matn
    if style == "span":
        buf = ""
        for ch in seg:
            if ch == MATN_ON or ch == MATN_OFF:
                if buf:
                    pending.append((para, buf, in_matn))
                buf = ""
                in_matn = ch == MATN_ON
            else:
                buf += ch
        if buf:
            pending.append((para, buf, in_matn))
        return in_matn
    if style == "parens":
        # Base text sits inside (...). Quran {...} and brackets are not matn.
        buf = ""
        for ch in seg:
            if ch == "(" and not in_matn:
                if buf:
                    pending.append((para, buf, False))
                buf, in_matn = "(", True
            elif ch == ")" and in_matn:
                pending.append((para, buf + ")", True))
                buf, in_matn = "", False
            else:
                buf += ch
        if buf:
            pending.append((para, buf, in_matn))
        return in_matn
    pending.append((para, seg, False))
    return in_matn
