import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { AlignLeft, ArrowDownToLine, ArrowLeft, ArrowRight, Bold, FileText, Focus, Italic, MoreHorizontal, PanelLeft, PanelRight, Redo2, Underline, Undo2 } from 'lucide-react';
import { useLocale } from '../app/i18n';
import { library } from '../app/route';
import { fileActions, type DocumentActions } from '../dashboard/Dashboard';
import type { DocumentRecord, Preferences } from '../storage/model';
import { Button, IconButton, Menu, Resizer } from '../ui/components';

export type EditorProps = {
  record: DocumentRecord;
  folder?: string;
  preferences: Preferences;
  change: (patch: Partial<Preferences>) => void;
  actions: DocumentActions;
};

type AlphaSurface = {
  canvas: ReactNode;
  toolbar?: ReactNode;
  outline?: ReactNode;
  inspector?: ReactNode;
  status?: ReactNode;
  actions?: ReactNode;
  leave?: () => void;
};

export default function Editor({ record, folder, preferences, change, actions, alpha }: EditorProps & { alpha?: AlphaSurface }) {
  const { t, rtl, language, date, size } = useLocale();
  const [left, setLeft] = useState(196);
  const [right, setRight] = useState(248);
  const [focus, setFocus] = useState(false);
  const [compact, setCompact] = useState(() => matchMedia('(max-width: 730px)').matches);
  const [overlay, setOverlay] = useState<'outline' | 'inspector' | null>(null);
  useEffect(() => {
    const media = matchMedia('(max-width: 730px)');
    const update = () => { setCompact(media.matches); setOverlay(null); };
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const outlineVisible = !focus && (compact ? overlay === 'outline' : preferences.editorOutline);
  const inspectorVisible = !focus && (compact ? overlay === 'inspector' : preferences.editorInspector);
  const toggleOutline = () => compact ? setOverlay(outlineVisible ? null : 'outline') : change({ editorOutline: !preferences.editorOutline });
  const toggleInspector = () => compact ? setOverlay(inspectorVisible ? null : 'inspector') : change({ editorInspector: !preferences.editorInspector });
  const locked = t('Requires a qualified editor', 'به موتور ویرایش تأییدشده نیاز دارد');
  const tools = [
    { label: t('Undo', 'واگرد'), icon: <Undo2 size={16}/> },
    { label: t('Redo', 'انجام دوباره'), icon: <Redo2 size={16}/> },
    { label: t('Bold', 'ضخیم'), icon: <Bold size={16}/> },
    { label: t('Italic', 'مورب'), icon: <Italic size={16}/> },
    { label: t('Underline', 'زیرخط'), icon: <Underline size={16}/> },
    { label: t('Alignment', 'تراز متن'), icon: <AlignLeft size={16}/> },
  ];
  return <section className={'workspace editor' + (focus ? ' focus-mode' : '')} aria-label={t('Document workspace', 'فضای سند')}>
    <header className="editor-titlebar">
      <div className="editor-title-left">
        <a className="button icon-button" href={library(record.trashedAt ? 'trash' : 'all')} aria-label={t('Back to library', 'بازگشت به کتابخانه')}
          onClick={alpha?.leave ? event => { if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); alpha.leave?.(); } } : undefined}>
          {rtl ? <ArrowRight size={17}/> : <ArrowLeft size={17}/>}
        </a>
        <span className="editor-title-divider"/><span className="editor-file-icon"><FileText size={17}/></span>
        <div className="editor-title"><strong><bdi>{record.name}</bdi></strong>
          <span>{record.trashedAt ? t('In trash', 'در زباله‌دان') : alpha ? t('Alpha editing copy', 'کپی ویرایشی آلفا') : t('Original stored locally', 'اصل فایل روی دستگاه ذخیره شده')}</span>
        </div>
        <Menu label={t('Document actions', 'کارهای سند')} direction={language} trigger={<MoreHorizontal size={17}/>} items={fileActions(record, actions, t)}/>
      </div>
      <div className="editor-title-right">
        <IconButton label={t('Document navigation', 'پیمایش سند')} aria-pressed={outlineVisible}
          disabled={focus} onClick={toggleOutline}><PanelLeft size={17}/></IconButton>
        <IconButton label={t('File inspector', 'پنل جزئیات فایل')} aria-pressed={inspectorVisible}
          disabled={focus} onClick={toggleInspector}><PanelRight size={17}/></IconButton>
        <IconButton label={t('Focus mode', 'حالت تمرکز')} aria-pressed={focus} onClick={() => setFocus(!focus)}><Focus size={17}/></IconButton>
        {alpha?.actions}
        <Button className="secondary export-action" aria-label={t('Download original', 'دانلود فایل اصلی')} onClick={() => actions.download(record)}>
          <ArrowDownToLine size={16}/><span>{t('Download original', 'دانلود فایل اصلی')}</span>
        </Button>
      </div>
    </header>
    {!focus && (alpha?.toolbar ?? (!alpha && <div className="format-bar" role="group" aria-label={t('Editing controls unavailable', 'کنترل‌های ویرایش در دسترس نیستند')}>
      <div className="format-row">
        <div className="toolbar-group">{tools.slice(0, 2).map(tool => <IconButton key={tool.label} label={tool.label} title={locked} disabled>{tool.icon}</IconButton>)}</div>
        <div className="toolbar-group font-tools"><Button className="secondary" disabled>{t('Typeface', 'قلم')}</Button><Button className="secondary" disabled>{t('Size', 'اندازه')}</Button></div>
        <div className="toolbar-group">{tools.slice(2).map(tool => <IconButton key={tool.label} label={tool.label} title={locked} disabled>{tool.icon}</IconButton>)}</div>
        <div className="toolbar-group"><Button disabled>{t('Insert', 'درج')}</Button><Button disabled>{t('Layout', 'چیدمان')}</Button></div>
        <span className="format-spacer"/><span className="editing-status">{t('File management only', 'فقط مدیریت فایل')}</span>
      </div>
    </div>))}
    <div className="editor-body" style={{ '--nav-width': left + 'px', '--inspector-width': right + 'px' } as CSSProperties}>
      {outlineVisible && <aside className="editor-nav" aria-label={t('Document navigation', 'پیمایش سند')}>
        <div className="editor-nav-content"><h2>{t('Outline', 'ساختار')}</h2>{alpha?.outline ??
          <p>{t('A document outline requires content rendering.', 'ساختار سند پس از فعال شدن نمایش محتوا در دسترس است.')}</p>}</div>
        <Resizer side="start" label={t('Resize document navigation', 'تغییر عرض پیمایش')} width={left} setWidth={setLeft} rtl={rtl}/>
      </aside>}
      <main id="main-content" className={'canvas' + (alpha ? ' alpha-canvas' : '')} tabIndex={0} aria-label={alpha ? t('Document canvas', 'صفحهٔ سند') : t('File details', 'جزئیات فایل')}>
        {alpha?.canvas ?? <div className="file-stage">
          <div className="file-sheet">
            <div className="workspace-glyph"><FileText size={20}/></div>
            <span className="section-label">DOCX</span>
            <h1><bdi>{record.name}</bdi></h1>
            <p>{t('Preview and editing are unavailable in this build. You can organize the file or download its original bytes.', 'پیش‌نمایش و ویرایش در این نسخه در دسترس نیست. می‌توانید فایل را مرتب کنید یا نسخهٔ اصلی را دانلود کنید.')}</p>
            <Button className="primary" onClick={() => actions.download(record)}><ArrowDownToLine size={16}/>{t('Download original', 'دانلود فایل اصلی')}</Button>
          </div>
        </div>}
      </main>
      {inspectorVisible && <aside className="inspector" aria-label={t('File inspector', 'پنل جزئیات فایل')}>
        <Resizer side="end" label={t('Resize file inspector', 'تغییر عرض پنل جزئیات')} width={right} setWidth={setRight} rtl={rtl}/>
        <div className="inspector-inner"><div className="inspector-heading"><h2>{t('File details', 'جزئیات فایل')}</h2></div>
          {alpha?.inspector ?? <dl className="file-properties">
            <div><dt>{t('Original filename', 'نام فایل اصلی')}</dt><dd><bdi>{record.originalName}</bdi></dd></div>
            <div><dt>{t('Folder', 'پوشه')}</dt><dd><bdi>{folder ?? t('Unfiled', 'بدون پوشه')}</bdi></dd></div>
            <div><dt>{t('File size', 'اندازهٔ فایل')}</dt><dd>{size(record.size)}</dd></div>
            <div><dt>{t('Imported', 'وارد شده')}</dt><dd>{date(record.importedAt)}</dd></div>
          </dl>}
        </div>
      </aside>}
    </div>
    <footer className="status-bar">{alpha?.status ?? <div className="status-counts"><span>DOCX</span><span>{size(record.size)}</span><span>{t('Read-only file record', 'رکورد فقط‌خواندنی فایل')}</span></div>}</footer>
  </section>;
}
