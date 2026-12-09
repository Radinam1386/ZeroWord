import { useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, ArrowUpRight, Check, ChevronRight, Command, FilePlus2, FileText, Globe2, LayoutPanelTop, LibraryBig, Moon, Search, Settings2, Sun, Upload } from 'lucide-react';
import type { Language, Locale, Sample, Template } from './documents';
import { newSample, samples, templates } from './documents';
import { Dashboard } from './Dashboard';
import { Editor } from './Editor';
import { MiniPaper } from './Paper';
import { Button, IconButton, Mark, Menu, Modal, Segmented } from './ui';

export type Concept = 'a' | 'b' | 'c';
export type Toolbar = 'ribbon' | 'adaptive' | 'hybrid';
type Theme = 'light' | 'dark' | 'system';
type View = 'dashboard' | 'editor';
type Dialog = 'new' | 'export' | 'settings' | 'command' | 'shortcuts' | 'template';
const query = new URLSearchParams(location.search);
const conceptFromUrl = query.get('concept');
const startingConcept: Concept = conceptFromUrl === 'b' || conceptFromUrl === 'c' ? conceptFromUrl : 'a';
const suggestedToolbar = { a: 'hybrid', b: 'adaptive', c: 'ribbon' } as const;

export function App() {
  const [concept, setConcept] = useState<Concept>(startingConcept);
  const [toolbarOverride, setToolbar] = useState<Toolbar | null>(() => {
    const value = query.get('toolbar');
    return value === 'ribbon' || value === 'adaptive' || value === 'hybrid' ? value : null;
  });
  const [theme, setTheme] = useState<Theme>(() => {
    const value = query.get('theme');
    return value === 'dark' || value === 'system' || value === 'light' ? value : startingConcept === 'b' ? 'dark' : 'light';
  });
  const [ui, setUi] = useState<Language>(query.get('ui') === 'fa' ? 'fa' : 'en');
  const [view, setView] = useState<View>(query.get('view') === 'editor' ? 'editor' : 'dashboard');
  const [docs, setDocs] = useState<Sample[]>(samples);
  const [active, setActive] = useState(() => samples.find(doc => doc.id === query.get('doc') && !doc.trashed)?.id ?? 'quiet');
  const [last, setLast] = useState(active);
  const [firstRun, setFirstRun] = useState(query.get('start') === 'empty');
  const [showSamples, setShowSamples] = useState(query.get('start') !== 'empty');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [draftLanguage, setDraftLanguage] = useState<Language>(ui);
  const [template, setTemplate] = useState<Template>(templates[0]);
  const [identity, setIdentity] = useState(false);
  const [mark, setMark] = useState<'margin' | 'fold' | 'counter'>('margin');
  const [notice, setNotice] = useState('');
  const [commandQuery, setCommandQuery] = useState('');
  const [commandIndex, setCommandIndex] = useState(0);
  const [findRevision, setFindRevision] = useState(0);
  const file = useRef<HTMLInputElement>(null);
  const noticeTimer = useRef<number | null>(null);
  const sequence = useRef(0);
  const previousScreen = useRef({ view, active });
  const toolbar = toolbarOverride ?? suggestedToolbar[concept];
  const doc = docs.find(document => document.id === active) ?? samples[0];
  const t: Locale = (english, persian) => ui === 'fa' ? persian : english;
  const close = () => setDialog(null);
  const closeLabel = t('Close', 'بستن');
  const announce = (message: string) => {
    setNotice(message);
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(''), 3500);
  };

  useEffect(() => {
    const root = document.documentElement;
    root.lang = ui;
    root.dir = ui === 'fa' ? 'rtl' : 'ltr';
    root.dataset.theme = theme;
    root.dataset.concept = concept;
    document.title = view === 'editor' ? doc.title + ' · ZeroWord' : 'ZeroWord · Design lab';
    if (previousScreen.current.view !== view || (view === 'editor' && previousScreen.current.active !== active)) {
      document.getElementById('main-content')?.focus({ preventScroll: true });
    }
    previousScreen.current = { view, active };
  }, [ui, theme, concept, view, doc.title, active]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandQuery('');
        setCommandIndex(0);
        setDialog(current => current === 'command' ? null : 'command');
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  const labels = {
    a: t('Editorial Luxury', 'لوکسِ تحریریه‌ای'),
    b: t('Modern Professional', 'حرفه‌ای مدرن'),
    c: t('Native Elegance', 'ظرافت بومی'),
  };
  const toolbarLabels = {
    hybrid: t('Hybrid', 'ترکیبی'), adaptive: t('Adaptive', 'انطباقی'), ribbon: t('Modern Ribbon', 'ریبون مدرن'),
  };
  const start = () => { setTemplate(templates[0]); setDraftLanguage(ui); setDialog('new'); };
  const local = () => file.current?.click();
  const toLibrary = () => setView('dashboard');
  const open = (id: string) => {
    setActive(id);
    if (!docs.find(item => item.id === id)?.external) setLast(id);
    setFindRevision(0);
    setView('editor');
    close();
  };
  const create = (chosen: Template, filename?: string) => {
    const next = newSample('new-' + ++sequence.current, filename ? ui : draftLanguage, chosen, filename);
    setDocs(previous => [next, ...previous]);
    setFirstRun(false);
    setActive(next.id);
    if (!filename) setLast(next.id);
    setFindRevision(0);
    setView('editor');
    close();
    if (filename) announce(t('Local file selected for preview.', 'فایل محلی برای پیش‌نمایش انتخاب شد.'));
  };
  const favorite = (id: string) => setDocs(previous => previous.map(item => item.id === id ? { ...item, favorite: !item.favorite } : item));
  const trash = (id: string) => {
    const moved = docs.find(item => item.id === id);
    setDocs(previous => previous.map(item => item.id === id ? { ...item, trashed: !item.trashed } : item));
    if (id === active && !moved?.trashed) {
      const remaining = docs.find(item => item.id !== id && !item.trashed && !item.external);
      if (remaining) setActive(remaining.id);
    }
    announce(moved?.trashed ? t('Document restored.', 'سند بازیابی شد.') : t('Document moved to trash.', 'سند به زباله‌دان منتقل شد.'));
  };
  const showCommand = () => { setCommandQuery(''); setCommandIndex(0); setDialog('command'); };
  const toggleTheme = () => {
    const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    setTheme(dark ? 'light' : 'dark');
  };
  const settings = () => { setIdentity(false); setDialog('settings'); };
  const commands = [
    { label: t('New document', 'سند جدید'), icon: <FilePlus2 size={17}/>, action: start },
    { label: t('Open local DOCX', 'باز کردن DOCX محلی'), icon: <Upload size={17}/>, action: () => { close(); local(); } },
    { label: t('Go to library', 'رفتن به کتابخانه'), icon: <LibraryBig size={17}/>, action: () => { toLibrary(); close(); } },
    { label: t('Toggle appearance', 'تغییر پوسته'), icon: <Sun size={17}/>, action: () => { toggleTheme(); close(); } },
    { label: t('Open settings', 'باز کردن تنظیمات'), icon: <Settings2 size={17}/>, action: settings },
    ...(view === 'editor' ? [{ label: t('Find and replace', 'یافتن و جایگزینی'), icon: <Search size={17}/>, action: () => { close(); setFindRevision(value => value + 1); } }] : []),
    ...(!firstRun ? docs.filter(item => !item.trashed && !item.external && (showSamples || item.id.startsWith('new-'))).map(item => ({ label: item.title, icon: <FileText size={17}/>, action: () => open(item.id) })) : []),
  ].filter(item => item.label.toLocaleLowerCase().includes(commandQuery.trim().toLocaleLowerCase())).slice(0, 9);
  const themeOptions = [
    { label: t('Light', 'روشن'), action: () => setTheme('light'), active: theme === 'light' },
    { label: t('Dark', 'تاریک'), action: () => setTheme('dark'), active: theme === 'dark' },
    { label: t('System', 'سیستم'), action: () => setTheme('system'), active: theme === 'system' },
  ];
  const languageOptions = (language: Language, change: (value: Language) => void) => [
    { label: t('English', 'انگلیسی'), active: language === 'en', action: () => change('en') },
    { label: t('Persian', 'فارسی'), active: language === 'fa', action: () => change('fa') },
  ];
  const previewTemplate = (id: string) => { setTemplate(templates.find(item => item.id === id) ?? templates[0]); setDraftLanguage(ui); setDialog('template'); };

  return <div className="lab">
    <a className="skip-link" href="#main-content">{t('Skip to content', 'رفتن به محتوا')}</a>
    <header className="lab-header">
      <Button className="brand" onClick={toLibrary} aria-label={t('ZeroWord library', 'کتابخانهٔ ZeroWord')}><Mark variant={mark}/><span>ZeroWord</span></Button>
      <span className="lab-label">{t('Design lab', 'آزمایشگاه طراحی')}</span>
      <div className="lab-switches">
        <Menu text label={t('Design concept', 'طرح طراحی')} trigger={<><span className="concept-letter">{concept.toUpperCase()}</span><span className="concept-label">{labels[concept]}</span></>} direction={ui}
          items={(['a', 'b', 'c'] as const).map(id => ({ label: id.toUpperCase() + ' · ' + labels[id], selected: concept === id, action: () => setConcept(id) }))}/>
        <Segmented label={t('Workspace view', 'نمای فضای کاری')} items={[
          { label: t('Library', 'کتابخانه'), icon: <><LibraryBig size={15}/><span>{t('Library', 'کتابخانه')}</span></>, active: view === 'dashboard', action: toLibrary },
          { label: t('Editor', 'ویرایشگر'), icon: <><FileText size={15}/><span>{t('Editor', 'ویرایشگر')}</span></>, active: view === 'editor', action: () => setView('editor') },
        ]}/>
      </div>
      <div className="lab-actions">
        {view === 'editor' && <Menu text label={t('Toolbar approach', 'نوع نوارابزار')} trigger={<><LayoutPanelTop size={15}/><span className="toolbar-label">{toolbarLabels[toolbar]}</span></>} direction={ui}
          items={(['ribbon', 'adaptive', 'hybrid'] as const).map(id => ({ label: toolbarLabels[id], selected: toolbar === id, action: () => setToolbar(id) }))}/>}
        <IconButton label={t('Command palette', 'فرمان‌ها')} onClick={showCommand}><Command size={17}/></IconButton>
        <Menu label={t('Interface language', 'زبان رابط')} trigger={<Globe2 size={17}/>} direction={ui}
          items={languageOptions(ui, setUi).map(option => ({ label: option.label, selected: option.active, action: option.action }))}/>
        <Menu label={t('Appearance', 'پوسته')} trigger={theme === 'dark' ? <Moon size={17}/> : <Sun size={17}/>} direction={ui}
          items={themeOptions.map(option => ({ label: option.label, selected: option.active, action: option.action }))}/>
      </div>
    </header>
    <input ref={file} type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="sr-only" tabIndex={-1} aria-label={t('Choose a local DOCX', 'انتخاب DOCX محلی')}
      onChange={event => {
        const picked = event.currentTarget.files?.[0];
        if (picked) create(templates[0], picked.name);
        event.currentTarget.value = '';
      }}/>
    <div className="workspace-holder" hidden={view !== 'dashboard'}>
      <Dashboard visible={view === 'dashboard'} concept={concept} ui={ui} t={t} docs={docs.filter(item => !item.external && (showSamples || item.id.startsWith('new-')))} last={last} firstRun={firstRun} open={open} local={local} create={start} settings={settings} favorite={favorite} trash={trash} previewTemplate={previewTemplate} loadSamples={() => { setShowSamples(true); setFirstRun(false); }}/>
    </div>
    {view === 'editor' && <div className="workspace-holder"><Editor key={doc.id} concept={concept} ui={ui} t={t} doc={doc} toolbar={toolbar} revision={findRevision}
      goBack={toLibrary} local={local} exportMock={() => setDialog('export')} shortcuts={() => setDialog('shortcuts')}/></div>}

    <div role="status" className={notice ? 'toast' : 'sr-only'}>{notice && <><Check size={17}/>{notice}</>}</div>
    {(dialog === 'new' || dialog === 'template') && <Modal title={dialog === 'new' ? t('New document', 'سند جدید') : t(template.title[0], template.title[1])}
      description={dialog === 'new' ? t('Choose the language of the document.', 'زبان سند را انتخاب کنید.') : t(template.description[0], template.description[1])} close={close} closeLabel={closeLabel}>
      {dialog === 'template' && <div className="template-preview"><MiniPaper doc={newSample('preview', draftLanguage, template)}/></div>}
      <Segmented label={t('Document language', 'زبان سند')} items={languageOptions(draftLanguage, setDraftLanguage)}/>
      <div className="modal-actions">{dialog === 'new' && <Button className="secondary" onClick={() => { close(); local(); }}><Upload size={15}/>{t('Open local file', 'باز کردن فایل محلی')}</Button>}
        <Button className="primary" onClick={() => create(template)}>{dialog === 'new' ? t('Create document', 'ایجاد سند') : t('Use template', 'استفاده از قالب')}</Button>
      </div>
    </Modal>}
    {dialog === 'export' && <Modal title={t('Export document', 'خروجی سند')} description={t('This design preview shows the export workflow. It does not generate a DOCX or PDF.', 'این نمونه مسیر دریافت خروجی را نشان می‌دهد و فایل DOCX یا PDF تولید نمی‌کند.')} close={close} closeLabel={closeLabel}>
      <div className="export-preview"><FileText size={21}/><div><strong dir="auto">{doc.title}</strong><small>DOCX</small></div></div>
      <div className="modal-actions"><Button className="primary" onClick={() => { close(); announce(t('Export workflow previewed.', 'مسیر خروجی پیش‌نمایش شد.')); }}><ArrowDownToLine size={16}/>{t('Finish preview', 'پایان پیش‌نمایش')}</Button></div>
    </Modal>}
    {dialog === 'settings' && <Modal title={t('Settings', 'تنظیمات')} description={t('Preferences apply to this design-lab session.', 'تنظیمات برای همین نشست آزمایشگاه اعمال می‌شوند.')} close={close} closeLabel={closeLabel}>
      <Segmented label={t('Settings sections', 'بخش‌های تنظیمات')} items={[
        { label: t('Workspace', 'فضای کاری'), active: !identity, action: () => setIdentity(false) },
        { label: t('Visual identity', 'هویت بصری'), active: identity, action: () => setIdentity(true) },
      ]}/>
      {identity ? <div className="mark-grid">{([
        ['margin', t('Margin', 'حاشیه')], ['fold', t('Fold', 'تا')], ['counter', t('Counter', 'فضای خالی')],
      ] as const).map(([id, label]) => <Button className="mark-option" key={id} onClick={() => setMark(id)} aria-pressed={mark === id}><Mark variant={id}/><span>{label}</span></Button>)}</div> :
        <div className="settings-options"><div><strong>{t('Appearance', 'پوسته')}</strong><Segmented label={t('Appearance', 'پوسته')} items={themeOptions}/></div>
          <div><strong>{t('Interface language', 'زبان رابط')}</strong><Segmented label={t('Interface language', 'زبان رابط')} items={languageOptions(ui, setUi)}/></div>
          <div><strong>{t('Toolbar approach', 'نوع نوارابزار')}</strong><Segmented label={t('Toolbar approach', 'نوع نوارابزار')} items={(['ribbon', 'adaptive', 'hybrid'] as const).map(id => ({ label: toolbarLabels[id], active: toolbar === id, action: () => setToolbar(id) }))}/></div>
          <Button className="secondary" onClick={() => { setFirstRun(!firstRun); setShowSamples(firstRun); toLibrary(); close(); }}>{firstRun ? t('Return to sample library', 'بازگشت به کتابخانهٔ نمونه') : t('Preview first launch', 'پیش‌نمایش اجرای نخست')}<ArrowUpRight size={15}/></Button>
        </div>}
    </Modal>}
    {dialog === 'command' && <Modal title={t('Command palette', 'فرمان‌ها')} description={t('Open a document or run a command.', 'سندی باز کنید یا فرمانی اجرا کنید.')} close={close} closeLabel={closeLabel} tone="command-modal">
      <div onKeyDown={event => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          setCommandIndex(index => Math.max(0, Math.min(commands.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1))));
        }
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement && commands[commandIndex]) {
          event.preventDefault();
          commands[commandIndex].action();
        }
      }}>
        <div className="search-field command-search"><Search size={18}/><input autoFocus type="search" aria-label={t('Search commands', 'جست‌وجوی فرمان‌ها')} value={commandQuery} placeholder={t('Type a command or document name…', 'فرمان یا نام سند را بنویسید…')}
          onChange={event => { setCommandQuery(event.target.value); setCommandIndex(0); }} aria-describedby="command-highlight"/></div>
        <span className="sr-only" id="command-highlight" aria-live="polite">{commands[commandIndex]?.label ?? t('No results', 'بدون نتیجه')}</span>
        <div className="command-results">
          {commands.map((item, index) => <Button key={index} className={index === commandIndex ? 'current-command' : ''} onClick={item.action}>
            {item.icon}<span dir="auto">{item.label}</span><ChevronRight size={15}/>
          </Button>)}
          {!commands.length && <p>{t('No matching commands.', 'فرمانی مطابق جست‌وجو پیدا نشد.')}</p>}
        </div>
      </div>
    </Modal>}
    {dialog === 'shortcuts' && <Modal title={t('Keyboard shortcuts', 'میان‌برهای صفحه‌کلید')} description={t('Use Command on Mac or Control on other platforms.', 'در مک از Command و در سیستم‌های دیگر از Control استفاده کنید.')} close={close} closeLabel={closeLabel}>
      <dl className="shortcut-list">
        <div><dt>{t('Command palette', 'فرمان‌ها')}</dt><dd><kbd>⌘ / Ctrl + K</kbd></dd></div>
        <div><dt>{t('Find and replace', 'یافتن و جایگزینی')}</dt><dd><kbd>⌘ / Ctrl + F</kbd></dd></div>
        <div><dt>{t('Undo · Redo', 'واگرد · انجام دوباره')}</dt><dd><kbd>⌘ / Ctrl + Z · ⇧ Z</kbd></dd></div>
        <div><dt>{t('Close dialog or exit focus', 'بستن پنجره یا خروج از تمرکز')}</dt><dd><kbd>Esc</kbd></dd></div>
      </dl>
    </Modal>}
  </div>;
}
