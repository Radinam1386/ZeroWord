"""Independently compare authored DOCX files with saved copies."""
import argparse
from hashlib import sha256
from pathlib import Path
import xml.etree.ElementTree as ET
from zipfile import ZipFile

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
BODY = "word/document.xml"


def read_package(path):
    with ZipFile(path) as archive:
        assert archive.testzip() is None, path
        return {part: archive.read(part) for part in archive.namelist() if not part.endswith("/")}


def parse_parts(parts):
    return {
        name: ET.fromstring(data)
        for name, data in parts.items()
        if name.endswith((".xml", ".rels"))
    }


def paragraphs(node):
    return [
        "".join(piece.text or "" for piece in paragraph.iter(W + "t"))
        for paragraph in node.iter(W + "p")
    ]


def on(element):
    return element.get(W + "val", "1") in {"1", "on", "true"}


def properties(parts, trees):
    body = trees[BODY]
    return {
        "page_sizes": [sorted(node.attrib.items()) for node in body.iter(W + "pgSz")],
        "page_margins": [sorted(node.attrib.items()) for node in body.iter(W + "pgMar")],
        "page_breaks": sum(node.get(W + "type") == "page" for node in body.iter(W + "br")),
        "rtl_paragraphs": [index for index, node in enumerate(body.iter(W + "p"))
                           if any(on(flag) for flag in node.findall(f"{W}pPr/{W}bidi"))],
        "rtl_run_text": ["".join(text.text or "" for text in node.iter(W + "t"))
                         for node in body.iter(W + "r")
                         if any(on(flag) for flag in node.findall(f"{W}rPr/{W}rtl"))],
        "rtl_tables": sum(on(node) for node in body.iter(W + "bidiVisual")),
        "table_dimensions": [[len(row.findall(W + "tc")) for row in table.findall(W + "tr")]
                             for table in body.iter(W + "tbl")],
        "head_foot_text": sorted((name.rsplit("/", 1)[-1][:6], paragraphs(tree))
                                 for name, tree in trees.items()
                                 if name.startswith(("word/header", "word/footer"))),
        "page_fields": sum((node.get(W + "instr") or node.text or "").strip().upper() == "PAGE"
                           for name, tree in trees.items() if name.startswith("word/")
                           for node in tree.iter() if node.tag in {W + "fldSimple", W + "instrText"}),
        "direct_fonts": sorted({value for node in body.iter(W + "rFonts")
                                for attr, value in node.attrib.items()
                                if attr in {W + "ascii", W + "hAnsi", W + "cs", W + "eastAsia"}}),
        "media_hashes": sorted(sha256(data).hexdigest() for name, data in parts.items()
                               if name.startswith("word/media/")),
    }


def substitutions(values, changes):
    for before, after in changes:
        values = [value.replace(before, after, 1) if before in value else value for value in values]
    return values


def compare(original, output, changes):
    source_parts = read_package(original)
    target_parts = read_package(output)
    source = parse_parts(source_parts)
    target = parse_parts(target_parts)
    expected = substitutions(paragraphs(source[BODY]), changes)
    actual = paragraphs(target[BODY])
    problems = []
    if expected != actual:
        problems.append(f"body paragraphs differ (expected {len(expected)}, got {len(actual)})")
    left = properties(source_parts, source)
    right = properties(target_parts, target)
    # A legitimate edit may split a same-direction run. Check the combined logical text.
    left["rtl_run_text"] = "".join(substitutions(left["rtl_run_text"], changes))
    right["rtl_run_text"] = "".join(right["rtl_run_text"])
    for key in left:
        if left[key] != right[key]:
            if key == "direct_fonts" and set(left[key]) <= set(right[key]):
                continue
            problems.append(f"{key} changed")
    if set(source_parts) - set(target_parts):
        problems.append("package paths removed: " + ", ".join(sorted(set(source_parts) - set(target_parts))))
    return problems


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--results", type=Path, default=Path("results"))
    parser.add_argument("--external", type=Path)
    args = parser.parse_args()
    fixture = Path(__file__).parent / "public" / "fixtures" / "handover-fa-en.docx"
    paths = sorted(args.results.glob("*.docx"))
    if not paths:
        parser.error("no exported DOCX found in results")
    success = True
    for path in paths:
        if path.stem.endswith("-external-original"):
            if not args.external:
                continue
            differences = [] if path.read_bytes() == args.external.read_bytes() else ["original bytes changed"]
            print(f"{path.name}: " + (", ".join(differences) if differences else "PASS"))
            success = success and not differences
            continue
        if path.stem.endswith("-external"):
            if not args.external:
                continue
            source, changes = args.external, [("Meeting Minutes [Example]", "Meeting Minutes [Reviewed]")]
        elif path.stem.endswith("-offline"):
            source, changes = fixture, [("West Wing", "Offline Annex")]
        else:
            source, changes = fixture, [
                ("West Wing", "West Annex"),
                ("بازگشت به سرویس", "بازگشت به بهره‌برداری"),
            ]
        differences = compare(source, path, changes)
        print(f"{path.name}: " + (", ".join(differences) if differences else "PASS"))
        success = success and not differences
    return 0 if success else 1


if __name__ == "__main__":
    raise SystemExit(main())
