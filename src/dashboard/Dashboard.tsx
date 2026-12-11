import { useState } from 'react';
import { ArrowDownToLine, ArrowDownUp, ArrowUpRight, Clock3, FileText, FolderClosed, FolderOpen, Grid2X2, LayoutTemplate, List, MoreHorizontal, PanelLeft, Plus, Search, Settings2, Star, Trash2, Upload } from 'lucide-react';
import type { DocumentRecord, Folder, Preferences, Workspace } from '../storage/model';
import { useLocale } from '../app/i18n';
import { documentLink, library, settingsLink, type Collection, type Route } from '../app/route';
import { Button, EmptyState, IconButton, Menu, Segmented, type MenuItem } from '../ui/components';

type DashboardRoute = Extract<Route, { view: 'dashboard' }>;
export type DocumentActions = {
  rename: (record: DocumentRecord) => void;
  move: (record: DocumentRecord) => void;
  favorite: (record: DocumentRecord) => void;
  trash: (record: DocumentRecord) => void;
  restore: (record: DocumentRecord) => void;
  remove: (record: DocumentRecord) => void;
  download: (record: DocumentRecord) => void;
};

type Props = {
  workspace: Workspace;
  route: DashboardRoute;
  actions: DocumentActions;
  newFolder: () => void;
  newDocument?: () => void;
  openSample?: () => void;
  renameFolder: (folder: Folder) => void;
  openFiles: () => void;
  toggleSidebar: () => void;
  setPreferences: (patch: Partial<Preferences>) => void;
  busy: boolean;
};

export function fileActions(record: DocumentRecord, actions: DocumentActions, t: ReturnType<typeof useLocale>['t']): MenuItem[] {
  const exportOriginal = { label: t('Download original', 'دانلود فایل اصلی'), icon: <ArrowDownToLine size={15}/>, action: () => actions.download(record) };
  if (record.trashedAt) return [
    { label: t('Restore document', 'بازیابی سند'), action: () => actions.restore(record) },
    exportOriginal,
    { label: t('Delete permanently', 'حذف دائمی'), danger: true, action: () => actions.remove(record) },
  ];
  return [
    { label: t('Open file details', 'مشاهدهٔ جزئیات فایل'), action: () => { location.hash = documentLink(record.id); } },
    { label: t('Rename document', 'تغییر نام سند'), action: () => actions.rename(record) },
    { label: t('Move to folder', 'انتقال به پوشه'), action: () => actions.move(record) },
    { label: record.favorite ? t('Remove favorite', 'حذف از نشان‌شده‌ها') : t('Add to favorites', 'افزودن به نشان‌شده‌ها'), action: () => actions.favorite(record) },
    exportOriginal,
    { label: t('Move to trash', 'انتقال به زباله‌دان'), danger: true, action: () => actions.trash(record) },
  ];
}

export function Dashboard({ workspace, route, actions, newFolder, newDocument, openSample, renameFolder, openFiles, toggleSidebar, setPreferences, busy }: Props) {
  const { t, language, date, number, size } = useLocale();
  const { documents, folders, preferences } = workspace;
  const [query, setQuery] = useState('');
  const { librarySort: sort, libraryFilter: storedFilter } = preferences;
  const filter = route.collection === 'all' ? storedFilter : 'any';
  const currentFolder = folders.find(folder => folder.id === route.folderId);
  const collator = new Intl.Collator(language, { sensitivity: 'base', numeric: true });
  const sortedFolders = [...folders].sort((a, b) => collator.compare(a.name, b.name));
  const folderNames = new Map(folders.map(folder => [folder.id, folder.name]));
  const normalize = (value: string) => value.normalize('NFKC').toLocaleLowerCase(language)
    .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[\s\u200c]+/g, ' ').trim();
  const phrase = normalize(query);
  const tabs: { collection: Collection; label: string; icon: React.ReactNode }[] = [
    { collection: 'all', label: t('All documents', 'همهٔ اسناد'), icon: <FileText/> },
    { collection: 'recent', label: t('Recent', 'اخیر'), icon: <Clock3/> },
    { collection: 'favorites', label: t('Favorites', 'نشان‌شده‌ها'), icon: <Star/> },
    { collection: 'templates', label: t('Templates', 'قالب‌ها'), icon: <LayoutTemplate/> },
  ];
  const trash = route.collection === 'trash';
  const recent = route.collection === 'recent';
  const isTemplates = route.collection === 'templates';
  const available = documents.filter(record => Boolean(record.trashedAt) === trash);
  const visible = available.filter(record =>
    (route.collection !== 'favorites' || record.favorite) && (!recent || record.openedAt !== null) &&
    (route.collection !== 'folder' || record.folderId === currentFolder?.id) &&
    (filter === 'any' || (filter === 'starred' && record.favorite) || (filter === 'unfiled' && !record.folderId)) &&
    (!phrase || [record.name, record.originalName, folderNames.get(record.folderId ?? '') ?? '', 'DOCX']
      .some(value => normalize(value).includes(phrase))),
  ).sort((a, b) => sort === 'name' ? collator.compare(a.name, b.name) : sort === 'size' ? b.size - a.size
    : recent ? (b.openedAt ?? 0) - (a.openedAt ?? 0) : (b.trashedAt ?? b.updatedAt) - (a.trashedAt ?? a.updatedAt));
  const featured = route.collection === 'all' && filter === 'any' && !phrase
    ? [...available].sort((a, b) => (b.openedAt ?? b.importedAt) - (a.openedAt ?? a.importedAt))[0]
    : undefined;
  const title = route.collection === 'all' ? t('Documents', 'اسناد')
    : trash ? t('Trash', 'زباله‌دان')
    : route.collection === 'folder' ? currentFolder?.name ?? t('Folder unavailable', 'پوشه در دسترس نیست')
    : tabs.find(tab => tab.collection === route.collection)?.label;
  const opts = (record: DocumentRecord) => <Menu label={t('Options for ', 'گزینه‌های ') + record.name}
    trigger={<MoreHorizontal size={17}/>} items={fileActions(record, actions, t)} direction={language}/>;
  const metadata = (record: DocumentRecord) => <>{'DOCX · '}{size(record.size)}{' · '}<time dateTime={new Date(record.updatedAt).toISOString()}>{date(record.updatedAt)}</time></>;

  return <div className="workspace dashboard">
    {preferences.librarySidebar && <aside className="library-nav" aria-label={t('Library navigation', 'پیمایش کتابخانه')}>
      <div className="library-heading"><div className="workspace-glyph"><FolderOpen size={17}/></div>
        <div><strong>{t('My workspace', 'فضای کاری من')}</strong><small>{t('On this device', 'روی این دستگاه')}</small></div>
      </div>
      <div className="library-primary">
        <Button className="primary" aria-label={t('Import DOCX', 'وارد کردن DOCX')} onClick={openFiles} disabled={busy}><Upload size={17}/>{t('Import DOCX', 'وارد کردن DOCX')}</Button>
        <Button className="open-local" aria-label={t('New folder', 'پوشهٔ جدید')} onClick={newFolder}><Plus size={16}/>{t('New folder', 'پوشهٔ جدید')}</Button>
      </div>
      <nav className="library-sections" aria-label={t('Collections', 'مجموعه‌ها')}>
        {tabs.map(({ collection, label, icon }) => <a className="button nav-item" aria-label={label} title={label} href={library(collection)}
          key={collection} aria-current={route.collection === collection ? 'page' : undefined}>{icon}<span>{label}</span></a>)}
        <div className="folder-nav"><div className="nav-label">{t('Folders', 'پوشه‌ها')}</div>
          {sortedFolders.map(folder => <div className="folder-item" key={folder.id}>
            <a className="button nav-item" href={library('folder', folder.id)} title={folder.name}
              aria-current={route.folderId === folder.id ? 'page' : undefined}><FolderClosed/><span><bdi>{folder.name}</bdi></span></a>
            <Menu label={t('Folder options for ', 'گزینه‌های پوشهٔ ') + folder.name} trigger={<MoreHorizontal size={15}/>} direction={language}
              items={[{ label: t('Rename folder', 'تغییر نام پوشه'), action: () => renameFolder(folder) }]}/>
          </div>)}
        </div>
        {sortedFolders.length > 0 && <div className="compact-folders">
          <Menu label={t('Folders', 'پوشه‌ها')} trigger={<FolderClosed size={17}/>} direction={language}
            items={sortedFolders.map(folder => ({ label: folder.name, selected: route.folderId === folder.id,
              action: () => { location.hash = library('folder', folder.id); } }))}/>
        </div>}
      </nav>
      <div className="library-bottom">
        <a className="button nav-item" href={library('trash')} aria-label={t('Trash', 'زباله‌دان')} aria-current={trash ? 'page' : undefined}><Trash2/><span>{t('Trash', 'زباله‌دان')}</span></a>
        <a className="button nav-item" href={settingsLink} aria-label={t('Settings', 'تنظیمات')}><Settings2/><span>{t('Settings', 'تنظیمات')}</span></a>
      </div>
    </aside>}
    <main id="main-content" tabIndex={-1} className="dashboard-main">
      <div className="dashboard-inner">
        <header className="dashboard-heading">
          <div className="page-title"><IconButton label={t('Library sidebar', 'نوار کناری کتابخانه')} aria-pressed={preferences.librarySidebar} onClick={toggleSidebar}><PanelLeft size={17}/></IconButton>
            <h1><bdi>{title}</bdi></h1>
            {currentFolder && <Menu label={t('Folder actions', 'کارهای پوشه')} direction={language} trigger={<MoreHorizontal size={17}/>}
              items={[{ label: t('Rename folder', 'تغییر نام پوشه'), action: () => renameFolder(currentFolder) }]}/>}
          </div>
          {!isTemplates && <label className="search-field"><Search size={16}/><span className="sr-only">{t('Search documents', 'جست‌وجوی اسناد')}</span><input type="search" placeholder={t('Search documents…', 'جست‌وجوی اسناد…')} value={query} onChange={event => setQuery(event.target.value)}/></label>}
        </header>
        {featured && <section className="feature-card" aria-label={t('Featured file', 'فایل برگزیده')}>
          <div className="feature-copy">
            <p className="section-label"><Clock3 size={14}/>{featured.openedAt ? t('Return to file', 'بازگشت به فایل') : t('Latest import', 'تازه‌ترین فایل واردشده')}</p>
            <h2><bdi>{featured.name}</bdi></h2>
            <p>{metadata(featured)}</p>
            <a className="button feature-action" href={documentLink(featured.id)}>{t('Open file details', 'مشاهدهٔ جزئیات فایل')}<ArrowUpRight size={16}/></a>
          </div>
          <div className="feature-art" aria-hidden="true"><div className="file-cover featured-cover"><FileText size={42}/><span>DOCX</span></div></div>
        </section>}
        {isTemplates ? <EmptyState icon={<LayoutTemplate/>} title={t('No templates available', 'قالبی در دسترس نیست')}
          copy={t('Document creation from templates will be available after the editor is qualified.', 'ساخت سند از قالب پس از تأیید موتور ویرایش در دسترس خواهد بود.')}/>
          : <>
            <div className="library-tools">
              <h2>{t('Files', 'فایل‌ها')}<small>{number(visible.length)}</small></h2>
              <div className="library-controls">
                {newDocument && !trash && <Button className="primary" disabled={busy} onClick={newDocument}><Plus size={16}/>{t('New document', 'سند جدید')}</Button>}
                {route.collection === 'all' && <label className="select-shell">
                  <span className="sr-only">{t('Filter files', 'پالایش فایل‌ها')}</span>
                  <select value={filter} onChange={event => setPreferences({ libraryFilter: event.target.value as Preferences['libraryFilter'] })}>
                    <option value="any">{t('All files', 'همهٔ فایل‌ها')}</option>
                    <option value="starred">{t('Favorites only', 'فقط نشان‌شده‌ها')}</option>
                    <option value="unfiled">{t('Without a folder', 'بدون پوشه')}</option>
                  </select>
                </label>}
                <Menu label={t('Sort documents', 'مرتب‌سازی اسناد')} direction={language} trigger={<ArrowDownUp size={16}/>} items={[
                  { label: recent ? t('Last opened', 'آخرین باز شدن') : t('Last updated', 'آخرین تغییر'), action: () => setPreferences({ librarySort: 'date' }), selected: sort === 'date' },
                  { label: t('Name', 'نام'), action: () => setPreferences({ librarySort: 'name' }), selected: sort === 'name' },
                  { label: t('File size', 'اندازهٔ فایل'), action: () => setPreferences({ librarySort: 'size' }), selected: sort === 'size' },
                ]}/>
                <Segmented label={t('Document view', 'نمای اسناد')} items={[
                  { label: t('Grid view', 'نمای شبکه‌ای'), icon: <Grid2X2 size={16}/>, action: () => setPreferences({ view: 'grid' }), active: preferences.view === 'grid' },
                  { label: t('List view', 'نمای فهرست'), icon: <List size={17}/>, action: () => setPreferences({ view: 'list' }), active: preferences.view === 'list' },
                ]}/>
              </div>
            </div>
            {!visible.length ? <EmptyState icon={trash ? <Trash2/> : <FileText/>}
              title={phrase || filter !== 'any' ? t('No matching files', 'فایل مطابق پیدا نشد') : trash ? t('Trash is empty', 'زباله‌دان خالی است') : t('No documents here yet', 'هنوز سندی اینجا نیست')}
              copy={phrase || filter !== 'any' ? t('Try another search or filter.', 'جست‌وجو یا پالایهٔ دیگری را امتحان کنید.')
                : trash ? t('Files moved to trash can be restored or deleted permanently.', 'فایل‌های زباله‌دان قابل بازیابی یا حذف دائمی‌اند.')
                : recent ? t('Files appear here after you open their details.', 'فایل‌ها پس از باز کردن جزئیات در اینجا دیده می‌شوند.')
                : route.collection === 'favorites' ? t('Use a file’s options to add it to favorites.', 'از گزینه‌های فایل برای نشان‌کردن آن استفاده کنید.')
                : t('Import a DOCX or drop it here. ZeroWord keeps the original file on this device.', 'یک DOCX وارد کنید یا اینجا رها کنید. فایل اصلی روی همین دستگاه نگه داشته می‌شود.')}>
              {!trash && !phrase && filter === 'any' && !recent && route.collection !== 'favorites' && <Button className="primary" onClick={openFiles} disabled={busy}><Upload size={16}/>{t('Choose DOCX files', 'انتخاب فایل‌های DOCX')}</Button>}
              {openSample && route.collection === 'all' && !phrase && filter === 'any' &&
                <Button className="secondary" onClick={openSample} disabled={busy}>{t('Open Alpha sample', 'باز کردن نمونهٔ آلفا')}</Button>}
            </EmptyState> : preferences.view === 'grid' ? <section className="documents-grid" aria-label={t('Files', 'فایل‌ها')}>
              {visible.map(record => <div className="document-card" key={record.id}>
                {trash ? <div className="button card-preview"><div className="file-cover"><FileText size={25}/><span>DOCX</span></div></div>
                  : <a className="button card-preview" href={documentLink(record.id)} aria-label={t('Open ', 'باز کردن ') + record.name}>
                    <div className="file-cover" aria-hidden="true"><FileText size={25}/><span>DOCX</span></div>
                  </a>}
                <div className="card-label"><div><strong><bdi>{record.name}</bdi>{record.favorite && <Star aria-label={t('Favorite', 'نشان‌شده')} className="row-star" size={12}/>}</strong><small>{metadata(record)}</small></div>{opts(record)}</div>
              </div>)}
            </section> : <section className="document-list" aria-label={t('Files', 'فایل‌ها')}>
              <div className="list-head"><span>{t('Name', 'نام')}</span><span>{t('Folder', 'پوشه')}</span><span>{t('Size', 'اندازه')}</span></div>
              {visible.map(record => <div className="document-row" key={record.id}>
                {trash ? <div className="button row-title"><FileText size={17}/><span><strong><bdi>{record.name}</bdi></strong></span></div>
                  : <a className="button row-title" href={documentLink(record.id)}><FileText size={17}/><span><strong><bdi>{record.name}</bdi></strong></span>{record.favorite && <Star aria-label={t('Favorite', 'نشان‌شده')} className="row-star" size={13}/>}</a>}
                <span className="row-type"><bdi>{folderNames.get(record.folderId ?? '') ?? t('Unfiled', 'بدون پوشه')}</bdi></span>
                <span className="row-date">{size(record.size)}</span>{opts(record)}
              </div>)}
            </section>}
          </>}
      </div>
    </main>
  </div>;
}
