import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { chromium, firefox, webkit } from 'playwright';
import { serve } from '../prototypes/docx-lab/qual-server.mjs';

const targets = { chrome: [chromium, { channel: 'chrome' }], firefox: [firefox, {}], webkit: [webkit, {}] };
const handover = 'prototypes/docx-lab/public/fixtures/handover-fa-en.docx';
const handoverBytes = await readFile(handover);
const photo = Object.entries(unzipSync(handoverBytes)).find(([name]) => /^word\/media\/.+\.png$/.test(name))[1];
const file = (name, bytes, mimeType = 'image/png') => ({ name, mimeType, buffer: Buffer.from(bytes) });
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const select = (scope, name) => scope.getByRole('combobox', { name, exact: true });
const saved = page => page.locator('[data-save-state=saved]').getByText('Saved locally', { exact: true });
const paint = '.alpha-engine .docx-page';
const tablePaint = page => page.locator(paint + ' .docx-table-fragment').first();
const picture = page => page.locator(paint + ' img').first();
const tableControls = page => page.getByRole('region', { name: 'Selected table' });
const pictureControls = page => page.getByRole('region', { name: 'Selected picture' });
const requested = process.argv.slice(2);
const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
const output = process.env.ZEROWORD_ALPHA_SCREENSHOTS;
const pdf = process.env.ZEROWORD_ALPHA_PDF_DIR;
const register = 'prototypes/docx-lab/results/corpus/register-fa-en.docx';

async function screenshot(page, browser, name) {
  if (browser !== 'chrome' || !output) return;
  await mkdir(output, { recursive: true });
  await page.screenshot({ path: resolve(output, name + '.png'), animations: 'disabled' });
}

async function download(page, label = 'Download edited DOCX copy') {
  const [file] = await Promise.all([page.waitForEvent('download'), button(page, label).first().click()]);
  return readFile(await file.path());
}

async function packageOf(page, bytes = undefined) {
  const zip = unzipSync(bytes ?? await download(page));
  const content = await page.evaluate(({ story, links }) => {
    const w = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const a = 'http://schemas.openxmlformats.org/drawingml/2006/main';
    const wp = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
    const relNS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const parse = xml => {
      const doc = new DOMParser().parseFromString(xml, 'application/xml');
      if (doc.querySelector('parsererror')) throw new Error('Invalid OOXML');
      return doc;
    };
    const main = parse(story);
    const all = (node, name, ns = w) => [...node.getElementsByTagNameNS(ns, name)];
    const val = (node, name, key = 'val') => all(node, name)[0]?.getAttributeNS(w, key) ?? null;
    const text = node => all(node, 't').map(node => node.textContent).join('');
    const rel = Object.fromEntries([...parse(links).documentElement.children].map(node => [
      node.getAttribute('Id'), node.getAttribute('Target'),
    ]));
    return {
      text: text(main),
      tables: all(main, 'tbl').map(table => ({
        grid: all(table, 'gridCol').map(el => el.getAttributeNS(w, 'w')),
        width: [val(table, 'tblW', 'w'), val(table, 'tblW', 'type')],
        align: val(table, 'jc'),
        rtl: all(table, 'bidiVisual').length,
        style: val(table, 'tblStyle'),
        rows: all(table, 'tr').map(row => ({
          header: all(row, 'tblHeader').length,
          height: val(row, 'trHeight'),
          cells: all(row, 'tc').map(cell => ({
            text: text(cell), images: all(cell, 'drawing').length,
            span: val(cell, 'gridSpan'),
            fill: val(cell, 'shd', 'fill'),
            vertical: val(cell, 'vAlign'),
            border: all(cell, 'tcBorders').flatMap(node => [...node.children].map(edge =>
              [edge.localName, edge.getAttributeNS(w, 'val'), edge.getAttributeNS(w, 'sz'), edge.getAttributeNS(w, 'color')])),
          })),
        })),
      })),
      paragraphs: all(main, 'p').map(p => [text(p), val(p, 'pStyle')]),
      bookmarks: all(main, 'bookmarkStart').map(node => node.getAttributeNS(w, 'name')),
      bookmarkEnds: all(main, 'bookmarkEnd').length,
      links: all(main, 'hyperlink').map(node => rel[node.getAttributeNS(relNS, 'id')]),
      images: all(main, 'drawing').map(node => {
        const extent = all(node, 'extent', wp)[0];
        const drawing = all(node, 'anchor', wp)[0];
        const part = rel[all(node, 'blip', a)[0].getAttributeNS(relNS, 'embed')];
        return {
          media: part.startsWith('/') ? part.slice(1) : 'word/' + part,
          width: Number(extent.getAttribute('cx')), height: Number(extent.getAttribute('cy')),
          alt: all(node, 'docPr', wp)[0].getAttribute('descr'),
          cropLeft: all(node, 'srcRect', a)[0]?.getAttribute('l') ?? null,
          rotation: all(node, 'xfrm', a)[0]?.getAttribute('rot') ?? null,
          layout: drawing ? [...drawing.children].find(el => el.localName.startsWith('wrap'))?.localName : 'inline',
          position: drawing ? ['positionH', 'positionV'].map(name => {
            const axis = all(drawing, name, wp)[0];
            return [axis?.getAttribute('relativeFrom'), axis?.textContent];
          }) : null,
        };
      }),
    };
  }, { story: strFromU8(zip['word/document.xml']), links: strFromU8(zip['word/_rels/document.xml.rels']) });
  for (const { media } of content.images) assert.ok(zip[media]?.length, media);
  return { ...content, zip };
}

async function blank(page, url, title) {
  await page.goto(url);
  await button(page, 'New document').click();
  await page.getByLabel('Document title').fill(title);
  await button(page, 'Create DOCX').click();
  await saved(page).waitFor();
}

async function openInsert(page, name) {
  await select(page, 'Insert').selectOption({ label: name + '…' });
  return page.getByRole('dialog', { name, exact: true });
}

async function apply(page, action, dialogName, fill = () => {}) {
  await button(page, action).click();
  const dialog = page.getByRole('dialog', { name: dialogName, exact: true });
  await fill(dialog);
  await button(dialog, 'Apply').click();
  await dialog.waitFor({ state: 'hidden' });
}

function cell(page, row, col) {
  return tablePaint(page).locator('.docx-table-row').nth(row).locator('.docx-table-cell').nth(col);
}

async function writeCell(page, row, col, text) {
  await cell(page, row, col).click();
  await page.keyboard.insertText(text);
  await cell(page, row, col).getByText(text, { exact: true }).waitFor();
}

async function resize(page, row = false) {
  const first = await cell(page, 0, 0).boundingBox();
  const second = await cell(page, row ? 1 : 0, row ? 0 : 1).boundingBox();
  const x = row ? first.x + first.width * .55 : second.x;
  const y = row ? second.y : first.y + first.height / 2;
  await page.mouse.move(x, y);
  const handle = page.locator(row ? '.docx-table-row-divider-handle' : '.docx-table-divider-handle');
  await handle.waitFor();
  await page.mouse.down();
  await page.mouse.move(x + (row ? 0 : 24), y + (row ? 23 : 0), { steps: 6 });
  await page.mouse.up();
}

async function verifyTables(page, name, url) {
  await blank(page, url, 'Receiving and reconciliation');
  const original = await download(page, 'Download original');
  await page.locator(paint + ' .docx-paragraph-fragment').first().click();
  await page.keyboard.insertText('Receiving record — عملیات تحویل ۱۲۳');
  await page.keyboard.press('Enter');
  const tableDialog = await openInsert(page, 'Insert table');
  await tableDialog.getByLabel('Rows').fill('4');
  await tableDialog.getByLabel('Columns').fill('3');
  await button(tableDialog, 'Insert table').click();
  await tableDialog.waitFor({ state: 'hidden' });
  await tablePaint(page).waitFor();
  assert.equal(await tablePaint(page).locator('.docx-table-row').count(), 4);
  await writeCell(page, 0, 0, 'Equipment ID');
  await page.keyboard.press('Tab');
  await tableControls(page).getByText(/Column 2 of 3/).waitFor();
  await page.keyboard.press('Shift+Tab');
  await tableControls(page).getByText(/Column 1 of 3/).waitFor();
  await writeCell(page, 0, 1, 'شرح بازبینی');
  await writeCell(page, 0, 2, 'Disposition');
  await writeCell(page, 1, 0, 'GW-42');
  await writeCell(page, 1, 1, 'بازبینی گیت‌وی ۱۲۳ (West Wing)');
  await writeCell(page, 1, 2, 'Released');
  await cell(page, 0, 0).click();
  await tableControls(page).getByText('Layout and style', { exact: true }).click();
  await button(page, 'Toggle repeating header').click();
  await apply(page, 'Cell background…', 'Cell background', async dialog => {
    await dialog.locator('input[type=color]').fill('#bad6e8');
  });
  await apply(page, 'Cell borders…', 'Cell borders', async dialog => {
    await dialog.getByLabel('Border style').selectOption('dashed');
    await dialog.getByLabel('Thickness (pt)').fill('1.5');
  });
  await select(page, 'Cell vertical alignment').selectOption({ label: 'Center' });
  await apply(page, 'Table width…', 'Table width', async dialog => {
    await dialog.getByLabel('Preferred width').fill('80');
  });
  await select(page, 'Table alignment').selectOption({ label: 'Align center' });
  await apply(page, 'Table width…', 'Table width', async dialog => {
    await dialog.getByLabel('Width unit').selectOption('dxa');
    await dialog.getByLabel('Preferred width').fill('320');
  });
  assert.deepEqual((await packageOf(page)).tables[0].width, ['6400', 'dxa']);
  await apply(page, 'Table width…', 'Table width', dialog => dialog.getByLabel('Width unit').selectOption('auto'));
  assert.deepEqual((await packageOf(page)).tables[0].width, ['0', 'auto']);
  await button(page, 'Undo').click();
  await button(page, 'Undo').click();
  await cell(page, 0, 0).click();
  await button(page, 'Toggle repeating header').click();
  assert.equal((await packageOf(page)).tables[0].rows[0].header, 0);
  await button(page, 'Undo').click();
  await button(page, 'Cell background…').click();
  await button(page.getByRole('dialog', { name: 'Cell background' }), 'Clear direct fill').click();
  assert.equal((await packageOf(page)).tables[0].rows[0].cells[0].fill, null);
  await button(page, 'Undo').click();
  await button(page, 'Cell borders…').click();
  await button(page.getByRole('dialog', { name: 'Cell borders' }), 'Remove border').click();
  assert.ok(!(await packageOf(page)).tables[0].rows[0].cells[0].border.some(edge => edge[1] === 'dashed'));
  await button(page, 'Undo').click();
  let copy = await packageOf(page);
  assert.deepEqual(copy.tables[0].width, ['4000', 'pct']);
  assert.equal(copy.tables[0].align, 'center');
  assert.equal(copy.tables[0].rows[0].header, 1);
  assert.equal(copy.tables[0].rows[0].cells[0].fill, 'BAD6E8');
  assert.equal(copy.tables[0].rows[0].cells[1].fill, null);
  assert.equal(copy.tables[0].rows[0].cells[0].vertical, 'center');
  assert.ok(copy.tables[0].rows[0].cells[0].border.some(edge => edge[1] === 'dashed' && edge[2] === '12'));
  const actions = select(page, 'Table actions');
  await cell(page, 2, 1).click();
  await actions.selectOption({ label: 'Add row above' });
  await actions.selectOption({ label: 'Add row below' });
  await actions.selectOption({ label: 'Delete row' });
  await cell(page, 2, 1).click();
  await actions.selectOption({ label: 'Add column left' });
  await actions.selectOption({ label: 'Add column right' });
  await actions.selectOption({ label: 'Delete column' });
  copy = await packageOf(page);
  assert.equal(copy.tables[0].rows.length, 5);
  assert.equal(copy.tables[0].grid.length, 4);
  assert.match(copy.text, /بازبینی گیت‌وی ۱۲۳ \(West Wing\)/);

  const first = await cell(page, 2, 0).boundingBox();
  const next = await cell(page, 2, 1).boundingBox();
  await page.mouse.move(first.x + 14, first.y + first.height / 2);
  await page.mouse.down();
  await page.mouse.move(next.x + 14, next.y + next.height / 2, { steps: 12 });
  await page.mouse.up();
  await tableControls(page).getByText('2 cells selected', { exact: true }).waitFor();
  await screenshot(page, name, 'table-selection');
  await button(page, 'Merge cells').click();
  assert.equal((await packageOf(page)).tables[0].rows[2].cells[0].span, '2');
  await cell(page, 2, 0).click();
  await apply(page, 'Split cell…', 'Split cell');
  assert.equal((await packageOf(page)).tables[0].rows[2].cells.length, 4);

  const start = await packageOf(page);
  const started = performance.now();
  await resize(page);
  const resizeMs = performance.now() - started;
  const afterWidth = await packageOf(page);
  assert.notDeepEqual(afterWidth.tables[0].grid, start.tables[0].grid);
  await resize(page, true);
  assert.ok((await packageOf(page)).tables[0].rows[0].height);
  await cell(page, 0, 0).click();
  await button(page, 'Select row').click();
  await tableControls(page).getByText('4 cells selected', { exact: true }).waitFor();
  await cell(page, 1, 0).click();
  await button(page, 'Select column').click();
  await tableControls(page).getByText('5 cells selected', { exact: true }).waitFor();
  await button(tableControls(page), 'Select table').click();
  await tableControls(page).getByText('20 cells selected', { exact: true }).waitFor();
  await page.keyboard.press('Escape');
  await cell(page, 1, 0).click();
  await actions.selectOption({ label: 'Delete table…' });
  const remove = page.getByRole('dialog', { name: 'Delete table', exact: true });
  await button(remove, 'Delete table').click();
  await tablePaint(page).waitFor({ state: 'detached' });
  assert.equal((await packageOf(page)).tables.length, 0);
  await button(page, 'Undo').click();
  await tablePaint(page).waitFor();
  await button(page, 'Redo').click();
  await tablePaint(page).waitFor({ state: 'detached' });
  await button(page, 'Undo').click();
  const committed = await packageOf(page);
  await button(page, 'Save Alpha revision').click();
  await saved(page).waitFor();
  await page.reload();
  await saved(page).waitFor();
  assert.deepEqual((await packageOf(page)).tables, committed.tables);
  assert.deepEqual(await download(page, 'Download original'), original);
  return { resizeMs };
}

async function selectPicture(page) {
  if (!await pictureControls(page).isVisible()) await picture(page).click();
  await pictureControls(page).waitFor();
}

async function verifyPictures(page, name, url) {
  await blank(page, url, 'Asset handover');
  const original = await download(page, 'Download original');
  const editable = page.locator(paint + ' .docx-paragraph-fragment').first();
  await editable.click();
  const start = performance.now();
  await page.locator('.format-bar input[accept^="image/png"]').setInputFiles(file('Operations diagram.png', photo));
  await picture(page).waitFor();
  const imageMs = performance.now() - start;
  await selectPicture(page);
  const inspector = pictureControls(page);
  await inspector.waitFor();
  await apply(page, 'Picture size…', 'Picture size', async dialog => {
    await dialog.getByLabel('Width (pt)').fill('200');
  });
  const sizeBaseline = (await packageOf(page)).images[0];
  const corner = page.locator('.alpha-engine .docx-image-selection-overlay__handle').nth(4);
  const box = await corner.boundingBox();
  assert.ok(box);
  const resizeStarted = performance.now();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 22, box.y + box.height / 2 + 8, { steps: 6 });
  await page.mouse.up();
  const pictureResizeMs = performance.now() - resizeStarted;
  assert.notEqual((await packageOf(page)).images[0].width, sizeBaseline.width);
  await button(page, 'Undo').click();
  await selectPicture(page);
  await apply(page, 'Alternative text…', 'Alternative text', async dialog => {
    await dialog.getByLabel('Description').fill('نمودار بررسی تجهیزات — West Wing');
  });
  await apply(page, 'Crop…', 'Crop picture', dialog => dialog.getByLabel('Left (%)').fill('5'));
  await button(inspector, 'Rotate right').click();
  let copy = await packageOf(page);
  assert.equal(copy.images[0].width, 2540000);
  assert.equal(copy.images[0].rotation, '5400000');
  assert.equal(copy.images[0].cropLeft, '5000');
  assert.equal(copy.images[0].alt, 'نمودار بررسی تجهیزات — West Wing');
  assert.deepEqual(Buffer.from(copy.zip[copy.images[0].media]), Buffer.from(photo));
  await button(page, 'Undo').click();
  await selectPicture(page);
  await select(page, 'Text wrapping').selectOption('square');
  copy = await packageOf(page);
  assert.equal(copy.images[0].layout, 'wrapSquare');
  assert.ok(copy.images[0].position.every(axis => axis[0] && axis[1] !== undefined));
  const square = copy.images[0];
  await select(page, 'Orientation').selectOption('landscape');
  await select(page, 'Page margins').selectOption('720');
  await saved(page).waitFor();
  await page.reload();
  await saved(page).waitFor();
  assert.deepEqual((await packageOf(page)).images[0], square);
  await select(page, 'Orientation').selectOption('portrait');
  await select(page, 'Page margins').selectOption('1440');
  await selectPicture(page);
  await select(page, 'Text wrapping').selectOption('topAndBottom');
  assert.equal((await packageOf(page)).images[0].layout, 'wrapTopAndBottom');
  await selectPicture(page);
  await select(page, 'Text wrapping').selectOption('inline');
  await selectPicture(page);
  await apply(page, 'Add caption…', 'Add caption', dialog => dialog.getByLabel('Caption text').fill('شکل ۱. زنجیرهٔ بررسی تجهیزات'));
  assert.ok((await packageOf(page)).paragraphs.some(([text, style]) => text === 'شکل ۱. زنجیرهٔ بررسی تجهیزات' && style === 'Caption'));
  await button(page, 'Undo').click();
  assert.ok(!(await packageOf(page)).text.includes('زنجیرهٔ بررسی تجهیزات'));
  await button(page, 'Redo').click();

  await selectPicture(page);
  await screenshot(page, name, 'picture-inspector');
  const replacement = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 80;
    const context = canvas.getContext('2d');
    context.fillStyle = '#4d617a';
    context.fillRect(0, 0, 160, 80);
    context.fillStyle = '#e1c181';
    context.fillRect(12, 12, 60, 56);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await inspector.locator('input[type=file]').setInputFiles(file('Revision sample.png', Buffer.from(replacement, 'base64')));
  await page.waitForFunction(() => document.querySelector('.alpha-engine .docx-page img')?.naturalWidth === 160);
  copy = await packageOf(page);
  assert.deepEqual(Buffer.from(copy.zip[copy.images[0].media]), Buffer.from(replacement, 'base64'));
  assert.equal(copy.images[0].width, 2540000);
  await selectPicture(page);
  await button(inspector, 'Reset size').click();
  assert.equal((await packageOf(page)).images[0].width, 1524000);
  await button(page, 'Undo').click();
  await selectPicture(page);
  await button(inspector, 'Delete image').click();
  await picture(page).waitFor({ state: 'detached' });
  assert.equal((await packageOf(page)).images.length, 0);
  await button(page, 'Undo').click();
  await picture(page).waitFor();

  const paragraph = page.locator(paint + ' .docx-paragraph-fragment').filter({ hasText: 'زنجیرهٔ بررسی تجهیزات' }).first();
  await paragraph.click();
  await page.keyboard.press('End');
  const symbols = await openInsert(page, 'Special characters');
  await button(symbols, 'Non-breaking space').click();
  const bookmarks = await openInsert(page, 'Bookmarks');
  await bookmarks.getByLabel('New bookmark name').fill('Receiving_2026');
  await button(bookmarks, 'Add bookmark').click();
  copy = await packageOf(page);
  assert.ok(copy.text.includes('\u00a0'));
  assert.ok(copy.bookmarks.includes('Receiving_2026') && copy.bookmarkEnds);
  const existing = await openInsert(page, 'Bookmarks');
  await existing.getByLabel('Existing bookmarks').selectOption('Receiving_2026');
  await button(existing, 'Go to bookmark').click();
  const removeMark = await openInsert(page, 'Bookmarks');
  await removeMark.getByLabel('Existing bookmarks').selectOption('Receiving_2026');
  await button(removeMark, 'Remove bookmark').click();
  assert.ok(!(await packageOf(page)).bookmarks.includes('Receiving_2026'));
  await button(page, 'Undo').click();
  await button(page, 'Save Alpha revision').click();
  await saved(page).waitFor();
  const serialized = await packageOf(page);
  await page.reload();
  await saved(page).waitFor();
  const reopened = await packageOf(page);
  assert.deepEqual(reopened.images, serialized.images);
  assert.deepEqual(reopened.paragraphs, serialized.paragraphs);
  assert.deepEqual(await download(page, 'Download original'), original);
  return { imageMs, pictureResizeMs };
}

async function pasteOrDrop(page, operation) {
  const count = await page.locator(paint + ' img').count();
  await page.locator(paint + ' .docx-paragraph-fragment').last().click();
  const delivery = await page.evaluate(({ operation, bytes, mod }) => {
    const target = document.querySelector('.alpha-engine .docx-pages[contenteditable=true]');
    const last = Array.from(target.querySelectorAll('.docx-paragraph-fragment')).at(-1);
    const rect = last.getBoundingClientRect();
    const data = new DataTransfer();
    data.items.add(new File([Uint8Array.from(bytes)], operation + '.png', { type: 'image/png' }));
    if (operation === 'paste') {
      const event = new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true });
      // Some browser automation builds discard the constructor's file transfer. Supply the
      // identical synthetic payload through the event's clipboardData in that case.
      const nativeConstructor = event.clipboardData?.files.length === 1;
      if (!nativeConstructor) Object.defineProperty(event, 'clipboardData', { value: data });
      target.dispatchEvent(event);
      return { nativeConstructor, files: event.clipboardData?.files.length, prevented: event.defaultPrevented };
    } else {
      target.dispatchEvent(new DragEvent('drop', {
        dataTransfer: data, bubbles: true, cancelable: true,
        clientX: rect.left + 5, clientY: rect.top + 6, metaKey: mod === 'Meta',
      }));
    }
  }, { operation, bytes: Array.from(photo), mod });
  if (operation === 'paste') {
    assert.equal(delivery.files, 1);
    console.log('synthetic image clipboard', JSON.stringify(delivery));
  }
  await page.waitForFunction(count => document.querySelectorAll('.alpha-engine .docx-page img').length > count, count);
}

async function verifyFormatsAndLinks(page, url) {
  await blank(page, url, 'Document references and graphics');
  const localImage = page.locator('.format-bar input[accept^="image/png"]');
  const paragraphs = page.locator(paint + ' .docx-paragraph-fragment');
  await paragraphs.first().click();
  await localImage.setInputFiles(file('Invalid.png', Buffer.from('not image data')));
  await page.getByRole('alert').getByText(/Choose a valid PNG, JPEG or GIF/).waitFor();
  assert.equal((await packageOf(page)).images.length, 0);
  await paragraphs.first().click();
  for (const [index, label] of ['Equipment diagram', 'Diagram legend', 'Document reference'].entries()) {
    if (index) await page.keyboard.press('Enter');
    await page.keyboard.insertText(label);
  }
  const jpeg = await page.evaluate(async bytes => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(bytes)], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext('2d').drawImage(bitmap, 0, 0);
    bitmap.close();
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
  }, Array.from(photo));
  const gif = Buffer.from('R0lGODdhEAAQAIEAAOHBgU1hegAAAAAAACwAAAAAEAAQAEAIMAABCBxIsGDBAAgTIjQoUKFChhAjSjToMCHEigsnatzI8SDGix8ZYgwAsmLHkwUDAgA7', 'base64');
  const imageTypes = [file('Equipment.jpg', Buffer.from(jpeg, 'base64'), 'image/jpeg'), file('Legend.gif', gif, 'image/gif')];
  for (const [index, image] of imageTypes.entries()) {
    await paragraphs.filter({ hasText: index === 0 ? 'Equipment diagram' : 'Diagram legend' }).first().click();
    await page.keyboard.press('End');
    await localImage.setInputFiles(image);
    await page.waitForFunction(count => document.querySelectorAll('.alpha-engine .docx-page img').length === count, index + 1);
    const stored = await packageOf(page);
    assert.ok(stored.images.some(item => Buffer.from(stored.zip[item.media]).equals(image.buffer)));
  }
  await paragraphs.filter({ hasText: 'Document reference' }).first().click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await button(page, 'Link').click();
  const dialog = page.getByRole('dialog', { name: 'Insert link' });
  await dialog.getByLabel('Address').fill('https://example.org/equipment');
  await dialog.getByLabel('Link text').fill('راهنمای Equipment');
  await button(dialog, 'Insert link').click();
  await dialog.waitFor({ state: 'hidden' });
  let stored = await packageOf(page);
  assert.ok(stored.links.includes('https://example.org/equipment'));
  await paragraphs.filter({ hasText: 'راهنمای Equipment' }).first().click();
  await button(page, 'Remove link').click();
  stored = await packageOf(page);
  assert.equal(stored.links.length, 0);
  assert.match(stored.text, /راهنمای Equipment/);
  await button(page, 'Undo').click();
  assert.ok((await packageOf(page)).links.includes('https://example.org/equipment'));
  await saved(page).waitFor();
  await page.reload();
  await saved(page).waitFor();
  stored = await packageOf(page);
  assert.ok(stored.links.includes('https://example.org/equipment'));
  for (const image of imageTypes) assert.ok(stored.images.some(item => Buffer.from(stored.zip[item.media]).equals(image.buffer)));
  return { jpegGifByteExact: true, hyperlinkRemovalUndo: true };
}

async function printCorpus(page, name, count) {
  await button(page, 'Print preview').click();
  const dialog = page.getByRole('dialog', { name: 'Experimental print preview' });
  await button(dialog, 'Print document…').waitFor();
  assert.equal(await dialog.getByLabel('Preview page').locator('option').count(), count);
  assert.equal(await page.locator('#print-pages .docx-page-content').count(), count);
  assert.equal(await page.locator('#print-pages [data-docx-caret], #print-pages .docx-cell-selection-rect, #print-pages .docx-table-resize-preview, #print-pages .docx-image-selection-overlay').count(), 0);
  await dialog.getByLabel('Preview page').selectOption('0');
  await screenshot(page, name, 'register-print-preview');
  if (name === 'chrome' && pdf) {
    await mkdir(pdf, { recursive: true });
    await page.pdf({ path: resolve(pdf, 'phase-5c-register.pdf'), preferCSSPageSize: true, printBackground: true, tagged: true });
  }
  await button(dialog, 'Close').click();
}

async function corpusWorkflow(page, name, url) {
  const protocol = name === 'chrome' ? await page.context().newCDPSession(page) : null;
  await protocol?.send('Performance.enable');
  await page.goto(url);
  const started = performance.now();
  await page.getByLabel('Local DOCX input').setInputFiles(register);
  await saved(page).waitFor();
  const openedMs = performance.now() - started;
  const original = await readFile(register);
  const baseline = await packageOf(page);
  assert.equal(baseline.tables[0].rows.length, 46);
  assert.equal(baseline.tables[0].rtl, 1);
  assert.equal(baseline.tables[0].rows[0].header, 1);
  const initialPages = await select(page, 'Go to page').locator('option').count();
  assert.equal(initialPages, 6);
  await select(page, 'Go to page').selectOption('2');
  await page.locator(paint + '[data-page-index="1"] .docx-table-cell').filter({ hasText: 'کد دستگاه' }).first().waitFor();
  await select(page, 'Go to page').selectOption('1');
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.context().setOffline(true);
  await cell(page, 1, 0).click();
  await tableControls(page).getByText('Layout and style', { exact: true }).click();
  const editStart = performance.now();
  await apply(page, 'Cell background…', 'Cell background', dialog => dialog.locator('input[type=color]').fill('#c2dfce'));
  const formattingMs = performance.now() - editStart;
  await apply(page, 'Cell borders…', 'Cell borders', dialog => dialog.getByLabel('Thickness (pt)').fill('2'));
  const insertionStarted = performance.now();
  await page.locator('.format-bar input[accept^="image/png"]').setInputFiles(file('Verification diagram.png', photo));
  await cell(page, 1, 0).locator('img').waitFor();
  const inCellMs = performance.now() - insertionStarted;
  const saveStarted = performance.now();
  await saved(page).waitFor();
  const settleMs = performance.now() - saveStarted;
  const serialStarted = performance.now();
  const committed = await packageOf(page);
  const serializationMs = performance.now() - serialStarted;
  await page.reload();
  await saved(page).waitFor();
  assert.deepEqual((await packageOf(page)).tables, committed.tables);
  await page.context().setOffline(false);
  const changed = committed.tables[0];
  assert.equal(changed.rows[1].cells[0].images, 1);
  assert.equal(changed.rows[1].cells[0].fill, 'C2DFCE');
  assert.equal(changed.rtl, 1);
  assert.equal(changed.style, baseline.tables[0].style);
  assert.equal(committed.text, baseline.text);
  assert.deepEqual(await download(page, 'Download original'), original);
  for (const originalImage of baseline.images) {
    assert.deepEqual(committed.zip[originalImage.media], baseline.zip[originalImage.media]);
  }
  const memory = (await protocol?.send('Performance.getMetrics'))?.metrics.find(metric => metric.name === 'JSHeapUsedSize')?.value;
  const count = await select(page, 'Go to page').locator('option').count();
  await screenshot(page, name, 'register-edit');
  if (name === 'chrome' && pdf) await printCorpus(page, name, count);
  await select(page, 'Orientation').selectOption('landscape');
  await select(page, 'Page margins').selectOption('720');
  await select(page, 'Zoom').selectOption('75');
  await page.setViewportSize({ width: 1280, height: 760 });
  await button(page, 'Document navigation').click();
  await button(page, 'File inspector').click();
  const scroller = page.locator('.alpha-engine > .docx-editor-one-surface__viewport');
  await scroller.evaluate(node => { node.scrollTop = node.scrollHeight; });
  await page.waitForFunction(() => {
    const canvas = document.querySelector('.alpha-engine > .docx-editor-one-surface__viewport');
    const page = canvas?.querySelector('.docx-page:last-child[data-page-index]');
    return page && page.getBoundingClientRect().bottom <= canvas.getBoundingClientRect().bottom + 2;
  });
  assert.equal((await packageOf(page)).text, baseline.text);
  if (name === 'chrome' && output) {
    await button(page, 'Appearance').click();
    await page.getByRole('menuitem', { name: 'Dark', exact: true }).click();
    await button(page, 'Interface language').click();
    await page.getByRole('menuitem', { name: 'فارسی', exact: true }).click();
    await page.waitForFunction(() => document.documentElement.dir === 'rtl' && document.documentElement.dataset.theme === 'dark');
    await screenshot(page, name, 'rtl-register-landscape');
  }
  return { openedMs, formattingMs, inCellMs, settleMs, serializationMs, heapBytes: memory, pages: count };
}

async function run(browser, name, url) {
  let failed = false;
  const scenarios = {
    table: page => verifyTables(page, name, url),
    image: async page => {
      const row = await verifyPictures(page, name, url);
      await pasteOrDrop(page, 'paste');
      await pasteOrDrop(page, 'drop');
      await saved(page).waitFor();
      const committed = await packageOf(page);
      assert.equal(committed.images.length, 3);
      assert.equal(committed.images.filter(image =>
        Buffer.from(committed.zip[image.media]).equals(Buffer.from(photo))).length, 2);
      await page.reload();
      await saved(page).waitFor();
      assert.deepEqual((await packageOf(page)).images, committed.images);
      return row;
    },
    formats: page => verifyFormatsAndLinks(page, url),
    corpus: page => corpusWorkflow(page, name, url),
  };
  for (const [scenario, test] of Object.entries(scenarios)) {
    if (process.env.ZEROWORD_ALPHA_SCENARIO && process.env.ZEROWORD_ALPHA_SCENARIO !== scenario) continue;
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.setDefaultTimeout(9500);
    try {
      console.log(JSON.stringify({ name, version: browser.version(), scenario, ...await test(page) }));
    } catch (error) {
      failed = true;
      console.error(name, scenario, error);
      await page.screenshot({ path: '/tmp/zeroword-5c-' + name + '-' + scenario + '.png' }).catch(() => {});
    } finally { await context.close(); }
  }
  if (failed) process.exitCode = 1;
}

const server = await serve('dist-alpha');
try {
  for (const name of requested.length ? requested : Object.keys(targets)) {
    const [launcher, settings] = targets[name];
    const browser = await launcher.launch({ ...settings, headless: !process.env.ZEROWORD_HEADED });
    try { await run(browser, name, server.url); }
    catch (error) { console.error(name, error); process.exitCode = 1; }
    finally { await browser.close(); }
  }
} finally { await server.close(); }
