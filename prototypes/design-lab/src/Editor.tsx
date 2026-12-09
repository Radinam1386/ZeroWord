import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { AlignCenter, AlignLeft, AlignRight, ArrowDownToLine, ArrowLeft, ArrowRight, Bold, Check, ChevronLeft, ChevronRight, ChevronsUpDown, CircleHelp, Columns2, Eye, File, FileText, Focus, Heading, Image, Italic, ListTree, Minus, PanelLeft, PanelRight, Plus, Redo2, Search, Table2, Type, Underline, Undo2, Upload } from 'lucide-react';
import type { Language, Locale, Sample } from './documents';
import { wordCount } from './documents';
import { MiniPaper, Paper } from './Paper';
import type { Context, Formatting } from './Paper';
import { Button, IconButton, Menu, Modal, Range, Resizer, Segmented } from './ui';
import type { Concept, Toolbar } from './App';

type Props = {
  concept: Concept; ui: Language; t: Locale; doc: Sample; toolbar: Toolbar; revision: number;
  goBack: () => void; local: () => void; exportMock: () => void; shortcuts: () => void;
};
type Ribbon = 'home' | 'insert' | 'layout' | 'review';
type Snapshot = { doc: Sample; format: Formatting };
const initial = (doc: Sample): Snapshot => ({ doc, format: { bold: false, italic: false, underline: false, alignment: 'start',
  font: 'literary', size: 12, spacing: 1.53, margins: 'normal', pageSize: doc.size ?? 'A4', header: true,
  footer: true, imageWidth: 75, tableLines: true, textColor: 'ink', outline: false } });

export function Editor({ concept, ui, t, doc: source, toolbar, revision, goBack, local, exportMock, shortcuts }: Props) {
  const [history, setHistory] = useState({ snapshots: [initial(source)], cursor: 0 });
  const [showNav, setShowNav] = useState(() => !window.matchMedia('(max-width: 730px)').matches);
  const [showInspector, setShowInspector] = useState(() => !window.matchMedia('(max-width: 730px)').matches);
  const [left, setLeft] = useState(196);
  const [right, setRight] = useState(248);
  const [nav, setNav] = useState<'outline' | 'pages'>('outline');
  const [ribbon, setRibbon] = useState<Ribbon>('home');
  const [context, setContext] = useState<Context>('text');
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [focus, setFocus] = useState(false);
  const [find, setFind] = useState(false);
  const [needle, setNeedle] = useState('');
  const [replacement, setReplacement] = useState('');
  const [selection, setSelection] = useState<{ x: number; y: number } | null>(null);
  const [formatSelection, setFormatSelection] = useState(false);
  const canvas = useRef<HTMLDivElement>(null);
  const { doc, format } = history.snapshots[history.cursor];
  const rtl = ui === 'fa';
  const n = (value: number) => value.toLocaleString(rtl ? 'fa-IR' : 'en');
  const write = (value: Snapshot) => setHistory(previous => ({ snapshots: [...previous.snapshots.slice(0, previous.cursor + 1), value], cursor: previous.cursor + 1 }));
  const update = (patch: Partial<Formatting>) => write({ doc, format: { ...format, ...patch } });
  const undo = () => setHistory(previous => ({ ...previous, cursor: Math.max(0, previous.cursor - 1) }));
  const redo = () => setHistory(previous => ({ ...previous, cursor: Math.min(previous.snapshots.length - 1, previous.cursor + 1) }));
  const select = (kind: Context) => { setContext(kind); setShowInspector(true); setFormatSelection(kind === 'text'); };
  const labels: Record<Context, string> = {
    text: t('Text', 'متن'), paragraph: t('Paragraph', 'بند'), image: t('Image', 'تصویر'), table: t('Table', 'جدول'),
    page: t('Page layout', 'چیدمان صفحه'), header: t('Header & footer', 'سربرگ و پابرگ'), document: t('Document settings', 'تنظیمات سند'),
  };
  const structure = (index: number) => {
    setPage(index + 1);
    document.getElementById('page-' + (index + 1))?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  };
  useEffect(() => {
    if (revision > 0) setFind(true);
  }, [revision]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'f') { event.preventDefault(); setFind(true); }
      if (!find && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault(); if (event.shiftKey) redo(); else undo();
      }
      if (event.key === 'Escape' && !document.querySelector('[role="dialog"]')) {
        setFocus(false); setSelection(null);
      }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [find]);
  useEffect(() => {
    const change = () => {
      const current = window.getSelection();
      if (current?.isCollapsed || !current?.anchorNode || !current.focusNode) { setSelection(null); return; }
      const firstPassage = canvas.current?.querySelector('#page-' + page + ' .paper-prose p:first-child');
      if (!current.rangeCount || !firstPassage?.contains(current.anchorNode) || !firstPassage.contains(current.focusNode)) {
        setSelection(null);
        return;
      }
      const region = canvas.current?.parentElement?.getBoundingClientRect();
      if (!region) return;
      const selectedText = current.getRangeAt(0).getBoundingClientRect();
      const midpoint = selectedText.left + selectedText.width / 2 - region.left;
      const x = Math.min(region.width - 112, Math.max(112, midpoint));
      const y = Math.max(8, selectedText.top - region.top - 46);
      setSelection({ x, y });
    };
    const surface = canvas.current;
    const dismiss = () => setSelection(null);
    document.addEventListener('selectionchange', change);
    surface?.addEventListener('scroll', dismiss, { passive: true });
    window.addEventListener('resize', dismiss);
    return () => {
      document.removeEventListener('selectionchange', change);
      surface?.removeEventListener('scroll', dismiss);
      window.removeEventListener('resize', dismiss);
    };
  }, [page]);
  useEffect(() => {
    const root = canvas.current;
    if (!root) return;
    const trackPage = () => {
      const top = root.getBoundingClientRect().top + 70;
      let current = 1;
      for (const [index, sheet] of Array.from(root.querySelectorAll('.paper')).entries()) {
        if (sheet.getBoundingClientRect().top <= top) current = index + 1;
      }
      setPage(current);
    };
    root.addEventListener('scroll', trackPage, { passive: true });
    return () => root.removeEventListener('scroll', trackPage);
  }, []);
  const selectBox = (label: string, value: string, items: [string, string][], action: (next: string) => void) =>
    <label className="select-shell labeled-select"><span>{label}</span><select aria-label={label} value={value} onChange={event => action(event.target.value)}>{items.map(([id, name]) => <option value={id} key={id}>{name}</option>)}</select></label>;
  const icon = (label: string, symbol: ReactNode, action: () => void, pressed?: boolean) => <IconButton label={label} onClick={action} aria-pressed={pressed}>{symbol}</IconButton>;
  const textToggles = <div className="toolbar-group">
    {icon(t('Bold', 'ضخیم'), <Bold size={16}/>, () => update({ bold: !format.bold }), format.bold)}
    {icon(t('Italic', 'مورب'), <Italic size={16}/>, () => update({ italic: !format.italic }), format.italic)}
    {icon(t('Underline', 'زیرخط'), <Underline size={16}/>, () => update({ underline: !format.underline }), format.underline)}
  </div>;
  const font = <div className="toolbar-group font-tools">
    {selectBox(t('Typeface', 'قلم'), format.font, [['literary', doc.language === 'fa' ? 'Vazirmatn' : 'Newsreader'], ['sans', doc.language === 'fa' ? t('System Persian', 'قلم سیستم') : 'DM Sans']], value => update({ font: value as Formatting['font'] }))}
    {selectBox(t('Type size', 'اندازهٔ قلم'), String(format.size), [10, 11, 12, 14, 16, 18].map(size => [String(size), n(size)]), value => update({ size: Number(value) }))}
  </div>;
  const align = <Segmented label={t('Alignment', 'تراز متن')} items={[
    { label: t('Align start', 'تراز آغاز'), icon: doc.language === 'fa' ? <AlignRight size={15}/> : <AlignLeft size={15}/>, active: format.alignment === 'start', action: () => update({ alignment: 'start' }) },
    { label: t('Align center', 'تراز میانی'), icon: <AlignCenter size={15}/>, active: format.alignment === 'center', action: () => update({ alignment: 'center' }) },
    { label: t('Align end', 'تراز پایان'), icon: doc.language === 'fa' ? <AlignLeft size={15}/> : <AlignRight size={15}/>, active: format.alignment === 'end', action: () => update({ alignment: 'end' }) },
  ]}/>;
  const jumpToObject = (kind: 'image' | 'table') => {
    const index = doc.pages.findIndex(block => block.object === kind);
    if (index >= 0) structure(index);
    select(kind);
  };
  const insertTools = <div className="toolbar-group">
    <Button onClick={() => jumpToObject('image')}><Image size={16}/>{t('Image controls', 'کنترل تصویر')}</Button>
    <Button onClick={() => jumpToObject('table')}><Table2 size={16}/>{t('Table controls', 'کنترل جدول')}</Button>
    <Button onClick={() => select('header')}><Heading size={16}/>{t('Header & footer', 'سربرگ و پابرگ')}</Button>
  </div>;
  const pageSize = selectBox(t('Paper size', 'اندازهٔ کاغذ'), format.pageSize, [['A4', 'A4'], ['Letter', 'Letter']], value => update({ pageSize: value as Formatting['pageSize'] }));
  const panelChooser = <label className="select-shell context-select"><span className="sr-only">{t('Inspector context', 'حالت پنل قالب‌بندی')}</span><select value={context} onChange={event => select(event.target.value as Context)}>
    {Object.entries(labels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
  </select><ChevronsUpDown size={14}/></label>;
  const noObject = (kind: 'image' | 'table') => !doc.pages.some(block => block.object === kind);
  const recentEdit = history.cursor > 0;
  let dossier: ReactNode;
  switch (context) {
    case 'text': dossier = <>
      <div className="inspector-section"><h3>{t('Typography', 'تایپوگرافی')}</h3>{font}{textToggles}</div>
      <div className="inspector-section"><h3>{t('Color', 'رنگ')}</h3><div className="color-controls">{(['ink', 'emerald'] as const).map(value =>
        <IconButton key={value} label={value === 'ink' ? t('Ink', 'مشکی') : t('Emerald', 'زمردی')} aria-pressed={value === format.textColor} onClick={() => update({ textColor: value })}>
          <span className={'ink-swatch ' + value}/>
        </IconButton>)}</div></div>
      <div className="inspector-section"><h3>{t('Paragraph', 'بند')}</h3>{align}<Button className="subtle-text" onClick={() => select('paragraph')}>{t('Line spacing', 'فاصلهٔ سطرها')}<ChevronRight size={14}/></Button></div>
      <div className="inspector-section property-summary"><h3>{t('Paper', 'کاغذ')}</h3><Button className="subtle-text" onClick={() => select('page')}>{format.pageSize}<ChevronRight size={14}/></Button></div>
    </>; break;
    case 'paragraph': dossier = <div className="inspector-section"><h3>{t('Alignment & spacing', 'تراز و فاصله')}</h3>{align}<div className="range-field"><span>{t('Line spacing', 'فاصلهٔ سطرها')}</span><b>{format.spacing.toFixed(2)}</b></div>
      <Range label={t('Line spacing', 'فاصلهٔ سطرها')} min={110} max={225} value={Math.round(format.spacing * 100)} onChange={value => update({ spacing: value / 100 })}/></div>; break;
    case 'page': dossier = <div className="inspector-section"><h3>{t('Sheet setup', 'تنظیم برگه')}</h3>{pageSize}{selectBox(t('Margins', 'حاشیه‌ها'), format.margins, [
      ['normal', t('Normal', 'عادی')], ['wide', t('Wide', 'پهن')], ['narrow', t('Narrow', 'باریک')],
    ], value => update({ margins: value as Formatting['margins'] }))}<label className="check"><input type="checkbox" checked={format.outline} onChange={event => update({ outline: event.target.checked })}/>{t('Show margin guides', 'نمایش راهنمای حاشیه')}</label></div>; break;
    case 'header': dossier = <div className="inspector-section"><h3>{t('Page furniture', 'اجزای صفحه')}</h3>
      <label className="check"><input type="checkbox" checked={format.header} onChange={event => update({ header: event.target.checked })}/>{t('Running header', 'سربرگ جاری')}</label>
      <label className="check"><input type="checkbox" checked={format.footer} onChange={event => update({ footer: event.target.checked })}/>{t('Footer page number', 'شماره در پابرگ')}</label>
    </div>; break;
    case 'image': dossier = <div className="inspector-section"><h3>{t('Image sizing', 'اندازهٔ تصویر')}</h3>{noObject('image') ? <p>{t('This sample has no image.', 'این نمونه تصویر ندارد.')}</p> : <>
      <div className="range-field"><span>{t('Image width', 'عرض تصویر')}</span><b>{n(format.imageWidth)}%</b></div><Range label={t('Image width', 'عرض تصویر')} min={35} max={100} value={format.imageWidth} onChange={value => update({ imageWidth: value })}/></>}</div>; break;
    case 'table': dossier = <div className="inspector-section"><h3>{t('Table appearance', 'ظاهر جدول')}</h3>{noObject('table') ? <p>{t('This sample has no table.', 'این نمونه جدول ندارد.')}</p> : <label className="check"><input type="checkbox" checked={format.tableLines} onChange={event => update({ tableLines: event.target.checked })}/>{t('Row and column lines', 'خطوط سطر و ستون')}</label>}</div>; break;
    case 'document': dossier = <div className="inspector-section"><h3>{t('Document information', 'اطلاعات سند')}</h3><dl className="properties">
      <dt>{t('Language', 'زبان')}</dt><dd>{doc.language === 'fa' ? t('Persian', 'فارسی') : t('English', 'انگلیسی')}</dd>
      <dt>{t('Direction', 'جهت')}</dt><dd>{doc.language === 'fa' ? 'RTL' : 'LTR'}</dd>
      <dt>{t('Pages', 'صفحه‌ها')}</dt><dd>{n(doc.pages.length)}</dd>
    </dl></div>; break;
  }
  const occurrences = needle ? doc.pages.flatMap(block => block.paragraphs).reduce((total, paragraph) => total + paragraph.split(needle).length - 1, 0) : 0;
  const replaceAll = () => {
    if (!occurrences) return;
    const pages = doc.pages.map(block => ({ ...block, paragraphs: block.paragraphs.map(paragraph => paragraph.split(needle).join(replacement)) }));
    write({ doc: { ...doc, pages }, format });
  };
  const fileItems = [
    { label: t('Open local DOCX', 'باز کردن DOCX محلی'), icon: <Upload size={15}/>, action: local },
    { label: t('Export DOCX preview', 'پیش‌نمایش خروجی DOCX'), icon: <ArrowDownToLine size={15}/>, action: exportMock },
    { label: labels.document, icon: <FileText size={15}/>, action: () => select('document') },
  ];
  return <section className={'workspace editor' + (focus ? ' focus-mode' : '')} aria-label={t('Document editor', 'ویرایشگر سند')}>
    <header className="editor-titlebar">
      <div className="editor-title-left">
        <IconButton className="back-icon" label={t('Back to library', 'بازگشت به کتابخانه')} onClick={goBack}>{rtl ? <ArrowRight size={18}/> : <ArrowLeft size={18}/>}</IconButton>
        <span className="editor-title-divider"/><span className="editor-file-icon"><FileText size={17}/></span>
        <div className="editor-title"><strong dir="auto">{doc.title}</strong><span><Check size={12}/>{recentEdit ? t('Preview changes', 'تغییرات پیش‌نمایش') : t('Sample · session only', 'نمونه · فقط این نشست')}</span></div>
        <Menu text label={t('File actions', 'کارهای فایل')} trigger={t('File', 'فایل')} direction={ui} items={fileItems}/>
      </div>
      {concept === 'c' && <div className="editor-title-native"><FileText size={16}/><bdi>{doc.title}</bdi></div>}
      <div className="editor-title-right">
        {icon(t('Find and replace', 'یافتن و جایگزینی'), <Search size={17}/>, () => setFind(true))}
        {icon(t('Document navigation', 'پیمایش سند'), <PanelLeft size={17}/>, () => setShowNav(!showNav), showNav && !focus)}
        {icon(t('Format inspector', 'پنل قالب‌بندی'), <PanelRight size={17}/>, () => setShowInspector(!showInspector), showInspector && !focus)}
        {icon(t('Focus mode', 'حالت تمرکز'), <Focus size={17}/>, () => setFocus(!focus), focus)}
        <Button className="secondary export-action" onClick={exportMock}><ArrowDownToLine size={15}/><span>{t('Export', 'خروجی')}</span></Button>
      </div>
    </header>
    {!focus && <div className={'format-bar mode-' + toolbar} role="group" aria-label={t('Formatting toolbar', 'نوار قالب‌بندی')}>
      {toolbar === 'ribbon' && <Segmented label={t('Ribbon categories', 'دسته‌های ریبون')} items={([
        ['home', t('Home', 'خانه')], ['insert', t('Insert', 'درج')], ['layout', t('Layout', 'چیدمان')], ['review', t('Review', 'بازبینی')],
      ] as const).map(([id, label]) => ({ label, active: ribbon === id, action: () => setRibbon(id) }))}/>}
      <div className="format-row">
        <div className="toolbar-group">
          <IconButton label={t('Undo', 'واگرد')} disabled={history.cursor === 0} onClick={undo}><Undo2 size={16}/></IconButton>
          <IconButton label={t('Redo', 'انجام دوباره')} disabled={history.cursor === history.snapshots.length - 1} onClick={redo}><Redo2 size={16}/></IconButton>
        </div>
        {(toolbar !== 'ribbon' || ribbon === 'home') && <>{font}{textToggles}{align}</>}
        {toolbar === 'ribbon' && ribbon === 'insert' && insertTools}
        {toolbar === 'ribbon' && ribbon === 'layout' && <div className="toolbar-group">{pageSize}<Button onClick={() => select('page')}><File size={16}/>{t('Margins', 'حاشیه‌ها')}</Button><Button onClick={() => select('header')}><Heading size={16}/>{t('Header & footer', 'سربرگ و پابرگ')}</Button></div>}
        {toolbar === 'ribbon' && ribbon === 'review' && <div className="toolbar-group"><Button onClick={() => setFind(true)}><Search size={16}/>{t('Find and replace', 'یافتن و جایگزینی')}</Button><Button onClick={shortcuts}><CircleHelp size={16}/>{t('Shortcuts', 'میان‌برها')}</Button></div>}
        {toolbar === 'hybrid' && <><div className="toolbar-group hybrid-actions">
          <Menu text label={t('Insert controls', 'کنترل‌های درج')} trigger={<><Plus size={16}/>{t('Insert', 'درج')}</>} direction={ui} items={[
            { label: t('Image controls', 'کنترل تصویر'), icon: <Image size={15}/>, action: () => jumpToObject('image') },
            { label: t('Table controls', 'کنترل جدول'), icon: <Table2 size={15}/>, action: () => jumpToObject('table') },
            { label: labels.header, icon: <Heading size={15}/>, action: () => select('header') },
          ]}/>
          <Button onClick={() => select('page')}><Columns2 size={16}/>{t('Layout', 'چیدمان')}</Button>
        </div></>}
        <div className="format-spacer"/>
        <Menu text label={t('More formatting', 'قالب‌بندی بیشتر')} trigger={<Type size={16}/>} direction={ui} items={Object.entries(labels).map(([id, label]) => ({ label, action: () => select(id as Context) }))}/>
      </div>
    </div>}
    <div className="editor-body" style={{ '--nav-width': left + 'px', '--inspector-width': right + 'px' } as CSSProperties}>
      {showNav && !focus && <aside className="editor-nav" aria-label={t('Document outline and pages', 'ساختار و صفحات سند')}>
        <div className="editor-nav-content">
          <Segmented label={t('Navigation mode', 'حالت پیمایش')} items={[
            { label: t('Outline', 'ساختار'), icon: <><ListTree size={15}/><span>{t('Outline', 'ساختار')}</span></>, active: nav === 'outline', action: () => setNav('outline') },
            { label: t('Pages', 'صفحه‌ها'), icon: <><FileText size={14}/><span>{t('Pages', 'صفحه‌ها')}</span></>, active: nav === 'pages', action: () => setNav('pages') },
          ]}/>
          {concept === 'a' && nav === 'outline' && <Button className="outline-paper" aria-label={t('Show page thumbnails', 'نمایش بندانگشتی صفحه‌ها')} onClick={() => setNav('pages')}>
            <MiniPaper doc={doc} page={page - 1}/><span><FileText size={13}/>{format.pageSize} · {n(page)}/{n(doc.pages.length)}</span>
          </Button>}
          {nav === 'outline' ? <div className="outline-items">
            <h2>{t('Sections', 'بخش‌ها')}</h2>{doc.pages.map((block, index) => <Button className="outline-item" key={index} aria-current={page === index + 1 ? 'location' : undefined} onClick={() => structure(index)}>
              <small>{n(index + 1).padStart(2, rtl ? '۰' : '0')}</small><span dir="auto">{block.heading || t('Untitled section', 'بخش بی‌عنوان')}</span>
            </Button>)}
          </div> : <div className="page-thumbnails">{doc.pages.map((_, index) =>
            <Button className="page-thumb" key={index} aria-label={t('Go to page ', 'رفتن به صفحهٔ ') + n(index + 1)} aria-current={page === index + 1 ? 'page' : undefined} onClick={() => structure(index)}>
              <MiniPaper doc={doc} page={index}/><span>{n(index + 1)}</span>
            </Button>)}
          </div>}
        </div>
        <Resizer side="start" label={t('Resize document navigation', 'تغییر عرض پیمایش')} width={left} setWidth={setLeft} rtl={rtl}/>
      </aside>}
      <main id="main-content" tabIndex={0} ref={canvas} className={'canvas ' + (format.outline ? 'show-guides' : '')} aria-label={t('Document pages', 'صفحات سند')}>
        <div className="canvas-stack" style={{ '--zoom': zoom / 100 } as CSSProperties}>
          {doc.pages.map((_, index) => <Paper key={index} index={index} doc={doc} formatting={format} t={t} select={select} hasSelection={formatSelection && page === index + 1}/>)}
        </div>
      </main>
      {selection && !focus && <div className="floating-format" style={{ left: selection.x, top: selection.y }} onMouseDown={event => event.preventDefault()} role="group" aria-label={t('Selection formatting', 'قالب‌بندی انتخاب')}>
        <Button onClick={() => select('text')}><Type size={15}/>{t('Text', 'متن')}</Button>{textToggles}
      </div>}
      {showInspector && !focus && <aside className="inspector" aria-label={t('Formatting inspector', 'پنل قالب‌بندی')}>
        <Resizer side="end" label={t('Resize formatting inspector', 'تغییر عرض پنل قالب‌بندی')} width={right} setWidth={setRight} rtl={rtl}/>
        <div className="inspector-inner"><div className="inspector-heading"><h2>{t('Format', 'قالب‌بندی')}</h2><IconButton label={t('Close inspector', 'بستن پنل قالب‌بندی')} onClick={() => setShowInspector(false)}><PanelRight size={16}/></IconButton></div>
          <Segmented label={t('Inspector mode', 'بخش پنل قالب‌بندی')} items={[
            { label: t('Object', 'عنصر'), active: !['page', 'document'].includes(context), action: () => select('text') },
            { label: t('Document', 'سند'), active: ['page', 'document'].includes(context), action: () => select('page') },
          ]}/>
          {panelChooser}{dossier}
        </div>
      </aside>}
    </div>
    <footer className="status-bar">
      <div className="status-counts"><span className="page-status">{t('Page ', 'صفحهٔ ')}{n(page)} {t('of', 'از')} {n(doc.pages.length)}</span>
        <span>{n(wordCount(doc))} {t('words', 'واژه')}</span><span className="status-paper">{format.pageSize}</span>
      </div>
      <div className="status-tools">
        <IconButton label={t('Previous page', 'صفحهٔ پیشین')} onClick={() => structure(page - 2)} disabled={page === 1}>{rtl ? <ChevronRight size={15}/> : <ChevronLeft size={15}/>}</IconButton>
        <IconButton label={t('Next page', 'صفحهٔ بعد')} onClick={() => structure(page)} disabled={page === doc.pages.length}>{rtl ? <ChevronLeft size={15}/> : <ChevronRight size={15}/>}</IconButton>
        <span className="status-divider"/>
        <IconButton label={t('Zoom out', 'کوچک‌نمایی')} onClick={() => setZoom(Math.max(60, zoom - 10))} disabled={zoom === 60}><Minus size={15}/></IconButton>
        <Range label={t('Page zoom', 'بزرگ‌نمایی صفحه')} value={zoom} min={60} max={160} onChange={setZoom}/>
        <IconButton label={t('Zoom in', 'بزرگ‌نمایی')} onClick={() => setZoom(Math.min(160, zoom + 10))} disabled={zoom === 160}><Plus size={15}/></IconButton>
        <Button className="zoom-reset" onClick={() => setZoom(100)} aria-label={t('Fit paper width', 'جا دادن عرض کاغذ')}><bdi>{n(zoom)}%</bdi></Button>
        <IconButton label={t('Keyboard shortcuts', 'میان‌برهای صفحه‌کلید')} onClick={shortcuts}><CircleHelp size={15}/></IconButton>
        {focus && <Button onClick={() => setFocus(false)}><Eye size={16}/>{t('Exit focus', 'خروج از تمرکز')}</Button>}
      </div>
    </footer>
    {find && <Modal title={t('Find and replace', 'یافتن و جایگزینی')} description={t('Search the body text of this sample. Preview changes last until you leave the editor.', 'در متن این نمونه جست‌وجو کنید. تغییرات پیش‌نمایش تا خروج از ویرایشگر باقی می‌ماند.')} close={() => setFind(false)} closeLabel={t('Close', 'بستن')}>
      <div className="modal-fields"><label>{t('Find text', 'متن جست‌وجو')}<input autoFocus value={needle} onChange={event => setNeedle(event.target.value)}/></label>
        <label>{t('Replace with', 'جایگزین با')}<input value={replacement} onChange={event => setReplacement(event.target.value)}/></label>
      </div>
      <div className="modal-actions"><span role="status">{n(occurrences)} {t('matches', 'نتیجه')}</span><Button className="primary" disabled={!occurrences} onClick={replaceAll}>{t('Replace all', 'جایگزینی همه')}</Button></div>
    </Modal>}
  </section>;
}
