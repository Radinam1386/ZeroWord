import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import type { Editor, EditorCommand, EditorSnapshot, FontSource } from '@docx-editor.dev/core';
import { useLocale } from '../app/i18n';
import { Button, Modal } from '../ui/components';
import { importLocalFont, installedFontAccess, type InstalledFont } from './alpha-fonts';

type Run = (command: EditorCommand, focus?: boolean) => boolean;
const cssFamily = (family: string) => JSON.stringify(family) + ', sans-serif';

export function textActions(t: (english: string, persian: string) => string): { label: string; command: EditorCommand }[] {
  return [
    { label: t('Bold', 'ضخیم'), command: { type: 'toggleMark', mark: 'bold' } },
    { label: t('Italic', 'مورب'), command: { type: 'toggleMark', mark: 'italic' } },
    { label: t('Underline', 'زیرخط'), command: { type: 'toggleMark', mark: 'underline' } },
    { label: t('Clear formatting', 'پاک کردن قالب‌بندی'), command: { type: 'clearFormatting' } },
    { label: t('Increase font size', 'افزایش اندازهٔ قلم'), command: { type: 'increaseFontSize' } },
    { label: t('Decrease font size', 'کاهش اندازهٔ قلم'), command: { type: 'decreaseFontSize' } },
    { label: t('Bulleted list', 'فهرست نشانه‌دار'), command: { type: 'toggleList', kind: 'bullet' } },
    { label: t('Numbered list', 'فهرست شماره‌دار'), command: { type: 'toggleList', kind: 'ordered' } },
    { label: t('Undo', 'واگرد'), command: { type: 'undo' } },
    { label: t('Redo', 'انجام دوباره'), command: { type: 'redo' } },
  ];
}

export function recentValues(key: string) {
  try {
    const values: unknown = JSON.parse(localStorage.getItem('zeroword-alpha-' + key) ?? '[]');
    return Array.isArray(values) ? values.filter((value): value is string => typeof value === 'string').slice(0, 6) : [];
  } catch { return []; }
}

export function rememberValue(key: string, value: string) {
  try {
    localStorage.setItem('zeroword-alpha-' + key,
      JSON.stringify([value, ...recentValues(key).filter(item => item !== value)].slice(0, 6)));
  } catch { /* Recents are optional. */ }
}

const highlightSwatches = [
  ['yellow', 'FFFF00', 'Yellow', 'زرد'], ['green', '00FF00', 'Green', 'سبز'], ['cyan', '00FFFF', 'Cyan', 'فیروزه‌ای'],
  ['magenta', 'FF00FF', 'Magenta', 'سرخابی'], ['blue', '0000FF', 'Blue', 'آبی'], ['red', 'FF0000', 'Red', 'قرمز'],
  ['darkBlue', '000080', 'Dark blue', 'آبی تیره'], ['darkCyan', '008080', 'Dark cyan', 'فیروزه‌ای تیره'],
  ['darkGreen', '008000', 'Dark green', 'سبز تیره'], ['darkMagenta', '800080', 'Dark magenta', 'سرخابی تیره'],
  ['darkRed', '800000', 'Dark red', 'قرمز تیره'], ['darkYellow', '808000', 'Dark yellow', 'زرد تیره'],
  ['darkGray', '808080', 'Dark gray', 'خاکستری تیره'], ['lightGray', 'C0C0C0', 'Light gray', 'خاکستری روشن'],
  ['black', '000000', 'Black', 'مشکی'], ['white', 'FFFFFF', 'White', 'سفید'],
] as const;

export function ColorDialog({ mode, engine, format, run, close }: {
  mode: 'color' | 'highlight'; engine: Editor; format: EditorSnapshot['formatting'] | undefined; run: Run; close: () => void;
}) {
  const { t } = useLocale();
  const isHighlight = mode === 'highlight';
  const clear = isHighlight ? 'none' : 'auto';
  const [hex, setHex] = useState('#' + (format?.color?.kind === 'hex' ? format.color.value : '000000'));
  const active = isHighlight ? format?.highlight : format?.color?.kind === 'hex' ? format.color.value.toUpperCase() : undefined;
  const theme = engine.getDocumentThemeColors();
  const textSwatches = [...new Set([
    ...recentValues('colors').filter(value => /^[0-9A-F]{6}$/.test(value)),
    ...theme.map(color => color.hex.toUpperCase()), '000000', '193C69', '982D45', '3A6857', '74602D', '626C7C', 'FFFFFF',
  ])];
  const recent = recentValues('highlights');
  const palette = isHighlight
    ? [...highlightSwatches].sort((a, b) => Number(recent.includes(b[0])) - Number(recent.includes(a[0])))
      .map(([value, color, english, persian]) => ({ value, color, name: t(english, persian) }))
    : textSwatches.map(color => ({ value: color, color, name: '#' + color }));
  const apply = (value: string) => {
    if (run({ type: 'setMarkAttr', mark: mode, attr: 'val', value }, false)) close();
  };
  return <Modal title={isHighlight ? t('Highlight palette', 'پالت برجسته‌سازی') : t('Custom text color', 'رنگ سفارشی متن')}
    description={t('Choose a color for the selection or the caret.', 'برای متن انتخاب‌شده یا مکان‌نما رنگی انتخاب کنید.')}
    close={close} closeLabel={t('Close', 'بستن')} restoreFocus={() => { engine.focus(); }}>
    <div className="alpha-swatches" role="group" aria-label={t('Color presets', 'رنگ‌های آماده')}>
      {palette.map(({ value, color, name }) => <button type="button" className="alpha-swatch" key={value}
        aria-label={name} title={name} aria-pressed={value === active} style={{ backgroundColor: '#' + color }}
        onClick={() => apply(value)}>{value === active && <Check size={16} aria-hidden/>}</button>)}
    </div>
    <form onSubmit={event => { event.preventDefault(); apply(hex.slice(1).toUpperCase()); }}>
      {!isHighlight && <div className="modal-fields alpha-custom-color">
        <label>{t('Color', 'رنگ')}<input type="color" dir="ltr" value={hex} onChange={event => setHex(event.target.value)}/></label>
      </div>}
      <div className="modal-actions">
        <Button className="secondary" onClick={() => apply(clear)}>{isHighlight ? t('No Color', 'بدون رنگ') : t('Automatic', 'خودکار')}</Button>
        {!isHighlight && <Button type="submit" className="primary">{t('Apply', 'اعمال')}</Button>}
      </div>
    </form>
  </Modal>;
}

type Entry = { id: string; label: string; style?: CSSProperties; detail?: string };

function ChoiceDialog({ title, description, entries, active, choose, close, focus, extra }: {
  title: string; description: string; entries: Entry[]; active?: string;
  choose: (value: string) => void; close: () => void; focus: () => void; extra?: ReactNode;
}) {
  const { t } = useLocale();
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const items = entries.filter(entry => entry.label.toLowerCase().includes(query.trim().toLowerCase()));
  const current = Math.min(cursor, Math.max(items.length - 1, 0));
  const activeRow = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (cursor > 0) activeRow.current?.scrollIntoView({ block: 'nearest' });
  }, [cursor]);
  return <Modal title={title} description={description} close={close} closeLabel={t('Close', 'بستن')} restoreFocus={focus} tone="alpha-format-dialog">
    <div className="modal-fields">
      <label>{t('Search choices', 'جست‌وجوی گزینه‌ها')}<input autoFocus type="search" dir="auto" value={query}
        onChange={event => { setQuery(event.target.value); setCursor(0); }}
        onKeyDown={event => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setCursor(Math.max(0, Math.min(items.length - 1, current + (event.key === 'ArrowDown' ? 1 : -1))));
          } else if (event.key === 'Enter' && items[current]) {
            event.preventDefault();
            choose(items[current].id);
          }
        }}/></label>
    </div>
    <span className="sr-only" aria-live="polite">{items[current]?.label}</span>
    <div className="alpha-choice-list">
      {items.map((entry, index) => <button type="button" ref={index === current ? activeRow : undefined} key={entry.id}
        className={'button alpha-choice' + (index === current ? ' current-command' : '')}
        aria-pressed={entry.id === active} onClick={() => choose(entry.id)}>
        <span style={entry.style} dir="auto">{entry.label}</span>
        {entry.detail && <small>{entry.detail}</small>}
        {entry.id === active && <Check size={14} aria-hidden/>}
      </button>)}
      {!items.length && <p>{t('No matching choices.', 'گزینه‌ای پیدا نشد.')}</p>}
    </div>
    {extra}
  </Modal>;
}

function useFontPreviews(sources: readonly FontSource[]) {
  const [families, setFamilies] = useState<Record<string, string>>({});
  useEffect(() => {
    let active = true;
    const registrations: FontFace[] = [];
    const next: Record<string, string> = {};
    for (const source of sources) {
      const { family, weight, style } = source.request;
      if (next[family] || weight !== 400 || style !== 'normal') continue;
      const alias = 'ZeroWordPreview-' + source.hash.slice(0, 16);
      const face = new FontFace(alias, source.bytes.slice().buffer);
      registrations.push(face);
      void face.load().then(loaded => {
        if (!active) return;
        document.fonts.add(loaded);
        setFamilies(current => ({ ...current, [family]: alias }));
      }).catch(() => {});
      next[family] = alias;
    }
    return () => {
      active = false;
      for (const face of registrations) document.fonts.delete(face);
    };
  }, [sources]);
  return families;
}

export function FontDialog({ engine, format, sources, acceptFont, run, close }: {
  engine: Editor; format: EditorSnapshot['formatting'] | undefined; sources: readonly FontSource[];
  acceptFont: (source: FontSource) => void; run: Run; close: () => void;
}) {
  const { t } = useLocale();
  const [installed, setInstalled] = useState<InstalledFont[]>([]);
  const [recent, setRecent] = useState(() => recentValues('fonts'));
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const previews = useFontPreviews(sources);
  const available = installedFontAccess();
  const families = new Set([...engine.getAvailableFonts(), ...sources.map(source => source.request.family)]);
  const ordered = [...families].sort((a, b) => a.localeCompare(b));
  const entries = [...new Set([...recent.filter(family => families.has(family)), ...ordered])].map(family => ({
    id: family, label: family, style: { fontFamily: cssFamily(previews[family] ?? family) },
    detail: recent.includes(family) ? t('Recent', 'اخیر') : undefined,
  }));
  const installedByName = new Map<string, InstalledFont>();
  for (const face of installed) if (!installedByName.has(face.fullName)) installedByName.set(face.fullName, face);
  const rows = [...entries, ...[...installedByName.values()].map(face => ({
    id: 'installed:' + face.fullName, label: face.fullName, style: { fontFamily: cssFamily(face.family) },
    detail: t('On this device', 'روی این دستگاه'),
  }))];

  async function importFace(load: () => Promise<Blob>) {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      const source = await importLocalFont(await load());
      acceptFont(source);
      rememberValue('fonts', source.request.family);
      setRecent(recentValues('fonts'));
      setMessage(t('Font added to your local library.', 'قلم به کتابخانهٔ محلی اضافه شد.'));
    } catch { setMessage(t('Choose a supported TTF or OTF file under 8 MB, with room in your font library.', 'یک فایل TTF یا OTF پشتیبانی‌شدهٔ زیر ۸ مگابایت انتخاب کنید و فضای کتابخانه را بررسی کنید.')); }
    finally { setBusy(false); }
  }

  return <ChoiceDialog title={t('Typeface', 'قلم')} description={t('Preview a family or add a font you have permission to use.', 'پیش‌نمایش قلم را ببینید یا قلمی را که اجازهٔ استفاده از آن دارید اضافه کنید.')}
    active={format?.fontFamily} entries={rows} close={close} focus={() => { engine.focus(); }} choose={id => {
      const local = id.startsWith('installed:') ? installedByName.get(id.slice(10)) : undefined;
      if (local) { void importFace(() => local.blob()); return; }
      if (!busy && run({ type: 'setMarkAttr', mark: 'fontFamily', attr: 'family', value: id }, false)) {
        rememberValue('fonts', id);
        close();
      }
    }} extra={<>
      <input ref={input} hidden type="file" accept=".ttf,.otf" aria-label={t('Local font file', 'فایل قلم محلی')} onChange={event => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (file) void importFace(async () => file);
      }}/>
      {message && <p role="status" className="backup-summary">{message}</p>}
      <div className="modal-actions alpha-dialog-actions">
        {available && <Button className="secondary" disabled={busy} onClick={() => {
          void available().then(setInstalled).catch(() => setMessage(t('Installed fonts could not be listed. You can import a font file.', 'فهرست قلم‌های نصب‌شده در دسترس نبود. می‌توانید فایل قلم را وارد کنید.')));
        }}>{t('Find installed fonts', 'یافتن قلم‌های نصب‌شده')}</Button>}
        <Button className="secondary" disabled={busy} onClick={() => input.current?.click()}>{t('Import font file', 'وارد کردن فایل قلم')}</Button>
      </div>
    </>}/>;
}

export function StyleDialog({ engine, active, run, close }: { engine: Editor; active?: string; run: Run; close: () => void }) {
  const { t } = useLocale();
  const entries = engine.getDocumentStyles().filter(style => style.type === 'paragraph').map(style => ({
    id: style.styleId, label: style.name, style: {
      fontWeight: style.preview.bold ? 700 : 400,
      fontStyle: style.preview.italic ? 'italic' : 'normal',
      fontSize: style.preview.fontSizePt ? Math.min(24, Math.max(12, style.preview.fontSizePt * 1.15)) : undefined,
      fontFamily: style.preview.fontFamily ? cssFamily(style.preview.fontFamily) : undefined,
    },
  }));
  return <ChoiceDialog title={t('Document styles', 'سبک‌های سند')} description={t('Apply a paragraph style defined in this DOCX.', 'یکی از سبک‌های بندِ تعریف‌شده در این DOCX را اعمال کنید.')}
    entries={entries} active={active} close={close} focus={() => { engine.focus(); }} choose={styleId => {
      if (run({ type: 'setParagraphStyle', styleId }, false)) close();
    }}/>;
}

export function ParagraphDialog({ format, close, focus, run }: {
  format: EditorSnapshot['formatting'] | undefined; close: () => void; focus: () => void; run: Run;
}) {
  const { t } = useLocale();
  const [rule, setRule] = useState(format?.lineSpacing?.rule ?? 'multiple');
  const [spacing, setSpacing] = useState(format?.lineSpacing?.value.toString() ?? '');
  const [changes, setChanges] = useState<Record<string, number | null>>({});
  const [lineEdited, setLineEdited] = useState(false);
  const [problem, setProblem] = useState('');
  const indent = format?.indent;
  function submit(event: FormEvent) {
    event.preventDefault();
    const command: Extract<EditorCommand, { type: 'setParagraphFormat' }> = { type: 'setParagraphFormat', ...changes };
    if (lineEdited) command.lineSpacing = spacing === '' ? null : { rule, value: Number(spacing) };
    if (run(command, false)) close();
    else setProblem(t('The paragraph formatting could not be applied.', 'قالب‌بندی بند اعمال نشد.'));
  }
  const input = (name: keyof Extract<EditorCommand, { type: 'setParagraphFormat' }>, label: string,
    current: number | null | undefined, min: number, asTwips = false) =>
    <label key={name}>{label}<input type="number" step="any" min={min} max="1584" dir="ltr"
      defaultValue={current ?? ''} placeholder={t('Inherited or mixed', 'ارث‌بری یا ترکیبی')}
      onChange={event => {
        const { value, valueAsNumber } = event.currentTarget;
        if (value !== '' && !Number.isFinite(valueAsNumber)) return;
        setChanges(previous => ({ ...previous, [name]: value === '' ? null : asTwips ? Math.round(valueAsNumber * 20) : valueAsNumber }));
      }}/></label>;
  return <Modal title={t('Paragraph formatting', 'قالب‌بندی بند')}
    description={t('Measurements are in points. A negative first-line value creates a hanging indent.', 'اندازه‌ها برحسب پوینت‌اند. مقدار منفی سطر اول، تورفتگی آویزان ایجاد می‌کند.')}
    close={close} closeLabel={t('Close', 'بستن')} restoreFocus={focus} tone="alpha-format-dialog">
    <form onSubmit={submit}>
      <div className="modal-fields alpha-field-grid">
        {input('spaceBeforePt', t('Space before (pt)', 'فاصلهٔ قبل (پوینت)'), format?.spaceBeforePt, 0)}
        {input('spaceAfterPt', t('Space after (pt)', 'فاصلهٔ بعد (پوینت)'), format?.spaceAfterPt, 0)}
        {input('indentLeftTwips', t('Start indent (pt)', 'تورفتگی آغاز (پوینت)'), indent && !indent.mixed.left ? indent.left / 20 : null, -1584, true)}
        {input('indentRightTwips', t('End indent (pt)', 'تورفتگی پایان (پوینت)'), indent && !indent.mixed.right ? indent.right / 20 : null, -1584, true)}
        {input('indentFirstLineTwips', t('First line (pt)', 'سطر اول (پوینت)'), indent && !indent.mixed.firstLine ? indent.firstLine / 20 : null, -1584, true)}
        <label className="select-shell alpha-line-rule">{t('Line spacing rule', 'قاعدهٔ فاصلهٔ سطر')}<select value={rule} onChange={event => {
          setRule(event.target.value as typeof rule); setSpacing(''); setLineEdited(true);
        }}>
          <option value="multiple">{t('Multiple', 'ضریب')}</option>
          <option value="exact">{t('Exactly (pt)', 'دقیق (پوینت)')}</option>
          <option value="atLeast">{t('At least (pt)', 'حداقل (پوینت)')}</option>
        </select></label>
        <label>{t('Line spacing value', 'مقدار فاصلهٔ سطر')}<input type="number" dir="ltr" min=".05" max={rule === 'multiple' ? 132 : 1584}
          step="any" value={spacing} onChange={event => { setSpacing(event.target.value); setLineEdited(true); }}/></label>
      </div>
      {problem && <p role="alert" className="backup-summary">{problem}</p>}
      <div className="modal-actions"><Button type="submit" className="primary" disabled={!lineEdited && !Object.keys(changes).length}>{t('Apply', 'اعمال')}</Button></div>
    </form>
  </Modal>;
}
