import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Check, CircleHelp, Command, Globe2, LibraryBig, Moon, Settings2, Sun, Upload, WifiOff, XCircle } from 'lucide-react';
import { Dashboard, type DocumentActions } from '../dashboard/Dashboard';
import { useOfflineStatus } from '../platform/offline';
import { checkedName, defaults, WorkspaceError, type Preferences, type PreparedDocument, type Workspace } from '../storage/model';
import { alphaEnabled, workspace } from '../storage/workspace';
import { Button, EmptyState, IconButton, Mark, Menu } from '../ui/components';
import { Dialogs, type DialogState, type EditorPaletteAction } from './Dialogs';
import { errorMessage, LocaleContext, useLocale } from './i18n';
import { documentLink, library, settingsLink, useRoute } from './route';

const Editor = lazy(() => import('../editor/Editor'));
const AlphaEditor = import.meta.env.MODE === 'alpha' ? lazy(() => import('../editor/AlphaEditor')) : null;
const Settings = lazy(() => import('../settings/Settings'));
const emptyWorkspace: Workspace = { documents: [], folders: [], templates: [], preferences: defaults };

export function App() {
  const [data, setData] = useState<Workspace>(emptyWorkspace);
  const [loaded, setLoaded] = useState(false);
  const [storageFailed, setStorageFailed] = useState(false);
  const [pendingPreferences, setPendingPreferences] = useState<Partial<Preferences>>({});
  const clearPreferences = (saved: Partial<Preferences>) => {
    setPendingPreferences(pending => {
      const remaining = Object.entries(pending).filter(([name, value]) => saved[name as keyof Preferences] !== value);
      return remaining.length === Object.keys(pending).length ? pending : Object.fromEntries(remaining);
    });
  };
  useEffect(() => {
    const subscription = workspace.observe().subscribe({
      next: value => { setData(value); clearPreferences(value.preferences); setLoaded(true); },
      error: () => setStorageFailed(true),
    });
    return () => subscription.unsubscribe();
  }, []);
  const updatePreferences = async (patch: Partial<Preferences>) => {
    setPendingPreferences(pending => ({ ...pending, ...patch }));
    try { await workspace.setPreferences(patch); }
    catch (error) { clearPreferences(patch); throw error; }
  };
  const effective = { ...data, preferences: { ...data.preferences, ...pendingPreferences } };
  return <LocaleContext.Provider value={effective.preferences.language}>
    <Shell data={effective} loaded={loaded} storageFailed={storageFailed} save={updatePreferences}/>
  </LocaleContext.Provider>;
}

function Shell({ data, loaded, storageFailed, save }: { data: Workspace; loaded: boolean; storageFailed: boolean; save: (prefs: Partial<Preferences>) => Promise<void> }) {
  const { t, language, rtl, number } = useLocale();
  const allowLeave = useRef<(() => boolean) | null>(null);
  const editorCommands = useRef<(() => readonly EditorPaletteAction[]) | null>(null);
  const route = useRoute(allowLeave);
  const { preferences: prefs } = data;
  const { online, status } = useOfflineStatus();
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [notice, setNotice] = useState<{ message: string; error: boolean } | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const backupInput = useRef<HTMLInputElement>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const operation = useRef(false);
  const dragDepth = useRef(0);
  const record = route.view === 'document' ? data.documents.find(item => item.id === route.id) : undefined;
  const openId = record && !record.trashedAt ? record.id : undefined;
  const show = (state: DialogState) => { setProblem(''); setDialog(state); };
  const close = () => { setDialog(null); setProblem(''); };
  const notify = (message: string, error = false) => {
    setNotice({ message, error });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setNotice(null), error ? 8000 : 4000);
  };
  const change = (patch: Partial<Preferences>) => {
    void save(patch).catch(error => notify(errorMessage(error, t), true));
  };
  const openFiles = () => {
    if (loaded && !operation.current) fileInput.current?.click();
  };

  useEffect(() => {
    const root = document.documentElement;
    root.lang = language;
    root.dir = rtl ? 'rtl' : 'ltr';
    root.dataset.theme = prefs.theme;
    root.dataset.motion = prefs.motion;
  }, [language, rtl, prefs.theme, prefs.motion]);
  useEffect(() => {
    if (openId) void workspace.markOpened(openId).catch(() => undefined);
  }, [openId]);
  useEffect(() => {
    const focusMain = () => window.requestAnimationFrame(() => document.getElementById('main-content')?.focus({ preventScroll: true }));
    window.addEventListener('hashchange', focusMain);
    return () => window.removeEventListener('hashchange', focusMain);
  }, []);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (!loaded || event.repeat || !(event.metaKey || event.ctrlKey)) return;
      if (event.key.toLowerCase() === 'k' && !operation.current) {
        event.preventDefault();
        setProblem('');
        setDialog(current => current?.kind === 'command' ? null : { kind: 'command' });
      } else if (event.key.toLowerCase() === 'o' && !operation.current && !dialog) {
        event.preventDefault();
        fileInput.current?.click();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [loaded, dialog]);

  async function run(action: () => Promise<void>, inDialog = false) {
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    setProblem('');
    try { await action(); }
    catch (error) {
      const message = errorMessage(error, t);
      if (inDialog) setProblem(message);
      else notify(message, true);
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }

  const importFiles = (files: File[], folderId: string | null) => {
    if (!files.length) return;
    void run(async () => {
      if (files.length > 12 || files.reduce((total, file) => total + file.size, 0) > 50 * 1024 * 1024) throw new WorkspaceError('limit');
      const { prepareDocx } = await import('../platform/files');
      const input: PreparedDocument[] = [];
      for (const file of files) input.push(await prepareDocx(file));
      const imported = await workspace.importFiles(input, folderId);
      notify(number(input.length) + ' ' + t('files imported.', 'فایل وارد شد.'));
      if (alphaEnabled && imported.length === 1) location.hash = documentLink(imported[0]);
      else if (route.view !== 'dashboard' || !['all', 'folder'].includes(route.collection)) location.hash = library();
    });
  };
  const activeFolder = route.view === 'dashboard' && route.collection === 'folder' ? route.folderId ?? null : null;
  const createDocument = import.meta.env.MODE === 'alpha' ? (value: string) => { void run(async () => {
    const name = checkedName(value);
    if (name.length > 250 || /[/\\]/.test(name)) throw new WorkspaceError('name');
    const { newAlphaDocument } = await import('../editor/alpha-blank');
    const [id] = await workspace.importFiles([{ filename: name + '.docx', bytes: newAlphaDocument(prefs) }], activeFolder);
    close();
    location.hash = documentLink(id);
  }, true); } : undefined;
  const openSample = import.meta.env.MODE === 'alpha' ? () => { void run(async () => {
    const response = await fetch(new URL('../../prototypes/docx-lab/public/fixtures/handover-fa-en.docx', import.meta.url));
    if (!response.ok) throw new Error('Sample unavailable.');
    const { prepareDocx } = await import('../platform/files');
    const sample = await prepareDocx(new File([await response.blob()], 'Operations handover sample.docx'));
    const [id] = await workspace.importFiles([sample], activeFolder);
    location.hash = documentLink(id);
  }); } : undefined;
  const backup = () => { void run(async () => {
    const [{ makeBackup }, { download }] = await Promise.all([import('../storage/backup'), import('../platform/files')]);
    const bytes = await makeBackup(workspace);
    download((alphaEnabled ? 'ZeroWord-Alpha-' : 'ZeroWord-') + new Date().toISOString().slice(0, 10) + '.zip', bytes, 'application/zip');
    notify(t('Workspace backup prepared.', 'پشتیبان فضای کاری آماده شد.'));
  }); };
  const loadBackup = (file: File) => { void run(async () => {
    const { readBackup } = await import('../storage/backup');
    show({ kind: 'restore', snapshot: await readBackup(file, workspace.scope) });
  }); };
  const actions: DocumentActions = {
    rename: item => show({ kind: 'rename', record: item }),
    move: item => show({ kind: 'move', record: item }),
    remove: item => show({ kind: 'delete', record: item }),
    favorite: item => { void run(async () => {
      await workspace.toggleFavorite(item.id);
      notify(t('Favorites updated.', 'نشان‌شده‌ها به‌روز شد.'));
    }); },
    trash: item => { void run(async () => {
      await workspace.setTrashed(item.id, true);
      notify(t('File moved to trash.', 'فایل به زباله‌دان منتقل شد.'));
    }); },
    restore: item => { void run(async () => {
      await workspace.setTrashed(item.id, false);
      notify(t('File restored.', 'فایل بازیابی شد.'));
    }); },
    download: item => { void run(async () => {
      const { download, DOCX_TYPE } = await import('../platform/files');
      const source = await workspace.original(item.id);
      download(source.filename, source.bytes, DOCX_TYPE);
    }); },
  };
  const loading = <main id="main-content" className="app-failure" role="status">{t('Opening workspace…', 'در حال باز کردن فضای کاری…')}</main>;
  return <div className="lab" aria-busy={loaded && busy}
    onDragEnter={event => {
      if (!loaded || !event.dataTransfer.types.includes('Files')) return;
      event.preventDefault(); dragDepth.current++; setDragging(true);
    }}
    onDragOver={event => { if (loaded && event.dataTransfer.types.includes('Files')) event.preventDefault(); }}
    onDragLeave={event => {
      if (!event.dataTransfer.types.includes('Files')) return;
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (!dragDepth.current) setDragging(false);
    }}
    onDrop={event => {
      if (!loaded || !event.dataTransfer.types.includes('Files')) return;
      event.preventDefault(); dragDepth.current = 0; setDragging(false);
      importFiles(Array.from(event.dataTransfer.files), activeFolder);
    }}>
    <a className="skip-link" href="#main-content" onClick={event => { event.preventDefault(); document.getElementById('main-content')?.focus(); }}>{t('Skip to content', 'رفتن به محتوا')}</a>
    <header className="lab-header">
      <a className="button brand" href={library()} aria-label={t('ZeroWord library', 'کتابخانهٔ ZeroWord')}><Mark/><span>ZeroWord</span></a>
      <span className="lab-label">{alphaEnabled ? t('Developer Alpha', 'آلفای توسعه‌دهندگان') : t('Local workspace', 'فضای کاری محلی')}</span>
      <nav className="lab-switches" aria-label={t('Application navigation', 'پیمایش برنامه')}>
        <a className="button shell-link" aria-current={route.view === 'dashboard' ? 'page' : undefined} href={library()}><LibraryBig size={16}/><span>{t('Library', 'کتابخانه')}</span></a>
        <a className="button shell-link" aria-current={route.view === 'settings' ? 'page' : undefined} href={settingsLink}><Settings2 size={16}/><span>{t('Preferences', 'ترجیحات')}</span></a>
      </nav>
      <div className="lab-actions">
        <span className="offline-indicator" role="status">{!online && <><WifiOff size={15}/><span>{t('Offline', 'آفلاین')}</span></>}</span>
        <IconButton label={t('Command palette', 'فرمان‌ها')} onClick={() => show({ kind: 'command' })} disabled={!loaded}><Command size={17}/></IconButton>
        <Menu label={t('Interface language', 'زبان رابط')} trigger={<Globe2 size={17}/>} direction={language} items={[
          { label: 'English', selected: language === 'en', action: () => change({ language: 'en' }) },
          { label: 'فارسی', selected: language === 'fa', action: () => change({ language: 'fa' }) },
        ]}/>
        <Menu label={t('Appearance', 'پوسته')} trigger={prefs.theme === 'dark' ? <Moon size={17}/> : <Sun size={17}/>} direction={language} items={[
          { label: t('Light', 'روشن'), selected: prefs.theme === 'light', action: () => change({ theme: 'light' }) },
          { label: t('Dark', 'تاریک'), selected: prefs.theme === 'dark', action: () => change({ theme: 'dark' }) },
          { label: t('System', 'سیستم'), selected: prefs.theme === 'system', action: () => change({ theme: 'system' }) },
        ]}/>
        <IconButton label={t('Keyboard shortcuts', 'میان‌برهای صفحه‌کلید')} onClick={() => show({ kind: 'shortcuts' })} disabled={!loaded}><CircleHelp size={17}/></IconButton>
      </div>
    </header>
    <input ref={fileInput} type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" multiple hidden
      aria-label={t('Local DOCX input', 'ورودی DOCX محلی')} onChange={event => {
        importFiles(Array.from(event.currentTarget.files ?? []), activeFolder);
        event.currentTarget.value = '';
      }}/>
    <input ref={backupInput} type="file" accept=".zip,application/zip" hidden aria-label={t('Workspace backup input', 'ورودی پشتیبان فضای کاری')}
      onChange={event => {
        const selected = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (selected) loadBackup(selected);
      }}/>
    <div className="workspace-holder">
      {storageFailed ? <main id="main-content" className="app-failure" role="alert" tabIndex={-1}>
        <h1>{t('Local storage is unavailable', 'ذخیره‌سازی محلی در دسترس نیست')}</h1>
        <p>{t('Check browser storage permissions and reload to try again.', 'مجوزهای ذخیره‌سازی مرورگر را بررسی و صفحه را دوباره بارگذاری کنید.')}</p>
        <Button className="primary" onClick={() => location.reload()}>{t('Reload ZeroWord', 'بارگذاری دوباره')}</Button>
      </main> : !loaded ? loading : <Suspense fallback={loading}>
        {route.view === 'dashboard' ? <Dashboard key={route.collection + (route.folderId ?? '')} workspace={data} route={route} actions={actions}
          busy={busy} newFolder={() => show({ kind: 'folder' })} renameFolder={folder => show({ kind: 'folder', folder })}
          newDocument={createDocument ? () => show({ kind: 'new-document' }) : undefined} openSample={openSample}
          openFiles={openFiles} toggleSidebar={() => change({ librarySidebar: !prefs.librarySidebar })} setPreferences={change}/>
          : route.view === 'settings' ? <Settings preferences={prefs} save={change} busy={busy} status={status}
            download={backup} restore={() => backupInput.current?.click()}/>
            : record && AlphaEditor
              ? <AlphaEditor key={record.id} record={record} folder={data.folders.find(folder => folder.id === record.folderId)?.name}
                preferences={prefs} change={change} actions={actions} allowLeave={allowLeave} editorCommands={editorCommands}/>
            : record ? <Editor key={record.id} record={record} folder={data.folders.find(folder => folder.id === record.folderId)?.name}
                preferences={prefs} change={change} actions={actions}/>
              : <main id="main-content" className="app-failure" tabIndex={-1}><EmptyState icon={<XCircle/>}
                title={t('File unavailable', 'فایل در دسترس نیست')} copy={t('This file is no longer in this workspace.', 'این فایل دیگر در این فضای کاری نیست.')}>
                <a className="button secondary" href={library()}>{t('Back to library', 'بازگشت به کتابخانه')}</a>
              </EmptyState></main>}
      </Suspense>}
    </div>
    {dragging && <div className="drop-target" aria-hidden="true"><div><Upload/><strong>{t('Drop DOCX files to import', 'فایل‌های DOCX را برای وارد کردن رها کنید')}</strong></div></div>}
    <div className={notice ? 'toast' + (notice.error ? ' toast-error' : '') : 'sr-only'} role={notice?.error ? 'alert' : 'status'}>
      {notice && <>{notice.error ? <XCircle size={16}/> : <Check size={16}/>}<span>{notice.message}</span></>}
    </div>
    {dialog && loaded && <Dialogs key={dialog.kind} state={dialog} data={data} busy={busy} problem={problem} close={close}
      editorCommands={route.view === 'document' ? editorCommands.current?.() : undefined}
      saveFolder={(name, id) => { void run(async () => {
        const folderId = await workspace.saveFolder(name, id);
        close(); location.hash = library('folder', folderId);
        notify(id ? t('Folder renamed.', 'نام پوشه تغییر کرد.') : t('Folder created.', 'پوشه ساخته شد.'));
      }, true); }}
      rename={(item, name) => { void run(async () => {
        await workspace.renameDocument(item.id, name);
        close(); notify(t('File renamed.', 'نام فایل تغییر کرد.'));
      }, true); }}
      move={(item, folder) => { void run(async () => {
        await workspace.moveDocument(item.id, folder);
        close(); notify(t('File moved.', 'فایل منتقل شد.'));
      }, true); }}
      remove={item => { void run(async () => {
        await workspace.deleteForever(item.id);
        close(); notify(t('File permanently deleted.', 'فایل برای همیشه حذف شد.'));
      }, true); }}
      restore={(snapshot, restorePreferences) => { void run(async () => {
        await workspace.restore(snapshot, restorePreferences);
        close(); notify(t('Backup restored.', 'پشتیبان بازیابی شد.'));
      }, true); }}
      openFiles={openFiles} startFolder={() => show({ kind: 'folder' })} backup={backup}
      startDocument={createDocument ? () => show({ kind: 'new-document' }) : undefined}
      createDocument={createDocument} openSample={openSample}/>}
  </div>;
}
