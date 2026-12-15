import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { chromium, firefox, webkit } from 'playwright';
import { serve } from '../prototypes/docx-lab/qual-server.mjs';

const browsers = { chrome: [chromium, { channel: 'chrome' }], firefox: [firefox, {}], webkit: [webkit, {}] };
const requested = process.argv.slice(2);
const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
const screenshotDir = process.env.ZEROWORD_ALPHA_SCREENSHOTS;
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const select = (scope, name) => scope.getByRole('combobox', { name, exact: true });
const canvas = page => page.locator('.alpha-engine .docx-pages[contenteditable=true]');
const saved = page => page.locator('[data-save-state=saved]').getByText('Saved locally', { exact: true });

async function screenshot(page, browser, label) {
  if (browser !== 'chrome' || !screenshotDir) return;
  await mkdir(screenshotDir, { recursive: true });
  await page.screenshot({ path: resolve(screenshotDir, label + '.png'), animations: 'disabled' });
}

async function startFind(page, query) {
  await button(page, 'Find and replace').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Find', { exact: true }).fill(query);
  return dialog;
}

async function find(page, query, occurrence = 1) {
  const dialog = await startFind(page, query);
  for (let i = 0; i < occurrence; i++) await button(dialog, 'Find next').click();
  await dialog.getByRole('status').getByText(new RegExp('^' + occurrence + ' / ')).waitFor();
  await button(dialog, 'Close').click();
}

async function docx(page, title = 'Download edited DOCX copy') {
  const [download] = await Promise.all([page.waitForEvent('download'), button(page, title).click()]);
  return readFile(await download.path());
}

async function structure(page, bytes) {
  const zip = unzipSync(bytes);
  const input = {
    story: strFromU8(zip['word/document.xml']),
    styles: strFromU8(zip['word/styles.xml']),
    numbering: zip['word/numbering.xml'] && strFromU8(zip['word/numbering.xml']),
  };
  return page.evaluate(input => {
    const ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const parser = new DOMParser();
    const parse = xml => {
      const doc = parser.parseFromString(xml, 'application/xml');
      if (doc.querySelector('parsererror')) throw new Error('Invalid DOCX XML');
      return doc;
    };
    const children = (node, name) => [...node.getElementsByTagNameNS(ns, name)];
    const attr = (node, name = 'val') => node?.getAttributeNS(ns, name);
    const props = (node, name) => children(node, name)[0];
    const text = node => children(node, 't').map(item => item.textContent).join('');
    return {
      paragraphs: children(parse(input.story), 'p').map(node => {
        const p = props(node, 'pPr');
        const ind = p && props(p, 'ind');
        const sp = p && props(p, 'spacing');
        const num = p && props(p, 'numPr');
        return {
          text: text(node), style: p && attr(props(p, 'pStyle')), rtl: !!(p && props(p, 'bidi')),
          after: attr(sp, 'after'), before: attr(sp, 'before'), line: attr(sp, 'line'),
          hanging: attr(ind, 'hanging'), start: attr(ind, 'left') ?? attr(ind, 'start'),
          level: num && attr(props(num, 'ilvl')), number: num && attr(props(num, 'numId')),
          runs: children(node, 'r').map(run => ({
            text: text(run), color: attr(props(run, 'color')), script: attr(props(run, 'vertAlign')),
            size: attr(props(run, 'sz')), complexSize: attr(props(run, 'szCs')),
            spacing: attr(props(run, 'spacing')),
            font: attr(props(run, 'rFonts'), 'ascii'), complexFont: attr(props(run, 'rFonts'), 'cs'),
            complex: ['rtl', 'cs'].some(name => {
              const property = props(run, name);
              return property && !['0', 'false', 'off'].includes(attr(property));
            }),
            highlight: attr(props(run, 'highlight')), bold: !!props(run, 'b'),
          })),
        };
      }),
      styles: children(parse(input.styles), 'style').map(style => attr(style, 'styleId')),
      numbering: input.numbering ? children(parse(input.numbering), 'numFmt').map(fmt => attr(fmt)) : [],
    };
  }, input);
}

async function waitText(page, text) {
  await canvas(page).locator('.docx-paragraph-fragment').filter({ hasText: text }).first().waitFor();
}

async function typeParagraphs(page, paragraphs) {
  await canvas(page).focus();
  for (const [index, text] of paragraphs.entries()) {
    if (index) await page.keyboard.press('Enter');
    await page.keyboard.insertText(text);
    await waitText(page, text);
  }
  await button(page, 'Save Alpha revision').click();
  await saved(page).waitFor();
}

async function typography(page, browser) {
  const body = page.locator('.format-bar');
  await find(page, 'Operations protocol');
  await button(body, 'Superscript').click();
  await page.getByRole('button', { name: 'Superscript', pressed: true, exact: true }).waitFor();
  await button(body, 'Subscript').click();
  await page.getByRole('button', { name: 'Subscript', pressed: true, exact: true }).waitFor();
  await button(body, 'Undo').click();
  await page.getByRole('button', { name: 'Superscript', pressed: true, exact: true }).waitFor();
  await button(body, 'Redo').click();
  await page.getByRole('button', { name: 'Subscript', pressed: true, exact: true }).waitFor();

  await find(page, 'گیت‌وی ۱۲۳');
  await button(page, 'Browse fonts').click();
  let dialog = page.getByRole('dialog');
  await dialog.getByLabel('Local font file').setInputFiles(resolve('public/fonts/Vazirmatn-Regular.ttf'));
  await dialog.getByText('Font added to your local library.').waitFor();
  await dialog.getByRole('searchbox').fill('vazir');
  await screenshot(page, browser, 'font-library');
  await dialog.getByRole('button', { name: /^Vazirmatn/ }).click();
  assert.equal(await select(body, 'Typeface').inputValue(), 'Vazirmatn');
  await button(page, 'Exact size…').click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Size (pt)').fill('13.5');
  await button(dialog, 'Apply').click();
  await button(page, 'Increase font size').click();
  await button(page, 'Undo').click();
  await button(page, 'Character spacing…').click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Spacing (pt)').fill('0.5');
  await button(dialog, 'Apply').click();
  await button(page, 'Custom text color…').click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Color', { exact: true }).fill('#3a6857');
  await button(dialog, 'Apply').click();
  assert.equal(await select(page, 'Text color').inputValue(), '3A6857');
  await select(page, 'Text color').selectOption('auto');
  assert.equal(await select(page, 'Text color').inputValue(), 'auto');
  await button(page, 'Undo').click();
  await select(page, 'Highlight').selectOption('green');
  await select(page, 'Highlight').selectOption('none');
  await button(page, 'Undo').click();
  assert.equal(await select(page, 'Highlight').inputValue(), 'green');
  await find(page, 'گیت‌وی ۱۲۳');
  await canvas(page).focus();
  await page.keyboard.press(mod + '+k');
  dialog = page.getByRole('dialog');
  await dialog.getByRole('searchbox').fill('Bold');
  await button(dialog, 'Bold').click();
  await page.getByRole('button', { name: 'Bold', pressed: true, exact: true }).waitFor();
  await find(page, 'گیت‌وی ۱۲۳ — West Wing');
  await page.getByRole('button', { name: 'Bold', exact: true }).locator('xpath=self::*[@aria-pressed="mixed"]').waitFor();
  await page.locator('.alpha-status').getByText(/words selected/).waitFor();
  await button(page, 'Save Alpha revision').click();
  await saved(page).waitFor();
  const xml = await structure(page, await docx(page));
  assert.equal(xml.paragraphs[0].runs.find(run => run.text.includes('Operations')).script, 'subscript');
  const persian = xml.paragraphs.find(p => p.text.startsWith('گیت‌وی'));
  const formatted = persian.runs.find(run => run.text.includes('گیت‌وی'));
  assert.equal(formatted.font, 'Vazirmatn');
  assert.equal(formatted.size, '27');
  if (formatted.complex) {
    assert.equal(formatted.complexFont, 'Vazirmatn');
    assert.equal(formatted.complexSize, '27');
  }
  assert.equal(formatted.spacing, '10');
  assert.equal(formatted.color, '3A6857');
  assert.equal(formatted.highlight, 'green');
  assert.ok(formatted.bold);
  assert.ok(persian.runs.some(run => run.text.includes('West Wing') && !run.bold && !run.highlight));
}

async function paragraphsAndSearch(page, browser) {
  await find(page, 'Operations protocol');
  await button(page, 'Browse styles…').click();
  let dialog = page.getByRole('dialog');
  await dialog.getByRole('searchbox').fill('heading 1');
  await screenshot(page, browser, 'style-browser');
  await dialog.getByRole('button', { name: /^heading 1$/i }).click();
  const outline = page.getByRole('complementary', { name: 'Document navigation' });
  await outline.getByRole('button', { name: 'Operations protocol', exact: true }).waitFor();

  await find(page, 'گیت‌وی ۱۲۳ — West Wing');
  await select(page, 'Paragraph style').selectOption('Heading2');
  await select(page, 'Text direction').selectOption('rtl');
  const heading = outline.getByRole('button', { name: 'گیت‌وی ۱۲۳ — West Wing', exact: true });
  await heading.waitFor();
  await button(outline, 'Collapse Operations protocol').click();
  await heading.waitFor({ state: 'hidden' });
  await button(outline, 'Expand Operations protocol').click();
  await heading.click();
  await heading.locator('xpath=self::*[@aria-current="location"]').waitFor();

  await find(page, 'گیت‌وی ۱۲۳ — West Wing');
  await button(page, 'Spacing and indents…').click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Space before (pt)').fill('7');
  await dialog.getByLabel('Space after (pt)').fill('9');
  await dialog.getByLabel('Start indent (pt)').fill('18');
  await dialog.getByLabel('First line (pt)').fill('-6');
  await select(dialog, 'Line spacing rule').selectOption('exact');
  await dialog.getByLabel('Line spacing value').fill('16');
  await button(dialog, 'Apply').click();
  await button(page, 'Undo').click();
  await button(page, 'Redo').click();

  await canvas(page).focus();
  await page.keyboard.press(mod + '+f');
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Whole words').check();
  await dialog.getByLabel('Find', { exact: true }).fill('وی');
  await dialog.getByRole('status').getByText('0 matches', { exact: true }).waitFor();
  await dialog.getByLabel('Find', { exact: true }).fill('گیت‌وی');
  await dialog.getByRole('status').getByText('1 match', { exact: true }).waitFor();
  await button(dialog, 'Close').click();

  await find(page, 'hand');
  await button(page, 'Bold').click();
  dialog = await startFind(page, 'handover');
  await dialog.getByLabel('Match case').check();
  await dialog.getByLabel('Whole words').check();
  await dialog.getByRole('status').getByText('2 matches', { exact: true }).waitFor();
  await button(dialog, 'Find previous').click();
  await dialog.getByText('2 / 2', { exact: true }).waitFor();
  await button(dialog, 'Find next').click();
  await dialog.getByText('1 / 2', { exact: true }).waitFor();
  await dialog.getByLabel('Replace with', { exact: true }).fill('transfer');
  await screenshot(page, browser, 'find-and-replace');
  await button(dialog, 'Replace all').click();
  await dialog.getByText('2 replaced', { exact: true }).waitFor();
  await button(dialog, 'Close').click();
  await button(page, 'Undo').click();
  await waitText(page, 'handover entries and handoverbook');
  await button(page, 'Redo').click();
  await waitText(page, 'transfer entries and handoverbook');

  await find(page, 'بازبینی تجهیزات');
  await select(page, 'Insert').selectOption({ label: 'Numbered list' });
  await find(page, 'تطبیق ردیف');
  await select(page, 'Insert').selectOption({ label: 'Numbered list' });
  await button(page, 'Increase list level or indent').click();
  await button(page, 'Undo').click();
  await button(page, 'Redo').click();
  await button(page, 'Save Alpha revision').click();
  await saved(page).waitFor();
  const exported = await docx(page);
  const xml = await structure(page, exported);
  const [title, mixed, english, next] = xml.paragraphs;
  for (const style of ['Normal', 'Title', 'Subtitle', 'Heading1', 'Heading2', 'Heading3', 'Heading4', 'Heading5', 'Heading6', 'Quote', 'Caption']) {
    assert.ok(xml.styles.includes(style), style);
  }
  assert.equal(title.style, 'Heading1');
  assert.equal(mixed.style, 'Heading2');
  assert.equal(mixed.rtl, true);
  assert.equal(mixed.before, '140');
  assert.equal(mixed.after, '180');
  assert.equal(mixed.start, '360');
  assert.equal(mixed.hanging, '120');
  assert.equal(mixed.line, '320');
  assert.equal(english.text, 'Check transfer entries and handoverbook references.');
  assert.equal(next.text, 'Confirm Handover and transfer before signing.');
  assert.ok(!english.hanging && !next.hanging);
  assert.equal(xml.paragraphs[4].level, '0');
  assert.equal(xml.paragraphs[5].level, '1');
  assert.ok(xml.numbering.includes('decimal'));
  await page.reload();
  await saved(page).waitFor();
  await waitText(page, 'Check transfer entries and handoverbook references.');
  await find(page, 'گیت‌وی ۱۲۳');
  assert.equal(await select(page, 'Paragraph style').inputValue(), 'Heading2');
  assert.equal(await select(page, 'Highlight').inputValue(), 'green');
  await button(page, 'Browse fonts').click();
  await page.getByRole('dialog').getByRole('button', { name: /^Vazirmatn.*Recent/ }).waitFor();
  await button(page.getByRole('dialog'), 'Close').click();
  return exported;
}

async function run(browser, name, url) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto(url);
    await button(page, 'New document').click();
    await page.getByLabel('Document title').fill('Receiving record');
    await button(page, 'Create DOCX').click();
    await saved(page).waitFor();
    const original = await docx(page, 'Download original');
    await typeParagraphs(page, [
      'Operations protocol', 'گیت‌وی ۱۲۳ — West Wing',
      'Check handover entries and handoverbook references.', 'Confirm Handover and handover before signing.',
      'بازبینی تجهیزات', 'تطبیق ردیف',
    ]);
    await typography(page, name);
    const exported = await paragraphsAndSearch(page, name);
    assert.deepEqual(await docx(page, 'Download original'), original);
    const before = page.url();
    await page.getByLabel('Local DOCX input').setInputFiles({
      name: 'Verified copy.docx', buffer: exported, mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    await page.waitForURL(url => url.href !== before);
    await saved(page).waitFor();
    await find(page, 'گیت‌وی ۱۲۳');
    assert.equal(await select(page, 'Paragraph style').inputValue(), 'Heading2');
    assert.equal(await select(page, 'Highlight').inputValue(), 'green');
    assert.deepEqual(await docx(page, 'Download original'), exported);
    if (name === 'chrome') {
      await find(page, 'Operations protocol');
      const location = await page.evaluate(() => {
        const rect = getSelection().getRangeAt(0).getClientRects()[0];
        return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      });
      await page.mouse.click(location.x, location.y, { button: 'right' });
      await page.getByRole('menu', { name: 'Document context menu' }).getByRole('menuitem', { name: 'Italic', exact: true }).click();
      await page.getByRole('button', { name: 'Italic', exact: true, pressed: true }).waitFor();
      await button(page, 'Undo').click();
      await button(page, 'Appearance').click();
      await page.getByRole('menuitem', { name: 'Dark', exact: true }).click();
      await button(page, 'Interface language').click();
      await page.getByRole('menuitem', { name: 'فارسی', exact: true }).click();
      await page.setViewportSize({ width: 1280, height: 760 });
      await page.waitForFunction(() => document.documentElement.dir === 'rtl' && document.documentElement.dataset.theme === 'dark');
      await screenshot(page, name, 'persian-dark');
    }
    assert.deepEqual(errors, []);
    console.log(name, browser.version(), 'typography, lists, styles, search, undo/redo, persistence and OOXML passed');
  } catch (error) {
    await page.screenshot({ path: resolve('/private/tmp', 'zeroword-5a-' + name + '.png') }).catch(() => {});
    throw error;
  } finally { await page.close(); }
}

const server = await serve('dist-alpha');
try {
  for (const name of requested.length ? requested : Object.keys(browsers)) {
    const [engine, options] = browsers[name];
    const browser = await engine.launch({ ...options, headless: !process.env.ZEROWORD_HEADED });
    try { await run(browser, name, server.url); }
    catch (error) { console.error(name, error); process.exitCode = 1; }
    finally { await browser.close(); }
  }
} finally { await server.close(); }
