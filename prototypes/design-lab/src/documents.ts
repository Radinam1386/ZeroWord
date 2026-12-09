export type Language = 'en' | 'fa';
export type Locale = (english: string, persian: string) => string;
export type Block = { heading: string; paragraphs: string[]; object?: 'image' | 'table' };
export type Sample = {
  id: string;
  title: string;
  language: Language;
  folder: 'studio' | 'writing' | 'archive';
  category: [string, string];
  date: string;
  intro: string;
  author: string;
  pages: Block[];
  style: 'essay' | 'field' | 'brief' | 'letter';
  size?: 'A4' | 'Letter';
  favorite?: boolean;
  trashed?: boolean;
  external?: boolean;
};

export const samples: Sample[] = [
  {
    id: 'quiet', title: 'The shape of quiet', language: 'en', folder: 'writing',
    category: ['Personal essay', 'جستار شخصی'], date: '2026-12-07', author: 'Mina Farzan',
    intro: 'On the small rituals that make room for attention.',
    style: 'essay', favorite: true,
    pages: [
      { heading: 'An ordinary morning', paragraphs: [
        'At seven the city is still deciding what kind of day it wants to be. A delivery bicycle leans against the bakery window. Inside, someone wipes flour from the counter in long, unhurried strokes.',
        'I used to think quiet was something you could find by leaving. Now I suspect it is something you make, slowly, by noticing what is already here.',
        'The first habit is small: before opening a screen, I write one sentence about the room. Not about the day ahead. Just the room, the weather, the light along the far wall.',
      ] },
      { heading: 'What remains', paragraphs: [
        'By the end of the month the sentences had begun to resemble an inventory: the cold rim of a cup, a loose window latch, the neighbour’s radio lowered to a murmur.',
        'I kept the pages in order. The order mattered less than the evidence that I had brought my attention back, one morning at a time.',
      ], object: 'image' },
    ],
  },
  {
    id: 'tehran', title: 'یادداشت‌های یک شهر', language: 'fa', folder: 'studio',
    category: ['Field report', 'گزارش میدانی'], date: '2026-12-05', author: 'نیلوفر ادیب',
    intro: 'مشاهداتی از مسیرهای پیادهٔ تهران؛ از میدان فردوسی تا خیابان ویلا.',
    style: 'field', favorite: true,
    pages: [
      { heading: 'مسیر اول · میدان فردوسی', paragraphs: [
        'صبح پنج‌شنبه، پیش از باز شدن کتاب‌فروشی‌ها، حرکت از ضلع شمالی میدان آغاز شد. پیاده‌رو در سایه بود و مغازه‌دارها کرکره‌ها را یکی‌یکی بالا می‌کشیدند. هرجا درختان به هم نزدیک‌تر بودند، مردم آهسته‌تر راه می‌رفتند.',
        'در یادداشت مسیر، ایستگاه «Ferdowsi Metro» در ساعت 08:15 ثبت شد. از آنجا تا ورودی کوچه ۳۵۰ متر فاصله بود. در ستون Walk audit، وضعیت گذرگاه با عبارت Needs repair مشخص شد.',
        'نزدیک ظهر، صدای خیابان تغییر کرد. نیمکت‌های رو به آفتاب زودتر پر شدند و گفت‌وگوها از جلوی مغازه‌ها به گوشهٔ میدان رسیدند.',
      ], object: 'table' },
      { heading: 'مسیر دوم · خیابان ویلا', paragraphs: [
        'بعدازظهر از مسیر خیابان ویلا برگشتیم. در بخش‌هایی که مغازه‌ها باز بودند، مسیر پیاده با رفت‌وآمد مشتریان پیوسته می‌شد. گذرگاه کنار پارک، با وجود عرض کمتر، راه روشن‌تری به خیابان بعدی داشت.',
        'برای بازبینی هفتهٔ بعد، نقطهٔ B-02 و بازهٔ 15:30 تا 16:00 در برگهٔ Field notes ثبت شد.',
      ] },
    ],
  },
  {
    id: 'field', title: 'Fieldwork proposal', language: 'en', folder: 'studio',
    category: ['Proposal', 'پیشنهاد'], date: '2026-12-04', author: 'Arman Navabi',
    intro: 'A two-week study of how people use the public edges of their neighbourhood.',
    style: 'brief',
    pages: [
      { heading: 'Scope and method', paragraphs: [
        'The studio will document four pedestrian routes at different times of day. Each observation includes duration, points of hesitation, seating availability and the condition of crossings.',
        'We will record observations in a shared worksheet, then compare the four routes in a review on the second Friday. Interviews are optional and require prior consent.',
      ], object: 'table' },
      { heading: 'Deliverables', paragraphs: [
        'We will produce an annotated route map and a short memo with recommendations for two intersections. Include the evidence base, confidence level and proposal owner with each recommendation.',
      ] },
    ],
  },
  {
    id: 'letter', title: 'Letter to a collaborator', language: 'en', folder: 'writing',
    category: ['Correspondence', 'نامه'], date: '2026-12-02', author: 'Mina Farzan',
    intro: 'A follow-up on the winter reading room and its first programme.',
    style: 'letter', size: 'Letter',
    pages: [{ heading: 'Dear Leila,', paragraphs: [
      'Thank you for taking the time to walk through the old reading room with us last Thursday. I keep thinking about your suggestion to leave one table free of programming and see how people make it their own.',
      'Could we hold the first session on 18 December? I can bring copies of the outline and will confirm the room as soon as the caretaker sends the keys.',
      'With warm wishes,\nMina',
    ] }],
  },
  {
    id: 'studio', title: 'Studio field notes', language: 'en', folder: 'studio',
    category: ['Notebook', 'دفتر یادداشت'], date: '2026-11-29', author: 'Arman Navabi',
    intro: 'Materials, finish samples and observations from a site visit.',
    style: 'field',
    pages: [{ heading: 'Workshop visit', paragraphs: [
      'The first sample used a blue-grey pigment mixed into limewash. We left a strip unpainted so the material could be compared under the same light.',
      'Revisit the second finish after it has cured for a full week. Photograph it at the north window and inside the stairwell.',
    ], object: 'image' }],
  },
  {
    id: 'brief', title: 'طرح اولیهٔ اتاق مطالعه', language: 'fa', folder: 'archive',
    category: ['Project brief', 'شرح پروژه'], date: '2026-11-26', author: 'نیلوفر ادیب',
    intro: 'برنامهٔ اولیه برای تبدیل فضای خالی طبقهٔ همکف به اتاق مطالعه.',
    style: 'brief',
    pages: [{ heading: 'هدف پروژه', paragraphs: [
      'اتاق مطالعه باید جایی برای خواندن، نوشتن و گفت‌وگوی آرام گروه‌های کوچک باشد. در چیدمان اولیه، میز اصلی نزدیک پنجره و قفسه‌ها در امتداد دیوار جنوبی قرار می‌گیرند.',
      'در نسخهٔ Phase 1 تعداد صندلی‌ها ۱۲ در نظر گرفته شده است. بازخورد نخستین بازدید را پیش از سفارش روشنایی جمع‌آوری می‌کنیم.',
    ] }],
  },
  {
    id: 'archive', title: 'Reading room draft', language: 'en', folder: 'archive',
    category: ['Archived draft', 'پیش‌نویس بایگانی'], date: '2026-11-18', author: 'Mina Farzan',
    intro: 'An early outline superseded by the project brief.',
    style: 'brief', trashed: true,
    pages: [{ heading: 'Draft outline', paragraphs: [
      'List the proposed furniture, map quiet zones and note the inventory that can be reused. Circulate the revised outline to the workshop after the first visit.',
    ] }],
  },
];

export const templates = [
  { id: 'blank', title: ['Blank document', 'سند خالی'], description: ['An empty A4 page.', 'یک صفحهٔ A4 خالی.'], style: 'essay' },
  { id: 'proposal', title: ['Project proposal', 'پیشنهاد پروژه'], description: ['Scope, schedule and deliverables.', 'دامنه، زمان‌بندی و خروجی‌ها.'], style: 'brief' },
  { id: 'report', title: ['Field report', 'گزارش میدانی'], description: ['Observations with room for a table.', 'یادداشت مشاهدات همراه جدول.'], style: 'field' },
  { id: 'letter', title: ['Formal letter', 'نامهٔ رسمی'], description: ['Letter paper and a classic layout.', 'کاغذ Letter با چیدمان کلاسیک.'], style: 'letter' },
] as const;
export type Template = typeof templates[number];

export function newSample(id: string, language: Language, template: Template = templates[0], filename?: string): Sample {
  const t: Locale = (english, persian) => language === 'fa' ? persian : english;
  const title = filename ?? (template.id === 'blank' ? t('Untitled document', 'سند بی‌عنوان') : t(template.title[0], template.title[1]));
  return {
    id, title, language, folder: 'writing', category: [filename ? 'Independent file' : 'Draft', filename ? 'فایل مستقل' : 'پیش‌نویس'],
    date: new Date().toISOString().slice(0, 10), author: '', style: template.style, external: Boolean(filename),
    intro: filename ? t('File selected for preview workflow.', 'فایل برای مسیر پیش‌نمایش انتخاب شد.') : '',
    size: template.id === 'letter' ? 'Letter' : 'A4',
    pages: [{
      heading: template.id === 'blank' ? '' : t(template.title[0], template.title[1]),
      paragraphs: template.id === 'blank' ? [] : [t('Replace this paragraph with your own notes.', 'یادداشت‌های خود را جایگزین این بند کنید.')],
      object: template.id === 'report' ? 'table' : undefined,
    }],
  };
}

export function wordCount(doc: Sample) {
  const text = doc.pages.flatMap(block => [block.heading, ...block.paragraphs]).join(' ').trim();
  return text ? text.split(/\s+/u).length : 0;
}
