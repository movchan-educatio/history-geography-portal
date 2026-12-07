"""Crack the font substitution of each broken UTSOYAO PDF.

OCR (tesseract, ukr) is used only as a noisy key: it is aligned with the broken
text layer and votes for cipher->letter mappings. The final text is decoded from
the exact glyph layer, so OCR errors do not leak into the content.

Different PDFs may use different font subsets, so each PDF gets its own map:
content/raw/font-map-<subject>-<year>.json

Usage:
    python tools/crack-pdf-font.py [pdf ...]
"""
import json
import re
import subprocess
import sys
import tempfile
from collections import Counter, defaultdict
from pathlib import Path

import pymupdf

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets" / "official-tests"
RAW = ROOT / "content" / "raw"
DEFAULT_PDFS = (
    [ASSETS / "geography" / f"{y}-test.pdf" for y in range(2016, 2022)]
    + [ASSETS / "history" / "2021-test.pdf"]
)
TESS = r"C:\Program Files\Tesseract-OCR\tesseract.exe"
TESSDATA = Path(r"C:\Users\USER_UA\AppData\Local\Temp\opencode\portal-audit\tessdata")

UK = "абвгґдеєжзиіїйклмнопрстуфхцчшщьюя"
UK_SET = set(UK)
CIPHER_LETTER = re.compile(r"[^\W\d_]", re.UNICODE)
WORD_RE = re.compile(r"\S+")
TRIM = ".,;:!?()«»\"'’“”„–—-"
PUNCT = {"·": "'", "©": "«", "ª": "»", "²": "–", "\u00ad": "", "\x0b": " ", "\x0c": " "}


def ocr_page(png: Path) -> str:
    result = subprocess.run(
        [TESS, str(png), "-", "-l", "ukr+eng", "--tessdata-dir", str(TESSDATA), "--psm", "3"],
        capture_output=True, text=True, encoding="utf-8", errors="replace",
    )
    return result.stdout or ""


def words_of(text: str):
    return [w.strip(TRIM) for w in WORD_RE.findall(text) if w.strip(TRIM)]


def align(gw, ow):
    """Order-preserving alignment of two word lists; returns paired words."""
    n, m = len(gw), len(ow)
    dp = [[0.0] * (m + 1) for _ in range(n + 1)]
    back = [[None] * (m + 1) for _ in range(n + 1)]
    for i in range(1, n + 1):
        dp[i][0] = dp[i - 1][0] - 0.2
        back[i][0] = "g"
    for j in range(1, m + 1):
        dp[0][j] = dp[0][j - 1] - 0.2
        back[0][j] = "o"
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            best = dp[i - 1][j - 1] + (1.0 if len(gw[i - 1]) == len(ow[j - 1]) else -0.5)
            move = "p"
            if dp[i - 1][j] - 0.2 > best:
                best, move = dp[i - 1][j] - 0.2, "g"
            if dp[i][j - 1] - 0.2 > best:
                best, move = dp[i][j - 1] - 0.2, "o"
            dp[i][j], back[i][j] = best, move
    pairs, i, j = [], n, m
    while i > 0 or j > 0:
        move = back[i][j]
        if move == "p":
            pairs.append((gw[i - 1], ow[j - 1]))
            i -= 1
            j -= 1
        elif move == "g":
            i -= 1
        else:
            j -= 1
    return pairs


def crack(pdf: Path):
    votes = defaultdict(Counter)
    paired = 0
    with tempfile.TemporaryDirectory() as tmp:
        doc = pymupdf.open(pdf)
        for page in doc:
            garbled = page.get_text("text")
            if not any(not ch.isascii() and CIPHER_LETTER.match(ch) and ch not in UK_SET for ch in garbled):
                continue
            png = Path(tmp) / f"p{page.number}.png"
            page.get_pixmap(dpi=250).save(png)
            ocr = ocr_page(png)
            gw, ow = words_of(garbled), words_of(ocr)
            if not gw or not ow:
                continue
            for g, o in align(gw, ow):
                if len(g) != len(o):
                    continue
                for gc, oc in zip(g, o):
                    if CIPHER_LETTER.match(gc) and gc not in UK_SET and oc.isalpha() and oc.lower() in UK_SET:
                        votes[gc][oc] += 1
                paired += 1
    mapping, conflicts = {}, 0
    for cipher, counter in votes.items():
        best, count = counter.most_common(1)[0]
        total = sum(counter.values())
        if count >= 2 and count / total >= 0.5:
            mapping[cipher] = best
        if len(counter) > 1 and counter.most_common(2)[0][1] - counter.most_common(2)[1][1] < 2:
            conflicts += 1
    return mapping, {"pairedWords": paired, "cipherSymbols": len(votes), "mapped": len(mapping), "conflicts": conflicts}


def main() -> None:
    pdfs = [Path(p) for p in sys.argv[1:]] or DEFAULT_PDFS
    RAW.mkdir(parents=True, exist_ok=True)
    for pdf in pdfs:
        if not pdf.exists():
            print("missing", pdf)
            continue
        key = f"{pdf.parent.name}-{pdf.stem.split('-')[0]}"
        mapping, stats = crack(pdf)
        out = RAW / f"font-map-{key}.json"
        out.write_text(json.dumps({"mapping": mapping, "stats": stats}, ensure_ascii=False, indent=2), encoding="utf-8")
        # sample decode for a quick human check
        doc = pymupdf.open(pdf)
        sample = doc[1].get_text("text")[:1200]
        decoded = "".join(mapping.get(ch, PUNCT.get(ch, ch)) for ch in sample)
        (RAW / f"font-decode-{key}.txt").write_text(decoded, encoding="utf-8")
        print(f"{key}: paired {stats['pairedWords']}, symbols {stats['cipherSymbols']}, mapped {stats['mapped']}, conflicts {stats['conflicts']}")


if __name__ == "__main__":
    main()
