"""Parse official UTSOYAO test booklets + answer keys into the JSON bank used by
official-tests.js.

Keeps single-choice questions (4-5 options) and, when possible, the document
excerpt and the image that belong to each question.

Usage:
    python tools/parse-official-tests.py

Expects assets/official-tests/<subject>/<year>-test.pdf and <year>-keys.pdf,
writes/updates content/official-tests-bank.json and saves question images under
assets/official-tests/images/<subject>/<year>/.
"""
import json
import re
from pathlib import Path

import pymupdf

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets" / "official-tests"
IMAGES = ASSETS / "images"
BANK = ROOT / "content" / "official-tests-bank.json"

SUBJECTS = {"history": "Історія України", "geography": "Географія"}
SOURCE_PAGE = {
    "history": "https://testportal.gov.ua/istoriya-ukrayiny-{year}",
    "geography": "https://testportal.gov.ua/geografiya-{year}",
}

OPTION_LETTERS = "АБВГД"
OPTION_RE = re.compile(r"^\s*([АБВГДA-E])[\s\)\.:\-]+(.*)$")
QUESTION_RE = re.compile(r"^\s*(\d{1,2})\s*[\.\)]\s*(.*)$")
IMAGE_REF_RE = re.compile(
    r"на (картосхемі|карті|рисунку|фото|зображенні|схемі|плакаті)|зображен|фото|рисун|картосхем|плакат",
    re.IGNORECASE,
)
CONTEXT_RE = re.compile(
    r"цитован|наведен|згадан|цього (документа|тексту|уривка)|поданого (тексту|документа)|у документі",
    re.IGNORECASE,
)
GARBAGE_RE = re.compile(r"[\u0180-\u024F\u0250-\u02AF]")  # broken-font glyphs (Latin Extended-B / IPA)
NOISE_RE = re.compile(
    r"^(\s*=+\s*PAGE|Завдання\s|Пам.ятайте|Частина\s|Будьте|Не погіршуйте|Результат|"
    r"Історія України ХХ|Бланк|Номер|Відповідь|Увага|Не робіть|©|УЦОЯО)",
    re.IGNORECASE,
)


def pdf_text(path: Path) -> str:
    doc = pymupdf.open(path)
    return "\n".join(page.get_text("text") for page in doc)


def test_text(path: Path) -> str:
    """Prefer a decoded text layer, but only when the font map is trustworthy."""
    decoded = path.with_name(path.stem + "-decoded.txt")
    key = f"{path.parent.name}-{path.stem.split('-')[0]}"
    map_file = ROOT / "content" / "raw" / f"font-map-{key}.json"
    if decoded.exists() and map_file.exists():
        try:
            if len(json.loads(map_file.read_text(encoding="utf-8"))["mapping"]) >= 40:
                return decoded.read_text(encoding="utf-8")
        except (ValueError, KeyError):
            pass
    return pdf_text(path)


def normalize(text: str) -> str:
    text = text.replace("\u00ad", "").replace("\ufeff", "")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"(?<![\n])\s([АБВГДA-E])[\s\)\.:\-]\s+", r"\n\1) ", text)
    return text


def parse_questions(text: str):
    lines = normalize(text).splitlines()
    questions, current = [], None
    in_stats, seen_corr = False, False
    for line in lines:
        qm = QUESTION_RE.match(line)
        if qm and 1 <= int(qm.group(1)) <= 120:
            if current:
                questions.append(current)
            current = {"n": int(qm.group(1)), "text": qm.group(2).strip(), "options": [], "context": ""}
            in_stats, seen_corr = False, False
            continue
        if current is None:
            continue
        stripped = line.strip()
        if not stripped or NOISE_RE.match(line):
            continue
        # UTSOYAO psychometric reports embed the answer key after each question
        if re.match(r"^Відповіді учасників", line):
            in_stats, seen_corr = True, False
            continue
        if in_stats:
            if stripped.startswith("Кореляція") or stripped == "(Rit)":
                seen_corr = True
            elif seen_corr and len(stripped) == 1 and stripped in "АБВГД":
                current["key"] = stripped
                seen_corr = False
            continue
        om = OPTION_RE.match(line)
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

    out, seen = [], set()
    for q in questions:
        if q["n"] in seen:
            continue
        seen.add(q["n"])
        out.append(q)
    attach_contexts(text, out)
    return out


def clean_context(raw: str) -> str:
    raw = re.sub(r"=+\s*PAGE\s*\d+\s*=+", " ", raw)
    raw = re.sub(r"©\s*Український центр[^\n]*", " ", raw)
    raw = re.sub(r"\s+", " ", raw)
    return raw.strip()


def attach_contexts(text: str, questions) -> None:
    """Find 'Прочитайте ... завдання N-M' excerpts and attach them to N..M."""
    by_n = {q["n"]: q for q in questions}
    pattern = re.compile(
        r"(?:Прочитайте|Проаналізуйте|Розгляньте|Опрацюйте)[^«]{0,220}?завдання\s+(\d+)\s*[–-]\s*(\d+)[^«]{0,140}«(.{40,}?)»",
        re.S,
    )
    for match in pattern.finditer(text):
        start, end = int(match.group(1)), int(match.group(2))
        context = clean_context(match.group(0))
        for n in range(start, end + 1):
            q = by_n.get(n)
            if q and not q.get("context"):
                q["context"] = context
    # the excerpt sometimes leaks into the last option of the previous question
    for q in questions:
        for option in q["options"]:
            for marker in ("Прочитайте", "Проаналізуйте", "Розгляньте", "Опрацюйте"):
                at = option["text"].find(marker)
                if at >= 0:
                    option["text"] = option["text"][:at].strip()
                    break


# Answer-key PDFs use a broken font for option letters; these are the same
# glyphs decoded earlier from readable words ("Будьте", "Галява", "В").
KEY_LETTER_MAP = {"Ǯ": "А", "ǯ": "Б", "ǰ": "В", "Ǳ": "Г", "ǲ": "Д"}


def parse_external_keys(text: str):
    fixed = "".join(KEY_LETTER_MAP.get(ch, ch) for ch in text)
    return parse_keys(fixed)


def parse_keys(text: str):
    keys = {}
    for m in re.finditer(r"(?<![\d])(\d{1,2})\s*\*?\s*[\.\)]?\s*([АБВГД])", text):
        n, letter = int(m.group(1)), m.group(2)
        if 1 <= n <= 120 and n not in keys:
            keys[n] = letter
    if len(keys) >= 10:
        return keys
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


def collect_images(pdf: Path, subject: str, year: int, session=None):
    """Map question number -> saved image paths, using the vertical layout."""
    out = {}
    doc = pymupdf.open(pdf)
    target = IMAGES / subject / (str(year) + (f"-s{session}" if session else ""))
    for page in doc:
        blocks = page.get_text("dict")["blocks"]
        anchors = []
        images = []
        for block in blocks:
            bbox = block.get("bbox") or (0, 0, 0, 0)
            if block.get("type") == 0:
                first = ""
                for line in block.get("lines", []):
                    for span in line.get("spans", []):
                        first += span.get("text", "")
                    if first.strip():
                        break
                m = QUESTION_RE.match(first)
                if m and 1 <= int(m.group(1)) <= 120:
                    anchors.append((bbox[1], int(m.group(1))))
            elif block.get("type") == 1:
                data = block.get("image")
                if not data:
                    continue
                w, h = bbox[2] - bbox[0], bbox[3] - bbox[1]
                if w < 55 or h < 40:
                    continue
                images.append((bbox, block.get("ext", "png"), data))
        anchors.sort()
        if not anchors:
            continue
        for bbox, ext, data in images:
            cy = (bbox[1] + bbox[3]) / 2
            owner = None
            for y, n in anchors:
                if y <= cy + 8:
                    owner = n
                else:
                    break
            if owner is None:
                continue
            target.mkdir(parents=True, exist_ok=True)
            ext = "jpg" if ext == "jpeg" else ext
            index = len(out.get(owner, []))
            file = target / f"{owner}-{index + 1}.{ext}"
            file.write_bytes(data)
            out.setdefault(owner, []).append(file.relative_to(ROOT).as_posix())
    return out


def parse_pair(subject: str, year: int, test_pdf: Path, keys_pdf=None, session=None, ext_keys=None):
    questions = parse_questions(test_text(test_pdf))
    keys = parse_keys(pdf_text(keys_pdf)) if keys_pdf else {}
    if ext_keys:
        for n, letter in ext_keys.items():
            keys.setdefault(n, letter)
    images = collect_images(test_pdf, subject, year, session)
    kept, skipped_image, skipped_incomplete, skipped_key, skipped_context, skipped_garbled = [], 0, 0, 0, 0, 0
    for q in questions:
        blob = q["text"] + " " + " ".join(o["text"] for o in q["options"])
        if GARBAGE_RE.search(blob):
            skipped_garbled += 1
            continue
        if any(len(re.findall(r"[А-Яа-яІіЇїЄєҐґ]", o["text"])) < 2 for o in q["options"]):
            skipped_incomplete += 1
            continue
        img_list = images.get(q["n"], [])
        if not img_list and IMAGE_REF_RE.search(blob) and q["n"] > 1:
            img_list = images.get(q["n"] - 1, [])[:1]  # shared map/illustration above the group
        if IMAGE_REF_RE.search(blob) and not img_list:
            skipped_image += 1
            continue
        if CONTEXT_RE.search(q["text"]) and not q["context"]:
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
        answer = q.get("key") or keys.get(q["n"])
        if answer not in labels:
            skipped_key += 1
            continue
        item = {"n": q["n"], "text": q["text"].strip(), "options": q["options"], "answer": answer}
        if q["context"]:
            item["context"] = q["context"]
        if img_list:
            item["images"] = img_list
        kept.append(item)
    suffix = f"-s{session}" if session else ""
    meta = {
        "id": f"{subject}-{year}{suffix}",
        "subject": subject,
        "year": year,
        "label": f"{year} · {session}" if session else str(year),
        "title": f"{SUBJECTS[subject]} · НМТ {year} (сесія {session})" if session else f"{SUBJECTS[subject]} · ЗНО {year} (основна сесія)",
        "pdf": test_pdf.relative_to(ROOT).as_posix(),
        "sourceUrl": SOURCE_PAGE[subject].format(year=year),
        "questions": kept,
    }
    if keys_pdf:
        meta["keysPdf"] = keys_pdf.relative_to(ROOT).as_posix()
    stats = {"kept": len(kept), "image": skipped_image, "incomplete": skipped_incomplete, "noKey": skipped_key, "context": skipped_context, "garbled": skipped_garbled, "parsed": len(questions), "keys": len(keys), "withImages": sum(1 for q in kept if q.get("images"))}
    return meta, stats


def main() -> None:
    bank = json.loads(BANK.read_text(encoding="utf-8")) if BANK.exists() else {"meta": {}, "tests": []}
    tests = {t["id"]: t for t in bank.get("tests", [])}
    for subject in SUBJECTS:
        folder = ASSETS / subject
        if not folder.exists():
            continue
        for test_pdf in sorted(folder.glob("*-test.pdf")):
            year = int(test_pdf.name.split("-")[0])
            keys_pdf = folder / f"{year}-keys.pdf"
            if not keys_pdf.exists():
                continue
            meta, stats = parse_pair(subject, year, test_pdf, keys_pdf)
            if not meta["questions"]:
                print(f"skip {subject} {year}: nothing parsed {stats}")
                continue
            tests[meta["id"]] = meta
            print(f"{subject} {year}: kept {stats['kept']} (with images {stats['withImages']}) | image {stats['image']} | incomplete {stats['incomplete']} | no key {stats['noKey']} | context {stats['context']} | garbled {stats['garbled']}")

    # NMT 2022+ from the regional UTSOYAO archive: keys are inside the PDF.
    nmt_dir = ASSETS / "nmt"
    if nmt_dir.exists():
        for pdf in sorted(nmt_dir.glob("*.pdf")):
            m = re.match(r"^(history|geography)-(\d{4})-session(\d)$", pdf.stem)
            if not m:
                continue
            subject, year, session = m.group(1), int(m.group(2)), int(m.group(3))
            keys_file = nmt_dir / "keys" / f"{subject}-{year}-v{session}.pdf"
            ext_keys = parse_external_keys(pdf_text(keys_file)) if keys_file.exists() else None
            meta, stats = parse_pair(subject, year, pdf, session=session, ext_keys=ext_keys)
            if not meta["questions"]:
                print(f"skip nmt {subject} {year} s{session}: nothing parsed {stats}")
                continue
            meta["sourceUrl"] = "https://lv.testportal.gov.ua/?page_id=229"
            tests[meta["id"]] = meta
            print(f"nmt {subject} {year} s{session}: kept {stats['kept']} (with images {stats['withImages']}) | no key {stats['noKey']} | incomplete {stats['incomplete']}")

    bank["tests"] = sorted(tests.values(), key=lambda t: (t["subject"], -t["year"]))
    BANK.write_text(json.dumps(bank, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    total = sum(len(t["questions"]) for t in bank["tests"])
    print(f"saved {len(bank['tests'])} tests / {total} questions to {BANK}")


if __name__ == "__main__":
    main()
