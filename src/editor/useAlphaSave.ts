import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { DocxEditorRef } from '@docx-editor.dev/react';
import { errorMessage, useLocale } from '../app/i18n';
import { WorkspaceError } from '../storage/model';
import { workspace } from '../storage/workspace';

type Status = 'saved' | 'unsaved' | 'saving' | 'conflict' | 'failed';
const debounceMs = 650;

export async function serializeEditor(editor: DocxEditorRef | null) {
  const start = performance.now();
  const bytes = await editor?.save();
  if (!bytes) throw new WorkspaceError('invalid-docx');
  performance.clearMeasures('zeroword:alpha:serialize');
  performance.measure('zeroword:alpha:serialize', { start, end: performance.now() });
  return bytes;
}

export function useAlphaSave(id: string, initialHead: string, editor: RefObject<DocxEditorRef | null>,
  allowLeave: RefObject<(() => boolean) | null>) {
  const { t } = useLocale();
  const [status, setStatus] = useState<Status>('saved');
  const [error, setError] = useState<unknown>(null);
  const head = useRef(initialHead);
  const changed = useRef(0);
  const committed = useRef(0);
  const conflict = useRef(false);
  const inflight = useRef<Promise<boolean> | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const mounted = useRef(true);

  const save = useCallback(function flush(force = false): Promise<boolean> {
    window.clearTimeout(timer.current);
    if (inflight.current) return inflight.current;
    if (!force && changed.current === committed.current) return Promise.resolve(true);
    if (conflict.current) return Promise.resolve(false);
    setStatus('saving');
    setError(null);
    // Saving can synchronously land a queued composition and emit its change event.
    // Capture the counter after that call, before serialization yields to later edits.
    const serialization = serializeEditor(editor.current);
    const snapshot = changed.current;
    const attempt = serialization.then(async bytes => {
      if (snapshot === committed.current) return head.current;
      const start = performance.now();
      const revision = await workspace.commitRevision(id, head.current, bytes);
      performance.clearMeasures('zeroword:alpha:commit');
      performance.measure('zeroword:alpha:commit', { start, end: performance.now() });
      return revision;
    })
      .then(revision => {
        head.current = revision;
        committed.current = snapshot;
        if (mounted.current) {
          setStatus(changed.current === snapshot ? 'saved' : 'unsaved');
          if (changed.current !== snapshot) timer.current = window.setTimeout(() => { void flush(); }, debounceMs);
        }
        return true;
      }, (failure: unknown) => {
        conflict.current = failure instanceof WorkspaceError && failure.code === 'conflict';
        if (mounted.current) {
          setStatus(conflict.current ? 'conflict' : 'failed');
          setError(failure);
        }
        return false;
      }).finally(() => { inflight.current = null; });
    inflight.current = attempt;
    return attempt;
  }, [editor, id]);

  function edited() {
    changed.current++;
    if (conflict.current || inflight.current) return;
    setStatus('unsaved');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { void save(); }, debounceMs);
  }

  async function saveBeforeLeaving() {
    if (editor.current && !await save(true)) return false;
    while (changed.current > committed.current) {
      if (!await save()) return false;
    }
    return true;
  }

  useEffect(() => {
    mounted.current = true;
    const hide = () => {
      if (document.visibilityState === 'hidden' && changed.current > committed.current) void save();
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      mounted.current = false;
      window.clearTimeout(timer.current);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [save]);

  const dirty = status !== 'saved';
  const leaveMessage = t('This Alpha copy has unsaved changes. Leave and discard the unsaved changes?',
    'این کپی آلفا تغییرات ذخیره‌نشده دارد. از آن خارج می‌شوید و تغییرات را کنار می‌گذارید؟');
  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (changed.current === committed.current) return;
      event.preventDefault();
      event.returnValue = true;
    };
    allowLeave.current = () => changed.current === committed.current || window.confirm(leaveMessage);
    window.addEventListener('beforeunload', beforeUnload);
    return () => {
      allowLeave.current = null;
      window.removeEventListener('beforeunload', beforeUnload);
    };
  }, [dirty, allowLeave, leaveMessage]);

  const message = status === 'conflict'
    ? t('Another tab saved this document. Download your edits, then reopen the saved copy.', 'تب دیگری این سند را ذخیره کرده است. تغییرات خود را دانلود و سپس کپی ذخیره‌شده را باز کنید.')
    : status === 'failed' ? errorMessage(error, t) : '';
  return { status, message, edited, save, saveBeforeLeaving };
}
