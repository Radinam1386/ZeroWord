import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { chromium, firefox, webkit } from 'playwright';
import { serve } from '../prototypes/docx-lab/qual-server.mjs';

const targets = { chrome: [chromium, { channel: 'chrome' }], firefox: [firefox, {}], webkit: [webkit, {}] };
const requested = process.argv.slice(2);
const pictures = process.env.ZEROWORD_ALPHA_SCREENSHOTS;
const pdfDir = process.env.ZEROWORD_ALPHA_PDF_DIR;
const corpus = 'prototypes/docx-lab/results/corpus';
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const select = (scope, name) => scope.getByRole('combobox', { name, exact: true });
const saved = page => page.locator('[data-save-state=saved]').getByText('Saved locally', { exact: true });
const canvas = '.alpha-engine > .docx-editor-one-surface__viewport';
const renderedPage = '.alpha-engine .docx-page[data-page-index]';
const pages = page => page.locator(renderedPage);

async function shot(page, engine, name) {
  if (engine !== 'chrome' || !pictures) return;
  await mkdir(pictures, { recursive: true });
  await page.screenshot({ path: resolve(pictures, name + '.png'), animations: 'disabled' });
}

async function download(page, name = 'Download edited DOCX copy') {
  const [file] = await Promise.all([page.waitForEvent('download'), button(page, name).first().click()]);
  return readFile(await file.path());
}

async function xml(page, bytes) {
  const zip = unzipSync(bytes);
  const documents = Object.fromEntries(Object.entries(zip).flatMap(([name, data]) =>
    /^word\/(?:document|header[^/]*|footer[^/]*)\.xml$/.test(name) || name === 'word/_rels/document.xml.rels'
      ? [[name, strFromU8(data)]] : []));
  return page.evaluate(documents => {
    const w = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const r = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const parser = new DOMParser();
    const parse = xml => {
      const doc = parser.parseFromString(xml, 'application/xml');
      if (doc.querySelector('parsererror')) throw new Error('Invalid XML');
      return doc;
    };
    const all = (node, name) => [...node.getElementsByTagNameNS(w, name)];
    const attribute = (node, name = 'val') => node?.getAttributeNS(w, name);
    const text = node => all(node, 't').map(node => node.textContent).join('');
    const body = parse(documents['word/document.xml']);
    const section = all(body, 'sectPr')[0];
    const dimensions = all(section, 'pgSz')[0];
    const margins = all(section, 'pgMar')[0];
    const rels = [...parse(documents['word/_rels/document.xml.rels']).documentElement.children];
    const furniture = kind => all(section, kind + 'Reference').map(ref => {
      const id = ref.getAttributeNS(r, 'id');
      const target = rels.find(rel => rel.getAttribute('Id') === id).getAttribute('Target');
      const part = parse(documents[target.startsWith('/') ? target.slice(1) : 'word/' + target]);
      return {
        variant: attribute(ref, 'type'), text: text(part), align: attribute(all(part, 'jc')[0]),
        fields: [...all(part, 'instrText').map(node => node.textContent.trim()), ...all(part, 'fldSimple').map(node => attribute(node, 'instr').trim())],
        bold: all(part, 'b').length, bidi: all(part, 'bidi').length,
      };
    });
    return {
      width: attribute(dimensions, 'w'), height: attribute(dimensions, 'h'), orient: attribute(dimensions, 'orient'),
      margins: Object.fromEntries(['left', 'right', 'top', 'bottom', 'header', 'footer'].map(name => [name, attribute(margins, name)])),
      sections: all(body, 'sectPr').length, body: text(body),
      keepNext: all(body, 'keepNext').filter(node => attribute(node) !== '0').length,
      keepLines: all(body, 'keepLines').filter(node => attribute(node) !== '0').length,
      widows: all(body, 'widowControl').filter(node => attribute(node) !== '0').length,
      pageBreaks: all(body, 'br').filter(br => attribute(br, 'type') === 'page').length,
      headers: furniture('header'), footers: furniture('footer'),
    };
  }, documents);
}

async function fillPage(page, fields, reject = false) {
  await button(page, 'Custom page setup…').click();
  const dialog = page.getByRole('dialog', { name: 'Page setup' });
  await select(dialog, 'Measurement unit').selectOption('cm');
  for (const [label, value] of Object.entries(fields)) await dialog.getByLabel(label, { exact: true }).fill(value);
  await button(dialog, 'Apply').click();
  if (reject) {
    await dialog.getByRole('alert').getByText(/Leave room/).waitFor();
    await button(dialog, 'Close').click();
  }
  await dialog.waitFor({ state: 'hidden' });
}

async function checkGeometry(page, ratio) {
  await page.waitForFunction(({ renderedPage, ratio }) => {
    const rect = document.querySelector(renderedPage)?.getBoundingClientRect();
    return rect && Math.abs(rect.width / rect.height - ratio) < 0.003;
  }, { renderedPage, ratio });
}

async function run(browser, name, url) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(11000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto(url);
    await button(page, 'New document').click();
    await page.getByLabel('Document title').fill('Layout verification');
    await button(page, 'Create DOCX').click();
    await saved(page).waitFor();
    const original = await download(page, 'Download original');
    await checkGeometry(page, 210 / 297);
    for (const [paper, ratio] of [['A3', 297 / 420], ['A5', 148 / 210], ['Legal', 8.5 / 14], ['Letter', 8.5 / 11], ['A4', 210 / 297]]) {
      await select(page, 'Paper size').selectOption(paper);
      await checkGeometry(page, ratio);
    }
    await select(page, 'Orientation').selectOption('landscape');
    await checkGeometry(page, 297 / 210);
    await button(page, 'Undo').click();
    await checkGeometry(page, 210 / 297);
    await button(page, 'Redo').click();
    await checkGeometry(page, 297 / 210);
    await fillPage(page, { 'Paper width': '21', 'Paper height': '25', 'Top margin': '2', 'Bottom margin': '2.7', 'Left margin': '3', 'Right margin': '1.8' });
    await checkGeometry(page, 21 / 25);
    await fillPage(page, { 'Left margin': '20', 'Right margin': '4' }, true);
    await button(page, 'Show rulers').click();
    await page.getByRole('img', { name: 'Horizontal ruler · cm' }).waitFor();
    await page.getByRole('img', { name: 'Vertical ruler · cm' }).waitFor();
    await select(page, 'Zoom').selectOption('page');
    await page.waitForFunction(({ renderedPage, canvas }) => {
      const sheet = document.querySelector(renderedPage).getBoundingClientRect();
      const viewport = document.querySelector(canvas).getBoundingClientRect();
      return sheet.top >= viewport.top && sheet.bottom <= Math.min(viewport.bottom, document.querySelector('.alpha-canvas').getBoundingClientRect().bottom) && sheet.right <= viewport.right;
    }, { renderedPage, canvas });
    await page.waitForFunction(({ renderedPage }) => {
      const sheet = document.querySelector(renderedPage).getBoundingClientRect();
      const horizontal = document.querySelector('.alpha-ruler-rail.horizontal .alpha-ruler-sheet').getBoundingClientRect();
      const vertical = document.querySelector('.alpha-ruler-rail.vertical .alpha-ruler-sheet').getBoundingClientRect();
      const content = document.querySelector('.alpha-ruler-rail.horizontal .alpha-ruler-content').getBoundingClientRect();
      const body = document.querySelector('.alpha-ruler-rail.vertical .alpha-ruler-content').getBoundingClientRect();
      return Math.abs(sheet.left - horizontal.left) < 2 && Math.abs(sheet.top - vertical.top) < 2 &&
        Math.abs((content.left - horizontal.left) / horizontal.width - 3 / 21) < .003 &&
        Math.abs((body.top - vertical.top) / vertical.height - 2 / 25) < .003;
    }, { renderedPage });
    await shot(page, name, 'rulers');
    await button(page, 'Hide rulers').click();
    await select(page, 'Zoom').selectOption('fit');
    const editable = page.locator('.alpha-engine .docx-pages[contenteditable=true]');
    await editable.locator('.docx-paragraph-fragment').first().click();
    await page.keyboard.insertText('First body paragraph — گزارش دریافت تجهیزات ۱۲۳. Before break');
    await pages(page).first().locator('.docx-paragraph-fragment').filter({ hasText: 'First body paragraph' }).first().waitFor();
    await select(page, 'Insert').selectOption({ label: 'Page break' });
    await page.keyboard.insertText('Second body paragraph — بازبینی گیت‌وی.');
    await pages(page).nth(1).getByText(/Second body paragraph/).first().waitFor();
    assert.equal(await select(page, 'Go to page').locator('option').count(), 2);
    const withBreak = await xml(page, await download(page));
    await button(page, 'Remove a page break…').click();
    const breakDialog = page.getByRole('dialog', { name: 'Remove a page break' });
    await breakDialog.getByRole('button', { name: /^Page break 1/ }).click();
    await breakDialog.waitFor({ state: 'hidden' });
    const noBreak = await xml(page, await download(page));
    assert.equal(noBreak.pageBreaks, 0);
    assert.equal(noBreak.body, withBreak.body);
    assert.ok(noBreak.body.includes('Second body paragraph'));
    await button(page, 'Undo').click();
    assert.equal((await xml(page, await download(page))).pageBreaks, 1);
    await button(page, 'Redo').click();
    assert.equal((await xml(page, await download(page))).pageBreaks, 0);
    await button(page, 'Undo').click();

    await button(page, 'Edit header').click();
    await button(page, 'Done editing header').waitFor();
    await select(page, 'Text direction').selectOption('rtl');
    await button(page, 'Bold').click();
    await page.keyboard.insertText('گزارش تحویل | Operations');
    await page.locator('[data-docx-hf=header]').getByText(/Operations/).first().waitFor();
    await button(page, 'Align right').click();
    await page.waitForFunction(() => {
      const header = document.querySelector('.alpha-engine [data-docx-hf-active] .docx-paragraph-fragment');
      const line = header?.querySelector('.docx-line');
      if (!header || !line) return false;
      const text = document.createRange();
      text.selectNodeContents(line);
      const ink = text.getBoundingClientRect();
      const bounds = header.getBoundingClientRect();
      return ink.width > 0 && Math.abs(ink.right - bounds.right) < 3;
    });
    await button(page, 'Done editing header').click();
    await button(page, 'Edit footer').click();
    await button(page, 'Done editing footer').waitFor();
    await button(page, 'Align center').click();
    await select(page, 'Insert page field').selectOption({ label: 'Page X of Y' });
    await page.keyboard.press('Backspace');
    const withoutTotal = await xml(page, await download(page));
    assert.deepEqual(withoutTotal.footers[0].fields, ['PAGE']);
    await button(page, 'Undo').click();
    assert.deepEqual((await xml(page, await download(page))).footers[0].fields, ['PAGE', 'NUMPAGES']);
    await button(page, 'Header and footer spacing…').click();
    let dialog = page.getByRole('dialog', { name: 'Header and footer spacing' });
    await dialog.getByLabel('Header from top').fill('0.8');
    await dialog.getByLabel('Footer from bottom').fill('1.1');
    await button(dialog, 'Apply').click();
    await dialog.waitFor({ state: 'hidden' });
    await button(page, 'Remove footer…').click();
    dialog = page.getByRole('dialog', { name: 'Remove footer' });
    await button(dialog, 'Remove').click();
    await dialog.waitFor({ state: 'hidden' });
    assert.equal((await xml(page, await download(page))).footers.length, 0);
    await button(page, 'Undo').click();
    if (await button(page, 'Done editing footer').isVisible()) await button(page, 'Done editing footer').click();
    await button(page, 'Save Alpha revision').click();
    await saved(page).waitFor();
    const exported = await download(page);
    const after = await xml(page, exported);
    assert.deepEqual([after.width, after.height], ['11906', '14173']);
    assert.deepEqual(after.margins, { top: '1134', right: '1020', bottom: '1531', left: '1701', header: '454', footer: '624' });
    assert.equal(after.sections, 1);
    assert.equal(after.pageBreaks, 1);
    assert.ok(after.body.includes('گیت‌وی'));
    assert.equal(after.headers[0].text, 'گزارش تحویل | Operations');
    assert.equal(after.headers[0].align, 'left'); // OOXML legacy justification mirrors left/right for a bidi paragraph.
    assert.ok(after.headers[0].bold && after.headers[0].bidi);
    assert.equal(after.footers[0].align, 'center');
    assert.deepEqual(after.footers[0].fields, ['PAGE', 'NUMPAGES']);
    await page.reload();
    await saved(page).waitFor();
    await checkGeometry(page, 21 / 25);
    const reopened = await xml(page, await download(page));
    assert.deepEqual(reopened, after);
    assert.deepEqual(await download(page, 'Download original'), original);
    await button(page, 'Remove a page break…').click();
    await page.getByRole('dialog', { name: 'Remove a page break' }).getByRole('button', { name: /^Page break 1/ }).click();
    await page.locator(renderedPage + ' [data-docx-hf=footer]').filter({ hasText: '1 of 1' }).first().waitFor();
    assert.equal(await select(page, 'Go to page').locator('option').count(), 1);
    await button(page, 'Undo').click();
    await page.locator(renderedPage + ' [data-docx-hf=footer]').filter({ hasText: '1 of 2' }).first().waitFor();
    assert.equal(await select(page, 'Go to page').locator('option').count(), 2);
    assert.deepEqual(errors, []);
    await page.getByText('Page previews', { exact: true }).click();
    const thumb = button(page, 'Go to page 2');
    await thumb.locator('.docx-page-content').waitFor();
    assert.ok((await thumb.locator('.alpha-painted-copy').boundingBox()).width > 20);
    await thumb.click();
    await page.waitForFunction(() => document.querySelector('.alpha-page-picker select').value === '2');
    assert.equal(await button(page, 'Go to page 2').getAttribute('aria-current'), 'page');
    await showPrint(page, name, 'custom-portrait', 2);
    await pages(page).nth(1).locator('.docx-paragraph-fragment').filter({ hasText: 'Second body paragraph' }).first().click();
    await select(page, 'Text direction').selectOption('rtl');
    await button(page, 'Spacing and indents…').click();
    const paragraph = page.getByRole('dialog', { name: 'Paragraph formatting' });
    await paragraph.getByLabel('Start indent (pt)').fill('18');
    await paragraph.getByLabel('First line (pt)').fill('-6');
    await button(paragraph, 'Apply').click();
    await paragraph.waitFor({ state: 'hidden' });
    await button(page, 'Show rulers').click();
    await select(page, 'Zoom').selectOption('75');
    await page.waitForFunction(() => {
      const rail = document.querySelector('.alpha-ruler-rail.horizontal .alpha-ruler-sheet');
      const indent = rail?.querySelector('[data-ruler-mark=start]');
      const hanging = rail?.querySelector('[data-ruler-mark=first]');
      if (!indent || !hanging) return false;
      const start = parseFloat(indent.style.left);
      return Math.abs(start - (11906 - 1020 - 360) / 11906 * 100) < .02 &&
        Math.abs(parseFloat(hanging.style.left) - start - 120 / 11906 * 100) < .02;
    });
    await page.getByText('Paragraph pagination', { exact: true }).click();
    await button(page, 'Keep with next').click();
    await button(page, 'Keep lines together').click();
    const flags = await xml(page, await download(page));
    assert.deepEqual([flags.keepNext, flags.keepLines], [1, 1]);
    await button(page, 'Undo').click();
    assert.equal((await xml(page, await download(page))).keepLines, 0);
    await button(page, 'Redo').click();
    assert.equal((await xml(page, await download(page))).keepLines, 1);
    await button(page, 'Appearance').click();
    await page.getByRole('menuitem', { name: 'Dark', exact: true }).click();
    await button(page, 'Interface language').click();
    await page.getByRole('menuitem', { name: 'فارسی', exact: true }).click();
    await page.waitForFunction(() => document.documentElement.dir === 'rtl' && document.documentElement.dataset.theme === 'dark');
    await shot(page, name, 'rtl-rulers');
    console.log(name, browser.version(), 'page setup, rulers, breaks and furniture OOXML round trip passed');
  } catch (error) {
    await page.screenshot({ path: resolve('/tmp', 'zeroword-5b-' + name + '.png') }).catch(() => {});
    throw error;
  } finally { await page.close(); }
}

async function showPrint(page, name, stem, count) {
  if (stem === 'custom-portrait') await page.keyboard.press((process.platform === 'darwin' ? 'Meta' : 'Control') + '+p');
  else await button(page, 'Print preview').click();
  const dialog = page.getByRole('dialog', { name: 'Experimental print preview' });
  await button(dialog, 'Print document…').waitFor();
  assert.equal(await select(dialog, 'Preview page').locator('option').count(), count);
  assert.equal(await page.locator('#print-pages .print-sheet .docx-page-content').count(), count);
  await select(dialog, 'Preview page').selectOption(String(count - 1));
  assert.equal(await dialog.locator('.docx-page').getAttribute('data-page-index'), String(count - 1));
  await dialog.locator('.alpha-painted-copy .docx-page-content').waitFor();
  if (stem === 'handover-a4') await select(dialog, 'Preview page').selectOption('0');
  await shot(page, name, stem + '-preview');
  if (name === 'chrome' && pdfDir) {
    await mkdir(pdfDir, { recursive: true });
    await page.pdf({ path: resolve(pdfDir, stem + '.pdf'), preferCSSPageSize: true, printBackground: true, tagged: true });
  }
  await button(dialog, 'Close').click();
  await page.locator('#print-pages').waitFor({ state: 'detached' });
}

async function corpusRoundTrip(browser, name, url) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(15000);
  try {
    await page.goto(url);
    const handover = 'prototypes/docx-lab/public/fixtures/handover-fa-en.docx';
    await page.getByLabel('Local DOCX input').setInputFiles(handover);
    await saved(page).waitFor();
    await page.waitForFunction(() => document.querySelectorAll('.alpha-page-picker option').length === 3);
    const initialBytes = await download(page);
    const initial = await xml(page, initialBytes);
    await select(page, 'Zoom').selectOption('85');
    await showPrint(page, name, 'handover-a4', 3);
    await select(page, 'Orientation').selectOption('landscape');
    await select(page, 'Page margins').selectOption('720');
    await checkGeometry(page, 297 / 210);
    await button(page, 'Save Alpha revision').click();
    const exported = await download(page);
    const changed = await xml(page, exported);
    assert.deepEqual(changed.body, initial.body);
    assert.deepEqual(changed.headers, initial.headers);
    assert.deepEqual(changed.footers, initial.footers);
    for (const [component, data] of Object.entries(unzipSync(initialBytes))) {
      if (/^word\/(?:media\/|styles\.xml$)/.test(component)) {
        assert.deepEqual(unzipSync(exported)[component], data, component);
      }
    }
    assert.deepEqual(changed.margins, { top: '720', bottom: '720', right: '720', left: '720',
      header: initial.margins.header, footer: initial.margins.footer });
    assert.equal(changed.orient, 'landscape');
    assert.deepEqual(await download(page, 'Download original'), await readFile(handover));
    const landscapePages = await page.locator('.alpha-page-picker option').count();
    await showPrint(page, name, 'handover-landscape', landscapePages);
    const originalParts = unzipSync(await readFile(handover));
    const story = strFromU8(originalParts['word/document.xml']);
    const section = story.match(/<w:sectPr(?:\s[^>]*)?>[\s\S]*?<\/w:sectPr>/)?.[0];
    assert.ok(section);
    const multi = zipSync({ ...originalParts, 'word/document.xml': strToU8(story.replace(section,
      '<w:p><w:pPr>' + section + '</w:pPr></w:p>' + section)) });
    const incoming = page.url();
    await page.getByLabel('Local DOCX input').setInputFiles({
      name: 'Handover with two sections.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: Buffer.from(multi),
    });
    await page.waitForURL(next => next.href !== incoming);
    await page.getByRole('alert').getByText(/outside the Alpha editing scope/).waitFor();
    assert.equal(await button(page, 'Download edited DOCX copy').count(), 0);
    assert.deepEqual(await download(page, 'Download original'), Buffer.from(multi));
    console.log(name, 'mixed handover table, image, fonts and running fields passed Alpha print preview and DOCX round trip');
    if (name !== 'chrome' || !pdfDir) return;
    for (const [fixture, count] of [['business-en-letter', 2], ['academic-fa', 1], ['register-fa-en', 6]]) {
      const current = page.url();
      await page.getByLabel('Local DOCX input').setInputFiles(resolve(corpus, fixture + '.docx'));
      await page.waitForURL(next => next.href !== current);
      await saved(page).waitFor();
      await page.waitForFunction(count => document.querySelectorAll('.alpha-page-picker option').length === count, count);
      await showPrint(page, name, fixture, count);
    }
  } finally { await page.close(); }
}

const server = await serve('dist-alpha');
try {
  for (const name of requested.length ? requested : Object.keys(targets)) {
    const [engine, options] = targets[name];
    const browser = await engine.launch({ ...options, headless: !(process.env.ZEROWORD_HEADED && !pdfDir) });
    try {
      if (process.env.ZEROWORD_ALPHA_CORPUS_ONLY !== '1') await run(browser, name, server.url);
      await corpusRoundTrip(browser, name, server.url);
    }
    catch (error) { console.error(name, error); process.exitCode = 1; }
    finally { await browser.close(); }
  }
} finally { await server.close(); }
