import { useState } from 'react';
import type { Editor, EditorCommand, TableBorderEdgeTarget, TableBorderStyle } from '@docx-editor.dev/core';
import { useLocale } from '../app/i18n';
import { Button, Modal } from '../ui/components';

type Command = (command: EditorCommand, returnFocus?: boolean) => boolean;
type ModalProps = { run: Command; close: () => void; focus: () => void };

export function InsertTableDialog({ run, close, focus }: ModalProps) {
  const { t } = useLocale();
  const [rows, setRows] = useState('3');
  const [cols, setCols] = useState('3');
  const [preview, setPreview] = useState<{ rows: number; cols: number } | null>(null);
  const [failed, setFailed] = useState(false);
  return <Modal title={t('Insert table', 'درج جدول')} description={t('Choose the number of rows and columns.', 'تعداد ردیف‌ها و ستون‌ها را مشخص کنید.')}
    close={close} closeLabel={t('Close', 'بستن')} restoreFocus={focus} tone="alpha-format-dialog">
    <form onSubmit={event => {
      event.preventDefault();
      if (run({ type: 'insertTable', rows: Number(rows), cols: Number(cols) }, false)) close();
      else setFailed(true);
    }}>
      <div className="modal-fields alpha-field-grid">
        <label>{t('Rows', 'ردیف')}<input autoFocus type="number" dir="ltr" min="1" max="40" required value={rows}
          onChange={event => setRows(event.currentTarget.value)}/></label>
        <label>{t('Columns', 'ستون')}<input type="number" dir="ltr" min="1" max="16" required value={cols}
          onChange={event => setCols(event.currentTarget.value)}/></label>
      </div>
      <div className="alpha-table-grid" aria-hidden="true" onPointerLeave={() => setPreview(null)}>
        {Array.from({ length: 48 }, (_, index) => {
          const row = Math.floor(index / 8) + 1;
          const col = index % 8 + 1;
          return <span key={index} data-selected={row <= (preview?.rows ?? Number(rows)) && col <= (preview?.cols ?? Number(cols))}
            onPointerEnter={() => setPreview({ rows: row, cols: col })}
            onClick={() => { setRows(String(row)); setCols(String(col)); setPreview(null); }}/>;
        })}
      </div>
      {failed && <p role="alert">{t('The table could not be inserted here.', 'جدول در این محل درج نشد.')}</p>}
      <div className="modal-actions"><Button type="submit" className="primary">{t('Insert table', 'درج جدول')}</Button></div>
    </form>
  </Modal>;
}

type TableDialogKind = 'split-cell' | 'table-width' | 'table-borders' | 'cell-fill' | 'delete-table';
export type { TableDialogKind };

export function TableEditDialog({ kind, engine, run, focus, close }: ModalProps & { kind: TableDialogKind; engine: Editor }) {
  const { t } = useLocale();
  const [target] = useState(() => tableTarget(engine));
  const [failed, setFailed] = useState(false);
  const [widthType, setWidthType] = useState('pct');
  const [edge, setEdge] = useState<TableBorderEdgeTarget>('all');
  const [style, setStyle] = useState<TableBorderStyle>('single');
  const [color, setColor] = useState('#4b5c72');
  const limits = engine.query({ type: 'splitCellConfig' });
  const setup = engine.getPageSetup();
  const maximum = setup ? (setup.pageWidthTwips - setup.marginsTwips.left - setup.marginsTwips.right - (setup.gutterTwips ?? 0)) / 20 : 1000;
  const titles = {
    'split-cell': t('Split cell', 'تقسیم خانه'),
    'table-width': t('Table width', 'عرض جدول'),
    'table-borders': t('Cell borders', 'کادر خانه‌ها'),
    'cell-fill': t('Cell background', 'رنگ زمینهٔ خانه'),
    'delete-table': t('Delete table', 'حذف جدول'),
  };
  const borderScopes = [
    ['all', t('All edges', 'همهٔ لبه‌ها')], ['outside', t('Outside edges', 'لبه‌های بیرونی')],
    ['inside', t('Inside edges', 'لبه‌های داخلی')], ['top', t('Top', 'بالا')], ['bottom', t('Bottom', 'پایین')],
    ['left', t('Left', 'چپ')], ['right', t('Right', 'راست')],
  ] as const;
  const borderStyles = [
    ['single', t('Solid', 'پیوسته')], ['dashed', t('Dashed', 'خط‌چین')],
    ['dotted', t('Dotted', 'نقطه‌چین')], ['double', t('Double', 'دوتایی')],
  ] as const;
  function apply(command: EditorCommand) {
    if (target === tableTarget(engine) && run(command, false)) close();
    else setFailed(true);
  }
  const tone = kind === 'delete-table' ? t('This removes the table and its contents. You can undo it.', 'جدول و محتوایش حذف می‌شوند. می‌توانید تغییر را واگرد کنید.')
    : t('Apply to the current table selection.', 'برای بخش انتخاب‌شدهٔ جدول اعمال کنید.');
  return <Modal title={titles[kind]} description={tone} close={close} closeLabel={t('Close', 'بستن')}
    restoreFocus={focus} tone="alpha-format-dialog">
    <form onSubmit={event => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      if (kind === 'split-cell') apply({ type: 'splitCell', rows: Number(fields.get('rows')), cols: Number(fields.get('cols')) });
      if (kind === 'table-width') apply(widthType === 'auto' ? { type: 'setTableProperties', widthType: 'auto', width: 0 }
        : { type: 'setTableProperties', widthType, width: Math.round(Number(fields.get('width')) * (widthType === 'pct' ? 50 : 20)) });
      if (kind === 'table-borders') apply({ type: 'setTableBorders', scope: edge, spec: {
        style, size: Math.round(Number(fields.get('size')) * 8), color: { kind: 'hex', value: color.slice(1).toUpperCase() },
      } });
      if (kind === 'cell-fill') apply({ type: 'setCellFill', color: { kind: 'hex', value: color.slice(1).toUpperCase() } });
      if (kind === 'delete-table') apply({ type: 'deleteTable' });
    }}>
      {kind !== 'delete-table' && <div className="modal-fields alpha-field-grid">
        {kind === 'split-cell' && <>
          <label>{t('Rows', 'ردیف')}<input autoFocus name="rows" type="number" min="1" max={limits?.maxRows ?? 1} defaultValue="1" required/></label>
          <label>{t('Columns', 'ستون')}<input name="cols" type="number" min="1" max={limits?.maxCols ?? 1} defaultValue={limits && limits.maxCols > 1 ? 2 : 1} required/></label>
        </>}
        {kind === 'table-width' && <>
          <label>{t('Width unit', 'واحد عرض')}<select value={widthType} onChange={event => setWidthType(event.currentTarget.value)}>
            <option value="pct">{t('Percent of available width', 'درصد عرض موجود')}</option>
            <option value="dxa">{t('Points', 'پوینت')}</option>
            <option value="auto">{t('Automatic', 'خودکار')}</option>
          </select></label>
          {widthType !== 'auto' && <label key={widthType}>{t('Preferred width', 'عرض ترجیحی')}
            <input name="width" type="number" step="any" min="1" max={widthType === 'pct' ? 100 : maximum} required/>
          </label>}
        </>}
        {kind === 'table-borders' && <>
          <label>{t('Edge', 'لبه')}<select value={edge} onChange={event => setEdge(event.currentTarget.value as TableBorderEdgeTarget)}>
            {borderScopes.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select></label>
          <label>{t('Border style', 'نوع خط')}<select value={style} onChange={event => setStyle(event.currentTarget.value as TableBorderStyle)}>
            {borderStyles.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select></label>
          <label>{t('Thickness (pt)', 'ضخامت (پوینت)')}<input name="size" type="number" step=".125" min=".25" max="6" defaultValue="1" required/></label>
        </>}
        {(kind === 'cell-fill' || kind === 'table-borders') &&
          <label>{t('Color', 'رنگ')}<input type="color" value={color} onChange={event => setColor(event.currentTarget.value)}/></label>}
      </div>}
      {failed && <p role="alert">{t('The change could not be applied to this selection.', 'تغییر روی این انتخاب اعمال نشد.')}</p>}
      <div className="modal-actions">
        {kind === 'cell-fill' && <Button className="secondary" onClick={() => apply({ type: 'setCellFill', color: null })}>
          {t('Clear direct fill', 'پاک کردن رنگ مستقیم')}</Button>}
        {kind === 'table-borders' && <Button className="secondary" onClick={() => apply({ type: 'setTableBorders', scope: 'none', target: edge })}>
          {t('Remove border', 'حذف کادر')}</Button>}
        <Button type="submit" className="primary">{kind === 'delete-table' ? t('Delete table', 'حذف جدول') : t('Apply', 'اعمال')}</Button>
      </div>
    </form>
  </Modal>;
}

function tableTarget(engine: Editor) {
  const table = engine.getSelectedTable();
  const cells = engine.getTableCellSelection()?.cellIds;
  return JSON.stringify([engine.getDocumentHandle().revision, table?.blockId, table?.cell, cells]);
}
