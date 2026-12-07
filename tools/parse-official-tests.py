"""Parse official UTSOYAO test booklets + answer keys into the JSON bank used by
official-tests.js.

Usage:
    python tools/parse-official-tests.py

Expects files in assets/official-tests/<subject>/<year>-test.pdf and
<year>-keys.pdf, writes/updates content/official-tests-bank.json.

The parser keeps only single-choice questions (5 options А-Д) that do not rely
on images, and verifies every answer against the official keys.
"""
import json
import re
import sys
from pathlib import Path

import fitz

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets" / "official-tests"
BANK = ROOT / "content" / "official-tests-bank.json"

SUBJECTS = {
    "history": "Історія України",
    "geography": "Географія",
}
SOURCE_PAGE = {
    "history": "https://testportal.gov.ua/istoriya-ukrayiny-{year}",
    "geography": "https://testportal.gov.ua/geografiya-{year}",
}

OPTION_LETTERS = "АБВГД"
OPTION_RE = re.compile(r"^\s*([АБВГДA-E])[\s\)\.:\-]+(.*)$")
OPTION_LINE_RE = re.compile(r"^\s*([АБВГДA-E])\s*$")
NOISE_RE = re.compile(
    r"^(\s*=+\s*PAGE|Завдання\s|Пам.ятайте|Частина\s|Будьте|Не погіршуйте|Результат|"
    r"Історія України ХХ|Бланк|Номер|Відповідь|Увага|Не робіть)",
    re.IGNORECASE,
)
QUESTION_RE = re.compile(r"^\s*(\d{1,2})\s*[\.\)]\s*(.*)$")
IMAGE_RE = re.compile(
    r"рисун|малюн|картосхем|карт[аіуе]|зображен|фрагмент|схем[аі]|фото|портрет|репродукц|ілюстрац|плакат",
    re.IGNORECASE,
)
CONTEXT_RE = re.compile(
    r"цитован|наведен|згадан|цього (документа|тексту|уривка)|поданого (тексту|документа)|у документі",
    re.IGNORECASE,
)


def pdf_text(path: Path) -> str:
    doc = fitz.open(path)
    return "\n".join(page.get_text("text") for page in doc)


def test_text(path: Path) -> str:
    """Prefer the decoded text layer produced by tools/decode-official-tests.py."""
    decoded = path.with_name(path.stem + "-decoded.txt")
    if decoded.exists():
        return decoded.read_text(encoding="utf-8")
    return pdf_text(path)


def normalize(text: str) -> str:
    text = text.replace("\u00ad", "").replace("\ufeff", "")
    text = re.sub(r"[ \t]+", " ", text)
    # put each option marker on its own line
    text = re.sub(r"(?<![\n])\s([АБВГДA-E])[\s\)\.:\-]\s+", r"\n\1) ", text)
    return text


def parse_questions(text: str):
    lines = normalize(text).splitlines()
    questions, current = [], None
    for line in lines:
        qm = QUESTION_RE.match(line)
        if qm:
            n = int(qm.group(1))
            if 1 <= n <= 120:
                if current:
                    questions.append(current)
                current = {"n": n, "text": qm.group(2).strip(), "options": []}
                continue
        if current is None:
            continue
        stripped = line.strip()
        if not stripped or NOISE_RE.match(line):
            continue
        om = OPTION_RE.match(line)
        # any single letter-like symbol can be an option marker in the decoded
        # layer (the font mapping may not resolve the label glyph itself)
        single = re.match(r"^(\S)(?:\s+(.*))?$", stripped)
        if om and len(current["options"]) < 6:
            current["options"].append({"label": om.group(1), "text": om.group(2).strip()})
        elif single and single.group(1).isalpha() and len(current["options"]) < 5:
            label = OPTION_LETTERS[len(current["options"])]
            current["options"].append({"label": label, "text": (single.group(2) or "").strip()})
        elif current["options"]:
            current["options"][-1]["text"] += " " + stripped
        else:
            current["text"] += " " + stripped
    if current:
        questions.append(current)
    # keep the first complete run of each number
    out, seen = [], set()
    for q in questions:
        if q["n"] in seen:
            continue
        seen.add(q["n"])
        out.append(q)
    return out


def parse_keys(text: str):
    keys = {}
    # form 1: pairs "1. А" / "1 А"
    for m in re.finditer(r"(?<![\d])(\d{1,2})\s*\*?\s*[\.\)]?\s*([АБВГД])", text):
        n, letter = int(m.group(1)), m.group(2)
        if 1 <= n <= 120 and n not in keys:
            keys[n] = letter
    if len(keys) >= 10:
        return keys
    # form 2: a row of numbers followed by a row of letters
    lines = [re.sub(r"\s+", " ", l).strip() for l in text.splitlines()]
    numbers, letters = [], []
    for line in lines:
        nums = re.findall(r"(?<!\d)\d{1,2}(?!\d)", line)
        if len(nums) >= 10 and not letters:
            numbers = [int(x) for x in nums if 1 <= int(x) <= 120]
            continue
        if numbers and re.fullmatch(r"([АБВГД][\s,;]*)+", line):
            letters = re.findall(r"[АБВГД]", line)
            break
    if numbers and len(numbers) == len(letters):
        return dict(zip(numbers, letters))
    return keys


def parse_pair(subject: str, year: int, test_pdf: Path, keys_pdf: Path):
    questions = parse_questions(test_text(test_pdf))
    keys = parse_keys(pdf_text(keys_pdf))
    kept, skipped_image, skipped_incomplete, skipped_key, skipped_context = [], 0, 0, 0, 0
    for q in questions:
        blob = q["text"] + " " + " ".join(o["text"] for o in q["options"])
        if IMAGE_RE.search(blob):
            skipped_image += 1
            continue
        if CONTEXT_RE.search(q["text"]) and len(q["text"]) < 240:
            skipped_context += 1
            continue
        labels = [o["label"] for o in q["options"]]
        valid_labels = labels in (["А", "Б", "В", "Г"], ["А", "Б", "В", "Г", "Д"])
        if not valid_labels or any(not o["text"].strip() for o in q["options"]):
            skipped_incomplete += 1
            continue
        option_texts = [o["text"].strip().lower() for o in q["options"]]
        if len(set(option_texts)) != len(option_texts):
            skipped_incomplete += 1
            continue
        answer = keys.get(q["n"])
        if answer not in labels:
            skipped_key += 1
            continue
        kept.append({
            "n": q["n"],
            "text": q["text"].strip(),
            "options": q["options"],
            "answer": answer,
        })
    meta = {
        "id": f"{subject}-{year}",
        "subject": subject,
        "year": year,
        "title": f"{SUBJECTS[subject]} · ЗНО {year} (основна сесія)",
        "pdf": test_pdf.relative_to(ROOT).as_posix(),
        "keysPdf": keys_pdf.relative_to(ROOT).as_posix(),
        "sourceUrl": SOURCE_PAGE[subject].format(year=year),
        "questions": kept,
    }
    stats = {
        "kept": len(kept),
        "image": skipped_image,
        "incomplete": skipped_incomplete,
        "noKey": skipped_key,
        "context": skipped_context,
        "parsed": len(questions),
        "keys": len(keys),
    }
    return meta, stats


def main() -> None:
    if not ASSETS.exists():
        print("no assets/official-tests directory")
        raise SystemExit(1)
    bank = json.loads(BANK.read_text(encoding="utf-8")) if BANK.exists() else {"meta": {}, "tests": []}
    tests = {t["id"]: t for t in bank.get("tests", [])}
    found = 0
    for subject in SUBJECTS:
        folder = ASSETS / subject
        if not folder.exists():
            continue
        for test_pdf in sorted(folder.glob("*-test.pdf")):
            year = int(test_pdf.name.split("-")[0])
            keys_pdf = folder / f"{year}-keys.pdf"
            if not keys_pdf.exists():
                print(f"skip {subject} {year}: no keys")
                continue
            meta, stats = parse_pair(subject, year, test_pdf, keys_pdf)
            if not meta["questions"]:
                print(f"skip {subject} {year}: nothing parsed {stats}")
                continue
            tests[meta["id"]] = meta
            found += 1
            print(f"{subject} {year}: kept {stats['kept']} | image {stats['image']} | incomplete {stats['incomplete']} | no key {stats['noKey']} | keys {stats['keys']}")
    bank["tests"] = sorted(tests.values(), key=lambda t: (t["subject"], -t["year"]))
    BANK.write_text(json.dumps(bank, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"saved {len(bank['tests'])} tests to {BANK} (parsed now: {found})")


if __name__ == "__main__":
    main()
