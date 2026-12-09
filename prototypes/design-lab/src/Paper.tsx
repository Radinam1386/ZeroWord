import type { CSSProperties } from 'react';
import type { Sample, Locale } from './documents';

export type Context = 'text' | 'paragraph' | 'image' | 'table' | 'page' | 'header' | 'document';
export type Formatting = {
  bold: boolean; italic: boolean; underline: boolean; alignment: 'start' | 'center' | 'end';
  font: 'literary' | 'sans'; size: number; spacing: number; margins: 'normal' | 'wide' | 'narrow';
  pageSize: 'A4' | 'Letter'; header: boolean; footer: boolean; imageWidth: number; tableLines: boolean;
  textColor: 'ink' | 'emerald'; outline: boolean;
};

export function Ink({ sample, text }: { sample: Sample; text: string }) {
  if (sample.language === 'en') return text;
  return text.split(/([A-Za-z0-9][A-Za-z0-9 :–./-]*[A-Za-z0-9]|[A-Za-z0-9])/g)
    .map((part, index) => index % 2 ? <bdi dir="ltr" key={index}>{part}</bdi> : part);
}

export function MiniPaper({ doc, page = 0 }: { doc: Sample; page?: number }) {
  const block = doc.pages[page];
  return <div className={'mini-paper mini-' + doc.style} dir={doc.language === 'fa' ? 'rtl' : 'ltr'} lang={doc.language} aria-hidden="true">
    <span className="mini-kicker">{doc.category[doc.language === 'fa' ? 1 : 0]}</span>
    <b>{page ? block.heading : doc.title}</b><span className="mini-rule" />
    <i>{doc.intro}</i>
    <p>{block.paragraphs[0]}</p>{block.object === 'table' ? <div className="mini-table"><span/><span/><span/><span/><span/><span/></div> : <p>{block.paragraphs[1]}</p>}
  </div>;
}

export function Paper({ doc, index, formatting, t, select, hasSelection }: { doc: Sample; index: number; formatting: Formatting; t: Locale; select: (context: Context) => void; hasSelection: boolean }) {
  const block = doc.pages[index];
  const direction = doc.language === 'fa' ? 'rtl' : 'ltr';
  const fa = doc.language === 'fa';
  const number = (index + 1).toLocaleString(fa ? 'fa-IR' : 'en', { minimumIntegerDigits: 2 });
  const editable = (context: Context) => ({
    onClick: (event: React.MouseEvent) => { if (event.detail === 0 || !window.getSelection()?.isCollapsed) return; select(context); },
  });
  const style = {
    '--page-font-size': formatting.size / 12 * 2.42 + 'cqi',
    '--page-leading': formatting.spacing,
    '--image-width': formatting.imageWidth + '%',
    '--page-inset': formatting.margins === 'wide' ? '16%' : formatting.margins === 'narrow' ? '8%' : '12%',
    textAlign: formatting.alignment,
  } as CSSProperties;
  return <article id={'page-' + (index + 1)} className={'paper paper-' + doc.style + ' ' + (formatting.pageSize === 'Letter' ? 'letter-paper' : '')} dir={direction} lang={doc.language} aria-label={t('Page ', 'صفحهٔ ') + number}>
    <div className="paper-body" style={style}>
      <div className="paper-running" {...editable('header')}><span>{formatting.header ? doc.category[fa ? 1 : 0] : ' '}</span><span>{formatting.header ? number : ' '}</span></div>
      {index === 0 && Boolean(doc.external || doc.intro || block.heading || block.paragraphs.length) && <div className="paper-front">
        <h1>{doc.title}</h1>
        {doc.intro && <p className="paper-deck">{doc.intro}</p>}
        {doc.author && <p className="paper-author">{doc.author}</p>}
      </div>}
      {block.heading && <h2 {...editable('paragraph')}>{block.heading}</h2>}
      <div className={'paper-prose ' + (formatting.font === 'sans' ? 'paper-sans' : '')}>
        {block.paragraphs.map((paragraph, i) => <p key={i} {...editable('text')}
          className={i === 0 && hasSelection ? 'active-passage' : ''}
          style={i === 0 ? { color: formatting.textColor === 'emerald' ? 'var(--document-emerald)' : undefined, fontWeight: formatting.bold ? 700 : undefined, fontStyle: formatting.italic ? 'italic' : undefined, textDecoration: formatting.underline ? 'underline' : undefined } : undefined}>
          <Ink sample={doc} text={paragraph}/>
        </p>)}
      </div>
      {block.object === 'table' && <table className={formatting.tableLines ? 'paper-table with-lines' : 'paper-table'} {...editable('table')}>
        <caption>{fa ? 'ثبت مشاهدات مسیر' : 'Route observations'}</caption>
        <thead><tr>{(fa ? ['موقعیت', 'زمان', 'وضعیت'] : ['Site', 'Time', 'Condition']).map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>
          <tr><td>{fa ? 'میدان فردوسی' : 'North entrance'}</td><td><bdi>08:15</bdi></td><td>{fa ? 'نیاز به بازبینی' : 'Needs repair'}</td></tr>
          <tr><td>{fa ? 'خیابان ویلا' : 'Park crossing'}</td><td><bdi>15:30</bdi></td><td>{fa ? 'قابل عبور' : 'Clear'}</td></tr>
        </tbody>
      </table>}
      {block.object === 'image' && <figure className="paper-figure" {...editable('image')}>
        <img src="/reading-room.jpg" alt={fa ? 'پنجره و میز مطالعهٔ چوبی' : 'A wooden reading desk beside a window'} />
        <figcaption>{fa ? 'نور صبح در اتاق مطالعه' : 'Morning light in the reading room'}</figcaption>
      </figure>}
      {doc.external && <p className="paper-external">{t('The selected file is represented by its name in this lab.', 'در آزمایشگاه فقط نام فایل انتخاب‌شده نمایش داده می‌شود.')}</p>}
      {formatting.footer && <div className="paper-footer" {...editable('header')}>{number}</div>}
    </div>
  </article>;
}
