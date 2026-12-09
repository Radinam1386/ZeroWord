import { useState } from 'react';
import { ArrowDownUp, ArrowUpRight, Clock3, File, FilePlus2, FileText, FolderClosed, FolderOpen, Grid2X2, LayoutTemplate, List, MoreHorizontal, Plus, Search, Settings2, Star, Trash2, Upload } from 'lucide-react';
import type { Language, Locale, Sample } from './documents';
import { templates } from './documents';
import { MiniPaper } from './Paper';
import { Button, EmptyState, IconButton, Menu, Segmented } from './ui';
import type { Concept } from './App';

type Section = 'all' | 'recent' | 'starred' | 'templates' | 'trash' | Sample['folder'];
type Props = {
  visible: boolean;
  concept: Concept; ui: Language; t: Locale; docs: Sample[]; last: string; firstRun: boolean;
  open: (id: string) => void; local: () => void; create: () => void; settings: () => void;
  favorite: (id: string) => void; trash: (id: string) => void;
  previewTemplate: (id: string) => void; loadSamples: () => void;
};

export function Dashboard({ visible: dashboardVisible, concept, ui, t, docs, last, firstRun, open, local, create, settings, favorite, trash, previewTemplate, loadSamples }: Props) {
  const [section, setSection] = useState<Section>('all');
  const [layout, setLayout] = useState<'grid' | 'list' | null>(null);
  const [query, setQuery] = useState('');
  const [language, setLanguage] = useState<'all' | Language>('all');
  const [sort, setSort] = useState<'modified' | 'name'>('modified');
  const [selected, setSelected] = useState<string | null>(null);
  const isGrid = (layout ?? (concept === 'a' ? 'grid' : 'list')) === 'grid';
  const sections = [
    { id: 'all', name: t('All documents', 'همهٔ اسناد'), icon: <FileText /> },
    { id: 'recent', name: t('Recent', 'اخیر'), icon: <Clock3 /> },
    { id: 'starred', name: t('Favorites', 'نشان‌شده‌ها'), icon: <Star /> },
    { id: 'templates', name: t('Templates', 'قالب‌ها'), icon: <LayoutTemplate /> },
    { id: 'trash', name: t('Trash', 'زباله‌دان'), icon: <Trash2 /> },
    { id: 'studio', name: t('Studio', 'استودیو'), icon: <FolderClosed /> },
    { id: 'writing', name: t('Writing', 'نوشته‌ها'), icon: <FolderClosed /> },
    { id: 'archive', name: t('Archive', 'بایگانی'), icon: <FolderClosed /> },
  ] as const;
  const title = sections.find(item => item.id === section)!.name;
  const number = (count: number) => count.toLocaleString(ui === 'fa' ? 'fa-IR' : 'en');
  const date = (value: string) => new Date(value + 'T12:00:00').toLocaleDateString(ui === 'fa' ? 'fa-IR' : 'en-GB', { month: 'short', day: 'numeric' });
  const localeIndex = ui === 'fa' ? 1 : 0;
  const eligible = firstRun ? [] : docs.filter(doc => doc.trashed === true ? section === 'trash' : section !== 'trash');
  const recent = eligible.filter(doc => !doc.external).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  const visible = eligible
    .filter(doc => section === 'starred' ? doc.favorite : section === 'recent' ? recent.includes(doc) : section === 'all' || section === 'trash' || doc.folder === section)
    .filter(doc => language === 'all' || doc.language === language)
    .filter(doc => [doc.title, doc.intro, doc.category[localeIndex]].some(value => value.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())))
    .sort((a, b) => sort === 'name' ? a.title.localeCompare(b.title, ui) : b.date.localeCompare(a.date));
  const featured = eligible.find(doc => doc.id === last && !doc.external) ?? recent[0];
  const preview = visible.find(doc => doc.id === (selected ?? last)) ?? visible[0];
  const home = section === 'all' && language === 'all' && !query.trim() && Boolean(featured);
  const pick = (next: Section) => { setSection(next); setQuery(''); setLanguage('all'); };
  const nav = (items: typeof sections[number][]) => items.map(item =>
    <Button key={item.id} className="nav-item" aria-label={item.name} title={item.name} aria-current={section === item.id ? 'page' : undefined} onClick={() => pick(item.id)}>
      {item.icon}<span>{item.name}</span>
      {concept === 'b' && item.id !== 'trash' && ['studio', 'writing', 'archive'].includes(item.id) && <small>{number(firstRun ? 0 : docs.filter(doc => !doc.trashed && doc.folder === item.id).length)}</small>}
    </Button>);
  const docMenu = (doc: Sample) => <Menu label={t('Options for ', 'گزینه‌های ') + doc.title} trigger={<MoreHorizontal size={17} />} direction={ui}
    items={doc.trashed ? [{ label: t('Restore', 'بازیابی'), icon: <FolderOpen size={16} />, action: () => trash(doc.id) }] : [
      { label: t('Open document', 'باز کردن سند'), icon: <ArrowUpRight size={16} />, action: () => open(doc.id) },
      { label: doc.favorite ? t('Remove favorite', 'حذف نشان') : t('Add to favorites', 'نشان‌کردن'), icon: <Star size={16}/>, action: () => favorite(doc.id) },
      { label: t('Move to trash', 'انتقال به زباله‌دان'), icon: <Trash2 size={16}/>, danger: true, action: () => trash(doc.id) },
    ]} />;
  const documentCard = (doc: Sample) => <div className="document-card" key={doc.id}>
    <Button className="card-preview" aria-label={(doc.trashed ? t('Restore ', 'بازیابی ') : t('Open ', 'باز کردن ')) + doc.title} onClick={() => doc.trashed ? trash(doc.id) : open(doc.id)}>
      <MiniPaper doc={doc}/>
    </Button>
    <div className="card-label"><div><strong lang={doc.language}><bdi>{doc.title}</bdi></strong><small>{doc.category[localeIndex]} <span>·</span> <time dateTime={doc.date}>{date(doc.date)}</time></small></div>{docMenu(doc)}</div>
  </div>;
  const documentRow = (doc: Sample) => <div className={'document-row' + (concept === 'c' && doc.id === preview?.id ? ' active-row' : '')} key={doc.id}>
    <Button className="row-title" onClick={() => doc.trashed ? trash(doc.id) : concept === 'c' && !window.matchMedia('(max-width: 730px)').matches ? setSelected(doc.id) : open(doc.id)}
      onDoubleClick={() => { if (!doc.trashed && concept === 'c') open(doc.id); }}
      aria-label={(doc.trashed ? t('Restore ', 'بازیابی ') : concept === 'c' ? t('Preview ', 'پیش‌نمایش ') : t('Open ', 'باز کردن ')) + doc.title}
      aria-pressed={concept === 'c' && !doc.trashed ? doc.id === preview?.id : undefined}>
      <span className={'file-icon tone-' + doc.style}><FileText size={17} /></span>
      <span><strong lang={doc.language}><bdi>{doc.title}</bdi></strong>{concept === 'c' && <small>{doc.category[localeIndex]}</small>}</span>
      {doc.favorite && !doc.trashed && <Star size={13} className="row-star" />}
    </Button>
    {concept !== 'c' && <span className="row-type">{doc.category[localeIndex]}</span>}
    <span className="row-date">{date(doc.date)}</span>{docMenu(doc)}
  </div>;

  return <div className="workspace dashboard">
    <aside className="library-nav" aria-label={t('Library navigation', 'پیمایش کتابخانه')}>
      <div className="library-heading"><div className="workspace-glyph"><FolderOpen size={17}/></div><div><strong>{t('My workspace', 'فضای کاری من')}</strong><small>{t('On this device', 'روی این دستگاه')}</small></div></div>
      <div className="library-primary">
        <Button className="primary" aria-label={t('New document', 'سند جدید')} onClick={create}><Plus size={17}/>{t('New document', 'سند جدید')}</Button>
        <Button className="open-local" aria-label={t('Open local file', 'باز کردن فایل محلی')} onClick={local}><Upload size={15}/>{t('Open local file', 'باز کردن فایل محلی')}</Button>
      </div>
      <nav className="library-sections" aria-label={t('Workspace', 'فضای کاری')}>{nav(sections.slice(0, 4))}
        <div className="folder-nav"><div className="nav-label">{t('Folders', 'پوشه‌ها')}</div>{nav(sections.slice(5))}</div>
        <div className="compact-folders">
          <Menu label={t('Folders', 'پوشه‌ها')} trigger={<FolderClosed size={17}/>} direction={ui}
            items={sections.slice(5).map(folder => ({ label: folder.name, selected: section === folder.id, action: () => pick(folder.id) }))}/>
        </div>
      </nav>
      <div className="library-bottom">{nav([sections[4]])}<Button className="nav-item" aria-label={t('Settings', 'تنظیمات')} onClick={settings}><Settings2/><span>{t('Settings', 'تنظیمات')}</span></Button></div>
    </aside>
    <main id={dashboardVisible ? 'main-content' : undefined} tabIndex={-1} className="dashboard-main">
      <div className="dashboard-inner">
        <header className="dashboard-heading">
          <div>
            <h1>{section === 'all' ? t('Documents', 'اسناد') : title}</h1>
          </div>
          {section !== 'templates' && <div className="search-field"><Search size={16}/><input type="search" aria-label={t('Search documents', 'جست‌وجوی اسناد')} placeholder={t('Search documents…', 'جست‌وجوی اسناد…')} value={query} onChange={event => setQuery(event.target.value)}/></div>}
        </header>
        {concept === 'a' && home && featured && <section className="feature-card" aria-label={t('Continue writing', 'ادامهٔ نوشتن')}>
          <div className="feature-copy"><p className="section-label"><Clock3 size={13}/>{t('Continue writing', 'ادامهٔ نوشتن')}</p>
            <h2 dir="auto" lang={featured.language}>{featured.title}</h2><p dir="auto" lang={featured.language}>{featured.intro}</p>
            <Button className="feature-action" onClick={() => open(featured.id)}>{t('Open document', 'باز کردن سند')}<ArrowUpRight size={16}/></Button>
          </div>
          <div className="feature-art"><MiniPaper doc={featured}/></div>
        </section>}
        {concept === 'b' && home && <section className="quick-access" aria-label={t('Recent documents', 'اسناد اخیر')}>
          <h2>{t('Recent documents', 'اسناد اخیر')}</h2><div className="quick-grid">{recent.map(doc => <Button className="quick-card" key={doc.id} onClick={() => open(doc.id)}>
            <div className="quick-visual"><MiniPaper doc={doc}/></div><span className="quick-copy"><strong lang={doc.language}><bdi>{doc.title}</bdi></strong><small>{doc.category[localeIndex]} · {date(doc.date)}</small></span><ArrowUpRight size={15}/>
          </Button>)}</div>
        </section>}
        {section === 'templates' ? <section className="templates-grid" aria-label={title}>
          {templates.map(template => <Button className="template-card" key={template.id} onClick={() => previewTemplate(template.id)}>
            <span className={'template-glyph tone-' + template.style}><FileText size={22} strokeWidth={1.4}/></span><strong>{template.title[localeIndex]}</strong><small>{template.description[localeIndex]}</small><ArrowUpRight size={16}/>
          </Button>)}
        </section> : <>
          <div className="library-tools">
            <h2>{home && concept === 'a' ? t('All documents', 'همهٔ اسناد') : title}<small>{number(visible.length)}</small></h2>
            <div className="library-controls">
              <label className="select-shell"><span className="sr-only">{t('Filter by language', 'پالایش بر اساس زبان')}</span><select value={language} onChange={event => setLanguage(event.target.value as typeof language)}>
                <option value="all">{t('All languages', 'همهٔ زبان‌ها')}</option><option value="en">{t('English', 'انگلیسی')}</option><option value="fa">{t('Persian', 'فارسی')}</option>
              </select></label>
              <Menu label={t('Sort documents', 'مرتب‌سازی اسناد')} trigger={<ArrowDownUp size={15}/>} direction={ui} items={[
                { label: t('Last modified', 'آخرین تغییر'), selected: sort === 'modified', action: () => setSort('modified') },
                { label: t('Name', 'نام'), selected: sort === 'name', action: () => setSort('name') },
              ]}/>
              <Segmented label={t('Document view', 'نمای اسناد')} items={[
                { label: t('Grid view', 'نمای شبکه‌ای'), icon: <Grid2X2 size={16}/>, active: isGrid, action: () => setLayout('grid') },
                { label: t('List view', 'نمای فهرست'), icon: <List size={17}/>, active: !isGrid, action: () => setLayout('list') },
              ]}/>
            </div>
          </div>
          {!visible.length ? <EmptyState icon={firstRun ? <FilePlus2/> : <File/>}
            title={firstRun ? t('Start with a document', 'با یک سند شروع کنید') : query ? t('No matching documents', 'سندی مطابق جست‌وجو پیدا نشد') : t('Nothing here yet', 'هنوز چیزی اینجا نیست')}
            copy={firstRun ? t('Create a document, open a local file, or explore the sample library.', 'سندی بسازید، فایل محلی باز کنید یا کتابخانهٔ نمونه را ببینید.') : query ? t('Try a different title or clear your filters.', 'عنوان دیگری جست‌وجو کنید یا پالایه‌ها را بردارید.') : t('Documents appear here as you organize your workspace.', 'اسناد با مرتب‌سازی فضای کاری در این بخش ظاهر می‌شوند.')}>
              {firstRun ? <div className="empty-actions"><Button className="primary" onClick={create}>{t('New document', 'سند جدید')}</Button><Button className="secondary" onClick={loadSamples}>{t('Explore sample library', 'نمایش کتابخانهٔ نمونه')}</Button></div> : null}
            </EmptyState> : isGrid ? <section className="documents-grid" aria-label={title}>{visible.map(documentCard)}</section> : <section className="document-list" aria-label={title}>
              {concept !== 'c' && <div className="list-head"><span>{t('Name', 'نام')}</span><span>{t('Type', 'نوع')}</span><span>{t('Modified', 'تغییر')}</span></div>}
              {visible.map(documentRow)}
            </section>}
        </>}
      </div>
    </main>
    {concept === 'c' && preview && section !== 'templates' && section !== 'trash' && <aside className="file-preview" aria-label={t('Document details', 'جزئیات سند')}>
      <div className="file-preview-heading"><span>{t('Preview', 'پیش‌نمایش')}</span><IconButton label={preview.favorite ? t('Remove favorite', 'حذف نشان') : t('Add to favorites', 'نشان‌کردن')} onClick={() => favorite(preview.id)} aria-pressed={Boolean(preview.favorite)}><Star size={17}/></IconButton></div>
      <div className="file-preview-art"><MiniPaper doc={preview}/></div>
      <div className="file-preview-copy"><h2 lang={preview.language}><bdi>{preview.title}</bdi></h2><p lang={preview.language}><bdi>{preview.intro}</bdi></p>
        <dl><div><dt>{t('Format', 'اندازه')}</dt><dd>{preview.size ?? 'A4'}</dd></div><div><dt>{t('Pages', 'صفحه‌ها')}</dt><dd>{number(preview.pages.length)}</dd></div>
          <div><dt>{t('Modified', 'آخرین تغییر')}</dt><dd>{date(preview.date)}</dd></div></dl>
        <Button className="secondary" onClick={() => open(preview.id)}>{t('Open document', 'باز کردن سند')}<ArrowUpRight size={15}/></Button>
      </div>
    </aside>}
  </div>;
}
