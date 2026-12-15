import { useEffect, useState } from 'react';
import type { Editor } from '@docx-editor.dev/core';
import { useLocale } from '../app/i18n';
import { Button, Modal } from '../ui/components';

const layer = 'zeroword-find';
const inBody = (match: { blockId: string; scope?: { kind: string } }) =>
  match.blockId.startsWith('/word/document.xml#') && (!match.scope || match.scope.kind === 'body');

export function AlphaFind({ engine, close }: { engine: Editor; close: () => void }) {
  const { t, number } = useLocale();
  const [query, setQuery] = useState('');
  const [text, setText] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [index, setIndex] = useState(-1);
  const [total, setTotal] = useState(0);
  const [result, setResult] = useState('');

  useEffect(() => {
    let timer: number | undefined;
    const update = () => {
      const matches = query ? engine.findMatches(query, { matchCase, wholeWord }).filter(inBody) : [];
      setTotal(matches.length);
      engine.setHighlights(layer, matches, index >= 0 && index < matches.length ? { activeIndex: index } : undefined);
    };
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(update, 100);
    };
    const stop = engine.on('change', schedule);
    schedule();
    return () => { window.clearTimeout(timer); stop(); };
  }, [engine, query, matchCase, wholeWord, index]);
  useEffect(() => () => engine.clearHighlights(layer), [engine]);

  function search(action: 'next' | 'previous' | 'one' | 'all') {
    const options = { matchCase, wholeWord };
    const all = engine.findMatches(query, options);
    const matches = all.filter(inBody);
    setTotal(matches.length);
    if (!matches.length) {
      setResult(t('No matches.', 'موردی پیدا نشد.'));
      return;
    }
    const position = index >= 0 && index < matches.length ? index : -1;
    if (action === 'all') {
      if (all.length !== matches.length) {
        setResult(t('Some matches are outside the document body. Replace them individually in the body.', 'برخی موارد خارج از متن اصلی‌اند. موارد داخل متن را جداگانه جایگزین کنید.'));
        return;
      }
      const outcome = engine.exec({ type: 'replaceAllMatches', query, text, ...options });
      const replaced = outcome.replacements;
      setIndex(-1);
      setResult(replaced ? (number(replaced.replaced) + t(' replaced', ' جایگزین شد') +
        (replaced.skipped ? ' · ' + number(replaced.skipped) + t(' skipped', ' رد شد') : '') +
        (!outcome.ok && outcome.reason ? ' · ' + outcome.reason : '')) :
        t('The matches could not be replaced.', 'جایگزینی موارد انجام نشد.'));
    } else if (action === 'one') {
      const current = position < 0 ? 0 : position;
      const outcome = engine.exec({ type: 'replaceMatch', match: matches[current], text });
      setResult(outcome.ok ? t('One match replaced.', 'یک مورد جایگزین شد.') :
        t('The match could not be replaced.', 'جایگزینی مورد انجام نشد.'));
      if (outcome.ok) setIndex(current - 1);
    } else {
      const next = action === 'next' ? (position + 1) % matches.length
        : (position < 0 ? matches.length - 1 : (position - 1 + matches.length) % matches.length);
      const selected = engine.selectMatch(matches[next]);
      setIndex(selected.ok ? next : -1);
      setResult(selected.ok ? '' : t('The match moved. Search again.', 'محل عبارت تغییر کرده است. دوباره جست‌وجو کنید.'));
    }
  }

  function reset() { setIndex(-1); setResult(''); }

  return <Modal title={t('Find and replace', 'یافتن و جایگزینی')}
    description={t('Search the body of this document.', 'در متن اصلی سند جست‌وجو کنید.')}
    close={close} closeLabel={t('Close', 'بستن')} restoreFocus={() => { engine.focus(); }} tone="alpha-find-dialog">
    <form onSubmit={event => { event.preventDefault(); search('next'); }}>
      <div className="modal-fields">
        <label>{t('Find', 'یافتن')}<input autoFocus dir="auto" required maxLength={512} value={query} onChange={event => {
          setQuery(event.target.value); reset();
        }}/></label>
        <label>{t('Replace with', 'جایگزینی با')}<input dir="auto" maxLength={4096} value={text} onChange={event => setText(event.target.value)}/></label>
      </div>
      <div className="alpha-checks">
        <label><input type="checkbox" checked={matchCase} onChange={event => { setMatchCase(event.target.checked); reset(); }}/>{t('Match case', 'تطابق حروف بزرگ و کوچک')}</label>
        <label><input type="checkbox" checked={wholeWord} onChange={event => { setWholeWord(event.target.checked); reset(); }}/>{t('Whole words', 'واژه‌های کامل')}</label>
      </div>
      <p className="backup-summary" role="status">{result || (index >= 0 && index < total ? number(index + 1) + ' / ' + number(total)
        : query ? number(total) + t(total === 1 ? ' match' : ' matches', ' مورد') : '')}</p>
      <div className="modal-actions alpha-dialog-actions">
        <Button className="secondary" disabled={!query} onClick={() => search('all')}>{t('Replace all', 'جایگزینی همه')}</Button>
        <Button className="secondary" disabled={!query} onClick={() => search('one')}>{t('Replace one', 'جایگزینی یک مورد')}</Button>
        <Button className="secondary" disabled={!query} onClick={() => search('previous')}>{t('Find previous', 'یافتن قبلی')}</Button>
        <Button type="submit" className="primary" disabled={!query}>{t('Find next', 'یافتن بعدی')}</Button>
      </div>
    </form>
  </Modal>;
}
