import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Italic, Redo2, Search, Strikethrough, Underline, Undo2 } from 'lucide-react';
import type { Editor, EditorCommand, EditorSnapshot } from '@docx-editor.dev/core';
import { useLocale } from '../app/i18n';
import { Button, IconButton, Modal } from '../ui/components';
import { paperSizes } from './alpha-blank';

const marks = [
  { mark: 'bold', en: 'Bold', fa: 'ضخیم', Icon: Bold },
  { mark: 'italic', en: 'Italic', fa: 'مورب', Icon: Italic },
  { mark: 'underline', en: 'Underline', fa: 'زیرخط', Icon: Underline },
  { mark: 'strike', en: 'Strikethrough', fa: 'خط‌خورده', Icon: Strikethrough },
] as const;
const alignments = [
  { align: 'left', en: 'Align left', fa: 'تراز چپ', Icon: AlignLeft },
  { align: 'center', en: 'Align center', fa: 'تراز وسط', Icon: AlignCenter },
  { align: 'right', en: 'Align right', fa: 'تراز راست', Icon: AlignRight },
  { align: 'justify', en: 'Justify', fa: 'تراز دوطرفه', Icon: AlignJustify },
] as const;

export type AlphaControlState = {
  snapshot: EditorSnapshot | null;
  outline: ReturnType<Editor['getOutline']>;
  statistics: { words: number; characters: number } | null;
};

export function useAlphaControlState(editor: Editor | null, engineHost: RefObject<HTMLDivElement | null>): AlphaControlState {
  const [snapshot, setSnapshot] = useState<EditorSnapshot | null>(null);
  const [outline, setOutline] = useState<AlphaControlState['outline']>([]);
  const [statistics, setStatistics] = useState<AlphaControlState['statistics']>(null);
  useEffect(() => {
    if (!editor) return;
    const scrollport = engineHost.current?.querySelector(':scope > .docx-editor-one-surface__viewport');
    let timer: number | undefined;
    let openingCheck: number | undefined;
    let scrollFrame = 0;
    let active = true;
    let scheduled = false;
    const updateSnapshot = () => {
      if (scheduled) return;
      scheduled = true;
      // The vendor emits change before publishing layout. Reading the versioned snapshot
      // here synchronously can cache the old formatting for the whole revision.
      queueMicrotask(() => {
        scheduled = false;
        if (!active) return;
        const next = editor.snapshot();
        const total = editor.getTotalPages();
        const current = editor.getCurrentPage('viewport');
        setSnapshot(next.page.total === total && next.page.current === current ? next
          : { ...next, page: { current, total } });
        window.clearTimeout(openingCheck);
        // A background browser tab can publish its first paint after the ready callback.
        if (!total && !next.openFailure && !next.parseError) openingCheck = window.setTimeout(updateSnapshot, 120);
      });
    };
    const updateVisiblePage = () => {
      if (scrollFrame) return;
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = 0;
        const current = editor.getCurrentPage('viewport');
        setSnapshot(previous => previous && previous.page.current !== current
          ? { ...previous, page: { ...previous.page, current } }
          : previous);
      });
    };
    const updateDocument = () => {
      const body = editor.getParagraphs().filter(paragraph => paragraph.blockId.startsWith('/word/document.xml#'));
      const text = body.map(paragraph => paragraph.acceptedText.replaceAll('\uFFFC', ' ')).join('\n');
      setStatistics({
        words: text.match(/[\p{L}\p{M}\p{N}]+(?:[\u200c\u200d’'][\p{L}\p{M}\p{N}]+)*/gu)?.length ?? 0,
        characters: Array.from(text.replaceAll('\n', '')).length,
      });
      setOutline(editor.getOutline());
    };
    const stopChange = editor.on('change', () => {
      updateSnapshot();
      window.clearTimeout(timer);
      timer = window.setTimeout(updateDocument, 240);
    });
    const stopSelection = editor.on('selectionChange', updateSnapshot);
    scrollport?.addEventListener('scroll', updateVisiblePage, { passive: true });
    updateSnapshot();
    updateDocument();
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.clearTimeout(openingCheck);
      cancelAnimationFrame(scrollFrame);
      scrollport?.removeEventListener('scroll', updateVisiblePage);
      stopChange();
      stopSelection();
    };
  }, [editor, engineHost]);
  return { snapshot, outline, statistics };
}

type ControlProps = { engine: Editor; state: AlphaControlState; focus: () => void; report: (reason: string) => void; inspector?: boolean };
type Choice = { label: string; command: EditorCommand; value?: string };

export function AlphaControls({ engine, state, report, focus, inspector = false }: ControlProps) {
  const { t } = useLocale();
  const [dialog, setDialog] = useState<'find' | 'link' | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const pickerSelection = useRef<ReturnType<Editor['retainSelection']>>(null);
  const snapshot = state.snapshot;
  const format = snapshot?.formatting;

  function releasePickerSelection() {
    if (pickerSelection.current === null) return;
    engine.releaseSelection(pickerSelection.current);
    pickerSelection.current = null;
  }

  useEffect(() => {
    const selection = pickerSelection;
    return () => {
      if (selection.current !== null) engine.releaseSelection(selection.current);
      selection.current = null;
    };
  }, [engine]);

  function run(command: EditorCommand, returnFocus = true) {
    const result = engine.exec(command);
    report(result.ok ? '' : result.reason ?? t('The editor could not complete this action.', 'ویرایشگر نتوانست این کار را انجام دهد.'));
    if (returnFocus) focus();
    return result.ok;
  }

  const commandButton = (label: string, command: EditorCommand, icon: ReactNode, toggle = false, enabled = true) =>
    <IconButton key={label} label={label} disabled={!enabled || !engine.can(command).ok}
      aria-pressed={toggle ? engine.isActive(command) : undefined}
      onPointerDown={event => event.preventDefault()} onClick={() => run(command)}>{icon}</IconButton>;

  const picker = (label: string, options: Choice[], value = '', currentLabel = label, caption = false) =>
    <label className={'select-shell alpha-picker' + (caption ? ' alpha-picker-caption' : '')}>
      <span className={caption ? undefined : 'sr-only'}>{label}</span>
      <select value={value}
        onFocus={() => { pickerSelection.current ??= engine.retainSelection(); }}
        onBlur={releasePickerSelection}
        onChange={event => {
          const option = options.find((item, index) => (item.value ?? String(index)) === event.currentTarget.value);
          if (option) run(option.command);
          releasePickerSelection();
        }}>
        <option value="" disabled>{currentLabel}</option>
        {options.map(({ label: title, command, value: key }, index) => <option key={title} value={key ?? String(index)} disabled={!engine.can(command).ok}>{title}</option>)}
      </select>
    </label>;

  const fonts = ['Vazirmatn', 'Arial', 'Calibri', 'Georgia', 'Times New Roman'];
  const sizes = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 72];
  const face = format?.fontFamily ?? '';
  const fontSize = format?.fontSizePt;
  const typography = <div className="toolbar-group font-tools">
    {picker(t('Typeface', 'قلم'), fonts.map(font => ({
      label: font, value: font, command: { type: 'setMarkAttr', mark: 'fontFamily', attr: 'family', value: font },
    })), fonts.includes(face) ? face : '', face || t('Typeface', 'قلم'))}
    {picker(t('Font size', 'اندازهٔ قلم'), sizes.map(size => ({
      label: String(size), value: String(size), command: { type: 'setMarkAttr', mark: 'fontSize', attr: 'val', value: size * 2 },
    })), fontSize && sizes.includes(fontSize) ? String(fontSize) : '', fontSize ? String(fontSize) : t('Size', 'اندازه'))}
  </div>;
  const markButtons = <div className="toolbar-group">
    {marks.map(({ mark, en, fa, Icon }) => commandButton(t(en, fa), { type: 'toggleMark', mark }, <Icon size={16}/>, true))}
  </div>;
  const alignment = <div className="toolbar-group">
    {alignments.map(({ align, en, fa, Icon }) => commandButton(t(en, fa), { type: 'setAlignment', align }, <Icon size={16}/>, true))}
  </div>;

  const setup = snapshot?.pageSetup;
  const paper = setup
    ? Object.entries(paperSizes).find(([, [a, b]]) => [setup.pageWidthTwips, setup.pageHeightTwips].includes(a) &&
      [setup.pageWidthTwips, setup.pageHeightTwips].includes(b))?.[0]
    : undefined;
  const landscape = !!setup && setup.pageWidthTwips > setup.pageHeightTwips;
  const pageOptions: Choice[] = Object.entries(paperSizes).map(([label, [width, height]]) => ({
    label, value: label,
    command: { type: 'setPageSetup', pageWidth: landscape ? height : width, pageHeight: landscape ? width : height },
  }));
  const image = engine.getSelectedImage();

  if (inspector) {
    const textColor = format?.color?.kind === 'hex' ? format.color.value.toUpperCase() : 'auto';
    const mixedColor = format && 'colorMixed' in format && format.colorMixed === true;
    const colors = [
      { label: t('Automatic', 'خودکار'), value: 'auto' },
      { label: t('Black', 'مشکی'), value: '000000' },
      { label: t('Navy', 'سرمه‌ای'), value: '193C69' },
      { label: t('Burgundy', 'زرشکی'), value: '982D45' },
    ];
    const highlight = format?.highlight ?? 'none';
    const mixedHighlight = format && 'highlightMixed' in format && format.highlightMixed === true;
    const mixedLabel = t('Mixed colors', 'رنگ‌های ترکیبی');
    const highlights = [
      { label: t('No Color', 'بدون رنگ'), value: 'none' },
      { label: t('Yellow', 'زرد'), value: 'yellow' },
      { label: t('Cyan', 'فیروزه‌ای'), value: 'cyan' },
    ];
    return <>
      <section className="inspector-section"><h3>{t('Typography', 'تایپوگرافی')}</h3>
        {typography}
        {picker(t('Text color', 'رنگ متن'), colors.map(({ label, value }) => ({
          label, value, command: { type: 'setMarkAttr', mark: 'color', attr: 'val', value },
      })), !mixedColor && colors.some(option => option.value === textColor) ? textColor : '',
        mixedColor ? mixedLabel : '#' + textColor, true)}
        {picker(t('Highlight', 'برجسته‌سازی'), highlights.map(({ label, value }) => ({
          label, value, command: { type: 'setMarkAttr', mark: 'highlight', attr: 'val', value },
        })), !mixedHighlight && highlights.some(option => option.value === highlight) ? highlight : '',
        mixedHighlight ? mixedLabel : highlight, true)}
        <Button className="secondary" disabled={!engine.can({ type: 'clearFormatting' }).ok}
          onPointerDown={event => event.preventDefault()}
          onClick={() => run({ type: 'clearFormatting' })}>{t('Clear formatting', 'پاک کردن قالب‌بندی')}</Button>
      </section>
      <section className="inspector-section"><h3>{t('Paragraph', 'بند')}</h3>{alignment}
        {picker(t('Text direction', 'جهت متن'), [
          { label: t('Right to left', 'راست‌به‌چپ'), value: 'rtl', command: { type: 'setParagraphDirection', direction: 'rtl' } },
          { label: t('Left to right', 'چپ‌به‌راست'), value: 'ltr', command: { type: 'setParagraphDirection', direction: 'ltr' } },
        ], format?.direction ?? '')}
        {picker(t('Paragraph style', 'سبک بند'), [
          { label: t('Normal', 'عادی'), value: 'Normal', command: { type: 'setParagraphStyle', styleId: 'Normal' } },
          { label: t('Heading 1', 'سرفصل ۱'), value: 'Heading1', command: { type: 'setParagraphStyle', styleId: 'Heading1' } },
          { label: t('Heading 2', 'سرفصل ۲'), value: 'Heading2', command: { type: 'setParagraphStyle', styleId: 'Heading2' } },
        ], format?.styleId && ['Normal', 'Heading1', 'Heading2'].includes(format.styleId) ? format.styleId : '')}
        {picker(t('Paragraph spacing', 'فاصلهٔ بند'), [
          ...[1, 1.15, 1.5, 2].map(value => ({
            label: String(value) + '×', command: { type: 'setLineSpacing', rule: 'multiple', value } as const,
          })),
          { label: t('6 pt after paragraph', '۶ پوینت بعد از بند'), command: { type: 'setParagraphSpacing', afterPt: 6 } },
          { label: t('Increase indent', 'افزایش تورفتگی'), command: { type: 'adjustIndent', direction: 'increase' } },
          { label: t('Decrease indent', 'کاهش تورفتگی'), command: { type: 'adjustIndent', direction: 'decrease' } },
        ])}
      </section>
      <section className="inspector-section"><h3>{t('Page layout', 'چیدمان صفحه')}</h3>
        {picker(t('Paper size', 'اندازهٔ کاغذ'), pageOptions, paper)}
        {picker(t('Orientation', 'جهت صفحه'), [
          { label: t('Portrait', 'عمودی'), value: 'portrait', command: { type: 'setPageSetup', orientation: 'portrait' } },
          { label: t('Landscape', 'افقی'), value: 'landscape', command: { type: 'setPageSetup', orientation: 'landscape' } },
        ], setup ? landscape ? 'landscape' : 'portrait' : '')}
        {picker(t('Page margins', 'حاشیهٔ صفحه'), [720, 1440, 2160].map(amount => ({
          label: t('All sides', 'همهٔ طرف‌ها') + ' · ' + amount / 1440 + ' in',
          value: String(amount),
          command: { type: 'setPageSetup', marginTop: amount, marginRight: amount, marginBottom: amount, marginLeft: amount },
        })), setup && [720, 1440, 2160].includes(setup.marginsTwips.top) &&
          Object.values(setup.marginsTwips).every(value => value === setup.marginsTwips.top) ? String(setup.marginsTwips.top) : '')}
      </section>
      {image && <section className="inspector-section"><h3>{t('Image size', 'اندازهٔ تصویر')}</h3>
        {picker(t('Resize selected image', 'تغییر اندازهٔ تصویر انتخاب‌شده'), [80, 120].map(percent => ({
          label: String(percent) + '%', command: {
            type: 'setImageProperties', widthEmu: Math.round(image.widthEmu * percent / 100), heightEmu: Math.round(image.heightEmu * percent / 100),
          },
        })))}
      </section>}
      {snapshot?.table && <section className="inspector-section"><h3>{t('Table', 'جدول')}</h3>
        {picker(t('Table actions', 'کارهای جدول'), [
          { label: t('Add row below', 'درج ردیف پایین'), command: { type: 'insertRow', where: 'below' } },
          { label: t('Add column right', 'درج ستون راست'), command: { type: 'insertColumn', where: 'right' } },
          { label: t('Delete row', 'حذف ردیف'), command: { type: 'deleteRow' } },
          { label: t('Delete column', 'حذف ستون'), command: { type: 'deleteColumn' } },
        ])}
      </section>}
    </>;
  }

  return <div className="format-bar" role="group" aria-label={t('Editing controls', 'کنترل‌های ویرایش')}>
    <div className="format-row">
      <div className="toolbar-group">
        {commandButton(t('Undo', 'واگرد'), { type: 'undo' }, <Undo2 size={16}/>, false, !!snapshot?.canUndo)}
        {commandButton(t('Redo', 'انجام دوباره'), { type: 'redo' }, <Redo2 size={16}/>, false, !!snapshot?.canRedo)}
      </div>
      {typography}
      {markButtons}
      <div className="toolbar-group">
        {picker(t('Insert', 'درج'), [
          { label: t('Page break', 'شکست صفحه'), command: { type: 'insertBreak', kind: 'page' } },
          { label: t('Table (2 × 3)', 'جدول (۲ × ۳)'), command: { type: 'insertTable', rows: 2, cols: 3 } },
          { label: t('Bulleted list', 'فهرست نشانه‌دار'), command: { type: 'toggleList', kind: 'bullet' } },
          { label: t('Numbered list', 'فهرست شماره‌دار'), command: { type: 'toggleList', kind: 'ordered' } },
        ])}
        <Button className="secondary" onPointerDown={event => event.preventDefault()} onClick={() => imageInput.current?.click()}>{t('Image', 'تصویر')}</Button>
        <input ref={imageInput} type="file" hidden accept="image/png,image/jpeg,image/gif" onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (!file) return;
          const mime = file.type;
          if (!file.size || file.size > 10 * 1024 * 1024 || (mime !== 'image/png' && mime !== 'image/jpeg' && mime !== 'image/gif')) {
            report(t('Choose a PNG, JPEG or GIF image under 10 MB.', 'تصویر PNG، JPEG یا GIF کوچک‌تر از ۱۰ مگابایت انتخاب کنید.'));
            return;
          }
          const expectedPackageRevision = engine.getDocumentHandle().revision;
          void Promise.all([file.arrayBuffer(), createImageBitmap(file)]).then(async ([bytes, bitmap]) => {
            const widthPoints = bitmap.width * .75;
            const heightPoints = bitmap.height * .75;
            bitmap.close();
            const result = await engine.executeImageCommand({
              type: 'insertImage', data: new Uint8Array(bytes), mime, widthPoints, heightPoints, expectedPackageRevision,
            });
            report(result.ok ? '' : result.reason ?? t('The image could not be inserted here.', 'تصویر در این محل درج نشد.'));
            focus();
          })
            .catch(() => report(t('The image could not be opened.', 'تصویر باز نشد.')));
        }}/>
        <Button className="secondary" onPointerDown={event => event.preventDefault()} onClick={() => setDialog('link')}>{t('Link', 'پیوند')}</Button>
      </div>
      {picker(t('Selection', 'انتخاب'), [
        { label: t('Select all', 'انتخاب همه'), command: { type: 'selectAll' } },
      ])}
      <IconButton label={t('Find and replace', 'یافتن و جایگزینی')} onClick={() => setDialog('find')}><Search size={16}/></IconButton>
    </div>
    {dialog && <CommandDialog kind={dialog} engine={engine} close={() => setDialog(null)} run={run}/>}
  </div>;
}

function CommandDialog({ kind, engine, close, run }: {
  kind: 'find' | 'link'; engine: Editor; close: () => void; run: (command: EditorCommand, focus?: boolean) => boolean;
}) {
  const { t, number } = useLocale();
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [result, setResult] = useState('');
  const [index, setIndex] = useState(-1);
  function find(replace: boolean) {
    const matches = engine.findMatches(query).filter(match => match.blockId.startsWith('/word/document.xml#'));
    if (!matches.length) { setResult(t('No matches.', 'موردی پیدا نشد.')); return; }
    const position = replace ? Math.max(index, 0) % matches.length : (index + 1) % matches.length;
    const match = matches[position];
    if (replace) {
      if (run({ type: 'replaceMatch', match, text: replacement }, false)) setResult(t('One match replaced.', 'یک مورد جایگزین شد.'));
      setIndex(position - 1);
    } else {
      const selected = engine.selectMatch(match);
      setIndex(position);
      setResult(selected.ok ? number(position + 1) + ' / ' + number(matches.length) : t('The match moved. Search again.', 'محل عبارت تغییر کرده است. دوباره جست‌وجو کنید.'));
    }
  }
  return <Modal title={kind === 'find' ? t('Find and replace', 'یافتن و جایگزینی') : t('Insert link', 'درج پیوند')}
    description={kind === 'find' ? t('Search the body of this document.', 'در متن اصلی سند جست‌وجو کنید.')
      : t('Use an HTTPS, HTTP or email address.', 'از نشانی HTTPS، HTTP یا ایمیل استفاده کنید.')}
    close={close} closeLabel={t('Close', 'بستن')}>
    <form onSubmit={event => {
      event.preventDefault();
      if (kind === 'find') find(false);
      else if (/^(?:https?:\/\/|mailto:)/i.test(query.trim())) {
        if (run({ type: 'insertHyperlink', href: query.trim(), text: replacement || undefined }, false)) close();
        else setResult(t('The link could not be inserted here.', 'نتوانستیم پیوند را در این محل درج کنیم.'));
      } else setResult(t('Enter a supported address.', 'یک نشانی معتبر وارد کنید.'));
    }}>
      <div className="modal-fields">
        <label>{kind === 'find' ? t('Find', 'یافتن') : t('Address', 'نشانی')}<input autoFocus dir="auto" required value={query} onChange={event => {
          setQuery(event.target.value); setIndex(-1); setResult('');
        }}/></label>
        <label>{kind === 'find' ? t('Replace with', 'جایگزینی با') : t('Link text', 'متن پیوند')}<input dir="auto" value={replacement} onChange={event => setReplacement(event.target.value)}/></label>
      </div>
      {result && <p className="backup-summary" role="status">{result}</p>}
      <div className="modal-actions">{kind === 'find' && <Button className="secondary" disabled={!query} onClick={() => find(true)}>{t('Replace one', 'جایگزینی یک مورد')}</Button>}
        <Button type="submit" className="primary" disabled={!query}>{kind === 'find' ? t('Find next', 'یافتن بعدی') : t('Insert link', 'درج پیوند')}</Button></div>
    </form>
  </Modal>;
}
