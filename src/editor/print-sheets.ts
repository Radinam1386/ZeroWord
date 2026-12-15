// Browser print candidate. Each already-paginated sheet gets a separate fragmentainer.
export function prepareFixedSheets(
  host: HTMLElement, stylesheet: HTMLStyleElement, pages: readonly HTMLElement[],
  { width, height, zoom = 1 }: { width: number; height: number; zoom?: number },
) {
  if (![width, height].every(value => Number.isFinite(value) && value > 0)) {
    throw new Error('The document has no usable sheet dimensions.');
  }
  const cssPixelsPerPoint = 4 / 3;
  // Leave less than one millimeter for printer rounding at the bottom and inline edge.
  const sheetWidth = Math.floor(width * cssPixelsPerPoint) - 1;
  const sheetHeight = Math.floor(height * cssPixelsPerPoint) - 2;
  const document = host.ownerDocument;
  const sheets = pages.map(page => {
    const widthPx = page.offsetWidth || parseFloat(page.style.width);
    const heightPx = page.offsetHeight || parseFloat(page.style.height);
    if (!(widthPx > 0) || !(heightPx > 0) || sheetWidth < 1 || sheetHeight < 1) {
      throw new Error('The print preview could not measure a document sheet.');
    }
    const scale = Math.min(1 / zoom, sheetWidth / widthPx, sheetHeight / heightPx);
    if (scale * zoom < 0.99) throw new Error('The rendered sheet does not fit its DOCX page setup.');

    const sheet = document.createElement('div');
    sheet.className = 'print-sheet';
    const copy = page.cloneNode(true) as HTMLElement;
    copy.style.setProperty('--print-scale', String(scale));
    copy.style.setProperty('--print-width', widthPx + 'px');
    copy.style.setProperty('--print-height', heightPx + 'px');
    sheet.append(copy);
    return sheet;
  });
  stylesheet.textContent = `@page { size: ${width}pt ${height}pt; margin: 0; }
    @media print {
      #print-pages > .print-sheet {
        position: relative;
        width: ${sheetWidth}px;
        height: ${sheetHeight}px;
        contain: size layout;
        break-inside: avoid;
        break-after: page;
        print-color-adjust: exact;
        -webkit-print-color-adjust: exact;
      }
      #print-pages > .print-sheet:last-child { break-after: auto; }
      #print-pages > .print-sheet > .docx-page {
        position: absolute !important;
        top: 0 !important;
        left: 0 !important;
        width: var(--print-width) !important;
        height: var(--print-height) !important;
        margin: 0 !important;
        border: 0 !important;
        padding: 0 !important;
        box-shadow: none !important;
        transform: scale(var(--print-scale)) !important;
        transform-origin: top left;
      }
    }`;
  host.replaceChildren(...sheets);
  return { pages: sheets.length, width, height };
}
