import { useEffect, useState, type RefObject } from 'react';
import type { Editor, EditorSnapshot } from '@docx-editor.dev/core';
import { useLocale } from '../app/i18n';
import { measure, twipsPerUnit, type LayoutUnit } from './AlphaLayout';

export const alphaScrollport = ':scope > .docx-editor-one-surface__viewport';
const rail = 24;
type Geometry = { x: number; y: number; width: number; height: number };
type Props = {
  engine: Editor; host: RefObject<HTMLDivElement | null>; snapshot: EditorSnapshot; unit: LayoutUnit;
};

export function AlphaRulers({ engine, host, snapshot, unit }: Props) {
  const { t, number } = useLocale();
  const [geometry, setGeometry] = useState<Geometry | null>(null);
  const numberOfPage = snapshot.page.current;
  const setup = snapshot.pageSetup;
  const zoom = snapshot.zoom;
  useEffect(() => {
    const frame = host.current;
    const scroller = frame?.querySelector(alphaScrollport);
    if (!frame || !scroller) return;
    let pending = 0;
    const read = () => {
      pending = 0;
      const page = scroller.querySelector('.docx-page[data-page-index="' + (numberOfPage - 1) + '"]');
      if (!page) { setGeometry(null); return; }
      const outer = frame.getBoundingClientRect();
      const bounds = page.getBoundingClientRect();
      setGeometry({ x: bounds.left - outer.left - rail, y: bounds.top - outer.top - rail, width: bounds.width, height: bounds.height });
    };
    const update = () => { if (!pending) pending = requestAnimationFrame(read); };
    const observer = new ResizeObserver(update);
    observer.observe(scroller);
    scroller.addEventListener('scroll', update, { passive: true });
    const unbind = engine.on('change', update);
    update();
    return () => {
      observer.disconnect();
      scroller.removeEventListener('scroll', update);
      unbind();
      cancelAnimationFrame(pending);
    };
  }, [engine, host, numberOfPage, setup, zoom]);
  if (!geometry || !setup) return null;
  const { pageWidthTwips, pageHeightTwips, marginsTwips, gutterTwips } = setup;
  const left = marginsTwips.left + (gutterTwips ?? 0);
  const right = pageWidthTwips - marginsTwips.right;
  const format = snapshot.formatting;
  const indent = format?.indent;
  const rtl = indent?.rtl ?? format?.direction === 'rtl';
  const fromStart = (offset: number) => rtl ? right - offset : left + offset;
  const markers: { key: string; label: string; position: number; first?: boolean }[] = [];
  if (indent) {
    if (!indent.mixed.left) markers.push({ key: 'start', label: t('Start indent', 'تورفتگی آغاز'), position: fromStart(indent.left) });
    if (!indent.mixed.right) markers.push({ key: 'end', label: t('End indent', 'تورفتگی پایان'),
      position: rtl ? left + indent.right : right - indent.right });
    if (!indent.mixed.firstLine && !indent.mixed.left) markers.push({ key: 'first', label: t('First line', 'سطر اول'),
      position: fromStart(indent.left + indent.firstLine), first: true });
  }
  for (const stop of format?.tabStops ?? []) markers.push({
    key: 'tab-' + stop.positionTwips, label: t('Tab stop', 'ایستگاه تب'), position: fromStart(stop.positionTwips),
  });
  const unitsPerMajorTick = unit === 'mm' ? 10 : 1;
  const step = twipsPerUnit[unit] * unitsPerMajorTick / 4;

  const ticks = (length: number) => Array.from({ length: Math.floor(length / step) + 1 }, (_, index) => {
    const major = index % 4 === 0;
    return <span key={index} className={'alpha-ruler-tick' + (major ? ' major' : '')}
      style={{ insetInlineStart: (index * step / length * 100) + '%' }}>
      {major && number(index / 4 * unitsPerMajorTick)}
    </span>;
  });
  const scaleLabel = (label: string) => label + ' · ' + unit;
  return <div className="alpha-rulers" dir="ltr">
    <div className="alpha-ruler-corner" aria-hidden>{unit}</div>
    <div className="alpha-ruler-rail horizontal" role="img" aria-label={scaleLabel(t('Horizontal ruler', 'خط‌کش افقی'))}>
      <div className="alpha-ruler-sheet" style={{ left: geometry.x, width: geometry.width }}>
        <span className="alpha-ruler-content" style={{ left: left / pageWidthTwips * 100 + '%', right: marginsTwips.right / pageWidthTwips * 100 + '%' }}/>
        {ticks(pageWidthTwips)}
        {markers.filter(marker => marker.position >= 0 && marker.position <= pageWidthTwips).map(marker =>
          <span key={marker.key} data-ruler-mark={marker.key} className={'alpha-ruler-mark' + (marker.first ? ' first' : '')}
            title={marker.label + ' · ' + measure(marker.position, unit) + ' ' + unit}
            style={{ left: marker.position / pageWidthTwips * 100 + '%' }}/>)}
      </div>
    </div>
    <div className="alpha-ruler-rail vertical" role="img" aria-label={scaleLabel(t('Vertical ruler', 'خط‌کش عمودی'))}>
      <div className="alpha-ruler-sheet" style={{ top: geometry.y, height: geometry.height }}>
        <span className="alpha-ruler-content" style={{ top: marginsTwips.top / pageHeightTwips * 100 + '%',
          bottom: marginsTwips.bottom / pageHeightTwips * 100 + '%' }}/>
        {ticks(pageHeightTwips)}
      </div>
    </div>
  </div>;
}

export function useFitPage(engine: Editor | null, host: RefObject<HTMLDivElement | null>, setup: EditorSnapshot['pageSetup'] | undefined, enabled: boolean) {
  useEffect(() => {
    if (!engine || !setup || !enabled) return;
    const frameElement = host.current;
    const scroller = frameElement?.querySelector<HTMLElement>(alphaScrollport);
    if (!frameElement || !scroller) return;
    let frame = 0;
    const fit = () => {
      frame = 0;
      const style = getComputedStyle(scroller);
      const mount = scroller.querySelector<HTMLElement>('.docx-content-mount');
      const gutter = mount ? parseFloat(getComputedStyle(mount).marginInlineEnd) : 0;
      const width = scroller.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - gutter - 2;
      const viewport = scroller.getBoundingClientRect();
      const visibleHeight = Math.min(scroller.clientHeight, frameElement.getBoundingClientRect().bottom - viewport.top);
      const firstPage = scroller.querySelector('.docx-page[data-page-index="0"]');
      const topInset = firstPage ? firstPage.getBoundingClientRect().top - viewport.top + scroller.scrollTop
        : parseFloat(style.paddingTop);
      const height = visibleHeight - Math.max(topInset, parseFloat(style.paddingTop)) - parseFloat(style.paddingBottom) - 2;
      const scale = Math.max(.1, Math.min(1, width * 15 / setup.pageWidthTwips, height * 15 / setup.pageHeightTwips));
      if (Math.abs(engine.getZoom() - scale) > .001) engine.setZoom(scale);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(fit); };
    const observer = new ResizeObserver(schedule);
    observer.observe(scroller);
    schedule();
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [engine, host, setup, enabled]);
}
