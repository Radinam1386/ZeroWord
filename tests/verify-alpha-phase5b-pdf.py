"""Check the real Chrome PDF downloads from alpha-phase5b.mjs with two extractors."""
import json
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

from pypdf import PdfReader


FIXTURES = {
    # Page count, width/height in points, recurring body-independent header, body probes.
    'custom-portrait': (2, 595.3, 708.65, 'Operations', ['First body paragraph', 'Second body paragraph']),
    'handover-a4': (3, 595.3, 841.9, 'FIELD OPERATIONS', ['North Building meter pilot', 'MT-104', 'Appendix A']),
    'handover-landscape': (4, 841.9, 595.3, 'FIELD OPERATIONS', ['North Building meter pilot', 'MT-104', 'Appendix A']),
    'business-en-letter': (2, 792, 612, 'WATER RESOURCES STUDY', ['North and West meter stations', 'Appendix. Independent measurements']),
    'academic-fa': (1, 595.3, 841.9, 'WATER RESOURCES STUDY', ['Dataset', '2026']),
    'register-fa-en': (6, 595.3, 841.9, 'WATER RESOURCES STUDY', ['MT-101', 'MT-145']),
}
BIDI = re.compile('[\u200e\u200f\u202a-\u202e\u2066-\u2069]')


def plain(text):
    return ' '.join(BIDI.sub('', text).split())


def poppler(path, *args):
    return subprocess.check_output(['pdftotext', *args, str(path), '-']).decode()


def inspect(path, fixture):
    count, width, height, header, probes = fixture
    pdf = PdfReader(path)
    extracted = [plain(page.extract_text() or '') for page in pdf.pages]
    layout = [plain(page) for page in poppler(path, '-layout').rstrip('\f').split('\f')]
    bbox = ET.fromstring(poppler(path, '-bbox'))
    assert len(pdf.pages) == len(layout) == count, path
    for page in pdf.pages:
        assert abs(float(page.mediabox.width) - width) < 1 and abs(float(page.mediabox.height) - height) < 1, path
    furniture = re.compile(
        r'FIELD OPERATIONS\s*/\s*METERING PILOT|WATER RESOURCES STUDY\s*/\s*FIELD RECORD|'
        r'Handover record\s*•\s*Page \d+|Qualification record\s*•\s*Page \d+|'
        r'Operations|گزارش|تحویل|[12] of 2|[|]'
    )
    for index, (first, second) in enumerate(zip(extracted, layout), 1):
        for text in (first, second):
            assert header in text and len(furniture.sub('', text).strip()) > 25, (path, index, text)
    for probe in probes:
        assert probe in ' '.join(extracted) and probe in ' '.join(layout), (path, probe)
    for page in bbox.findall('.//{*}page'):
        body_words = 0
        for word in page.findall('.//{*}word'):
            x1, y1, x2, y2 = (float(word.get(key)) for key in ('xMin', 'yMin', 'xMax', 'yMax'))
            assert -1 <= x1 <= x2 <= width + 1 and -1 <= y1 <= y2 <= height + 1, (path, word.text)
            if 0.075 * height < (y1 + y2) / 2 < 0.91 * height:
                body_words += 1
        assert body_words >= 4, (path, 'No body text in Poppler bounding boxes')
    combined = ' '.join(extracted + layout)
    for chrome in ('Saved locally', 'Download original', 'Experimental print preview', 'Page layout'):
        assert chrome not in combined, (path, chrome)
    if path.stem == 'custom-portrait':
        for index, (first, second) in enumerate(zip(extracted, layout), 1):
            assert f'{index} of 2' in first and f'{index} of 2' in second, (first, second)
    large_image_pages = [index for index, page in enumerate(pdf.pages, 1)
                         if any(image.image and image.image.width >= 100 for image in page.images)]
    expected_image_pages = {'handover-a4': [1], 'handover-landscape': [2], 'register-fa-en': [6]}
    assert large_image_pages == expected_image_pages.get(path.stem, []), (path, large_image_pages)
    print(json.dumps({
        'fixture': path.stem, 'pages': count,
        'pt': [float(pdf.pages[0].mediabox.width), float(pdf.pages[0].mediabox.height)],
        'image_pages': large_image_pages,
        'persian_title_pypdf': 'صورت‌جلسه تحویل سامانه پایش مصرف آب' in ' '.join(extracted),
        'persian_title_poppler': 'صورت‌جلسه تحویل سامانه پایش مصرف آب' in ' '.join(layout),
        'english_parentheses_pypdf': 'GW-42 (West Wing)' in ' '.join(extracted),
        'english_parentheses_poppler': 'GW-42 (West Wing)' in ' '.join(layout),
    }, ensure_ascii=False))


if __name__ == '__main__':
    directory = Path(sys.argv[1])
    for name in sys.argv[2:] or FIXTURES:
        inspect(directory / f'{name}.pdf', FIXTURES[name])
