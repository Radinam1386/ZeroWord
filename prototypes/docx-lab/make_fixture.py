"""Generate a clean-room Persian/English handover report with native OOXML."""
from io import BytesIO
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Mm, Pt
from PIL import Image, ImageDraw

OUTPUT = Path(__file__).parent / "public" / "fixtures" / "handover-fa-en.docx"


def add_property(parent, name, **attrs):
    child = OxmlElement(f"w:{name}")
    for key, value in attrs.items():
        child.set(qn(f"w:{key}"), value)
    parent.append(child)
    return child


def add_fa(paragraph, text, mixed_suffix=""):
    paragraph.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    # Alignment and base direction are separate in Word.
    props = paragraph._p.get_or_add_pPr()
    if props.find(qn("w:bidi")) is None:
        direction = OxmlElement("w:bidi")
        direction.set(qn("w:val"), "1")
        props.insert_element_before(direction, "w:spacing", "w:jc")
    run = paragraph.add_run(text)
    run.font.name = "Vazirmatn"
    run.font.rtl = True
    props = run._r.get_or_add_rPr()
    props.rFonts.set(qn("w:cs"), "Vazirmatn")
    add_property(props, "lang", bidi="fa-IR")
    if mixed_suffix:
        paragraph.add_run(mixed_suffix)
    return paragraph


def process_diagram():
    image = Image.new("RGB", (880, 205), "#f2f7f5")
    draw = ImageDraw.Draw(image)
    for index, color in enumerate(("#cfe5db", "#9acdb9", "#5aa88d")):
        x = 25 + index * 295
        draw.rounded_rectangle((x, 50, x + 240, 156), radius=9, fill=color, outline="#1c5747", width=3)
        draw.text((x + 112, 93), str(index + 1), fill="#123a2f")
        if index < 2:
            draw.line((x + 244, 103, x + 289, 103), fill="#1c5747", width=4)
            draw.polygon(((x + 289, 103), (x + 278, 96), (x + 278, 110)), fill="#1c5747")
    buffer = BytesIO()
    image.save(buffer, format="PNG")
    buffer.seek(0)
    return buffer


doc = Document()
doc.core_properties.title = "صورت‌جلسه تحویل سامانه پایش مصرف آب | Metering pilot handover"
doc.core_properties.author = "ZeroWord fixtures"
section = doc.sections[0]
section.page_width, section.page_height = Mm(210), Mm(297)
section.left_margin = section.right_margin = Mm(21)
section.top_margin = section.bottom_margin = Mm(23)
section.header_distance = section.footer_distance = Mm(10)
normal = doc.styles["Normal"]
normal.font.name = "Arial"
normal.font.size = Pt(11)
normal.paragraph_format.line_spacing = 1.15
normal.paragraph_format.space_after = Pt(8)
header = section.header.paragraphs[0]
header.add_run("FIELD OPERATIONS  /  METERING PILOT").bold = True
footer = section.footer.paragraphs[0]
footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
footer.add_run("Handover record • Page ")
number = add_property(footer._p, "fldSimple", instr="PAGE")
run = add_property(number, "r")
add_property(run, "t").text = "1"

add_fa(doc.add_paragraph(style="Title"), "صورت‌جلسه تحویل سامانه پایش مصرف آب")
add_fa(doc.add_paragraph(), "شناسه پرونده: ", "OPS-482 / v1.4 (2026-11-18)")
add_fa(doc.add_paragraph(style="Heading 1"), "۱. هدف و محدوده تحویل")
add_fa(doc.add_paragraph(), "این گزارش تحویل سامانه پایش مصرف آب برای ساختمان‌های شمالی را ثبت می‌کند. نتیجه آزمایش‌های میدانی، مسئولیت‌های بهره‌برداری و موارد باز در همین سند نگهداری می‌شود. در صورت اختلاف بین نسخه‌های چاپی، تاریخ بازنگری نسخه امضاشده ملاک است.")
add_fa(doc.add_paragraph(), "گیت‌وی اصلی با شناسه ", "GW-42 (West Wing)")
add_fa(doc.paragraphs[-1], " هر پنج دقیقه قرائت‌ها را ثبت می‌کند. بازه نمونه‌برداری ۵ دقیقه و مهلت همگام‌سازی ۱۵ دقیقه است. نشانی مبنا برای کنترل شماره پرونده، برگه ثبت تغییرات واحد عملیات است.")
doc.add_paragraph("This record covers the North Building meter pilot. Field engineering retains the original readings for 30 days. Operations verifies the handover against the incident register and records any exceptions before accepting the next shift.")
add_fa(doc.add_paragraph(style="Heading 1"), "۲. وضعیت تحویل تجهیزات")
table = doc.add_table(rows=0, cols=3)
table.style = "Light Shading Accent 1"
add_property(table._tbl.tblPr, "bidiVisual", val="1")
for index, values in enumerate([
    ("شناسه تجهیز", "موقعیت و کنترل لازم", "وضعیت"),
    ("GW-42", "اتاق تأسیسات غربی، بازبینی ظرفیت حافظه در نوبت صبح", "تحویل شد"),
    ("MT-104", "خط ورودی شمالی، تطبیق قرائت با عدد ۱۲۳۴٫۵", "در انتظار امضا"),
    ("DB11", "صف ثبت رخدادها، کنترل بازیابی پس از قطع ارتباط", "نیازمند بازآزمایی"),
]):
    row = table.add_row()
    if index == 0:
        add_property(row._tr.get_or_add_trPr(), "tblHeader")
    for cell, value in zip(row.cells, values):
        if value.isascii():
            cell.text = value
        else:
            add_fa(cell.paragraphs[0], value)

doc.add_picture(process_diagram(), width=Mm(142))
add_fa(doc.add_paragraph(style="Caption"), "شکل ۱. ترتیب ثبت قرائت، بررسی اختلاف و تأیید تحویل")
add_fa(doc.add_paragraph(style="Heading 1"), "۳. گردش کار هنگام قطع ارتباط")
for title, text in [
    ("ثبت رخداد", "اگر بیش از ۱۵ دقیقه قرائتی دریافت نشد، اپراتور زمان اولین هشدار و آخرین قرائت معتبر را در دفتر شیفت ثبت می‌کند. هیچ کدام از مقادیر اولیه در این مرحله بازنویسی نمی‌شود."),
    ("کنترل صف محلی", "پس از برگشت ارتباط، شناسه پیام‌های باقی‌مانده با گزارش واحد عملیات تطبیق داده می‌شود. رکورد تکراری با ثبت علت کنار گذاشته می‌شود و سابقه آن برای ممیزی در دسترس می‌ماند."),
    ("بازبینی تغییرات", "پیش از بستن رخداد، اختلاف داده ارسالی و مشاهده میدانی با واحد تأسیسات بررسی می‌شود. اگر دستگاه تعویض شده باشد، قرائت نهایی دستگاه قبلی و مقدار آغازین دستگاه جدید جداگانه ثبت می‌شوند."),
    ("بازگشت به سرویس", "بهره‌برداری پس از ثبت سه قرائت متوالی و تأیید مسئول شیفت از سر گرفته می‌شود. در صورت تداوم مشکل، مسیر گزارش دستی تا بازدید بعدی فعال باقی می‌ماند."),
    ("اطلاع‌رسانی", "تغییر وضعیت به مسئول نگهداری و نماینده تیم تحویل اعلام می‌شود. اطلاعات تماس از فهرست داخلی همان ساختمان خوانده می‌شود تا شماره‌های قدیمی دوباره منتشر نشوند."),
    ("پیگیری داده‌ها", "مسئول آمار، داده ناقص را با دلیل مشخص می‌نشاند و آن را در گزارش مصرف روزانه برچسب می‌زند. مقادیر برآوردی در جمع مصرف از داده اندازه‌گیری‌شده جداگانه معرفی می‌شوند."),
    ("تأیید نهایی", "مسئول شیفت و نماینده تحویل با ثبت نام و تاریخ، گزارش را تأیید می‌کنند. موارد بدون مسئول یا تاریخ پایان، برای تصمیم‌گیری به جلسه بعدی منتقل می‌شوند."),
]:
    add_fa(doc.add_paragraph(style="Heading 2"), title)
    add_fa(doc.add_paragraph(), text)

doc.add_page_break()
doc.add_heading("Appendix A. Shift acceptance and follow-up", level=1)
doc.add_paragraph("The receiving operator checks the local queue against the signed shift sheet. The record is accepted only when the last confirmed sample, the open exception IDs, and the next review time agree.")
for text in [
    "Record the last confirmed sample ID, UTC timestamp, and the original meter reading.",
    "Retain the original shift sheet when creating the follow-up copy.",
    "Hand unresolved reconnect exceptions to the incoming supervisor by 08:30.",
]:
    doc.add_paragraph(text, style="List Number")
add_fa(doc.add_paragraph(), "یادداشت تحویل: رخداد ", "INC-118 (DB11) ")
add_fa(doc.paragraphs[-1], "تا پایان نوبت صبح باز می‌ماند؛ تاریخ بازبینی: ۱۴۰۵/۰۸/۲۸.")
doc.add_paragraph("End of record. Controlled copy for field operations.")
OUTPUT.parent.mkdir(parents=True, exist_ok=True)
doc.save(OUTPUT)
