"""Extract text (and image inventory) from official UTSOYAO test PDFs.

Usage:
    python tools/extract-official-tests.py assets/official-tests/history/2021-test.pdf

Writes <pdf>.txt next to the PDF and prints a short summary.
The PDFs are used locally for a non-commercial school project with attribution
to UTSOYAO.
"""
import sys
from pathlib import Path

import fitz  # PyMuPDF


def main() -> None:
    if len(sys.argv) < 2:
        print("usage: python tools/extract-official-tests.py <file.pdf> [...]")
        raise SystemExit(2)
    for raw in sys.argv[1:]:
        pdf = Path(raw)
        doc = fitz.open(pdf)
        chunks = []
        images = 0
        for page in doc:
            chunks.append(f"\n===== PAGE {page.number + 1} =====\n")
            chunks.append(page.get_text("text"))
            images += len(page.get_images(full=True))
        text = "".join(chunks)
        out = pdf.with_suffix(".txt")
        out.write_text(text, encoding="utf-8")
        print(f"{pdf.name}: pages={doc.page_count} images={images} chars={len(text)} -> {out.name}")


if __name__ == "__main__":
    main()
