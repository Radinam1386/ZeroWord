"""Report page geometry and text-layer signals for already-generated lab PDFs."""
import argparse
import json
from pathlib import Path
import unicodedata

from pypdf import PdfReader

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("files", nargs="+", type=Path)
parser.add_argument("--phase3-sheets", action="store_true",
                    help="Check the known corpus page, furniture, and image invariants.")
args = parser.parse_args()
failures = []
fixtures = {
    "handover": (3, (595.3, 841.9), "FIELD OPERATIONS", "Handover record", [1, 0, 0]),
    "register": (6, (595.3, 841.9), "WATER RESOURCES STUDY", "Qualification record", [0, 0, 0, 0, 0, 1]),
    "letter": (2, (792, 612), "WATER RESOURCES STUDY", "Qualification record", [0, 0]),
}
for file in args.files:
    reader = PdfReader(file)
    results = []
    fixture = next((value for name, value in fixtures.items() if file.stem.endswith("-" + name)), None)
    if args.phase3_sheets and (fixture is None or len(reader.pages) != fixture[0]):
        failures.append(f"{file.name}: unexpected document or page count")
    for index, page in enumerate(reader.pages, start=1):
        text = page.extract_text()
        normalized = unicodedata.normalize("NFKC", text)
        report = {
            "page": index,
            "sizePt": [round(float(page.mediabox.width), 2), round(float(page.mediabox.height), 2)],
            "textChars": len(text),
            "nulChars": text.count("\x00"),
            "persianLetters": sum("\u0600" <= char <= "\u06ff" and char.isalpha() for char in normalized),
            "hasEnglishBodyAnchor": "FIELD OPERATIONS" in text or "WATER RESOURCES STUDY" in text,
            "hasOwnPageNumber": f"Page {index}" in normalized,
            "hasApplicationUI": any(ui in text for ui in ("Open local DOCX", "Download DOCX copy", "Print document")),
            "fonts": len(page["/Resources"].get("/Font", {})),
            "images": len(page.images),
        }
        results.append(report)
        if args.phase3_sheets and fixture and index <= fixture[0]:
            _, size, header, footer, images = fixture
            footer_text = f"{footer} • Page {index}"
            if (any(abs(actual - target) > 1 for actual, target in zip(report["sizePt"], size))
                    or header not in normalized or footer_text not in normalized
                    or len(normalized.strip()) < 200 or report["hasApplicationUI"]
                    or report["images"] != images[index - 1]):
                failures.append(f"{file.name} page {index}: geometry, furniture, body or image mismatch")
    print(json.dumps({"file": str(file), "pages": results}, ensure_ascii=False))
if failures:
    raise SystemExit("\n".join(failures))
