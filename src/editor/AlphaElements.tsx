import { useState } from 'react';
import type { Editor, EditorCommand } from '@docx-editor.dev/core';
import { useLocale } from '../app/i18n';
import { Button, Modal } from '../ui/components';

export function ElementsDialog({ kind, engine, run, focus, close }: {
  kind: 'symbols' | 'bookmarks'; engine: Editor; run: (command: EditorCommand, returnFocus?: boolean) => boolean;
  focus: () => void; close: () => void;
}) {
  const { t } = useLocale();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [current, setCurrent] = useState('');
  const bookmarks = kind === 'bookmarks' ? engine.query({ type: 'bookmarks' }).filter(mark => !mark.hidden && mark.story === 'body') : [];
  const symbols = [
    ['\u00a0', t('Non-breaking space', 'فاصلهٔ نشکن')],
    ['\u200c', t('Zero-width non-joiner', 'نیم‌فاصله')],
    ['—', t('Em dash', 'خط تیرهٔ بلند')],
    ['–', t('En dash', 'خط تیرهٔ متوسط')],
    ['°', t('Degree sign', 'علامت درجه')],
    ['§', t('Section sign', 'علامت بخش')],
    ['«', t('Opening guillemet', 'گیومهٔ باز')],
    ['»', t('Closing guillemet', 'گیومهٔ بسته')],
  ];
  function execute(command: EditorCommand) {
    if (run(command, false)) { close(); return; }
    setError(t('The command could not be applied.', 'فرمان انجام نشد.'));
  }

  return <Modal title={kind === 'symbols' ? t('Special characters', 'نویسه‌های ویژه') : t('Bookmarks', 'نشانک‌ها')}
    description={kind === 'symbols' ? t('Insert a character at the selection.', 'نویسه‌ای را در محل انتخاب درج کنید.')
      : t('Name a location in the document or jump to an existing bookmark.', 'برای محل فعلی نام بگذارید یا به یک نشانک بروید.')}
    close={close} closeLabel={t('Close', 'بستن')} restoreFocus={focus} tone="alpha-format-dialog">
    {kind === 'symbols' ? <div className="alpha-choice-list">
      {symbols.map(([char, label]) => <Button className="alpha-choice" key={char}
        onClick={() => execute({ type: 'insertText', text: char })}><span>{label}</span><bdi>{char}</bdi></Button>)}
    </div> : <form onSubmit={event => {
      event.preventDefault();
      if (bookmarks.some(mark => mark.name.toLowerCase() === name.toLowerCase())) {
        setError(t('A bookmark already uses that name.', 'نشانکی با این نام وجود دارد.'));
        return;
      }
      execute({ type: 'insertBookmark', name });
    }}>
      <div className="modal-fields">
        {!!bookmarks.length && <label>{t('Existing bookmarks', 'نشانک‌های موجود')}
          <select value={current} onChange={event => setCurrent(event.currentTarget.value)}>
            <option value="">{t('Choose a bookmark', 'انتخاب نشانک')}</option>
            {bookmarks.map(mark => <option key={mark.name} value={mark.name}>{mark.name}</option>)}
          </select>
        </label>}
        {current && <div className="alpha-object-actions">
          <Button className="secondary" onClick={() => execute({ type: 'goToBookmark', name: current })}>{t('Go to bookmark', 'رفتن به نشانک')}</Button>
          <Button className="secondary" onClick={() => execute({ type: 'deleteBookmark', name: current })}>{t('Remove bookmark', 'حذف نشانک')}</Button>
        </div>}
        <label>{t('New bookmark name', 'نام نشانک تازه')}<input autoFocus dir="ltr" required maxLength={40}
          pattern="[A-Za-z][A-Za-z0-9_]*" value={name} onChange={event => { setName(event.currentTarget.value); setError(''); }}/></label>
      </div>
      <div className="modal-actions"><Button type="submit" className="primary">{t('Add bookmark', 'افزودن نشانک')}</Button></div>
    </form>}
    {error && <p role="alert">{error}</p>}
  </Modal>;
}
