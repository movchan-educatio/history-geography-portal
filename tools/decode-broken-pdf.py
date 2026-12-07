"""Experimental decoder for UTSOYAO PDFs with a broken font encoding.

The broken PDFs share one glyph substitution alphabet. Readable test PDFs are
used as a Ukrainian language corpus, then a hill-climbing solver finds the
cipher -> letter mapping.

Run from the project root:
    python tools/decode-broken-pdf.py
"""
import math
import random
import re
from collections import Counter, defaultdict
from pathlib import Path

import pymupdf

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets" / "official-tests"

READABLE = [
    ASSETS / "history" / "2016-test.pdf",
    ASSETS / "history" / "2017-test.pdf",
    ASSETS / "history" / "2018-test.pdf",
    ASSETS / "history" / "2019-test.pdf",
    ASSETS / "history" / "2020-test.pdf",
]
BROKEN = [
    ASSETS / "geography" / "2021-test.pdf",
    ASSETS / "history" / "2021-test.pdf",
]

UK = "абвгґдеєжзиіїйклмнопрстуфхцчшщьюя"
CLEAN_RE = re.compile(r"[^а-яА-ЯІіЇїЄєҐґ ]+")
LETTER_RE = re.compile(r"[^\W\d_]", re.UNICODE)


def pdf_text(path: Path) -> str:
    doc = pymupdf.open(path)
    return "\n".join(page.get_text("text") for page in doc)


def normalize_corpus(text: str) -> str:
    text = text.lower().replace("’", "").replace("'", "")
    text = CLEAN_RE.sub(" ", text)
    return re.sub(r"\s+", " ", text).strip()


def build_model(corpus: str, order: int = 3) -> dict:
    counts = defaultdict(Counter)
    pad = " " * (order - 1)
    data = pad + corpus + " "
    for i in range(len(data) - order + 1):
        ctx = data[i:i + order - 1]
        counts[ctx][data[i + order - 1]] += 1
    model = {}
    for ctx, counter in counts.items():
        total = sum(counter.values())
        model[ctx] = {ch: math.log((n + 0.1) / (total + 0.1 * (len(UK) + 1))) for ch, n in counter.items()}
    return model


def score(text: str, model: dict, order: int, floor: float) -> float:
    total = 0.0
    pad = " " * (order - 1)
    data = pad + text
    for i in range(len(data) - order + 1):
        ctx = data[i:i + order - 1]
        nxt = data[i + order - 1]
        total += model.get(ctx, {}).get(nxt, floor)
    return total


def main() -> None:
    random.seed(42)
    corpus = normalize_corpus(" ".join(pdf_text(p) for p in READABLE))
    print("corpus chars:", len(corpus))
    order = 3
    model = build_model(corpus, order)
    floor = math.log(0.1 / (1 + 0.1 * (len(UK) + 1)))

    cipher = pdf_text(BROKEN[0]).lower()
    # keep only letters and spaces; other punctuation stays out of the mapping
    symbols = sorted({ch for ch in cipher if LETTER_RE.match(ch)})
    print("distinct cipher symbols:", len(symbols), "".join(symbols))

    # ciphertext stream: map letters to placeholders, keep spaces
    stream = []
    for ch in cipher:
        if ch == " ":
            stream.append(" ")
        elif ch in symbols:
            stream.append(ch)
    stream = re.sub(r" +", " ", "".join(stream)).strip()
    print("ciphertext letters:", sum(1 for c in stream if c != " "))
    stream = stream[:4000]

    # initial mapping by frequency alignment
    uk_freq = Counter(corpus)
    cipher_freq = Counter(c for c in stream if c != " ")
    uk_order = [c for c, _ in uk_freq.most_common() if c in UK or c == " "]
    cipher_order = [c for c, _ in cipher_freq.most_common()]
    mapping = {}
    for i, c in enumerate(cipher_order):
        mapping[c] = uk_order[i] if i < len(uk_order) else random.choice(UK)

    def decoded(m):
        return "".join(m.get(c, c) if c != " " else " " for c in stream)

    def delta_swap(m, a, b):
        cur = score(decoded(m), model, order, floor)
        m[a], m[b] = m[b], m[a]
        new = score(decoded(m), model, order, floor)
        if new < cur:
            m[a], m[b] = m[b], m[a]
            return False
        return True

    best = dict(mapping)
    best_score = score(decoded(mapping), model, order, floor)
    letters = list(mapping)
    for restart in range(4):
        m = dict(best)
        for _ in range(2500):
            a, b = random.sample(letters, 2)
            delta_swap(m, a, b)
        s = score(decoded(m), model, order, floor)
        if s > best_score:
            best, best_score = dict(m), s
        print("restart", restart, "score", round(s), "best", round(best_score))

    text = decoded(best)
    print("\n--- decoded sample ---\n", text[:1500])
    Path(ROOT / "content" / "raw").mkdir(parents=True, exist_ok=True)
    (ROOT / "content" / "raw" / "decoded-2021.txt").write_text(text, encoding="utf-8")
    print("\nmapping:", " ".join(f"{k}->{v}" for k, v in sorted(best.items())))


if __name__ == "__main__":
    main()
