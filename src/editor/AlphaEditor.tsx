import { useEffect, useRef, useState, type RefObject } from 'react';
import { ArrowDownToLine, FileText, Save } from 'lucide-react';
import { DocxEditor, useOpenFailure, type DocxEditorRef } from '@docx-editor.dev/react';
import type { Editor as Engine } from '@docx-editor.dev/core';
import { createFontSource } from '@docx-editor.dev/core/editor';
import '@docx-editor.dev/core/styles/editor.css';
import './alpha.css';
import { errorMessage, useLocale } from '../app/i18n';
import { documentLink, library } from '../app/route';
import { inspectAlphaDocx } from '../platform/alpha-docx';
import { DOCX_TYPE, download } from '../platform/files';
import { workspace } from '../storage/workspace';
import { Button, IconButton } from '../ui/components';
import Editor, { type EditorProps } from './Editor';
import { AlphaControls, type AlphaControlState, useAlphaControlState } from './alpha-controls';
import { serializeEditor, useAlphaSave } from './useAlphaSave';

type Props = EditorProps & { allowLeave: RefObject<(() => boolean) | null> };
type Source = Awaited<ReturnType<typeof workspace.editingSource>>;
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
  const [source, setSource] = useState<(Source & { fonts: Awaited<ReturnType<typeof loadFont>> }) | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  useEffect(() => {
    if (source || props.record.trashedAt) return;
    let alive = true;
    setFailure(null);
    const pending = workspace.editingSource(props.record.id);
    // Inspect before exposing any original bytes to the editor.
    void pending.then(async input => {
      inspectAlphaDocx(input.bytes);
      font ??= loadFont().catch(error => { font = undefined; throw error; });
      const fonts = await font;
      if (alive) setSource({ ...input, fonts });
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

function EditCopy(props: Props & { source: Source & { fonts: Awaited<ReturnType<typeof loadFont>> } }) {
  const { t, number } = useLocale();
  const { source, record, allowLeave, preferences } = props;
  const ref = useRef<DocxEditorRef>(null);
  const engineHost = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [failedToOpen, setFailedToOpen] = useState(false);
  const [commandError, setCommandError] = useState('');
  const [exporting, setExporting] = useState(false);
  const save = useAlphaSave(record.id, source.head, ref, allowLeave);
  const [recovering, setRecovering] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);
  const state = useAlphaControlState(engine, engineHost);
  const focus = () => ref.current?.focus();

  useEffect(() => {
    if (!engine) return;
    const key = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.key.toLowerCase() !== 's') return;
      event.preventDefault();
      if (!event.repeat) void save.save(true);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [engine, save.save]);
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
  const enabled = state.snapshot?.editable && state.snapshot.page.total > 0 && !failedToOpen;
  const status = <div className="alpha-status">
    <div className="status-counts">
      {state.snapshot?.page.total ? <span>{t('Page', 'صفحه')} {number(state.snapshot.page.current)} / {number(state.snapshot.page.total)}</span> : null}
      {state.statistics && <><span>{number(state.statistics.words)} {t('words', 'واژه')}</span>
        <span>{number(state.statistics.characters)} {t('characters', 'نویسه')}</span></>}
    </div>
    <span role={save.message || commandError ? 'alert' : 'status'} data-save-state={save.status}>
      {commandError || (save.message ? statusLabels[save.status] + '. ' + save.message
        : enabled ? statusLabels[save.status] : failedToOpen || (engine && state.snapshot && !state.snapshot.editable)
          ? t('Read-only', 'فقط‌خواندنی') : t('Opening…', 'در حال باز کردن…'))}
    </span>
    {engine && state.snapshot && <label className="select-shell alpha-zoom"><span className="sr-only">{t('Zoom', 'بزرگ‌نمایی')}</span>
      <select value={state.snapshot.zoomMode?.type === 'fit' ? 'fit' : String(Math.round(state.snapshot.zoom * 100))}
        onChange={event => {
          const value = event.currentTarget.value;
          const result = value === 'fit' ? engine.setZoomMode('auto') : engine.setZoom(Number(value) / 100);
          setCommandError(result.ok ? '' : result.reason ?? t('Could not change zoom.', 'بزرگ‌نمایی تغییر نکرد.'));
        }}>
        <option value="fit">{t('Fit width', 'متناسب با عرض')}</option>
        {[60, 75, 85, 100, 110, 125, 140, 160].map(value => <option key={value} value={value}>{number(value)}%</option>)}
      </select>
    </label>}
  </div>;

  const controls = engine && enabled ? { engine, state, report: setCommandError, focus } : null;
  const canvas = <>
    <div className="alpha-engine" dir="ltr" ref={engineHost}>
      <DocxEditor ref={ref} document={source.bytes} fonts={source.fonts} chrome={false} openFailure={false}
        onReady={ready => {
          ready.setZoomMode('auto');
          if (preferences.zoom !== 100) ready.setZoom(preferences.zoom / 100);
          setEngine(ready);
        }}
        onChange={change => { if (!change.source) save.edited(); }}>
        <OpenFailure report={() => setFailedToOpen(true)}/>
      </DocxEditor>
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
    outline: <AlphaOutline state={state} engine={engine}/>,
    status,
    actions: <><IconButton label={t('Save Alpha revision', 'ذخیرهٔ نسخهٔ آلفا')}
      disabled={!enabled || save.status === 'saving' || save.status === 'conflict'}
      onClick={() => { setCommandError(''); void save.save(true); }}><Save size={16}/></IconButton>
      <IconButton label={t('Download edited DOCX copy', 'دانلود کپی ویرایش‌شدهٔ DOCX')}
        disabled={!enabled || exporting} onClick={() => { void saveCopy(); }}><ArrowDownToLine size={16}/></IconButton></>,
    leave: () => { void save.saveBeforeLeaving().then(ok => { if (ok) location.hash = library(); }); },
  }}/>;
}

function AlphaOutline({ state, engine }: { state: AlphaControlState; engine: Engine | null }) {
  const { t, number } = useLocale();
  const page = state.snapshot?.page;
  return <>
    {page?.total ? <label className="select-shell alpha-page-picker">
      <span className="sr-only">{t('Go to page', 'رفتن به صفحه')}</span>
      <select value={page.current} onChange={event => engine?.scrollToPage(Number(event.currentTarget.value))}>
        {Array.from({ length: page.total }, (_, index) =>
          <option value={index + 1} key={index}>{t('Page', 'صفحه')} {number(index + 1)}</option>)}
      </select>
    </label> : null}
    {state.outline.length ? <ol className="alpha-outline">
      {state.outline.map(heading => <li key={heading.blockId} style={{ paddingInlineStart: Math.min(heading.level, 5) * 6 }}>
        <Button onClick={() => engine?.scrollToBlock(heading.blockId)}><bdi>{heading.text}</bdi></Button>
      </li>)}
    </ol> : <p>{t('Headings appear here.', 'سرفصل‌ها اینجا ظاهر می‌شوند.')}</p>}
  </>;
}
