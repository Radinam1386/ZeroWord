import { useState, type FormEvent } from 'react';
import type { Editor, EditorCommand, EditorSnapshot } from '@docx-editor.dev/core';
import { useLocale } from '../app/i18n';
import { Button, Modal } from '../ui/components';

import { paperSizes } from './alpha-blank';

export type LayoutUnit = 'mm' | 'cm' | 'in';
export const twipsPerUnit = { mm: 1440 / 25.4, cm: 1440 / 2.54, in: 1440 };
export function measure(twips: number, unit: LayoutUnit) {
  return Number.isFinite(twips) ? String(Number((twips / twipsPerUnit[unit]).toFixed(unit === 'mm' ? 2 : 3))) : '';
}

type Setup = NonNullable<EditorSnapshot['pageSetup']>;
type PageCommand = Extract<EditorCommand, { type: 'setPageSetup' }>;
export type LayoutView = {
  unit: LayoutUnit;
  setUnit: (unit: LayoutUnit) => void;
  rulers: boolean;
  toggleRulers: () => void;
};
type Apply = (command: EditorCommand, returnFocus?: boolean) => boolean;
const edge = 144;

export function validPageSetup(setup: Setup, command: PageCommand) {
  const { pageWidthTwips, pageHeightTwips, marginsTwips, gutterTwips } = setup;
  const swapped = command.orientation !== undefined && command.orientation !== setup.orientation;
  const width = command.pageWidth ?? (swapped ? pageHeightTwips : pageWidthTwips);
  const height = command.pageHeight ?? (swapped ? pageWidthTwips : pageHeightTwips);
  const left = command.marginLeft ?? marginsTwips.left;
  const right = command.marginRight ?? marginsTwips.right;
  const top = command.marginTop ?? marginsTwips.top;
  const bottom = command.marginBottom ?? marginsTwips.bottom;
  return width >= 2 * edge && height >= 2 * edge &&
    width - left - right - (gutterTwips ?? 0) >= edge &&
    height - top - bottom >= edge;
}

export function identifyPaper(setup: Setup) {
  const w = Math.min(setup.pageWidthTwips, setup.pageHeightTwips);
  const h = Math.max(setup.pageWidthTwips, setup.pageHeightTwips);
  return Object.entries(paperSizes).find(([, [a, b]]) => a === w && b === h)?.[0];
}

export function PageSetupDialog({ setup, view, run, focus, close }: {
  setup: Setup; view: LayoutView; run: Apply; focus: () => void; close: () => void;
}) {
  const { t } = useLocale();
  const [values, setValues] = useState({
    width: setup.pageWidthTwips, height: setup.pageHeightTwips, ...setup.marginsTwips,
  });
  const [invalid, setInvalid] = useState(false);
  const { unit, setUnit } = view;
  const fields: { key: keyof typeof values; label: string; max: number }[] = [
    { key: 'width', label: t('Paper width', 'عرض کاغذ'), max: 63360 },
    { key: 'height', label: t('Paper height', 'ارتفاع کاغذ'), max: 63360 },
    { key: 'top', label: t('Top margin', 'حاشیهٔ بالا'), max: 31680 },
    { key: 'bottom', label: t('Bottom margin', 'حاشیهٔ پایین'), max: 31680 },
    { key: 'left', label: t('Left margin', 'حاشیهٔ چپ'), max: 31680 },
    { key: 'right', label: t('Right margin', 'حاشیهٔ راست'), max: 31680 },
  ];

  function submit(event: FormEvent) {
    event.preventDefault();
    const command: PageCommand = { type: 'setPageSetup', pageWidth: values.width, pageHeight: values.height,
      orientation: values.width > values.height ? 'landscape' : 'portrait',
      marginTop: values.top, marginBottom: values.bottom, marginLeft: values.left, marginRight: values.right };
    if (!validPageSetup(setup, command)) { setInvalid(true); return; }
    if (run(command, false)) close();
  }
  return <Modal title={t('Page setup', 'تنظیم صفحه')}
    description={t('Set the physical paper and writable area.', 'اندازهٔ واقعی کاغذ و ناحیهٔ نوشتن را تنظیم کنید.')}
    close={close} closeLabel={t('Close', 'بستن')} restoreFocus={focus} tone="alpha-format-dialog">
    <form onSubmit={submit}>
      <div className="modal-fields">
        <UnitPicker unit={unit} setUnit={setUnit}/>
        <div className="modal-fields alpha-field-grid" key={unit}>
          {fields.map(({ key, label, max }) => <label key={key}>{label}
            <input type="number" dir="ltr" step="any" min={0} required max={measure(max, unit)} defaultValue={measure(values[key], unit)}
              onChange={event => {
                const value = Math.round(event.currentTarget.valueAsNumber * twipsPerUnit[unit]);
                setValues(previous => ({ ...previous, [key]: value }));
                setInvalid(false);
              }}/>
          </label>)}
        </div>
      </div>
      {invalid && <p className="backup-summary" role="alert">{t('Leave room for the text between the margins.', 'بین حاشیه‌ها برای متن فضای کافی بگذارید.')}</p>}
      <div className="modal-actions"><Button type="submit" className="primary">{t('Apply', 'اعمال')}</Button></div>
    </form>
  </Modal>;
}

function UnitPicker({ unit, setUnit }: { unit: LayoutUnit; setUnit: (unit: LayoutUnit) => void }) {
  const { t } = useLocale();
  return <label className="select-shell alpha-unit-picker">{t('Measurement unit', 'واحد اندازه‌گیری')}
    <select value={unit} onChange={event => setUnit(event.target.value as LayoutUnit)}>
      <option value="mm">{t('Millimeters', 'میلی‌متر')}</option>
      <option value="cm">{t('Centimeters', 'سانتی‌متر')}</option>
      <option value="in">{t('Inches', 'اینچ')}</option>
    </select>
  </label>;
}

export function FurnitureDistanceDialog({ engine, setup, view, run, focus, close }: {
  engine: Editor; setup: Setup; view: LayoutView; run: Apply; focus: () => void; close: () => void;
}) {
  const { t } = useLocale();
  const furniture = engine.getHeaderFooterState();
  const [header, setHeader] = useState(furniture?.headerDistanceTwips);
  const [footer, setFooter] = useState(furniture?.footerDistanceTwips);
  const [invalid, setInvalid] = useState(false);
  const { unit, setUnit } = view;
  return <Modal title={t('Header and footer spacing', 'فاصلهٔ سربرگ و پابرگ')}
    description={t('Measure from the edge of the paper.', 'فاصله را از لبهٔ کاغذ اندازه بگیرید.')}
    close={close} closeLabel={t('Close', 'بستن')} restoreFocus={focus} tone="alpha-format-dialog">
    <form onSubmit={event => {
      event.preventDefault();
      if ((header !== undefined && !(header >= 0 && header <= setup.marginsTwips.top)) ||
          (footer !== undefined && !(footer >= 0 && footer <= setup.marginsTwips.bottom))) {
        setInvalid(true); return;
      }
      if (run({ type: 'setHeaderFooterOptions', sectionIndex: 0, headerDistanceTwips: header, footerDistanceTwips: footer }, false)) close();
    }}>
      <div className="modal-fields">
        <UnitPicker unit={unit} setUnit={setUnit}/>
        <div className="modal-fields alpha-field-grid" key={unit}>
          <label>{t('Header from top', 'سربرگ از بالا')}<input type="number" dir="ltr" min={0} step="any"
            defaultValue={header === undefined ? '' : measure(header, unit)}
            onChange={event => { setInvalid(false); setHeader(event.target.value === '' ? undefined : Math.round(event.target.valueAsNumber * twipsPerUnit[unit])); }}/></label>
          <label>{t('Footer from bottom', 'پابرگ از پایین')}<input type="number" dir="ltr" min={0} step="any"
            defaultValue={footer === undefined ? '' : measure(footer, unit)}
            onChange={event => { setInvalid(false); setFooter(event.target.value === '' ? undefined : Math.round(event.target.valueAsNumber * twipsPerUnit[unit])); }}/></label>
        </div>
      </div>
      {invalid && <p role="alert" className="backup-summary">{t('Keep the header and footer within their page margins.', 'سربرگ و پابرگ را در محدودهٔ حاشیهٔ صفحه نگه دارید.')}</p>}
      <div className="modal-actions"><Button type="submit" className="primary" disabled={header === undefined && footer === undefined}>{t('Apply', 'اعمال')}</Button></div>
    </form>
  </Modal>;
}

export function PageBreakDialog({ engine, report, focus, close }: {
  engine: Editor; report: (message: string) => void; focus: () => void; close: () => void;
}) {
  const { t, number } = useLocale();
  // The model's form feed is the single UTF-16 unit for an inline OOXML page break.
  const breaks = engine.getParagraphs().flatMap(({ blockId, text }) =>
    blockId.startsWith('/word/document.xml#') ? Array.from(text.matchAll(/\f/g), match => ({
      blockId, start: match.index, length: 1, expectedText: '\f',
      context: text.slice(Math.max(0, match.index - 48), match.index).trim() ||
        text.slice(match.index + 1, match.index + 49).trim(),
    })) : []);
  const [failed, setFailed] = useState(false);
  return <Modal title={t('Remove a page break', 'حذف شکست صفحه')}
    description={t('Choose the manual break to remove.', 'شکست دستی را برای حذف انتخاب کنید.')}
    close={close} closeLabel={t('Close', 'بستن')} restoreFocus={focus} tone="alpha-format-dialog">
    {breaks.length ? <div className="alpha-choice-list">
      {breaks.map(({ context, ...match }, index) => <Button className="alpha-choice" key={match.blockId + ':' + match.start}
        onClick={() => {
          const outcome = engine.exec({ type: 'replaceMatch', match, text: '' });
          if (outcome.ok && outcome.changed) {
            report('');
            close();
          } else setFailed(true);
        }}>
        <span>{t('Page break', 'شکست صفحه')} {number(index + 1)}
          {context && <> · <bdi>{context}</bdi></>}
        </span>
      </Button>)}
    </div> : <p>{t('This document has no manual page breaks.', 'این سند شکست صفحهٔ دستی ندارد.')}</p>}
    {failed && <p role="alert">{t('The break could not be removed.', 'حذف شکست صفحه انجام نشد.')}</p>}
  </Modal>;
}
