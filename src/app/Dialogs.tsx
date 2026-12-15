import { useState, type FormEvent } from 'react';
import { ArrowDownToLine, FileText, FolderClosed, Search, Settings2, Type, Upload } from 'lucide-react';
import type { DocumentRecord, Folder, Snapshot, Workspace } from '../storage/model';
import { documentLink, library, settingsLink } from './route';
import { useLocale } from './i18n';
import { Button, Modal } from '../ui/components';

export type DialogState =
  | { kind: 'folder'; folder?: Folder }
  | { kind: 'rename' | 'move' | 'delete'; record: DocumentRecord }
  | { kind: 'restore'; snapshot: Snapshot }
  | { kind: 'new-document' }
  | { kind: 'command' | 'shortcuts' };

export type EditorPaletteAction = { label: string; invoke: () => void };

type Props = {
  state: DialogState;
  data: Workspace;
  close: () => void;
  busy: boolean;
  problem: string;
  saveFolder: (name: string, id?: string) => void;
  rename: (record: DocumentRecord, name: string) => void;
  move: (record: DocumentRecord, folderId: string | null) => void;
  remove: (record: DocumentRecord) => void;
  restore: (snapshot: Snapshot, restorePreferences: boolean) => void;
  openFiles: () => void;
  startFolder: () => void;
  startDocument?: () => void;
  createDocument?: (name: string) => void;
  openSample?: () => void;
  editorCommands?: readonly EditorPaletteAction[];
  backup: () => void;
};

export function Dialogs({ state, data, close, busy, problem, saveFolder, rename, move, remove, restore, openFiles, startFolder, startDocument, createDocument, openSample, editorCommands, backup }: Props) {
  const { t, number } = useLocale();
  const editing = state.kind === 'folder' ? state.folder?.name ?? '' : state.kind === 'rename' ? state.record.name : '';
  const [name, setName] = useState(editing);
  const [target, setTarget] = useState(state.kind === 'move' ? state.record.folderId ?? '' : '');
  const [includePreferences, setIncludePreferences] = useState(false);
  const [phrase, setPhrase] = useState('');
  const [current, setCurrent] = useState(0);
  const shared = { close: () => { if (!busy) close(); }, closeLabel: t('Close', 'بستن') };
  const error = problem && <p className="dialog-problem" role="alert">{problem}</p>;
  const cancel = <Button className="secondary" onClick={close} disabled={busy}>{t('Cancel', 'انصراف')}</Button>;
  const submit = (action: () => void) => (event: FormEvent) => { event.preventDefault(); if (!busy) action(); };
  const jump = (path: string) => { close(); location.hash = path; };

  switch (state.kind) {
    case 'new-document':
      return <Modal {...shared} title={t('New document', 'سند جدید')}
        description={t('Create a blank DOCX in the Alpha workspace.', 'یک DOCX خالی در فضای کاری آلفا بسازید.')}>
        <form onSubmit={submit(() => createDocument?.(name))}>
          <div className="modal-fields"><label>{t('Document title', 'عنوان سند')}<input autoFocus required maxLength={250} value={name}
            onChange={event => setName(event.target.value)} dir="auto"/></label></div>
          {error}
          <div className="modal-actions">{cancel}<Button type="submit" className="primary" disabled={!name.trim() || busy}>{t('Create DOCX', 'ساخت DOCX')}</Button></div>
        </form>
      </Modal>;
    case 'folder':
    case 'rename': {
      const title = state.kind === 'rename' ? t('Rename document', 'تغییر نام سند')
        : state.kind === 'folder' && state.folder ? t('Rename folder', 'تغییر نام پوشه') : t('New folder', 'پوشهٔ جدید');
      return <Modal {...shared} title={title} description={t('Names are used inside this workspace.', 'نام‌ها در همین فضای کاری استفاده می‌شوند.')}>
        <form onSubmit={submit(() => state.kind === 'folder' ? saveFolder(name, state.folder?.id) : rename(state.record, name))}>
          <div className="modal-fields"><label>{t('Name', 'نام')}<input autoFocus required maxLength={255} value={name} onChange={event => setName(event.target.value)} dir="auto"/></label></div>
          {error}
          <div className="modal-actions">{cancel}<Button type="submit" className="primary" disabled={!name.trim() || busy}>{t('Save', 'ذخیره')}</Button></div>
        </form>
      </Modal>;
    }
    case 'move':
      return <Modal {...shared} title={t('Move to folder', 'انتقال به پوشه')} description={t('Choose a destination for this file.', 'مقصد فایل را انتخاب کنید.')}>
        <form onSubmit={submit(() => move(state.record, target || null))}>
          <label className="setting-row"><span>{t('Destination', 'مقصد')}</span><span className="select-shell">
            <select autoFocus value={target} onChange={event => setTarget(event.target.value)}>
              <option value="">{t('Without a folder', 'بدون پوشه')}</option>
              {data.folders.map(folder => <option key={folder.id} value={folder.id} dir="auto">{folder.name}</option>)}
            </select>
          </span></label>
          {error}
          <div className="modal-actions">{cancel}<Button type="submit" className="primary" disabled={busy}>{t('Move file', 'انتقال فایل')}</Button></div>
        </form>
      </Modal>;
    case 'delete':
      return <Modal {...shared} title={t('Delete permanently?', 'حذف دائمی انجام شود؟')}
        description={t('This removes the original and its revisions from this workspace.', 'نسخهٔ اصلی و تاریخچهٔ آن از فضای کاری حذف می‌شوند.')}>
        <p className="dialog-filename"><bdi>{state.record.name}</bdi></p>
        {error}
        <div className="modal-actions">{cancel}<Button className="destructive" onClick={() => remove(state.record)} disabled={busy}>{t('Delete permanently', 'حذف دائمی')}</Button></div>
      </Modal>;
    case 'restore':
      return <Modal {...shared} title={t('Restore workspace backup', 'بازیابی پشتیبان فضای کاری')}
        description={t('Files and folders will be restored as copies alongside your current workspace.', 'فایل‌ها و پوشه‌ها به صورت کپی در کنار فضای کاری فعلی بازیابی می‌شوند.')}>
        <p className="backup-summary">{number(state.snapshot.documents.length)} {t('files', 'فایل')} · {number(state.snapshot.folders.length)} {t('folders', 'پوشه')}</p>
        <label className="check"><input type="checkbox" checked={includePreferences} onChange={event => setIncludePreferences(event.target.checked)}/>{t('Also restore application preferences', 'تنظیمات برنامه هم بازیابی شوند')}</label>
        {error}
        <div className="modal-actions">{cancel}<Button className="primary" onClick={() => restore(state.snapshot, includePreferences)} disabled={busy}>{t('Restore backup', 'بازیابی پشتیبان')}</Button></div>
      </Modal>;
    case 'shortcuts':
      return <Modal {...shared} title={t('Keyboard shortcuts', 'میان‌برهای صفحه‌کلید')}
        description={t('Use Command on Mac or Control on other platforms.', 'در مک از Command و در سیستم‌های دیگر از Control استفاده کنید.')}>
        <dl className="shortcut-list">
          <div><dt>{t('Command palette', 'فرمان‌ها')}</dt><dd><kbd>⌘ / Ctrl + K</kbd></dd></div>
          <div><dt>{t('Import DOCX', 'وارد کردن DOCX')}</dt><dd><kbd>⌘ / Ctrl + O</kbd></dd></div>
          {!!editorCommands?.length && <>
            <div><dt>{t('Find in document', 'یافتن در سند')}</dt><dd><kbd>⌘ / Ctrl + F</kbd></dd></div>
            <div><dt>{t('Save Alpha revision', 'ذخیرهٔ نسخهٔ آلفا')}</dt><dd><kbd>⌘ / Ctrl + S</kbd></dd></div>
            <div><dt>{t('Bold / italic / underline', 'ضخیم / مورب / زیرخط')}</dt><dd><kbd>⌘ / Ctrl + B / I / U</kbd></dd></div>
          </>}
          <div><dt>{t('Close menu or dialog', 'بستن منو یا پنجره')}</dt><dd><kbd>Esc</kbd></dd></div>
        </dl>
      </Modal>;
    case 'command': {
      const commands = [
        ...(editorCommands ?? []).map(action => ({
          label: action.label, icon: <Type size={17}/>, invoke: () => { close(); action.invoke(); },
        })),
        ...(startDocument ? [{ label: t('New document', 'سند جدید'), icon: <FileText size={17}/>, invoke: startDocument }] : []),
        ...(openSample ? [{ label: t('Open Alpha sample', 'باز کردن نمونهٔ آلفا'), icon: <FileText size={17}/>, invoke: () => { close(); openSample(); } }] : []),
        { label: t('Import DOCX', 'وارد کردن DOCX'), icon: <Upload size={17}/>, invoke: () => { close(); openFiles(); } },
        { label: t('New folder', 'پوشهٔ جدید'), icon: <FolderClosed size={17}/>, invoke: startFolder },
        { label: t('Go to library', 'رفتن به کتابخانه'), icon: <FileText size={17}/>, invoke: () => jump(library()) },
        { label: t('Settings', 'تنظیمات'), icon: <Settings2 size={17}/>, invoke: () => jump(settingsLink) },
        { label: t('Download workspace backup', 'دانلود پشتیبان فضای کاری'), icon: <ArrowDownToLine size={17}/>, invoke: () => { close(); backup(); } },
        ...data.documents.filter(record => !record.trashedAt).map(record => ({
          label: record.name, icon: <FileText size={17}/>, invoke: () => jump(documentLink(record.id)),
        })),
      ].filter(item => item.label.toLowerCase().includes(phrase.trim().toLowerCase())).slice(0, 10);
      return <Modal {...shared} title={t('Command palette', 'فرمان‌ها')} description={t('Open a file or run a command.', 'فایلی باز کنید یا فرمانی اجرا کنید.')} tone="command-modal">
        <div onKeyDown={event => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setCurrent(index => Math.max(0, Math.min(commands.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1))));
          } else if (event.key === 'Enter' && event.target instanceof HTMLInputElement && commands[current]) {
            event.preventDefault();
            commands[current].invoke();
          }
        }}>
          <label className="search-field command-search"><Search size={17}/><span className="sr-only">{t('Search commands', 'جست‌وجوی فرمان‌ها')}</span>
            <input autoFocus type="search" value={phrase} aria-describedby="active-command"
              onChange={event => { setPhrase(event.target.value); setCurrent(0); }}
              placeholder={t('Type a command or filename…', 'فرمان یا نام فایل را بنویسید…')}/>
          </label>
          <span id="active-command" className="sr-only" aria-live="polite">{commands[current]?.label}</span>
          <div className="command-results">
            {commands.map((command, index) => <Button className={index === current ? 'current-command' : ''} key={index} onClick={command.invoke}>
              {command.icon}<span><bdi>{command.label}</bdi></span>
            </Button>)}
            {!commands.length && <p>{t('No matching commands.', 'فرمان مطابق پیدا نشد.')}</p>}
          </div>
        </div>
      </Modal>;
    }
  }
}
