import { useRef, useState } from 'react';
import { Image, RotateCw, Trash2 } from 'lucide-react';
import type { Editor, EditorCommand, SelectedImageState } from '@docx-editor.dev/core';
import { useLocale } from '../app/i18n';
import { Button, IconButton, Modal } from '../ui/components';
import { emuToPoints, imageAccept, maximumPictureExtent, pointsToEmu, readAlphaImage, selectedPictureAnchor } from './alpha-images';

type Props = {
  engine: Editor; image: SelectedImageState; report: (message: string) => void; focus: () => void;
};

export function AlphaImageInspector({ engine, image, report, focus }: Props) {
  const { t, number } = useLocale();
  const replacement = useRef<HTMLInputElement>(null);
  const replaceTarget = useRef<number | null>(null);
  const [dialog, setDialog] = useState<'size' | 'crop' | 'description' | 'caption' | null>(null);
  const [busy, setBusy] = useState(false);
  const target = { drawingNodeId: image.id };
  const extent = maximumPictureExtent(engine);
  const intrinsic = image.intrinsic;
  const naturalFits = intrinsic && !engine.getSelectedTable() && image.rotationDegrees === 0 &&
    intrinsic.pixelWidth * 72 / intrinsic.dpiX <= extent.width &&
    intrinsic.pixelHeight * 72 / intrinsic.dpiY <= extent.height;
  const rotation = { type: 'transformImage', ...target, action: 'rotateCW' } as const;
  const removable = { type: 'deleteImage', ...target } as const;
  const reset = { type: 'setImageProperties', ...target, resetToNaturalSize: true } as const;
  const wrapping = {
    inline: t('Inline with text', 'هم‌سطح متن'),
    square: t('Square', 'چهارگوش'),
    topAndBottom: t('Top and bottom', 'بالا و پایین'),
  } as const;

  function run(command: EditorCommand) {
    const result = engine.exec(command);
    report(result.ok ? '' : result.reason ?? t('The picture could not be updated.', 'تصویر به‌روزرسانی نشد.'));
    focus();
  }

  return <section className="inspector-section alpha-object-inspector" aria-label={t('Selected picture', 'تصویر انتخاب‌شده')}>
    <h3>{t('Picture', 'تصویر')}</h3>
    <div className="alpha-object-summary">
      <bdi>{number(emuToPoints(image.widthEmu))} × {number(emuToPoints(image.heightEmu))} pt</bdi>
      <div className="toolbar-group">
        <IconButton label={t('Replace image', 'جایگزینی تصویر')} disabled={busy || image.resourceStatus !== 'ready'}
          onPointerDown={event => event.preventDefault()} onClick={() => {
            replaceTarget.current = engine.getDocumentHandle().revision;
            replacement.current?.click();
          }}><Image size={15}/></IconButton>
        <IconButton label={t('Rotate right', 'چرخش راست')} disabled={!engine.can(rotation).ok || image.rotationDegrees % 180 === 0 &&
          (emuToPoints(image.heightEmu) > extent.width || emuToPoints(image.widthEmu) > extent.height)}
          onPointerDown={event => event.preventDefault()} onClick={() => run(rotation)}><RotateCw size={15}/></IconButton>
        <IconButton label={t('Delete image', 'حذف تصویر')} disabled={!engine.can(removable).ok} onPointerDown={event => event.preventDefault()}
          onClick={() => run(removable)}><Trash2 size={15}/></IconButton>
      </div>
    </div>
    <input type="file" ref={replacement} hidden accept={imageAccept} onChange={event => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = '';
      if (!file) return;
      const expectedPackageRevision = replaceTarget.current ?? engine.getDocumentHandle().revision;
      replaceTarget.current = null;
      setBusy(true);
      void (async () => {
        try {
          const picture = await readAlphaImage(file);
          if (!picture) throw new Error('Unsupported picture format');
          if (engine.getSelectedImage()?.id !== image.id) {
            report(t('Select the picture again before replacing it.', 'پیش از جایگزینی دوباره تصویر را انتخاب کنید.'));
            return;
          }
          const result = await engine.executeImageCommand({ type: 'replaceImage', ...target, expectedPackageRevision,
            data: picture.data, mime: picture.mime });
          report(result.ok ? '' : result.reason ?? t('The picture could not be replaced.', 'تصویر جایگزین نشد.'));
          focus();
        } catch {
          report(t('Choose a valid PNG, JPEG or GIF image under 10 MB.', 'تصویر معتبر PNG، JPEG یا GIF کوچک‌تر از ۱۰ مگابایت انتخاب کنید.'));
        } finally { setBusy(false); }
      })();
    }}/>
    <div className="alpha-object-actions">
      <Button className="secondary" disabled={!image.canResize} onPointerDown={event => event.preventDefault()}
        onClick={() => setDialog('size')}>{t('Picture size…', 'اندازهٔ تصویر…')}</Button>
      <Button className="secondary" disabled={!image.canCrop} onPointerDown={event => event.preventDefault()}
        onClick={() => setDialog('crop')}>{t('Crop…', 'برش…')}</Button>
      <Button className="secondary" onPointerDown={event => event.preventDefault()}
        onClick={() => setDialog('description')}>{t('Alternative text…', 'متن جایگزین…')}</Button>
      {captionTarget(engine) && <Button className="secondary" onPointerDown={event => event.preventDefault()}
        onClick={() => setDialog('caption')}>{t('Add caption…', 'افزودن شرح تصویر…')}</Button>}
      {naturalFits && <Button className="secondary" disabled={!engine.can(reset).ok} onPointerDown={event => event.preventDefault()}
        onClick={() => run(reset)}>{t('Reset size', 'بازنشانی اندازه')}</Button>}
    </div>
    {image.canChangeWrap && !engine.getSelectedTable() && <label className="select-shell alpha-unit-picker">
      {t('Text wrapping', 'چیدمان متن پیرامون تصویر')}
      <select value={image.wrap} onChange={event => {
        const value = event.currentTarget.value;
        if (value === 'inline' || value === 'square' || value === 'topAndBottom')
          run({ type: 'setImageWrapType', ...target, target: value });
      }}>
        {!(image.wrap in wrapping) && <option value={image.wrap} disabled>{t('Imported wrapping', 'چیدمان واردشده')}</option>}
        {Object.entries(wrapping).map(([value, name]) =>
          <option value={value} key={value} disabled={!engine.can({ type: 'setImageWrapType', ...target,
            target: value as keyof typeof wrapping }).ok}>{name}</option>)}
      </select>
    </label>}
    {dialog && <PictureDialog kind={dialog} engine={engine} image={image} focus={focus} close={() => setDialog(null)}/>}
  </section>;
}

function captionTarget(engine: Editor) {
  const anchor = selectedPictureAnchor(engine);
  if (!anchor?.blockId.startsWith('/word/document.xml#') || engine.getSelectedImage()?.wrap !== 'inline' || engine.getSelectedTable()) return null;
  const paragraph = engine.getParagraphText(anchor.blockId);
  const style = engine.getDocumentStyles().find(style => style.type === 'paragraph' && style.styleId.toLowerCase() === 'caption');
  // A dedicated picture paragraph has one inline advance and no other authored text.
  const advances = document.querySelectorAll('.alpha-engine .docx-inline-drawing-advance[data-drawing-paragraph-id="' +
    CSS.escape(anchor.blockId) + '"]');
  if (!paragraph || (paragraph.text !== '' && paragraph.text !== '\uFFFC') || !style ||
    advances.length !== 1 || anchor.offset !== 0) return null;
  return { position: { blockId: anchor.blockId, offset: anchor.offset + 1 }, styleId: style.styleId };
}

function insertCaption(engine: Editor, text: string) {
  const target = captionTarget(engine);
  if (!target || !text || /[\r\n]/.test(text)) return false;
  const { position, styleId } = target;
  const selection = engine.exec({ type: 'setSelection', range: { anchor: position, head: position } });
  if (!selection.ok) return false;
  const historyGroup = engine.beginHistoryGroup();
  const split = engine.exec({ type: 'splitParagraph' }, { historyGroup });
  if (!split.ok || !split.changed) { historyGroup.end(); return false; }
  const style = engine.exec({ type: 'setParagraphStyle', styleId }, { historyGroup });
  const result = style.ok ? engine.exec({ type: 'replaceText', text }, { historyGroup }) : style;
  historyGroup.end();
  if (result.ok && result.changed) return true;
  engine.exec({ type: 'undo' });
  return false;
}

function PictureDialog({ kind, engine, image, close, focus }: Omit<Props, 'report'> & {
  kind: 'size' | 'crop' | 'description' | 'caption'; close: () => void;
}) {
  const { t } = useLocale();
  const [revision] = useState(() => engine.getDocumentHandle().revision);
  const [width, setWidth] = useState(String(emuToPoints(image.widthEmu)));
  const [height, setHeight] = useState(String(emuToPoints(image.heightEmu)));
  const [locked, setLocked] = useState(true);
  const [error, setError] = useState('');
  const extent = maximumPictureExtent(engine);
  const quarterTurn = Math.abs(image.rotationDegrees % 180) === 90;
  const ratio = image.widthEmu / image.heightEmu;
  const titles = {
    size: t('Picture size', 'اندازهٔ تصویر'), crop: t('Crop picture', 'برش تصویر'),
    description: t('Alternative text', 'متن جایگزین'), caption: t('Add caption', 'افزودن شرح تصویر'),
  };

  function update(axis: 'width' | 'height', value: string) {
    if (axis === 'width') setWidth(value);
    else setHeight(value);
    if (!locked || !Number(value)) return;
    if (axis === 'width') setHeight(String(Number((Number(value) / ratio).toFixed(2))));
    else setWidth(String(Number((Number(value) * ratio).toFixed(2))));
  }

  return <Modal title={titles[kind]} description={kind === 'caption'
    ? t('Insert a caption paragraph after this picture.', 'بعد از این تصویر یک بند شرح درج کنید.')
    : t('Apply to the selected picture.', 'برای تصویر انتخاب‌شده اعمال کنید.')}
    close={close} closeLabel={t('Close', 'بستن')} restoreFocus={focus} tone="alpha-format-dialog">
    <form onSubmit={event => {
      event.preventDefault();
      if (engine.getSelectedImage()?.id !== image.id || engine.getDocumentHandle().revision !== revision) {
        setError(t('The picture changed. Close this dialog and select the picture again.', 'تصویر تغییر کرده است. پنجره را ببندید و تصویر را دوباره انتخاب کنید.'));
        return;
      }
      const fields = new FormData(event.currentTarget);
      const crop = { left: Number(fields.get('left')), right: Number(fields.get('right')), top: Number(fields.get('top')), bottom: Number(fields.get('bottom')) };
      if (kind === 'crop' && (crop.left + crop.right >= 100 || crop.top + crop.bottom >= 100)) {
        setError(t('Leave part of the picture visible.', 'بخشی از تصویر را قابل مشاهده نگه دارید.'));
        return;
      }
      const changes = kind === 'size' ? { widthEmu: pointsToEmu(Number(width)), heightEmu: pointsToEmu(Number(height)) }
        : kind === 'crop' ? { crop } : { description: String(fields.get('description') ?? '') };
      const applied = kind === 'caption' ? insertCaption(engine, String(fields.get('caption') ?? '').trim())
        : engine.exec({ type: 'setImageProperties', drawingNodeId: image.id, expectedPackageRevision: revision, ...changes }).ok;
      if (applied) close();
      else setError(t('The change could not be applied.', 'تغییر اعمال نشد.'));
    }}>
      {kind === 'size' && <>
        <div className="modal-fields alpha-field-grid">
          <label>{t('Width (pt)', 'عرض (پوینت)')}<input autoFocus type="number" dir="ltr" min="1"
            max={quarterTurn ? extent.height : extent.width} step="any" required value={width} onChange={event => update('width', event.currentTarget.value)}/></label>
          <label>{t('Height (pt)', 'ارتفاع (پوینت)')}<input type="number" dir="ltr" min="1"
            max={quarterTurn ? extent.width : extent.height} step="any" required value={height} onChange={event => update('height', event.currentTarget.value)}/></label>
        </div>
        <div className="alpha-checks"><label><input type="checkbox" checked={locked} onChange={event => setLocked(event.currentTarget.checked)}/>
          {t('Keep proportions', 'حفظ تناسب')}</label></div>
      </>}
      {kind === 'crop' && <div className="modal-fields alpha-field-grid">
        {([
          ['top', t('Top (%)', 'بالا (درصد)')], ['bottom', t('Bottom (%)', 'پایین (درصد)')],
          ['left', t('Left (%)', 'چپ (درصد)')], ['right', t('Right (%)', 'راست (درصد)')],
        ] as const).map(([edge, label]) => <label key={edge}>{label}<input type="number" name={edge} dir="ltr" min="0" max="99"
          step="any" defaultValue={image.crop[edge]} required/></label>)}
      </div>}
      {kind === 'description' && <div className="modal-fields"><label>{t('Description', 'توضیح')}
        <input autoFocus name="description" dir="auto" maxLength={1024} defaultValue={image.description}/></label></div>}
      {kind === 'caption' && <div className="modal-fields"><label>{t('Caption text', 'متن شرح')}
        <input autoFocus name="caption" dir="auto" maxLength={512} required/></label></div>}
      {error && <p role="alert">{error}</p>}
      <div className="modal-actions"><Button type="submit" className="primary">{t('Apply', 'اعمال')}</Button></div>
    </form>
  </Modal>;
}
