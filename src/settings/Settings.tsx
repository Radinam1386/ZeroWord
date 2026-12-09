import { useEffect, useState, type ChangeEvent } from 'react';
import { ArrowDownToLine, ArrowLeft, ArrowRight, ArrowUpRight, Globe2, HardDrive, Info, SlidersHorizontal, Trash2, Upload } from 'lucide-react';
import { version } from '../../package.json';
import { useLocale } from '../app/i18n';
import { library } from '../app/route';
import type { Preferences } from '../storage/model';
import { Button, Segmented } from '../ui/components';

type Props = {
  preferences: Preferences;
  save: (prefs: Partial<Preferences>) => void;
  download: () => void;
  restore: () => void;
  busy: boolean;
  status: 'pending' | 'ready' | 'unavailable' | 'update';
};
type StorageInfo = { usage?: number; quota?: number; persistent?: boolean };

export default function Settings({ preferences: prefs, save, download, restore, busy, status }: Props) {
  const { t, rtl, size, number } = useLocale();
  const [storage, setStorage] = useState<StorageInfo>({});
  useEffect(() => {
    let live = true;
    if (navigator.storage) {
      void Promise.allSettled([navigator.storage.estimate(), navigator.storage.persisted()]).then(([estimate, persisted]) => {
        if (live) setStorage({ ...(estimate.status === 'fulfilled' ? estimate.value : {}), persistent: persisted.status === 'fulfilled' ? persisted.value : undefined });
      });
    }
    return () => { live = false; };
  }, []);
  const select = <Key extends 'pageSize' | 'documentLanguage' | 'documentDirection'>(key: Key, label: string, values: { value: Preferences[Key]; label: string }[]) =>
    <label className="setting-row"><span>{label}</span><span className="select-shell">
      <select value={prefs[key]} onChange={(event: ChangeEvent<HTMLSelectElement>) => save({ [key]: event.target.value })}>
        {values.map(option => <option value={option.value} key={option.value}>{option.label}</option>)}
      </select>
    </span></label>;
  const language = [{ value: 'en', label: t('English', 'انگلیسی') }, { value: 'fa', label: t('Persian', 'فارسی') }] as const;
  const checkbox = (key: 'librarySidebar' | 'editorOutline' | 'editorInspector', label: string) =>
    <label className="setting-row check"><span>{label}</span><input type="checkbox" checked={prefs[key]} onChange={event => save({ [key]: event.target.checked })}/></label>;

  return <main className="dashboard-main settings-main" id="main-content" tabIndex={-1}>
    <div className="dashboard-inner settings-inner">
      <a className="button settings-back" href={library()}>{rtl ? <ArrowRight size={16}/> : <ArrowLeft size={16}/>} {t('Back to library', 'بازگشت به کتابخانه')}</a>
      <header className="dashboard-heading"><h1>{t('Settings', 'تنظیمات')}</h1></header>
      <section className="settings-section" aria-labelledby="appearance-heading">
        <h2 id="appearance-heading"><Globe2 size={19}/>{t('Appearance and language', 'پوسته و زبان')}</h2>
        <div className="setting-row"><span>{t('Theme', 'پوسته')}</span><Segmented label={t('Theme', 'پوسته')} items={[
          { label: t('System', 'سیستم'), active: prefs.theme === 'system', action: () => save({ theme: 'system' }) },
          { label: t('Light', 'روشن'), active: prefs.theme === 'light', action: () => save({ theme: 'light' }) },
          { label: t('Dark', 'تاریک'), active: prefs.theme === 'dark', action: () => save({ theme: 'dark' }) },
        ]}/></div>
        <div className="setting-row"><span>{t('Interface language', 'زبان رابط')}</span><Segmented label={t('Interface language', 'زبان رابط')}
          items={language.map(option => ({ label: option.label, active: prefs.language === option.value, action: () => save({ language: option.value }) }))}/></div>
        <label className="setting-row check"><span>{t('Always reduce motion', 'همیشه کاهش حرکت')}</span>
          <input type="checkbox" checked={prefs.motion === 'reduced'} onChange={event => save({ motion: event.target.checked ? 'reduced' : 'system' })}/></label>
      </section>
      <section className="settings-section" aria-labelledby="editor-heading">
        <h2 id="editor-heading"><SlidersHorizontal size={19}/>{t('Editor preferences', 'ترجیحات ویرایشگر')}</h2>
        <p>{t('Document defaults are saved for a future qualified editor.', 'پیش‌فرض‌های سند برای موتور ویرایش تأییدشده در آینده ذخیره می‌شوند.')}</p>
        {select('pageSize', t('Default page size', 'اندازهٔ پیش‌فرض کاغذ'), [{ value: 'A4', label: 'A4' }, { value: 'Letter', label: 'Letter' }])}
        {select('documentLanguage', t('Default document language', 'زبان پیش‌فرض سند'), [...language])}
        {select('documentDirection', t('Default text direction', 'جهت پیش‌فرض متن'), [
          { value: 'auto', label: t('Automatic', 'خودکار') }, { value: 'ltr', label: t('Left to right', 'چپ به راست') }, { value: 'rtl', label: t('Right to left', 'راست به چپ') },
        ])}
        <label className="setting-row"><span>{t('Default zoom', 'بزرگ‌نمایی پیش‌فرض')}</span><span className="setting-range">
          <input type="range" min={60} max={160} step={5} value={prefs.zoom} onChange={event => save({ zoom: Number(event.target.value) })}/>
          <bdi>{number(prefs.zoom)}%</bdi></span></label>
        {checkbox('librarySidebar', t('Show library sidebar', 'نمایش نوار کناری کتابخانه'))}
        {checkbox('editorOutline', t('Show document navigation', 'نمایش پیمایش سند'))}
        {checkbox('editorInspector', t('Show file inspector', 'نمایش پنل جزئیات فایل'))}
      </section>
      <section className="settings-section" aria-labelledby="storage-heading">
        <h2 id="storage-heading"><HardDrive size={19}/>{t('Storage and privacy', 'ذخیره‌سازی و حریم خصوصی')}</h2>
        <p>{t('Files and preferences stay in this browser profile. Clearing site data or browser storage eviction can remove the workspace. Save a backup somewhere outside this browser.', 'فایل‌ها و تنظیمات در همین نمایهٔ مرورگر می‌مانند. پاک کردن داده‌های سایت یا حذف خودکار مرورگر می‌تواند فضای کاری را از بین ببرد. نسخهٔ پشتیبان را خارج از مرورگر نگه دارید.')}</p>
        {storage.usage !== undefined && <div className="setting-row"><span>{t('Estimated site storage', 'برآورد فضای مصرفی سایت')}</span><span>{size(storage.usage)}{storage.quota !== undefined && ' / ' + size(storage.quota)}</span></div>}
        {storage.persistent !== undefined && <div className="setting-row"><span>{t('Persistent browser storage granted', 'مجوز ماندگاری ذخیره‌سازی مرورگر')}</span><span>{storage.persistent ? t('Yes', 'بله') : t('No', 'خیر')}</span></div>}
        <div className="setting-row"><span>{t('Offline installation', 'نصب آفلاین')}</span><span>{
          status === 'ready' ? t('Ready', 'آماده')
            : status === 'update' ? t('Update ready after all ZeroWord tabs close', 'به‌روزرسانی پس از بستن همهٔ زبانه‌های ZeroWord')
              : status === 'pending' ? t('Preparing', 'در حال آماده‌سازی') : t('Available in the production preview', 'در پیش‌نمایش نسخهٔ ساخت در دسترس است')
        }</span></div>
        <div className="settings-actions">
          <Button className="primary" onClick={download} disabled={busy}><ArrowDownToLine size={16}/>{t('Download workspace backup', 'دانلود پشتیبان فضای کاری')}</Button>
          <Button className="secondary" onClick={restore} disabled={busy}><Upload size={16}/>{t('Restore from backup', 'بازیابی از پشتیبان')}</Button>
          <a className="button" href={library('trash')}><Trash2 size={16}/>{t('Manage trash', 'مدیریت زباله‌دان')}</a>
        </div>
      </section>
      <section className="settings-section" aria-labelledby="about-heading">
        <h2 id="about-heading"><Info size={19}/>{t('About ZeroWord', 'دربارهٔ ZeroWord')}</h2>
        <p>{t('ZeroWord is an open-source, local-first document workspace.', 'ZeroWord یک فضای کاری متن‌باز و محلی برای اسناد است.')}</p>
        <div className="setting-row"><span>{t('Version', 'نسخه')}</span><bdi>{version}</bdi></div>
        <div className="setting-row"><span>{t('Application license', 'مجوز برنامه')}</span><bdi>MIT</bdi></div>
        <div className="settings-actions">
          <a className="button secondary" href="./notices.txt" target="_blank" rel="noreferrer">{t('Third-party notices', 'اطلاعیه‌های وابستگی‌ها')}<ArrowUpRight size={15}/></a>
          <a className="button secondary" href="https://github.com/Radinam1386/ZeroWord" target="_blank" rel="noreferrer">GitHub<ArrowUpRight size={15}/></a>
        </div>
      </section>
    </div>
  </main>;
}
