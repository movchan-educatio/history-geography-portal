"""Reports how readable the text layer of each official PDF is."""
import re
from pathlib import Path

import pymupdf

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets" / "official-tests"
LETTER_RE = re.compile(r"[A-Za-zА-Яа-яІіЇїЄєҐґ]")
CYR_RE = re.compile(r"[А-Яа-яІіЇїЄєҐґ]")

for pdf in sorted(ASSETS.glob("*/*-test.pdf")):
    doc = pymupdf.open(pdf)
    text = "\n".join(page.get_text("text") for page in doc)
    letters = LETTER_RE.findall(text)
    cyr = CYR_RE.findall(text)
    ratio = len(cyr) / max(1, len(letters))
    words = len(re.findall(r"[А-Яа-яІіЇїЄєҐґ]{4,}", text))
    print(f"{pdf.parent.name:10} {pdf.stem:8} pages={doc.page_count:3} cyrillic={ratio:5.1%} ukrainian_words={words:5}")
