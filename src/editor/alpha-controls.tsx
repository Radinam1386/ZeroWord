import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Italic, ListMinus, ListPlus, Minus, Plus, Redo2, Search, Strikethrough, Subscript, Superscript, Underline, Undo2 } from 'lucide-react';
import type { Editor, EditorCommand, EditorSnapshot, FontSource } from '@docx-editor.dev/core';
import { useLocale } from '../app/i18n';
import { Button, IconButton, Modal } from '../ui/components';
import { AlphaFind } from './AlphaFind';
import { ColorDialog, FontDialog, ParagraphDialog, recentValues, rememberValue, StyleDialog } from './AlphaFormatting';
import { FurnitureDistanceDialog, identifyPaper, measure, PageBreakDialog, PageSetupDialog, validPageSetup, type LayoutView } from './AlphaLayout';
import { AlphaImageInspector } from './AlphaImageInspector';
import { ElementsDialog } from './AlphaElements';
import { InsertTableDialog, TableEditDialog, type TableDialogKind } from './AlphaTables';
import { imageAccept, readAlphaImage } from './alpha-images';
import { paperSizes } from './alpha-blank';

const marks = [
  { mark: 'bold', en: 'Bold', fa: 'ضخیم', Icon: Bold },
  { mark: 'italic', en: 'Italic', fa: 'مورب', Icon: Italic },
  { mark: 'underline', en: 'Underline', fa: 'زیرخط', Icon: Underline },
  { mark: 'strike', en: 'Strikethrough', fa: 'خط‌خورده', Icon: Strikethrough },
  { mark: 'superscript', en: 'Superscript', fa: 'بالانویس', Icon: Superscript },
  { mark: 'subscript', en: 'Subscript', fa: 'زیرنویس', Icon: Subscript },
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
  activeHeading: string | null;
  statistics: { words: number; characters: number } | null;
  selectedStatistics: { words: number; characters: number } | null;
};

function statisticsOf(text: string) {
  const clean = text.replaceAll('\uFFFC', ' ');
  return {
    words: clean.match(/[\p{L}\p{M}\p{N}]+(?:[\u200c\u200d’'][\p{L}\p{M}\p{N}]+)*/gu)?.length ?? 0,
    characters: Array.from(clean.replaceAll('\n', '')).length,
  };
}

export function useAlphaControlState(editor: Editor | null, engineHost: RefObject<HTMLDivElement | null>): AlphaControlState {
  const [snapshot, setSnapshot] = useState<EditorSnapshot | null>(null);
  const [outline, setOutline] = useState<AlphaControlState['outline']>([]);
  const [statistics, setStatistics] = useState<AlphaControlState['statistics']>(null);
  const [activeHeading, setActiveHeading] = useState<string | null>(null);
  const [selectedStatistics, setSelectedStatistics] = useState<AlphaControlState['selectedStatistics']>(null);
  useEffect(() => {
    if (!editor) return;
    const scrollport = engineHost.current?.querySelector(':scope > .docx-editor-one-surface__viewport');
    let timer: number | undefined;
    let openingCheck: number | undefined;
    let scrollFrame = 0;
    let active = true;
    let scheduled = false;
    let order = new Map<string, number>();
    let headings: AlphaControlState['outline'] = [];
    function updateSelection(next: EditorSnapshot) {
      const range = next.selectionRange;
      const head = range?.scope.kind === 'body' ? order.get(range.head.blockId) : undefined;
      let activeBlock: string | null = null;
      if (head !== undefined) for (const heading of headings) {
        const index = order.get(heading.blockId);
        if (index !== undefined && index <= head) activeBlock = heading.blockId;
      }
      setActiveHeading(activeBlock);
      if (!range || (range.anchor.blockId === range.head.blockId && range.anchor.offset === range.head.offset)) {
        setSelectedStatistics(null);
        return;
      }
      const paragraphs = editor!.getParagraphs().filter(paragraph => paragraph.blockId.startsWith('/word/document.xml#'));
      const anchorIndex = paragraphs.findIndex(paragraph => paragraph.blockId === range.anchor.blockId);
      const headIndex = paragraphs.findIndex(paragraph => paragraph.blockId === range.head.blockId);
      if (anchorIndex < 0 || headIndex < 0) { setSelectedStatistics(null); return; }
      const backwards = anchorIndex > headIndex || (anchorIndex === headIndex && range.anchor.offset > range.head.offset);
      const [from, to] = backwards ? [range.head.offset, range.anchor.offset] : [range.anchor.offset, range.head.offset];
      const first = Math.min(anchorIndex, headIndex);
      const last = Math.max(anchorIndex, headIndex);
      setSelectedStatistics(statisticsOf(paragraphs.slice(first, last + 1).map((paragraph, index) =>
        paragraph.acceptedText.slice(index === 0 ? from : 0, first + index === last ? to : undefined)).join('\n')));
    }
    const updateSnapshot = () => {
      if (scheduled) return;
      scheduled = true;
      // The vendor emits change before publishing layout. Reading the versioned snapshot
      // here synchronously can cache the old formatting for the whole revision.
      queueMicrotask(() => {
        scheduled = false;
        if (!active) return;
        const next = editor.snapshot();
        updateSelection(next);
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
      order = new Map(body.map((paragraph, index) => [paragraph.blockId, index]));
      headings = editor.getOutline();
      setStatistics(statisticsOf(body.map(paragraph => paragraph.acceptedText).join('\n')));
      setOutline(headings);
      updateSnapshot();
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
  return { snapshot, outline, activeHeading, statistics, selectedStatistics };
}

type ControlProps = {
  engine: Editor; state: AlphaControlState; focus: () => void; report: (reason: string) => void;
  view: LayoutView;
  defaultPageRegions: boolean; fontSources: readonly FontSource[]; acceptFont: (source: FontSource) => void; inspector?: boolean;
};
type Choice = { label: string; value?: string } &
  ({ command: EditorCommand; action?: undefined } | { command?: undefined; action: () => void });
type AdditionalDialog = TableDialogKind | 'insert-table' | 'symbols' | 'bookmarks';
const tableDialogs = ['split-cell', 'table-width', 'table-borders', 'cell-fill', 'delete-table'] as const;

export function AlphaControls({ engine, state, report, focus, view, fontSources, acceptFont, defaultPageRegions, inspector = false }: ControlProps) {
  const { t, number } = useLocale();
  const [dialog, setDialog] = useState<'find' | 'link' | 'font' | 'styles' | 'paragraph' | 'size' | 'spacing' | 'color' | 'highlight' | 'page' | 'page-break' | 'furniture-spacing' | 'remove-furniture' | AdditionalDialog | null>(null);
  const dialogSelection = useRef<ReturnType<Editor['retainSelection']>>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const imageTarget = useRef<ReturnType<Editor['getSelectionRange']>>(null);
  const imageBusy = useRef(false);
  const pickerSelection = useRef<ReturnType<Editor['retainSelection']>>(null);
  const dialogRange = useRef<ReturnType<Editor['getSelectionRange']>>(null);
  const pickerRange = useRef<ReturnType<Editor['getSelectionRange']>>(null);
  const snapshot = state.snapshot;
  const format = snapshot?.formatting;
  const setup = snapshot?.pageSetup;
  const furniture = engine.getHeaderFooterState();
  const editing = furniture?.editing;
  const simpleFurniture = defaultPageRegions && !furniture?.titlePage && !furniture?.evenAndOddHeaders && (!furniture?.variant || furniture.variant === 'default');
  const mixed = format && 'mixedRunProperties' in format && Array.isArray(format.mixedRunProperties)
    ? format.mixedRunProperties : [];

  function releasePickerSelection() {
    if (pickerSelection.current !== null) engine.releaseSelection(pickerSelection.current);
    pickerSelection.current = null;
    pickerRange.current = null;
  }

  useEffect(() => {
    const selection = pickerSelection;
    const modalSelection = dialogSelection;
    return () => {
      if (selection.current !== null) engine.releaseSelection(selection.current);
      selection.current = null;
      if (modalSelection.current !== null) engine.releaseSelection(modalSelection.current);
      modalSelection.current = null;
    };
  }, [engine]);

  function openDialog(kind: NonNullable<typeof dialog>) {
    dialogRange.current = kind === 'find' ? null : engine.getSelectionRange();
    dialogSelection.current ??= engine.retainSelection();
    setDialog(kind);
  }

  function closeDialog() {
    if (dialogSelection.current !== null) engine.releaseSelection(dialogSelection.current);
    dialogSelection.current = null;
    dialogRange.current = null;
    setDialog(null);
  }

  useEffect(() => {
    if (inspector || dialog) return;
    const shortcut = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.defaultPrevented ||
          event.key.toLowerCase() !== 'f' || !(event.target instanceof Element) ||
          !event.target.closest('.alpha-engine [contenteditable=true]')) return;
      event.preventDefault();
      openDialog('find');
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  });

  function run(command: EditorCommand, returnFocus = true) {
    if (command.type === 'setPageSetup' && setup && !validPageSetup(setup, command)) {
      report(t('The paper is too small for these margins.', 'کاغذ برای این حاشیه‌ها کوچک است.'));
      return false;
    }
    const intended = dialogRange.current ?? pickerRange.current;
    const actual = engine.getSelectionRange();
    if (intended && (actual?.anchor.blockId !== intended.anchor.blockId || actual.anchor.offset !== intended.anchor.offset ||
        actual.head.blockId !== intended.head.blockId || actual.head.offset !== intended.head.offset)) {
      const restored = engine.exec({ type: 'setSelection', range: intended });
      if (!restored.ok) {
        report(t('Select the text again before formatting it.', 'پیش از قالب‌بندی دوباره متن را انتخاب کنید.'));
        return false;
      }
    }
    const result = engine.exec(command);
    report(result.ok ? '' : result.reason ?? t('The editor could not complete this action.', 'ویرایشگر نتوانست این کار را انجام دهد.'));
    if (result.ok && command.type === 'setMarkAttr' && typeof command.value === 'string') {
      if (command.mark === 'fontFamily') rememberValue('fonts', command.value);
      if (command.mark === 'color' && command.value !== 'auto') rememberValue('colors', command.value);
      if (command.mark === 'highlight' && command.value !== 'none') rememberValue('highlights', command.value);
    }
    if (returnFocus) focus();
    return result.ok;
  }

  const commandButton = (label: string, command: EditorCommand, icon: ReactNode, toggle = false, enabled = true) =>
    <IconButton key={label} label={label} disabled={!enabled || !engine.can(command).ok}
      aria-pressed={toggle ? command.type === 'toggleMark' && mixed.includes(command.mark) ? 'mixed' : engine.isActive(command) : undefined}
      onPointerDown={event => event.preventDefault()} onClick={() => run(command)}>{icon}</IconButton>;

  const picker = (label: string, options: Choice[], value = '', currentLabel = label, caption = false) =>
    <label className={'select-shell alpha-picker' + (caption ? ' alpha-picker-caption' : '')}>
      <span className={caption ? undefined : 'sr-only'}>{label}</span>
      <select value={value}
        onFocus={() => { pickerRange.current = engine.getSelectionRange(); pickerSelection.current ??= engine.retainSelection(); }}
        onBlur={releasePickerSelection}
        onChange={event => {
          const option = options.find((item, index) => (item.value ?? String(index)) === event.currentTarget.value);
          if (option?.command) run(option.command);
          else option?.action();
          releasePickerSelection();
        }}>
        <option value="" disabled>{currentLabel}</option>
        {options.map(({ label: title, command, value: key }, index) => <option key={title} value={key ?? String(index)} disabled={command && !engine.can(command).ok}>{title}</option>)}
      </select>
    </label>;

  const fonts = [...new Set(['Vazirmatn', 'Arial', 'Calibri', 'Georgia', 'Times New Roman', ...fontSources.map(source => source.request.family),
    ...(format?.fontFamily ? [format.fontFamily] : [])])];
  const sizes = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 72];
  const face = format?.fontFamily ?? '';
  const fontSize = format?.fontSizePt;
  const typography = <div className="toolbar-group font-tools">
    {picker(t('Typeface', 'قلم'), fonts.map(font => ({
      label: font, value: font, command: { type: 'setMarkAttr', mark: 'fontFamily', attr: 'family', value: font },
    })), fonts.includes(face) ? face : '', mixed.includes('fontFamily') ? t('Mixed fonts', 'قلم‌های ترکیبی') : face || t('Typeface', 'قلم'))}
    {picker(t('Font size', 'اندازهٔ قلم'), sizes.map(size => ({
      label: String(size), value: String(size), command: { type: 'setMarkAttr', mark: 'fontSize', attr: 'val', value: size * 2 },
    })), fontSize && sizes.includes(fontSize) ? String(fontSize) : '', mixed.includes('fontSize') ? t('Mixed sizes', 'اندازه‌های ترکیبی') :
      fontSize ? String(fontSize) : t('Size', 'اندازه'))}
    {!inspector && <IconButton label={t('Browse fonts', 'مرور قلم‌ها')} onPointerDown={event => event.preventDefault()}
      onClick={() => openDialog('font')}><Search size={14}/></IconButton>}
  </div>;
  const markButtons = <div className="toolbar-group">
    {marks.map(({ mark, en, fa, Icon }) => commandButton(t(en, fa), { type: 'toggleMark', mark }, <Icon size={16}/>, true))}
  </div>;
  const applyTable = (command: EditorCommand, returnFocus = true) => {
    const result = engine.exec(command);
    report(result.ok ? '' : result.reason ?? t('The table change could not be applied.', 'تغییر جدول اعمال نشد.'));
    if (returnFocus) focus();
    return result.ok;
  };
  const tableDialog = tableDialogs.find(kind => kind === dialog);
  const activeDialog = <>
    {dialog === 'insert-table' && <InsertTableDialog run={run} close={closeDialog} focus={focus}/>}
    {tableDialog && <TableEditDialog kind={tableDialog} engine={engine} run={applyTable} close={closeDialog} focus={focus}/>}
    {(dialog === 'symbols' || dialog === 'bookmarks') && <ElementsDialog kind={dialog} engine={engine} run={run}
      close={closeDialog} focus={focus}/>}
    {dialog === 'find' && <AlphaFind engine={engine} close={closeDialog}/>}
    {dialog === 'font' && <FontDialog engine={engine} format={format} sources={fontSources} acceptFont={acceptFont} run={run} close={closeDialog}/>}
    {dialog === 'styles' && <StyleDialog engine={engine} active={format?.styleId} run={run} close={closeDialog}/>}
    {dialog === 'paragraph' && <ParagraphDialog format={format} run={run} close={closeDialog} focus={focus}/>}
    {dialog === 'size' && <ValueDialog label={t('Exact font size', 'اندازهٔ دقیق قلم')} inputLabel={t('Size (pt)', 'اندازه (پوینت)')}
      initial={fontSize?.toString() ?? ''} min={1} max={1638} step={.5} close={closeDialog} focus={focus}
      apply={value => run({ type: 'setMarkAttr', mark: 'fontSize', attr: 'val', value: Number(value) * 2 }, false)}/>}
    {dialog === 'spacing' && <ValueDialog label={t('Character spacing', 'فاصلهٔ نویسه‌ها')} inputLabel={t('Spacing (pt)', 'فاصله (پوینت)')}
      initial={format && 'characterSpacingPt' in format && typeof format.characterSpacingPt === 'number' ? String(format.characterSpacingPt) : ''}
      min={-1584} max={1584} step={.05} close={closeDialog} focus={focus}
      apply={value => run({ type: 'setMarkAttr', mark: 'characterSpacing', attr: 'val', value: Math.round(Number(value) * 20) }, false)}/>}
    {(dialog === 'color' || dialog === 'highlight') && <ColorDialog
      mode={dialog} engine={engine} format={format} close={closeDialog} run={run}/>}
    {dialog === 'page' && setup && <PageSetupDialog setup={setup} view={view} run={run} focus={focus} close={closeDialog}/>}
    {dialog === 'page-break' && <PageBreakDialog engine={engine} report={report} focus={focus} close={closeDialog}/>}
    {dialog === 'furniture-spacing' && setup && <FurnitureDistanceDialog engine={engine} setup={setup} view={view} run={run} focus={focus} close={closeDialog}/>}
    {dialog === 'remove-furniture' && editing && <Modal title={editing === 'header' ? t('Remove header', 'حذف سربرگ') : t('Remove footer', 'حذف پابرگ')}
      description={t('Remove this region from every page. You can undo the change.', 'این بخش از همهٔ صفحه‌ها حذف می‌شود. می‌توانید تغییر را واگرد کنید.')}
      close={closeDialog} closeLabel={t('Close', 'بستن')} restoreFocus={focus}>
      <div className="modal-actions"><Button className="primary" onClick={() => {
        if (run({ type: 'removeHeaderFooter', position: editing, variant: 'default' }, false)) closeDialog();
      }}>{t('Remove', 'حذف')}</Button></div>
    </Modal>}
    {dialog === 'link' && <LinkDialog close={closeDialog} run={run} focus={focus}/>}
  </>;
  const alignment = <div className="toolbar-group">
    {alignments.map(({ align, en, fa, Icon }) => commandButton(t(en, fa), { type: 'setAlignment', align }, <Icon size={16}/>, true))}
  </div>;

  const paper = setup && identifyPaper(setup);
  const landscape = setup?.orientation === 'landscape';
  const pageOptions: Choice[] = Object.entries(paperSizes).map(([label, [width, height]]) => ({
    label, value: label,
    command: { type: 'setPageSetup', pageWidth: landscape ? height : width, pageHeight: landscape ? width : height,
      orientation: landscape ? 'landscape' : 'portrait' },
  }));
  const image = snapshot?.image;
  const table = snapshot?.table;
  const cells = table ? engine.getTableCellSelection() : null;
  const link = snapshot?.formatting && engine.query({ type: 'hyperlinkAt' });

  if (inspector) {
    const textColor = format?.color?.kind === 'hex' ? format.color.value.toUpperCase() : 'auto';
    const mixedColor = format && 'colorMixed' in format && format.colorMixed === true;
    const presets = [
      { label: t('Automatic', 'خودکار'), value: 'auto' },
      { label: t('Black', 'مشکی'), value: '000000' },
      { label: t('Navy', 'سرمه‌ای'), value: '193C69' },
      { label: t('Burgundy', 'زرشکی'), value: '982D45' },
    ];
    const colors = [...presets, ...recentValues('colors').filter(value =>
      /^[A-F0-9]{6}$/.test(value) && !presets.some(option => option.value === value)
    ).map(value => ({ label: '#' + value, value }))];
    const highlight = format?.highlight ?? 'none';
    const mixedHighlight = format && 'highlightMixed' in format && format.highlightMixed === true;
    const mixedLabel = t('Mixed colors', 'رنگ‌های ترکیبی');
    const highlights = [
      { label: t('No Color', 'بدون رنگ'), value: 'none' },
      { label: t('Yellow', 'زرد'), value: 'yellow' },
      { label: t('Cyan', 'فیروزه‌ای'), value: 'cyan' },
      { label: t('Green', 'سبز'), value: 'green' },
      { label: t('Magenta', 'سرخابی'), value: 'magenta' },
      { label: t('Red', 'قرمز'), value: 'red' },
      { label: t('Blue', 'آبی'), value: 'blue' },
      { label: t('Gray', 'خاکستری'), value: 'lightGray' },
    ];
    const recentHighlights = recentValues('highlights');
    highlights.sort((a, b) => {
      const order = (value: string) => value === 'none' ? -1 : recentHighlights.includes(value) ? recentHighlights.indexOf(value) : highlights.length;
      return order(a.value) - order(b.value);
    });
    const definedStyles = engine.getDocumentStyles().filter(style => style.type === 'paragraph');
    return <>
      {image && !image.shapeFormat && <AlphaImageInspector key={image.id} engine={engine} image={image} focus={focus} report={report}/>}
      {table && !image && <section className="inspector-section alpha-object-inspector" aria-label={t('Selected table', 'جدول انتخاب‌شده')}>
        <h3>{t('Table', 'جدول')}</h3>
        <p className="alpha-object-meta">{cells
          ? t(number(cells.cellIds.length) + ' cells selected', number(cells.cellIds.length) + ' خانه انتخاب‌شده')
          : t('Row ' + number(table.rowIndex + 1) + ' of ' + number(table.rows) + ' · Column ' + number(table.columnIndex + 1) + ' of ' + number(table.columns),
            'ردیف ' + number(table.rowIndex + 1) + ' از ' + number(table.rows) + ' · ستون ' + number(table.columnIndex + 1) + ' از ' + number(table.columns))}</p>
        {picker(t('Table actions', 'کارهای جدول'), [
          { label: t('Add row above', 'درج ردیف بالا'), command: { type: 'insertRow', where: 'above' } },
          { label: t('Add row below', 'درج ردیف پایین'), command: { type: 'insertRow', where: 'below' } },
          { label: t('Add column left', 'درج ستون چپ'), command: { type: 'insertColumn', where: 'left' } },
          { label: t('Add column right', 'درج ستون راست'), command: { type: 'insertColumn', where: 'right' } },
          { label: t('Delete row', 'حذف ردیف'), command: { type: 'deleteRow' } },
          { label: t('Delete column', 'حذف ستون'), command: { type: 'deleteColumn' } },
          { label: t('Delete table…', 'حذف جدول…'), action: () => openDialog('delete-table') },
        ])}
        <div className="alpha-object-actions">
          {([
            ['table', t('Select table', 'انتخاب جدول')], ['row', t('Select row', 'انتخاب ردیف')], ['column', t('Select column', 'انتخاب ستون')],
          ] as const).map(([region, label]) => <Button className="secondary" key={region}
            disabled={!engine.can({ type: 'selectTableRegion', region }).ok}
            onPointerDown={event => event.preventDefault()} onClick={() => applyTable({ type: 'selectTableRegion', region })}>
            {label}</Button>)}
          <Button className="secondary" disabled={!engine.can({ type: 'mergeCells' }).ok}
            onPointerDown={event => event.preventDefault()} onClick={() => applyTable({ type: 'mergeCells' })}>{t('Merge cells', 'ادغام خانه‌ها')}</Button>
          <Button className="secondary" disabled={!engine.query({ type: 'splitCellConfig' })}
            onPointerDown={event => event.preventDefault()} onClick={() => openDialog('split-cell')}>{t('Split cell…', 'تقسیم خانه…')}</Button>
        </div>
        <details className="alpha-object-details">
          <summary>{t('Layout and style', 'چیدمان و سبک')}</summary>
          <div className="alpha-object-actions">
            <Button className="secondary" onPointerDown={event => event.preventDefault()} onClick={() => openDialog('table-width')}>
              {t('Table width…', 'عرض جدول…')}</Button>
            <Button className="secondary" disabled={!engine.can({ type: 'toggleHeaderRow' }).ok}
              onPointerDown={event => event.preventDefault()} onClick={() => applyTable({ type: 'toggleHeaderRow' })}>
              {t('Toggle repeating header', 'تغییر تکرار سرستون')}</Button>
          </div>
          {picker(t('Table alignment', 'تراز جدول'), alignments.slice(0, 3).map(({ align, en, fa }) => ({
            label: t(en, fa), command: { type: 'setTableProperties', justification: align as 'left' | 'center' | 'right' },
          })))}
          {picker(t('Cell vertical alignment', 'تراز عمودی خانه'), [
            { label: t('Top', 'بالا'), command: { type: 'setTableCellVerticalAlignment', alignment: 'top' } },
            { label: t('Center', 'وسط'), command: { type: 'setTableCellVerticalAlignment', alignment: 'center' } },
            { label: t('Bottom', 'پایین'), command: { type: 'setTableCellVerticalAlignment', alignment: 'bottom' } },
          ])}
          <div className="alpha-object-actions">
            <Button className="secondary" disabled={!engine.can({ type: 'setCellFill', color: null }).ok}
              onPointerDown={event => event.preventDefault()} onClick={() => openDialog('cell-fill')}>
              {t('Cell background…', 'رنگ زمینهٔ خانه…')}</Button>
            <Button className="secondary" disabled={!engine.can({ type: 'setTableBorders', scope: 'none', target: 'all' }).ok}
              onPointerDown={event => event.preventDefault()} onClick={() => openDialog('table-borders')}>
              {t('Cell borders…', 'کادر خانه‌ها…')}</Button>
          </div>
        </details>
      </section>}
      {link && <section className="inspector-section alpha-object-inspector">
        <h3>{t('Hyperlink', 'پیوند')}</h3>
        <p className="alpha-object-meta"><bdi>{link.href}</bdi></p>
        <Button className="secondary" disabled={!engine.can({ type: 'removeHyperlink' }).ok}
          onPointerDown={event => event.preventDefault()} onClick={() => run({ type: 'removeHyperlink' })}>{t('Remove link', 'حذف پیوند')}</Button>
      </section>}
      <section className="inspector-section"><h3>{t('Typography', 'تایپوگرافی')}</h3>
        {typography}
        <div className="toolbar-group alpha-inspector-tools">
          {commandButton(t('Decrease font size', 'کاهش اندازهٔ قلم'), { type: 'decreaseFontSize' }, <Minus size={14}/>)}
          <Button className="secondary" onPointerDown={event => event.preventDefault()} onClick={() => openDialog('size')}>{t('Exact size…', 'اندازهٔ دقیق…')}</Button>
          {commandButton(t('Increase font size', 'افزایش اندازهٔ قلم'), { type: 'increaseFontSize' }, <Plus size={14}/>)}
        </div>
        <Button className="secondary" onPointerDown={event => event.preventDefault()} onClick={() => openDialog('font')}>{t('Browse and import fonts…', 'مرور و وارد کردن قلم…')}</Button>
        {!!snapshot?.fontSubstitutions?.length && <p className="alpha-font-note">{t('Using fallback fonts for', 'قلم جایگزین برای')} <bdi>{snapshot.fontSubstitutions.join(', ')}</bdi></p>}
        {picker(t('Text color', 'رنگ متن'), colors.map(({ label, value }) => ({
          label, value, command: { type: 'setMarkAttr', mark: 'color', attr: 'val', value },
      })), !mixedColor && colors.some(option => option.value === textColor) ? textColor : '',
        mixedColor ? mixedLabel : '#' + textColor, true)}
        <Button className="secondary" onPointerDown={event => event.preventDefault()} onClick={() => openDialog('color')}>{t('Custom text color…', 'رنگ سفارشی متن…')}</Button>
        {picker(t('Highlight', 'برجسته‌سازی'), highlights.map(({ label, value }) => ({
          label, value, command: { type: 'setMarkAttr', mark: 'highlight', attr: 'val', value },
        })), !mixedHighlight && highlights.some(option => option.value === highlight) ? highlight : '',
        mixedHighlight ? mixedLabel : highlight, true)}
        <div className="alpha-inspector-tools toolbar-group">
          <Button className="secondary" onPointerDown={event => event.preventDefault()} onClick={() => openDialog('highlight')}>{t('Highlight palette…', 'پالت برجسته‌سازی…')}</Button>
          <Button className="secondary" onPointerDown={event => event.preventDefault()} onClick={() => openDialog('spacing')}>{t('Character spacing…', 'فاصلهٔ نویسه‌ها…')}</Button>
        </div>
        <Button className="secondary" disabled={!engine.can({ type: 'clearFormatting' }).ok}
          onPointerDown={event => event.preventDefault()}
          onClick={() => run({ type: 'clearFormatting' })}>{t('Clear formatting', 'پاک کردن قالب‌بندی')}</Button>
      </section>
      <section className="inspector-section"><h3>{t('Paragraph', 'بند')}</h3>{alignment}
        {picker(t('Text direction', 'جهت متن'), [
          { label: t('Right to left', 'راست‌به‌چپ'), value: 'rtl', command: { type: 'setParagraphDirection', direction: 'rtl' } },
          { label: t('Left to right', 'چپ‌به‌راست'), value: 'ltr', command: { type: 'setParagraphDirection', direction: 'ltr' } },
        ], format?.direction ?? '')}
        {picker(t('Paragraph style', 'سبک بند'), definedStyles.map(style => ({
          label: style.name, value: style.styleId, command: { type: 'setParagraphStyle', styleId: style.styleId },
        })), format?.styleId ?? '')}
        <Button className="secondary" onPointerDown={event => event.preventDefault()} onClick={() => openDialog('styles')}>{t('Browse styles…', 'مرور سبک‌ها…')}</Button>
        <div className="toolbar-group alpha-inspector-tools">
          {commandButton(t('Decrease list level or indent', 'کاهش سطح فهرست یا تورفتگی'), { type: 'adjustIndent', direction: 'decrease' }, <ListMinus size={15}/>)}
          {commandButton(t('Increase list level or indent', 'افزایش سطح فهرست یا تورفتگی'), { type: 'adjustIndent', direction: 'increase' }, <ListPlus size={15}/>)}
          <Button className="secondary" onPointerDown={event => event.preventDefault()} onClick={() => openDialog('paragraph')}>{t('Spacing and indents…', 'فاصله و تورفتگی…')}</Button>
        </div>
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
        {picker(t('Paper size', 'اندازهٔ کاغذ'), pageOptions, paper ?? '', setup ?
          '\u2066' + measure(setup.pageWidthTwips, view.unit) + ' × ' + measure(setup.pageHeightTwips, view.unit) + ' ' + view.unit + '\u2069' : undefined)}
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
        <Button className="secondary" disabled={!setup} onClick={() => openDialog('page')}>{t('Custom page setup…', 'تنظیم سفارشی صفحه…')}</Button>
        <Button className="secondary" aria-pressed={view.rulers} onClick={view.toggleRulers}>
          {view.rulers ? t('Hide rulers', 'پنهان کردن خط‌کش‌ها') : t('Show rulers', 'نمایش خط‌کش‌ها')}
        </Button>
        {!editing && <Button className="secondary" onClick={() => openDialog('page-break')}>
          {t('Remove a page break…', 'حذف شکست صفحه…')}
        </Button>}
        <details className="alpha-pagination-settings">
          <summary>{t('Paragraph pagination', 'صفحه‌بندی بند')}</summary>
          {([
            ['keepNext', t('Keep with next', 'همراه بند بعدی')],
            ['keepLines', t('Keep lines together', 'نگه‌داشتن سطرهای بند')],
            ['widowControl', t('Prevent widow and orphan lines', 'جلوگیری از سطر تنها')],
          ] as const).map(([property, label]) => {
            const active = format?.paragraphFlags?.[property];
            const command = { type: 'setParagraphFormat', [property]: active !== true } as const;
            return <Button key={property} className="secondary" disabled={!engine.can(command).ok}
              aria-pressed={active === null ? 'mixed' : Boolean(active)}
              onPointerDown={event => event.preventDefault()} onClick={() => run(command)}>{label}</Button>;
          })}
        </details>
      </section>
      {simpleFurniture && <section className="inspector-section"><h3>{t('Headers and footers', 'سربرگ و پابرگ')}</h3>
        <div className="toolbar-group alpha-inspector-tools">
          <Button className="secondary" aria-pressed={editing === 'header'} onPointerDown={event => event.preventDefault()}
            onClick={() => run({ type: 'editHeaderFooter', position: 'header', variant: 'default' })}>{t('Edit header', 'ویرایش سربرگ')}</Button>
          <Button className="secondary" aria-pressed={editing === 'footer'} onPointerDown={event => event.preventDefault()}
            onClick={() => run({ type: 'editHeaderFooter', position: 'footer', variant: 'default' })}>{t('Edit footer', 'ویرایش پابرگ')}</Button>
        </div>
        {editing && <>
          <Button className="secondary" disabled={!setup} onClick={() => openDialog('furniture-spacing')}>{t('Header and footer spacing…', 'فاصلهٔ سربرگ و پابرگ…')}</Button>
          {picker(t('Insert page field', 'درج فیلد صفحه'), [
            { label: t('Page number', 'شمارهٔ صفحه'), command: { type: 'insertPageField', field: 'PAGE' } },
            { label: t('Total pages', 'تعداد صفحه‌ها'), command: { type: 'insertPageField', field: 'NUMPAGES' } },
            { label: t('Page X of Y', 'صفحهٔ فعلی از کل'), command: { type: 'insertPageField', field: 'PAGE_X_OF_Y' } },
          ])}
          <Button className="secondary" onClick={() => openDialog('remove-furniture')}>{editing === 'header' ? t('Remove header…', 'حذف سربرگ…') : t('Remove footer…', 'حذف پابرگ…')}</Button>
        </>}
      </section>
      }
      {activeDialog}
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
          { label: t('Insert table…', 'درج جدول…'), action: () => openDialog('insert-table') },
          { label: t('Special characters…', 'نویسه‌های ویژه…'), action: () => openDialog('symbols') },
          { label: t('Bookmarks…', 'نشانک‌ها…'), action: () => openDialog('bookmarks') },
          { label: t('Table (2 × 3)', 'جدول (۲ × ۳)'), command: { type: 'insertTable', rows: 2, cols: 3 } },
          { label: t('Bulleted list', 'فهرست نشانه‌دار'), command: { type: 'toggleList', kind: 'bullet' } },
          { label: t('Numbered list', 'فهرست شماره‌دار'), command: { type: 'toggleList', kind: 'ordered' } },
        ])}
        <Button className="secondary" onPointerDown={event => event.preventDefault()} onClick={() => {
          imageTarget.current = engine.getSelectionRange();
          imageInput.current?.click();
        }}>{t('Image', 'تصویر')}</Button>
        <input ref={imageInput} type="file" hidden accept={imageAccept} onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          const range = imageTarget.current ?? engine.getSelectionRange();
          imageTarget.current = null;
          if (!file || imageBusy.current) return;
          const expectedPackageRevision = engine.getDocumentHandle().revision;
          imageBusy.current = true;
          void (async () => {
            try {
              const picture = await readAlphaImage(file);
              if (!picture) throw new Error('Unsupported picture format');
              if (!range || JSON.stringify(range) !== JSON.stringify(engine.getSelectionRange())) {
                report(t('Select where to insert the picture again.', 'محل درج تصویر را دوباره انتخاب کنید.'));
                return;
              }
              const result = await engine.executeImageCommand({ type: 'insertImage', ...picture, expectedPackageRevision });
              report(result.ok ? '' : result.reason ?? t('The image could not be inserted here.', 'تصویر در این محل درج نشد.'));
              focus();
            } catch {
              report(t('Choose a valid PNG, JPEG or GIF image under 10 MB.', 'تصویر معتبر PNG، JPEG یا GIF کوچک‌تر از ۱۰ مگابایت انتخاب کنید.'));
            } finally { imageBusy.current = false; }
          })();
        }}/>
        <Button className="secondary" onPointerDown={event => event.preventDefault()} onClick={() => openDialog('link')}>{t('Link', 'پیوند')}</Button>
      </div>
      {picker(t('Selection', 'انتخاب'), [
        { label: t('Select all', 'انتخاب همه'), command: { type: 'selectAll' } },
      ])}
      {editing && <Button className="secondary" onPointerDown={event => event.preventDefault()}
        onClick={() => run({ type: 'exitHeaderFooter' })}>{editing === 'header' ? t('Done editing header', 'پایان ویرایش سربرگ') : t('Done editing footer', 'پایان ویرایش پابرگ')}</Button>}
      <IconButton label={t('Find and replace', 'یافتن و جایگزینی')} onClick={() => openDialog('find')}><Search size={16}/></IconButton>
    </div>
    {activeDialog}
  </div>;
}

function LinkDialog({ close, run, focus }: { close: () => void; focus: () => void; run: (command: EditorCommand, focus?: boolean) => boolean }) {
  const { t } = useLocale();
  const [address, setAddress] = useState('');
  const [label, setLabel] = useState('');
  const [error, setError] = useState('');
  return <Modal title={t('Insert link', 'درج پیوند')} description={t('Use an HTTPS, HTTP or email address.', 'از نشانی HTTPS، HTTP یا ایمیل استفاده کنید.')}
    close={close} closeLabel={t('Close', 'بستن')} restoreFocus={focus}>
    <form onSubmit={event => {
      event.preventDefault();
      if (!/^(?:https?:\/\/|mailto:)/i.test(address.trim())) setError(t('Enter a supported address.', 'یک نشانی معتبر وارد کنید.'));
      else if (run({ type: 'insertHyperlink', href: address.trim(), text: label || undefined }, false)) close();
      else setError(t('The link could not be inserted here.', 'نتوانستیم پیوند را در این محل درج کنیم.'));
    }}>
      <div className="modal-fields">
        <label>{t('Address', 'نشانی')}<input autoFocus dir="auto" required value={address} onChange={event => setAddress(event.target.value)}/></label>
        <label>{t('Link text', 'متن پیوند')}<input dir="auto" value={label} onChange={event => setLabel(event.target.value)}/></label>
      </div>
      {error && <p className="backup-summary" role="alert">{error}</p>}
      <div className="modal-actions"><Button type="submit" className="primary" disabled={!address}>{t('Insert link', 'درج پیوند')}</Button></div>
    </form>
  </Modal>;
}

function ValueDialog({ label, inputLabel, initial, min, max, step, apply, close, focus }: {
  label: string; inputLabel: string; initial: string; min: number; max: number; step: number;
  apply: (value: string) => boolean; close: () => void; focus: () => void;
}) {
  const { t } = useLocale();
  const [value, setValue] = useState(initial);
  return <Modal title={label} description={t('Apply to the selected text or the caret.', 'برای متن انتخاب‌شده یا مکان‌نما اعمال کنید.')}
    close={close} closeLabel={t('Close', 'بستن')} restoreFocus={focus}>
    <form onSubmit={event => { event.preventDefault(); if (apply(value)) close(); }}>
      <div className="modal-fields"><label>{inputLabel}<input autoFocus type="number" dir="ltr" required value={value}
        min={min} max={max} step={step}
        onChange={event => setValue(event.target.value)}/></label></div>
      <div className="modal-actions"><Button type="submit" className="primary">{t('Apply', 'اعمال')}</Button></div>
    </form>
  </Modal>;
}
