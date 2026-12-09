"""Inspect saved candidate DOCX files independently of either browser editor."""
import argparse
from pathlib import Path
import xml.etree.ElementTree as ET

from check_docx import BODY, W, compare, read_package

ROOT = Path(__file__).parent
CORPUS = ROOT / "results/corpus"
SOURCES = {
    "handover": (ROOT / "public/fixtures/handover-fa-en.docx", "بازگشت به سرویس", "بازگشت به بهره‌برداری"),
    "academic": (CORPUS / "academic-fa.docx", "نشانۀ بازبینی پژوهش", "یادداشت نهایی پژوهش"),
    "register": (CORPUS / "register-fa-en.docx", "گزارش میدانی", "گزارش بهره‌برداری"),
    "letter": (CORPUS / "business-en-letter.docx", "Appendix. Independent measurements", "Appendix. Verified measurements"),
}


def key_features(parts):
    body = ET.fromstring(parts[BODY])
    relationship_namespace = "{http://schemas.openxmlformats.org/package/2006/relationships}"
    links = set()
    for path, data in parts.items():
        if not path.endswith(".rels"):
            continue
        for rel in ET.fromstring(data).iter(relationship_namespace + "Relationship"):
            if rel.get("Type", "").endswith("/hyperlink"):
                links.add(rel.get("Target"))
    return {
        "heading/list styles": [node.get(W + "val") for node in body.iter(W + "pStyle")],
        "numbering marks": [node.get(W + "val") for node in body.iter(W + "numId")],
        "repeating table headers": sum(1 for _ in body.iter(W + "tblHeader")),
        "hyperlink targets": links,
    }


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("directory", type=Path)
parser.add_argument("--external", type=Path)
parser.add_argument("--phase3-edits", action="store_true",
                    help="Use the exact heading substitutions from phase3-regression.mjs.")
args = parser.parse_args()
if args.external:
    SOURCES["external"] = (args.external, "Meeting Minutes [Example]", "Meeting Minutes [Reviewed]")
results = {}
for path in sorted(args.directory.glob("*.docx")):
    if args.phase3_edits:
        endings = {"-0-edited": "بازگشت به بهره‌برداری", "-1-edited": "آغاز مجدد به سرویس"}
        after = next((value for suffix, value in endings.items() if path.stem.endswith(suffix)), None)
        if after is None:
            continue
        source, before, _ = SOURCES["handover"]
    else:
        kind = path.stem.rsplit("-", 1)[-1]
        if kind not in SOURCES:
            continue
        source, before, after = SOURCES[kind]
    differences = compare(source, path, [(before, after)])
    original = key_features(read_package(source))
    saved = key_features(read_package(path))
    differences += [key + " changed" for key in original if original[key] != saved[key]]
    results[path.name] = differences
    print(path.name + ": " + (", ".join(differences) if differences else "PASS"))
if not results:
    parser.error("No qualification DOCX exports matched the supplied corpus.")
raise SystemExit(any(results.values()))
