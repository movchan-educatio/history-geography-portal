"""Apply the cracked font mapping to every broken UTSOYAO test PDF.

Reads content/raw/font-map.json (created by tools/crack-pdf-font.py) and writes
<name>-decoded.txt next to each PDF. tools/parse-official-tests.py prefers those
decoded files over the raw glyph layer.
"""
import json
import re
from pathlib import Path

import pymupdf

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets" / "official-tests"
FONT_MAP = ROOT / "content" / "raw" / "font-map.json"
PUNCT = {"·": "'", "©": "«", "ª": "»", "²": "–", "\u00ad": "", "\x0b": " ", "\x0c": " "}
CYR = re.compile(r"[А-Яа-яІіЇїЄєҐґ]")


def main() -> None:
    fallback = json.loads(FONT_MAP.read_text(encoding="utf-8"))["mapping"] if FONT_MAP.exists() else {}
    for pdf in sorted(ASSETS.glob("*/*-test.pdf")):
        key = f"{pdf.parent.name}-{pdf.stem.split('-')[0]}"
        map_file = FONT_MAP.parent / f"font-map-{key}.json"
        mapping = json.loads(map_file.read_text(encoding="utf-8"))["mapping"] if map_file.exists() else fallback
        doc = pymupdf.open(pdf)
        raw = "\n".join(page.get_text("text") for page in doc)
        letters = [c for c in raw if c.isalpha()]
        cyr_share = sum(1 for c in letters if CYR.match(c)) / max(1, len(letters))
        decoded = "".join(mapping.get(ch, PUNCT.get(ch, ch)) for ch in raw)
        # collapse leftover control characters
        decoded = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", " ", decoded)
        out = pdf.with_name(pdf.stem + "-decoded.txt")
        out.write_text(decoded, encoding="utf-8")
        print(f"{pdf.parent.name}/{pdf.name}: cyrillic {cyr_share:.1%} -> {out.name}")


if __name__ == "__main__":
    main()
