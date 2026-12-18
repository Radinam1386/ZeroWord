import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { ArrowDownToLine, ChevronDown, ChevronUp, FileText, Printer, Save } from 'lucide-react';
import { ContextMenuItem, ContextMenuStart, DocxEditor, DocxEditorContextMenu, useOpenFailure, type DocxEditorRef } from '@docx-editor.dev/react';
import type { Editor as Engine, FontSource, TableInteractionLabelKey } from '@docx-editor.dev/core';
import { createFontSource } from '@docx-editor.dev/core/editor';
import '@docx-editor.dev/core/styles/editor.css';
import './alpha.css';
import { errorMessage, useLocale } from '../app/i18n';
import type { EditorPaletteAction } from '../app/Dialogs';
import { documentLink, library } from '../app/route';
import { inspectAlphaDocx } from '../platform/alpha-docx';
import { DOCX_TYPE, download } from '../platform/files';
import { workspace } from '../storage/workspace';
import { Button, IconButton } from '../ui/components';
import Editor, { type EditorProps } from './Editor';
import { AlphaControls, type AlphaControlState, useAlphaControlState } from './alpha-controls';
import type { LayoutUnit } from './AlphaLayout';
import { AlphaPrintPreview, PagePreviewList } from './AlphaPrint';
import { AlphaRulers, useFitPage } from './AlphaRulers';
import { readLocalFonts } from './alpha-fonts';
import { textActions } from './AlphaFormatting';
import { serializeEditor, useAlphaSave } from './useAlphaSave';

type Props = EditorProps & {
  allowLeave: RefObject<(() => boolean) | null>;
  editorCommands: RefObject<(() => readonly EditorPaletteAction[]) | null>;
};
type Source = Awaited<ReturnType<typeof workspace.editingSource>> & {
  fonts: Awaited<ReturnType<typeof loadFont>>;
  localFonts: readonly FontSource[];
  defaultPageRegions: boolean;
};
let font: ReturnType<typeof loadFont> | undefined;

async function loadFont() {
  const request = await fetch(new URL('./fonts/Vazirmatn-Regular.ttf', document.baseURI));
  if (!request.ok) throw new Error('Could not load Vazirmatn.');
  const result = createFontSource(new Uint8Array(await request.arrayBuffer()), { family: 'Vazirmatn', weight: 400, style: 'normal' });
  if ('failure' in result) throw new Error('The local font was rejected.');
  return { sources: [result.source] };
}

function OpenFailure({ report }: { report: (error: Error) => void }) {
  const { failure } = useOpenFailure();
  useEffect(() => { if (failure) report(new Error('Engine could not open this document.')); }, [failure, report]);
  return null;
}

export default function AlphaEditor(props: Props) {
  const { t } = useLocale();
  const [source, setSource] = useState<Source | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  useEffect(() => {
    if (source || props.record.trashedAt) return;
    let alive = true;
    setFailure(null);
    const pending = workspace.editingSource(props.record.id);
    // Inspect before exposing any original bytes to the editor.
    void pending.then(async input => {
      const { defaultPageRegions } = inspectAlphaDocx(input.bytes);
      font ??= loadFont().catch(error => { font = undefined; throw error; });
      const [fonts, localFonts] = await Promise.all([font, readLocalFonts().catch(() => [])]);
      if (alive) setSource({ ...input, fonts, localFonts, defaultPageRegions });
    }).catch(error => { if (alive) setFailure(error); });
    return () => { alive = false; };
  }, [props.record.id, props.record.trashedAt, source]);

  if (source) return <EditCopy {...props} source={source}/>;
  if (props.record.trashedAt) return <Editor {...props}/>;
  return <Editor {...props} alpha={{ canvas: <div className="file-stage"><div className="file-sheet">
    <div className="workspace-glyph"><FileText size={20}/></div>
    <h1><bdi>{props.record.name}</bdi></h1>
    <p role={failure ? 'alert' : 'status'}>{failure ? errorMessage(failure, t) : t('Opening Alpha copy…', 'در حال باز کردن کپی آلفا…')}</p>
    {failure != null && <Button className="primary" onClick={() => props.actions.download(props.record)}>
      <ArrowDownToLine size={16}/>{t('Download original', 'دانلود فایل اصلی')}
    </Button>}
  </div></div> }}/>;
}

function EditCopy(props: Props & { source: Source }) {
  const { t, number } = useLocale();
  const { source, record, allowLeave, preferences, editorCommands } = props;
  const ref = useRef<DocxEditorRef>(null);
  const engineHost = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [rulers, setRulers] = useState(false);
  const [unit, setUnit] = useState<LayoutUnit>('mm');
  const [fitPage, setFitPage] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [fontSources, setFontSources] = useState(source.localFonts);
  const fonts = useMemo(() => ({ sources: [...fontSources, ...source.fonts.sources] }), [fontSources, source.fonts]);
  function acceptFont(source: FontSource) {
    setFontSources(previous => [...previous.filter(face => face.id !== source.id), source]);
  }
  const [failedToOpen, setFailedToOpen] = useState(false);
  const [commandError, setCommandError] = useState('');
  const [exporting, setExporting] = useState(false);
  const save = useAlphaSave(record.id, source.head, ref, allowLeave);
  const [recovering, setRecovering] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);
  const state = useAlphaControlState(engine, engineHost);
  useFitPage(engine, engineHost, state.snapshot?.pageSetup, fitPage);
  const focus = () => ref.current?.focus();
  const enabled = state.snapshot?.editable && state.snapshot.page.total > 0 && !failedToOpen;

  useEffect(() => {
    if (!engine) return;
    const key = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      const shortcut = event.key.toLowerCase();
      if (shortcut === 's') {
        event.preventDefault();
        if (!event.repeat) void save.save(true);
      }
      if (shortcut === 'p' && enabled && !event.shiftKey) {
        event.preventDefault();
        if (!printing && !event.repeat) setPrinting(true);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [enabled, engine, printing, save.save]);
  useEffect(() => {
    let active = true;
    void workspace.db.recovery.get(record.id).then(
      checkpoint => { if (active) setHasPrevious(!!checkpoint); },
      () => { if (active) setHasPrevious(false); },
    );
    return () => { active = false; };
  }, [record.id, record.currentRevisionId]);

  async function recoverCopy() {
    setRecovering(true);
    try {
      const bytes = await workspace.previousRevision(record.id);
      if (!bytes) throw new Error('No recovery checkpoint.');
      inspectAlphaDocx(bytes);
      const suffix = t(' (recovered)', ' (بازیابی‌شده)');
      const name = record.name.replace(/[\\/]/g, '-').slice(0, 250 - suffix.length) + suffix;
      const [id] = await workspace.importFiles([{ filename: name + '.docx', bytes }], record.folderId);
      location.hash = documentLink(id);
    } catch (error) {
      setCommandError(errorMessage(error, t));
    } finally { setRecovering(false); }
  }

  async function saveCopy() {
    setExporting(true);
    setCommandError('');
    try {
      const bytes = await serializeEditor(ref.current);
      inspectAlphaDocx(bytes);
      download(record.name.replace(/[\\/]/g, '-') + '-alpha-copy.docx', bytes, DOCX_TYPE);
    } catch (error) {
      setCommandError(errorMessage(error, t));
    } finally { setExporting(false); }
  }

  const statusLabels = {
    saved: t('Saved locally', 'ذخیره‌شده روی دستگاه'),
    saving: t('Saving…', 'در حال ذخیره…'),
    unsaved: t('Unsaved changes', 'تغییرات ذخیره‌نشده'),
    conflict: t('Revision conflict', 'تعارض نسخه‌ها'),
    failed: t('Save failed', 'ذخیره ناموفق بود'),
  };
  useEffect(() => {
    if (!engine || !enabled) return;
    editorCommands.current = () => textActions(t).filter(action => engine.can(action.command).ok).map(action => ({
      label: action.label,
      invoke: () => {
        const result = engine.exec(action.command);
        setCommandError(result.ok ? '' : result.reason ?? t('The editor could not complete this action.', 'ویرایشگر نتوانست این کار را انجام دهد.'));
        requestAnimationFrame(() => { engine.focus(); });
      },
    }));
    return () => { editorCommands.current = null; };
  }, [enabled, engine, editorCommands, t]);
  const statistics = state.selectedStatistics ?? state.statistics;
  const zoomPresets = [60, 75, 85, 100, 110, 125, 140, 160];
  const zoomPercent = Math.round((state.snapshot?.zoom ?? 1) * 100);
  const status = <div className="alpha-status">
    <div className="status-counts">
      {state.snapshot?.page.total ? <span>{t('Page', 'صفحه')} {number(state.snapshot.page.current)} / {number(state.snapshot.page.total)}</span> : null}
      {statistics && <><span>{number(statistics.words)} {state.selectedStatistics
        ? t(statistics.words === 1 ? 'word selected' : 'words selected', 'واژهٔ انتخاب‌شده')
        : t(statistics.words === 1 ? 'word' : 'words', 'واژه')}</span>
        <span>{number(statistics.characters)} {state.selectedStatistics
          ? t(statistics.characters === 1 ? 'character selected' : 'characters selected', 'نویسهٔ انتخاب‌شده')
          : t(statistics.characters === 1 ? 'character' : 'characters', 'نویسه')}</span></>}
    </div>
    <span role={save.message || commandError ? 'alert' : 'status'} data-save-state={save.status}>
      {commandError || (save.message ? statusLabels[save.status] + '. ' + save.message
        : enabled ? statusLabels[save.status] : failedToOpen || (engine && state.snapshot && !state.snapshot.editable)
          ? t('Read-only', 'فقط‌خواندنی') : t('Opening…', 'در حال باز کردن…'))}
    </span>
    {engine && state.snapshot && <label className="select-shell alpha-zoom"><span className="sr-only">{t('Zoom', 'بزرگ‌نمایی')}</span>
      <select value={fitPage ? 'page' : state.snapshot.zoomMode?.type === 'fit' ? 'fit' : String(zoomPercent)}
        onChange={event => {
          const value = event.currentTarget.value;
          setFitPage(value === 'page');
          if (value === 'page') return;
          const result = value === 'fit' ? engine.setZoomMode('auto') : engine.setZoom(Number(value) / 100);
          setCommandError(result.ok ? '' : result.reason ?? t('Could not change zoom.', 'بزرگ‌نمایی تغییر نکرد.'));
        }}>
        <option value="fit">{t('Fit width', 'متناسب با عرض')}</option>
        <option value="page">{t('Fit page', 'نمای کامل صفحه')}</option>
        {!fitPage && state.snapshot.zoomMode?.type !== 'fit' && !zoomPresets.includes(zoomPercent) &&
          <option value={zoomPercent}>{number(zoomPercent)}%</option>}
        {zoomPresets.map(value => <option key={value} value={value}>
          {value === 100 ? t('Actual size (100%)', 'اندازهٔ واقعی (۱۰۰٪)') : number(value) + '%'}
        </option>)}
      </select>
    </label>}
  </div>;

  const view = { unit, setUnit, rulers, toggleRulers: () => setRulers(previous => !previous) };
  const controls = engine && enabled ? { engine, state, report: setCommandError, focus, view, fontSources, acceptFont, defaultPageRegions: source.defaultPageRegions } : null;
  const menuLabels: Record<string, string> = {
    'contextMenu.ariaLabel': t('Document context menu', 'منوی متن سند'),
    'contextMenu.cut': t('Cut', 'برش'),
    'contextMenu.copy': t('Copy', 'کپی'),
    'contextMenu.paste': t('Paste', 'چسباندن'),
    'contextMenu.pasteWithoutFormatting': t('Paste without formatting', 'چسباندن بدون قالب‌بندی'),
    'contextMenu.copyFormatting': t('Copy formatting', 'کپی قالب‌بندی'),
    'contextMenu.pasteFormatting': t('Paste formatting', 'چسباندن قالب‌بندی'),
    'contextMenu.delete': t('Delete', 'حذف'),
    'contextMenu.selectAll': t('Select all', 'انتخاب همه'),
  };
  const tableLabel = useMemo(() => {
    const labels: Record<TableInteractionLabelKey, string> = {
      'table.insertRowBelow': t('Insert row below', 'درج ردیف پایین'),
      'table.insertColumnRight': t('Insert column right', 'درج ستون راست'),
      'table.selectTable': t('Select table', 'انتخاب جدول'),
    };
    return (key: TableInteractionLabelKey) => labels[key];
  }, [t]);
  useEffect(() => { engine?.setTableInteractionLabel(tableLabel); }, [engine, tableLabel]);
  const canvas = <>
    {engine && printing && <AlphaPrintPreview engine={engine} host={engineHost} close={() => setPrinting(false)}/>}
    <div className={rulers ? "alpha-engine alpha-engine-rulers" : "alpha-engine"} dir="ltr" ref={engineHost}
      onDoubleClickCapture={event => {
        if (!source.defaultPageRegions &&
          event.target instanceof Element && event.target.closest('[data-docx-hf]')) {
          event.stopPropagation();
          event.preventDefault();
        }
      }}
      onKeyDownCapture={event => {
        if (fitPage && (event.metaKey || event.ctrlKey) && !event.altKey && ['+', '=', '-', '_', '0'].includes(event.key)) {
          setFitPage(false);
        }
      }}>
      <DocxEditor ref={ref} document={source.bytes} fonts={fonts} chrome={false} openFailure={false}
        popups={{ contextMenu: props => <DocxEditorContextMenu {...props}
          t={key => menuLabels[key] ?? (key === 'contextMenu.copyFormattingShortcut' ? '' : props.t?.(key) ?? key)}>
          {engine && state.selectedStatistics && <ContextMenuStart>
            {textActions(t).slice(0, 4).map(({ label, command }) =>
              <ContextMenuItem key={label} label={label} disabled={!engine.can(command).ok} onSelect={() => {
                const result = engine.exec(command);
                setCommandError(result.ok ? '' : result.reason ?? t('The editor could not complete this action.', 'ویرایشگر نتوانست این کار را انجام دهد.'));
              }}/>)}
          </ContextMenuStart>}
        </DocxEditorContextMenu> }}
        onReady={ready => {
          ready.setZoomMode('auto');
          if (preferences.zoom !== 100) ready.setZoom(preferences.zoom / 100);
          setEngine(ready);
        }}
        onChange={change => { if (!change.source) save.edited(); }}>
        <OpenFailure report={() => setFailedToOpen(true)}/>
      </DocxEditor>
      {rulers && engine && state.snapshot && <AlphaRulers engine={engine} host={engineHost} snapshot={state.snapshot} unit={unit}/>}
    </div>
    {(failedToOpen || (engine && state.snapshot && !state.snapshot.editable)) &&
      <div className="alpha-notice" role="alert">{t('This copy could not be opened for editing. Download the original from the toolbar.',
        'این کپی برای ویرایش باز نشد. فایل اصلی را از نوار ابزار دانلود کنید.')}</div>}
  </>;
  return <Editor {...props} alpha={{
    canvas,
    toolbar: controls && <AlphaControls {...controls} />,
    inspector: controls && <>
      <AlphaControls {...controls} inspector />
      {hasPrevious && <section className="inspector-section"><h3>{t('Recovery', 'بازیابی')}</h3>
        <Button className="secondary" disabled={recovering || save.status !== 'saved'} onClick={() => { void recoverCopy(); }}>
          {t('Open previous saved copy', 'باز کردن کپی ذخیره‌شدهٔ قبلی')}
        </Button>
      </section>}
    </>,
    outline: <AlphaOutline state={state} engine={engine} host={engineHost}/>,
    status,
    actions: <><IconButton label={t('Print preview', 'پیش‌نمایش چاپ')} disabled={!enabled}
      onClick={() => setPrinting(true)}><Printer size={16}/></IconButton>
      <IconButton label={t('Save Alpha revision', 'ذخیرهٔ نسخهٔ آلفا')}
      disabled={!enabled || save.status === 'saving' || save.status === 'conflict'}
      onClick={() => { setCommandError(''); void save.save(true); }}><Save size={16}/></IconButton>
      <IconButton label={t('Download edited DOCX copy', 'دانلود کپی ویرایش‌شدهٔ DOCX')}
        disabled={!enabled || exporting} onClick={() => { void saveCopy(); }}><ArrowDownToLine size={16}/></IconButton></>,
    leave: () => { void save.saveBeforeLeaving().then(ok => { if (ok) location.hash = library(); }); },
  }}/>;
}

function AlphaOutline({ state, engine, host }: {
  state: AlphaControlState; engine: Engine | null; host: RefObject<HTMLDivElement | null>;
}) {
  const { t, number } = useLocale();
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const page = state.snapshot?.page;
  const tree = useMemo(() => buildOutline(state.outline), [state.outline]);

  function navigate(blockId: string) {
    if (!engine) return;
    const point = { blockId, offset: 0 };
    const result = engine.exec({ type: 'setSelection', range: { anchor: point, head: point } });
    if (result.ok) engine.scrollToBlock(blockId);
  }

  function renderBranch(branch: readonly OutlineNode[]) {
    return <ol className="alpha-outline">
      {branch.map(({ blockId, text, children }) => {
        const expanded = !collapsed.has(blockId);
        return <li key={blockId}>
          <div className="alpha-outline-row">
            {children.length > 0 && <IconButton label={(expanded ? t('Collapse ', 'جمع کردن ') : t('Expand ', 'باز کردن ')) + text}
              aria-expanded={expanded} onClick={() => setCollapsed(previous => {
                const next = new Set(previous);
                if (expanded) next.add(blockId); else next.delete(blockId);
                return next;
              })}>{expanded ? <ChevronDown size={13}/> : <ChevronUp size={13}/>}</IconButton>}
            <Button className="alpha-outline-heading" aria-current={state.activeHeading === blockId ? 'location' : undefined}
              onClick={() => navigate(blockId)}><bdi>{text}</bdi></Button>
          </div>
          {expanded && children.length > 0 && renderBranch(children)}
        </li>;
      })}
    </ol>;
  }
  return <>
    {page?.total ? <label className="select-shell alpha-page-picker">
      <span className="sr-only">{t('Go to page', 'رفتن به صفحه')}</span>
      <select value={page.current} onChange={event => engine?.scrollToPage(Number(event.currentTarget.value))}>
        {Array.from({ length: page.total }, (_, index) =>
          <option value={index + 1} key={index}>{t('Page', 'صفحه')} {number(index + 1)}</option>)}
      </select>
    </label> : null}
    {engine && page && state.snapshot && <PagePreviewList engine={engine} host={host}
      current={page.current} total={page.total} revision={engine.getDocumentHandle().revision} zoom={state.snapshot.zoom}/>}
    {tree.length ? renderBranch(tree) : <p>{t('Headings appear here.', 'سرفصل‌ها اینجا ظاهر می‌شوند.')}</p>}
  </>;
}

type OutlineNode = AlphaControlState['outline'][number] & { children: OutlineNode[] };
function buildOutline(headings: AlphaControlState['outline']) {
  const roots: OutlineNode[] = [];
  const parentStack: OutlineNode[] = [];
  for (const heading of headings) {
    const node: OutlineNode = { ...heading, children: [] };
    while (parentStack.length && parentStack[parentStack.length - 1].level >= node.level) parentStack.pop();
    const parent = parentStack[parentStack.length - 1];
    (parent ? parent.children : roots).push(node);
    parentStack.push(node);
  }
  return roots;
}
