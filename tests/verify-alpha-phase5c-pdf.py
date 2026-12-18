"""Verify the actual Chrome print of the edited RTL register with pypdf and Poppler."""
import io
import re
import subprocess
import sys
from pathlib import Path

from PIL import Image
from pypdf import PdfReader


path = Path(sys.argv[1])
pdf = PdfReader(path)
text = [page.extract_text() or '' for page in pdf.pages]
poppler = subprocess.check_output(['pdftotext', '-layout', str(path), '-']).decode()
pages = poppler.rstrip('\f').split('\f')
assert len(pdf.pages) == len(pages) == 6
for index, (page, raw, layout) in enumerate(zip(pdf.pages, text, pages), 1):
    assert abs(float(page.mediabox.width) - 595.3) < 1
    assert abs(float(page.mediabox.height) - 841.9) < 1
    for copy in (raw, layout):
        assert 'WATER RESOURCES STUDY' in copy
        assert f'Page {index}' in copy
        assert re.search(r'MT-\d{3}', copy)
        for label in ('Print document', 'Selected table', 'Saved locally', 'Download original'):
            assert label not in copy
for copy in (' '.join(text), poppler):
    assert 'MT-101' in copy and 'MT-145' in copy
image_pages = [index for index, page in enumerate(pdf.pages, 1)
               if any(item.image and item.image.width >= 100 for item in page.images)]
assert image_pages == [1, 6], image_pages

# Check an authored cell fill in the rendered sheet. A placeholder or an invisible XML value
# is insufficient for print qualification.
first = subprocess.check_output(['pdftoppm', '-f', '1', '-l', '1', '-r', '90', '-png', str(path)])
image = Image.open(io.BytesIO(first)).convert('RGB')
colors = {color: count for count, color in image.getcolors(image.width * image.height)}
assert colors.get((194, 223, 206), 0) > 250, 'Missing the direct table cell background'
print('6 A4 sheets, 2 embedded diagrams, direct table fill, body/footer probes, no editor UI')
