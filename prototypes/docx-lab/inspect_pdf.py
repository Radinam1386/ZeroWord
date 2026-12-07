"""Report page geometry and text-layer signals for already-generated lab PDFs."""
import argparse
import json
from pathlib import Path
import unicodedata

from pypdf import PdfReader

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("files", nargs="+", type=Path)
args = parser.parse_args()
for file in args.files:
    reader = PdfReader(file)
    results = []
    for index, page in enumerate(reader.pages, start=1):
        text = page.extract_text()
        normalized = unicodedata.normalize("NFKC", text)
        results.append({
            "page": index,
            "sizePt": [round(float(page.mediabox.width), 2), round(float(page.mediabox.height), 2)],
            "textChars": len(text),
            "nulChars": text.count("\x00"),
            "persianLetters": sum("\u0600" <= char <= "\u06ff" and char.isalpha() for char in normalized),
            "hasEnglishBodyAnchor": "FIELD OPERATIONS" in text or "WATER RESOURCES STUDY" in text,
            "hasOwnPageNumber": f"Page {index}" in normalized,
            "hasApplicationUI": any(ui in text for ui in ("Open local DOCX", "Download DOCX copy", "Print document")),
            "fonts": len(page.get("/Resources", {}).get("/Font", {})),
        })
    print(json.dumps({"file": str(file), "pages": results}, ensure_ascii=False))
