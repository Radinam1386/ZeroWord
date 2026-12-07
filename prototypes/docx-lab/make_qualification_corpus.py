"""Generate realistic synthetic DOCX fixtures for the qualification lab."""
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Mm, Pt

ROOT = Path(__file__).parent
OUTPUT = ROOT / "results" / "corpus"
SEAL = "نشانۀ بازبینی پژوهش"
EDIT = "گزارش میدانی"
REVISED = "گزارش بهره‌برداری"


def append(parent, tag, **attrs):
    child = OxmlElement(f"w:{tag}")
    for key, value in attrs.items():
        child.set(qn(f"w:{key}"), value)
    parent.append(child)
    return child


def run_fa(paragraph, text, *, strong=False):
    run = paragraph.add_run(text)
    run.font.name = "Vazirmatn"
    run.font.rtl = True
    run.bold = strong
    run._r.get_or_add_rPr().rFonts.set(qn("w:cs"), "Vazirmatn")
    return run


def fa(parent, text, style=None, tail=None):
    if hasattr(parent, "add_paragraph"):
        paragraph = parent.add_paragraph(style=style)
    else:
        paragraph = parent
    props = paragraph._p.get_or_add_pPr()
    bidi = OxmlElement("w:bidi")
    props.insert_element_before(bidi, "w:spacing", "w:jc")
    paragraph.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    run_fa(paragraph, text)
    if tail:
        left, right = tail
        run = paragraph.add_run(left)
        run.font.name = "Vazirmatn"
        run.font.rtl = False
        run_fa(paragraph, right)
    return paragraph


def layout(title, *, letter=False, landscape=False):
    doc = Document()
    doc.core_properties.title = title
    doc.core_properties.author = "ZeroWord qualification corpus"
    section = doc.sections[0]
    width, height = (215.9, 279.4) if letter else (210, 297)
    if landscape:
        section.orientation = 1
        width, height = height, width
    section.page_width = Mm(width)
    section.page_height = Mm(height)
    section.top_margin = section.bottom_margin = Mm(21)
    section.left_margin = section.right_margin = Mm(20)
    section.header_distance = section.footer_distance = Mm(9)
    section.header.paragraphs[0].add_run("WATER RESOURCES STUDY  /  FIELD RECORD").bold = True
    footer = section.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    footer.add_run("Qualification record • Page ")
    field = append(footer._p, "fldSimple", instr="PAGE")
    append(append(field, "r"), "t").text = "1"
    normal = doc.styles["Normal"]
    normal.font.name = "Vazirmatn"
    normal.font.size = Pt(11)
    normal.paragraph_format.line_spacing = 1.15
    normal.paragraph_format.space_after = Pt(7)
    return doc


def academic():
    doc = layout("ارزیابی پایداری داده‌های نمونه‌برداری")
    fa(doc, "ارزیابی پایداری داده‌های نمونه‌برداری", "Title", (" (Dataset 2026)", " — فصل نخست"))
    fa(doc, SEAL, "Heading 1")
    fa(doc, "نمونه در دورهٔ ۱۴۰۵/۰۸ گردآوری شد. اختلاف بین داده‌های مشاهده‌شده و مقدار برآوردی در گزارش ثبت می‌شود.")
    fa(doc, "روش‌شناسی", "Heading 1")
    fa(doc, "شاخص ", tail=("RMSE-12 (3.5%)", " برای همهٔ ایستگاه‌ها قابل‌مقایسه است؛ نرخ خطا ۳٫۵٪ بود."))
    fa(doc, "خوانش معتبر پس از ثبت سه قرائت پی‌درپی پذیرفته شود.", "List Number")
    fa(doc, "نتیجهٔ بازبینی در برگهٔ واحد پژوهش درج شود.", "List Number")
    fa(doc, "نشانی سامانه و نسخهٔ نرم‌افزار از پروندهٔ اصلی خوانده شود.", "List Number")
    for title, passage in RECORDS:
        fa(doc, title, "Heading 2")
        paragraph = fa(doc, passage)
        paragraph.paragraph_format.first_line_indent = Mm(7)
        paragraph.paragraph_format.space_before = Pt(3)
    doc.save(OUTPUT / "academic-fa.docx")


def equipment_register():
    doc = layout("صورت‌جلسه بازبینی تجهیزات")
    fa(doc, "صورت‌جلسه بازبینی تجهیزات", "Title")
    fa(doc, EDIT, "Heading 1")
    fa(doc, "هر ایستگاه باید با ثبت کد ", tail=("GW-42", "، وضعیت قفل و اختلاف اعداد ۱۲۳ و 123 تحویل شود."))
    table = doc.add_table(rows=0, cols=3)
    table.style = "Light Shading Accent 1"
    prop = OxmlElement("w:bidiVisual")
    table._tbl.tblPr.insert_element_before(prop, "w:tblW")
    for index in range(46):
        row = table.add_row()
        if index == 0:
            append(row._tr.get_or_add_trPr(), "tblHeader")
            values = ("کد دستگاه", "شرح بازدید", "نتیجه")
        else:
            title, passage = RECORDS[(index - 1) % len(RECORDS)]
            values = (f"MT-{100 + index}", title + "، " + passage, ("در انتظار بازبینی", "تأیید شد")[index % 2])
        for cell, value in zip(row.cells, values):
            paragraph = cell.paragraphs[0]
            if value.isascii():
                paragraph.add_run(value)
            else:
                fa(paragraph, value)
    with ZipFile(ROOT / "public" / "fixtures" / "handover-fa-en.docx") as archive:
        media = next(name for name in archive.namelist() if name.startswith("word/media/"))
        doc.add_picture(BytesIO(archive.read(media)), width=Mm(130))
    fa(doc, "شکل ۱. زنجیرهٔ بررسی و تأیید", "Caption")
    doc.save(OUTPUT / "register-fa-en.docx")


def english():
    doc = layout("Facilities commissioning memorandum", letter=True, landscape=True)
    doc.add_heading("Facilities commissioning memorandum", level=0)
    doc.add_heading("Commissioning memorandum", level=1)
    doc.add_paragraph("This record establishes the handover order for the North and West meter stations. The receiving team will keep source readings and the signed transfer record together.")
    doc.add_paragraph("Check that service reports list the original unit, reading time, and exception ID before authorizing a replacement.", style="List Bullet")
    doc.add_paragraph("Retain local copies until the next reconciliation completes.", style="List Bullet")
    paragraph = doc.add_paragraph("See the ")
    rel_id = doc.part.relate_to("https://www.usgs.gov/mission-areas/water-resources", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink", is_external=True)
    link = append(paragraph._p, "hyperlink")
    link.set(qn("r:id"), rel_id)
    append(append(link, "r"), "t").text = "USGS water resources reference."
    doc.add_page_break()
    doc.add_heading("Appendix. Independent measurements", level=1)
    doc.add_paragraph("The retained calibration sheet and the downloaded record are reviewed together. If the measured value differs from the accepted reading, create a separate exception entry.")
    doc.save(OUTPUT / "business-en-letter.docx")


def advanced():
    doc = layout("Restricted review and compatibility fixture")
    doc.add_heading("Restricted review and compatibility fixture", level=1)
    paragraph = doc.add_paragraph()
    field = append(paragraph._p, "fldSimple", instr='TOC \\o "1-3"')
    append(append(field, "r"), "t").text = "Existing table of contents result"
    paragraph = doc.add_paragraph()
    change = append(paragraph._p, "ins", id="1", author="Review fixture")
    append(append(change, "r"), "t").text = "An existing tracked change that must remain visible and intact."
    doc.save(OUTPUT / "unsupported-review.docx")


RECORDS = [
    ("بازبینی سنسور", "خوانش دستگاه با برگهٔ بازدید تطبیق داده شد. اختلاف به مسئول شیفت گزارش شد."),
    ("ثبت رخداد", "زمان مشاهده و شناسهٔ دستگاه در دفتر ثبت شد. دادهٔ اولیه بدون تغییر باقی ماند."),
    ("کنترل صف محلی", "پس از برگشت ارتباط، اپراتور قرائت‌های ذخیره‌شده را با گزارش عملیات تطبیق داد."),
    ("کنترل کیفیت", "در پایان شیفت، قرائت‌های تکراری مشخص و علت اختلاف در فایل جداگانه ثبت شد."),
    ("تحویل نوبت", "مسئول شیفت ضرورت بازدید دوباره و زمان پیگیری را به اپراتور بعدی اعلام کرد."),
    ("ثبت خط مبنا", "قرائت اولیه با عدد مرجع مقایسه شد. موارد با خطای غیرعادی در فهرست پیگیری ماند."),
]


def benchmark(pages):
    doc = layout(f"Meter commissioning records ({pages} pages)")
    for number in range(1, pages + 1):
        if number > 1:
            doc.add_page_break()
        doc.add_heading(f"Meter commissioning — record {number:03}", level=1)
        if number == 1:
            fa(doc, EDIT)
        fa(doc, "شماره تجهیز ", tail=(f"GW-{1200 + number}", "، نرخ قرائت ۵ دقیقه و مهلت بررسی ۱۵ دقیقه."))
        for index, (title, passage) in enumerate(RECORDS, start=1):
            fa(doc, title, "Heading 2")
            fa(doc, passage + f" کد بازنگری: {number:03}-{index:02}.")
        doc.add_paragraph("The field team compares the original shift sheet with the meter readings. Store corrections as a new record before returning the station to operation.")
    doc.save(OUTPUT / f"benchmark-{pages:03}.docx")


if __name__ == "__main__":
    OUTPUT.mkdir(parents=True, exist_ok=True)
    academic()
    equipment_register()
    english()
    advanced()
    for planned in (10, 50, 100):
        benchmark(planned)
