import { createContext, useContext } from 'react';
import { WorkspaceError, type Language } from '../storage/model';

export const translator = (language: Language) => (english: string, persian: string) => language === 'fa' ? persian : english;
export type Translate = ReturnType<typeof translator>;

export const LocaleContext = createContext<Language>('en');

export function useLocale() {
  const language = useContext(LocaleContext);
  const t = translator(language);
  const locale = language === 'fa' ? 'fa-IR' : 'en';
  const formatSize = (bytes: number) => {
    const divisor = bytes >= 1024 ** 3 ? 1024 ** 3 : bytes >= 1024 ** 2 ? 1024 ** 2 : 1024;
    const unit = divisor === 1024 ** 3 ? t('GiB', 'گیبی‌بایت') : divisor === 1024 ** 2 ? t('MiB', 'مبی‌بایت') : t('KiB', 'کیبی‌بایت');
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(bytes / divisor) + ' ' + unit;
  };
  return {
    t, language, rtl: language === 'fa',
    number: (amount: number) => new Intl.NumberFormat(locale).format(amount),
    date: (value: number) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(value),
    size: formatSize,
  };
}

export function errorMessage(error: unknown, t: Translate) {
  if (error instanceof WorkspaceError) {
    switch (error.code) {
      case 'name': return t('Enter a name between 1 and 255 characters.', 'نامی بین ۱ تا ۲۵۵ نویسه وارد کنید.');
      case 'duplicate': return t('A folder already has that name.', 'پوشه‌ای با این نام وجود دارد.');
      case 'missing': return t('This item is no longer in the workspace.', 'این مورد دیگر در فضای کاری وجود ندارد.');
      case 'conflict': return t('The workspace changed. Try the action again.', 'فضای کاری تغییر کرده است. دوباره تلاش کنید.');
      case 'invalid-docx': return t('Choose a valid, unencrypted DOCX file. This file may be damaged or use an unsupported package.', 'یک فایل DOCX معتبر و رمزگذاری‌نشده انتخاب کنید. ممکن است فایل آسیب‌دیده یا ناسازگار باشد.');
      case 'unsupported-docx': return t('This DOCX includes content outside the Alpha editing scope. The original is available for download.', 'این DOCX محتوایی خارج از محدودهٔ ویرایش آلفا دارد. فایل اصلی برای دانلود در دسترس است.');
      case 'invalid-backup': return t('This backup is damaged or uses an unsupported format.', 'نسخهٔ پشتیبان آسیب‌دیده است یا قالب آن پشتیبانی نمی‌شود.');
      case 'limit': return t('The selected files exceed the size limit.', 'فایل‌های انتخاب‌شده از حد مجاز اندازه بیشتر هستند.');
    }
  }
  if (error instanceof Error && (error.name === 'QuotaExceededError' || ('inner' in error && error.inner instanceof Error && error.inner.name === 'QuotaExceededError'))) {
    return t('Browser storage is full. Existing files are safe. Free up space before retrying.', 'فضای ذخیره‌سازی مرورگر پر است. فایل‌های قبلی محفوظ‌اند. پیش از تلاش دوباره فضا آزاد کنید.');
  }
  return t('ZeroWord could not complete this action. Please try again.', 'ZeroWord نتوانست این کار را انجام دهد. دوباره تلاش کنید.');
}
