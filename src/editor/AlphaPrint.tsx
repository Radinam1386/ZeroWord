import { useEffect, useRef, useState, type RefObject } from 'react';
import type { Editor } from '@docx-editor.dev/core';
import { useLocale } from '../app/i18n';
import { Button, Modal } from '../ui/components';
import { prepareFixedSheets } from './print-sheets';
import { alphaScrollport } from './AlphaRulers';

const sheet = '.docx-page[data-page-index]';
const hasPaint = (page: HTMLElement | null): page is HTMLElement => Boolean(page?.querySelector('.docx-page-content'));

function snapshotSheet(page: HTMLElement) {
  const copy = page.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('[data-docx-caret], .docx-cell-selection-rect, .docx-image-selection-overlay, .docx-table-resize-preview')
    .forEach(element => element.remove());
  copy.style.width = page.offsetWidth + 'px';
  copy.style.height = page.offsetHeight + 'px';
  return copy;
}

export function PaintedPageCopy({ source }: { source: HTMLElement }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    const width = parseFloat(source.style.width);
    const height = parseFloat(source.style.height);
    if (!width || !height) return;
    const copy = source.cloneNode(true) as HTMLElement;
    copy.inert = true;
    copy.removeAttribute('contenteditable');
    Object.assign(copy.style, { position: 'absolute', top: '0px', left: '0px', right: 'auto', margin: '0',
      width: width + 'px', height: height + 'px', boxShadow: 'none', transformOrigin: 'top left' });
    host.style.aspectRatio = width + ' / ' + height;
    const fit = () => { copy.style.transform = 'scale(' + host.clientWidth / width + ')'; };
    host.replaceChildren(copy);
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(host);
    return () => { observer.disconnect(); host.replaceChildren(); };
  }, [source]);
  return <div dir="ltr" className="docx-editor docx-preview-surface alpha-painted-copy" ref={ref} aria-hidden="true"/>;
}

export function PagePreviewList({ engine, host, current, total, revision, zoom }: {
  engine: Editor; host: RefObject<HTMLDivElement | null>; current: number; total: number; revision: number; zoom: number;
}) {
  const { t, number } = useLocale();
  const [open, setOpen] = useState(false);
  const [visible, setVisible] = useState<HTMLElement[]>([]);
  useEffect(() => {
    if (!open) return;
    const source = host.current;
    if (!source) return;
    const frame = requestAnimationFrame(() => {
      const first = Math.max(0, Math.min(current - 2, total - 3));
      const next = Array.from({ length: Math.min(total, 3) }, (_, index) =>
        source.querySelector<HTMLElement>(sheet + '[data-page-index="' + (first + index) + '"]'));
      setVisible(next.filter(hasPaint).map(snapshotSheet));
    });
    return () => cancelAnimationFrame(frame);
  }, [open, host, current, total, revision, zoom]);
  if (!total) return null;
  return <details className="alpha-page-previews" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{t('Page previews', 'پیش‌نمایش صفحه‌ها')}</summary>
    {open && <div className="alpha-page-thumbs">
      {visible.map(page => {
        const n = Number(page.dataset.pageIndex) + 1;
        return <Button key={n} aria-current={current === n ? 'page' : undefined}
          aria-label={t('Go to page', 'رفتن به صفحه') + ' ' + number(n)}
          onClick={() => engine.scrollToPage(n)}><PaintedPageCopy source={page}/><span>{number(n)}</span></Button>;
      })}
    </div>}
  </details>;
}

export function AlphaPrintPreview({ engine, host, close }: {
  engine: Editor; host: RefObject<HTMLDivElement | null>; close: () => void;
}) {
  const { t, number } = useLocale();
  const [prepared, setPrepared] = useState<{ pages: HTMLElement[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [index, setIndex] = useState(0);
  useEffect(() => {
    let alive = true;
    const print = document.createElement('div');
    print.id = 'print-pages';
    print.className = 'docx-editor docx-preview-surface alpha-print-pages';
    print.dir = 'ltr';
    const rules = document.createElement('style');
    const resources = new Map<string, Promise<string>>();
    const ownedUrls = new Set<string>();
    const retainImages = async (page: HTMLElement) => {
      await Promise.all(Array.from(page.querySelectorAll('img'), async image => {
        image.loading = 'eager';
        const source = image.src;
        if (source.startsWith('blob:')) {
          // The viewport can release the engine-owned URL as soon as the page scrolls away.
          let url = resources.get(source);
          if (!url) {
            url = fetch(source).then(async response => {
              if (!response.ok) throw new Error('The printable image could not be read.');
              const blob = await response.blob();
              if (!alive) return '';
              const retained = URL.createObjectURL(blob);
              ownedUrls.add(retained);
              return retained;
            });
            resources.set(source, url);
          }
          image.src = await url;
        }
        if (alive) await image.decode();
      }));
    };
    void (async () => {
      try {
        if (engine.getHeaderFooterState()?.editing) {
          const outcome = engine.exec({ type: 'exitHeaderFooter' });
          if (!outcome.ok) throw new Error('The active page region could not be closed.');
        }
        // Saving to memory commits buffered input and resolves field results before copying the paint.
        await engine.save();
        await document.fonts.ready;
        if (!alive) return;
        const setup = engine.snapshot().pageSetup;
        const source = host.current;
        const viewport = source?.querySelector<HTMLElement>(alphaScrollport);
        const count = engine.getTotalPages();
        if (!setup || !source || !viewport || !count) throw new Error('The document has no printable pages.');
        const position = { top: viewport.scrollTop, left: viewport.scrollLeft };
        const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
        const snapshots: HTMLElement[] = [];
        try {
          for (let index = 0; index < count; index++) {
            const selector = sheet + '[data-page-index="' + index + '"]';
            let page = source.querySelector<HTMLElement>(selector);
            // The engine retains layout boxes for offscreen pages and paints their content on reveal.
            if (!hasPaint(page)) {
              if (!engine.scrollToPage(index + 1)) throw new Error('A page could not be revealed.');
              for (let attempt = 0; attempt < 8 && !hasPaint(page); attempt++) {
                await frame();
                if (!alive) return;
                page = source.querySelector<HTMLElement>(selector);
              }
            }
            if (!hasPaint(page)) throw new Error('An unpainted page cannot be printed.');
            const snapshot = snapshotSheet(page);
            await retainImages(snapshot);
            if (!alive) return;
            snapshots.push(snapshot);
            if (index % 10 === 9) {
              await frame();
              if (!alive) return;
            }
          }
        } finally {
          viewport.scrollTo({ ...position, behavior: 'instant' });
        }
        if (!alive) return;
        const width = setup.pageWidthTwips / 20;
        const height = setup.pageHeightTwips / 20;
        prepareFixedSheets(print, rules, snapshots, { width, height, zoom: engine.getZoom() });
        document.head.append(rules);
        document.body.append(print);
        setPrepared({ pages: Array.from(print.querySelectorAll<HTMLElement>(sheet)) });
      } catch {
        if (alive) setFailed(true);
      }
    })();
    return () => {
      alive = false;
      print.remove();
      rules.remove();
      for (const url of ownedUrls) URL.revokeObjectURL(url);
    };
  }, [engine, host]);
  return <Modal title={t('Experimental print preview', 'پیش‌نمایش آزمایشی چاپ')}
    description={t('Use Actual Size in the print dialog. Persian text extraction is still under qualification.',
      'در پنجرهٔ چاپ، اندازهٔ واقعی را انتخاب کنید. استخراج متن فارسی هنوز در دست بررسی است.')}
    close={close} closeLabel={t('Close', 'بستن')} restoreFocus={() => { engine.focus(); }} tone="alpha-print-dialog">
    {failed ? <p role="alert">{t('The sheets could not be prepared. Close the preview and try again after the pages finish loading.',
      'آماده‌سازی صفحه‌ها انجام نشد. پیش‌نمایش را ببندید و پس از بارگذاری صفحه‌ها دوباره تلاش کنید.')}</p>
      : !prepared ? <p role="status">{t('Preparing pages…', 'در حال آماده‌سازی صفحه‌ها…')}</p> : <>
        <label className="select-shell alpha-unit-picker">{t('Preview page', 'صفحهٔ پیش‌نمایش')}
          <select value={index} onChange={event => setIndex(Number(event.target.value))}>
            {prepared.pages.map((_, n) => <option key={n} value={n}>{number(n + 1)} / {number(prepared.pages.length)}</option>)}
          </select>
        </label>
        <div className="alpha-print-sheet-preview"><PaintedPageCopy source={prepared.pages[index]}/></div>
        <div className="modal-actions"><Button className="primary" onClick={() => window.print()}>{t('Print document…', 'چاپ سند…')}</Button></div>
      </>}
  </Modal>;
}
