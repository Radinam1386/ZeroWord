import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { chromium, firefox, webkit } from 'playwright';
import { serve } from '../prototypes/docx-lab/qual-server.mjs';

const targets = { chrome: [chromium, { channel: 'chrome' }], firefox: [firefox, {}], webkit: [webkit, {}] };
const requested = process.argv.slice(2);
const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
const viewport = '.alpha-engine > .docx-editor-one-surface__viewport';
const pages = '.alpha-engine .docx-page';
const sheet = '.alpha-engine [contenteditable=true].docx-pages';
const pictures = process.env.ZEROWORD_ALPHA_SCREENSHOTS;
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const select = (scope, name) => scope.getByRole('combobox', { name, exact: true });
const saved = page => page.locator('[data-save-state=saved]').getByText('Saved locally', { exact: true });

async function screenshot(page, name) {
  if (!pictures) return;
  await mkdir(pictures, { recursive: true });
  await page.screenshot({ path: resolve(pictures, name + '.png') });
}

async function pick(page, label, value, scope = page) {
  const dropdown = select(scope, label);
  await dropdown.focus();
  await dropdown.selectOption(value);
}

async function find(page, query) {
  await button(page, 'Find and replace').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Find', { exact: true }).fill(query);
  await button(dialog, 'Find next').click();
  await dialog.getByRole('status').getByText(/^1 \/ \d+$/).waitFor();
  await button(dialog, 'Close').click();
}

async function highlightState(page, label) {
  await page.waitForFunction(label => {
    const control = [...document.querySelectorAll('.inspector label')].find(label => label.textContent.startsWith('Highlight'));
    return control?.querySelector('select')?.selectedOptions[0]?.textContent === label;
  }, label);
}

async function paint(page, text, color) {
  await page.waitForFunction(({ text, color }) => {
    return [...document.querySelectorAll('.alpha-engine .layout-run-text')].some(run =>
      run.textContent.includes(text) && run.style.backgroundColor === color);
  }, { text, color });
}

async function dragSelection(page, first, last) {
  const fragment = page.locator('.alpha-engine .docx-paragraph-fragment')
    .filter({ hasText: first + ' ' + last }).first();
  await fragment.evaluate(node => node.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }));
  const [start, end] = await page.evaluate(({ first, last }) => {
    const runs = [...document.querySelectorAll('.alpha-engine .layout-run-text')];
    return [first, last].map((word, index) => {
      const run = runs.find(node => node.firstChild?.nodeType === Node.TEXT_NODE && node.textContent.includes(word));
      if (!run) throw new Error('No painted text for ' + word);
      const offset = run.textContent.indexOf(word);
      const range = document.createRange();
      range.setStart(run.firstChild, offset);
      range.setEnd(run.firstChild, offset + word.length);
      const box = range.getBoundingClientRect();
      return { x: index === 0 ? box.left + .3 : box.right - .3, y: box.top + box.height / 2 };
    });
  }, { first, last });
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 12 });
  await page.mouse.up();
}

async function exportDocx(page, name = 'Download edited DOCX copy') {
  const [download] = await Promise.all([page.waitForEvent('download'), button(page, name).click()]);
  return readFile(await download.path());
}

async function docxRuns(page, bytes) {
  const xml = strFromU8(unzipSync(bytes)['word/document.xml']);
  return page.evaluate(xml => {
    const ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const all = (node, name) => [...node.getElementsByTagNameNS(ns, name)];
    return all(doc, 'r').map(run => ({
      text: all(run, 't').map(node => node.textContent).join(''),
      highlight: all(run, 'highlight')[0]?.getAttributeNS(ns, 'val') ?? null,
    }));
  }, xml);
}

async function scrollMetrics(page) {
  return page.evaluate(({ viewport, pages }) => {
    const scroll = document.querySelector(viewport);
    const canvas = scroll.closest('.canvas');
    const rect = scroll.getBoundingClientRect();
    const sheet = [...document.querySelectorAll(pages)].at(-1).getBoundingClientRect();
    return {
      height: scroll.clientHeight, width: scroll.clientWidth, extent: scroll.scrollHeight,
      maxY: scroll.scrollHeight - scroll.clientHeight, y: scroll.scrollTop,
      maxX: scroll.scrollWidth - scroll.clientWidth, x: scroll.scrollLeft,
      top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right,
      status: document.querySelector('.status-bar').getBoundingClientRect().top,
      page: { height: sheet.height, width: sheet.width, top: sheet.top, bottom: sheet.bottom, left: sheet.left, right: sheet.right },
      canvasScroll: canvas.scrollTop, outerScroll: window.scrollY,
    };
  }, { viewport, pages });
}

async function wheelToBottom(page) {
  const before = await scrollMetrics(page);
  assert.ok(before.maxY > 0, JSON.stringify(before));
  await page.mouse.move(before.left + before.width / 2, before.top + before.height / 2);
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.mouse.wheel(0, before.extent * 2);
    try {
      await page.waitForFunction(viewport => {
        const box = document.querySelector(viewport);
        return box.scrollHeight - box.clientHeight - box.scrollTop < 2;
      }, viewport, { timeout: 1200 });
      break;
    } catch (error) {
      // Fit width can re-anchor while a resize is still publishing its new page sizes.
      if (error.name !== 'TimeoutError' || attempt === 2) throw error;
    }
  }
  const atBottom = await scrollMetrics(page);
  assert.ok(atBottom.page.bottom <= atBottom.bottom + 1 && atBottom.page.bottom > atBottom.top,
    JSON.stringify(atBottom));
  assert.ok(atBottom.bottom <= atBottom.status + 1, JSON.stringify(atBottom));
  assert.equal(atBottom.canvasScroll, 0);
  assert.equal(atBottom.outerScroll, 0);
  return atBottom;
}

async function verifyHighlight(page, name) {
  await find(page, 'Field engineering');
  await dragSelection(page, 'Field', 'engineering');
  await page.waitForFunction(() => getSelection().toString() === 'Field engineering');
  await pick(page, 'Highlight', 'yellow');
  await highlightState(page, 'Yellow');
  await paint(page, 'engineering', 'rgb(255, 255, 0)');
  await pick(page, 'Highlight', 'cyan');
  await highlightState(page, 'Cyan');
  await paint(page, 'engineering', 'rgb(0, 255, 255)');
  await page.locator(sheet).focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowRight');
  await highlightState(page, 'Cyan');

  await find(page, 'Field');
  await pick(page, 'Highlight', 'yellow');
  await find(page, 'Field engineering');
  await highlightState(page, 'Mixed colors');
  if (name === 'chrome') await screenshot(page, 'mixed-highlight');
  await pick(page, 'Highlight', 'none');
  await highlightState(page, 'No Color');
  await button(page, 'Undo').click();
  await find(page, 'Field engineering');
  await highlightState(page, 'Mixed colors');
  await button(page, 'Redo').click();
  await find(page, 'Field engineering');
  await highlightState(page, 'No Color');

  for (const [phrase, token] of [
    ['بازگشت به سرویس', 'بازگشت'],
    ['گیت‌وی اصلی با شناسه GW-42 (West Wing)', 'West'],
  ]) {
    await find(page, phrase);
    await pick(page, 'Highlight', 'yellow');
    await highlightState(page, 'Yellow');
    await paint(page, token, 'rgb(255, 255, 0)');
    await pick(page, 'Highlight', 'none');
    await highlightState(page, 'No Color');
    await pick(page, 'Highlight', 'cyan');
    await highlightState(page, 'Cyan');
  }
  await paint(page, 'بازگشت', 'rgb(0, 255, 255)');
  console.log(name, 'range highlighting, undo/redo and mixed state');

  await find(page, 'engineering');
  await pick(page, 'Text color', '193C69');
  assert.equal(await select(page, 'Text color').inputValue(), '193C69');
  await find(page, 'Field engineering');
  await page.waitForFunction(() => document.querySelector('.alpha-picker-caption select')?.selectedOptions[0]?.textContent === 'Mixed colors');
  await find(page, 'engineering');
  const toolbar = page.locator('.format-bar');
  const inspector = page.locator('.inspector');
  await pick(page, 'Typeface', 'Vazirmatn', toolbar);
  await pick(page, 'Font size', '14', inspector);
  assert.equal(await select(toolbar, 'Font size').inputValue(), '14');
  assert.equal(await select(inspector, 'Typeface').inputValue(), 'Vazirmatn');
  for (const mark of ['Bold', 'Italic', 'Underline', 'Strikethrough']) {
    await button(page, mark).click();
    await page.getByRole('button', { name: mark, exact: true, pressed: true }).waitFor();
  }
  await pick(page, 'Text color', 'auto');
  assert.equal(await select(page, 'Text color').inputValue(), 'auto');
  await button(page, 'Clear formatting').click();
  for (const mark of ['Bold', 'Italic', 'Underline', 'Strikethrough']) {
    await page.getByRole('button', { name: mark, exact: true, pressed: false }).waitFor();
  }

  await find(page, 'engineering');
  await page.locator(sheet).focus();
  await page.keyboard.press('ArrowRight');
  await pick(page, 'Highlight', 'yellow');
  await highlightState(page, 'Yellow');
  await page.keyboard.type(' AMBER');
  await paint(page, 'AMBER', 'rgb(255, 255, 0)');
  await pick(page, 'Highlight', 'none');
  await highlightState(page, 'No Color');
  await page.keyboard.type(' PLAIN');
  await paint(page, 'PLAIN', '');
  await page.keyboard.press('ArrowLeft');
  await highlightState(page, 'No Color');
  await find(page, 'AMBER');
  await highlightState(page, 'Yellow');
  await find(page, 'PLAIN');
  await highlightState(page, 'No Color');

  await button(page, 'Save Alpha revision').click();
  await saved(page).waitFor();
  const edited = await exportDocx(page);
  const runs = await docxRuns(page, edited);
  for (const [token, expected] of [['AMBER', 'yellow'], ['PLAIN', 'none'], ['بازگشت', 'cyan'], ['با شناسه', 'cyan'], ['West', 'cyan']]) {
    const run = runs.find(run => run.text.includes(token));
    assert.ok(run, JSON.stringify(runs.filter(run => run.highlight)));
    assert.equal(run.highlight, expected, token);
  }
  await page.reload();
  await saved(page).waitFor();
  await find(page, 'AMBER');
  await highlightState(page, 'Yellow');
  await find(page, 'PLAIN');
  await highlightState(page, 'No Color');
  await find(page, 'بازگشت به سرویس');
  await highlightState(page, 'Cyan');
  console.log(name, 'cursor pen, formatting controls, OOXML independent read and reload');
}

async function verifyEditing(page, name) {
  await find(page, 'End of record. Controlled copy for field operations.');
  await page.locator(sheet).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await pick(page, 'Highlight', 'yellow');
  await highlightState(page, 'Yellow');
  await page.keyboard.insertText('تأیید شیفت');
  await paint(page, 'تأیید', 'rgb(255, 255, 0)');
  await pick(page, 'Highlight', 'none');
  await page.keyboard.insertText(' GW-204');
  await paint(page, '204', '');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Shift readiness');
  await page.keyboard.press('Shift+Enter');
  await page.keyboard.type('Ops register');
  await page.keyboard.press('Backspace');
  await page.keyboard.type('r');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Delete');
  await page.keyboard.type('r');
  await paint(page, 'register', '');

  await find(page, 'Shift readiness');
  await page.locator(sheet).focus();
  await page.keyboard.press(mod + '+c');
  await find(page, 'Ops register');
  await page.locator(sheet).focus();
  await page.keyboard.press(mod + '+v');
  await page.waitForFunction(() => [...document.querySelectorAll('.alpha-engine .docx-paragraph-fragment')]
    .some(fragment => fragment.textContent.replace(/\s/g, '').includes('ShiftreadinessShiftreadiness')));
  await page.keyboard.press(mod + '+z');
  await paint(page, 'register', '');
  await find(page, 'Ops register');
  await page.locator(sheet).focus();
  await page.keyboard.press(mod + '+x');
  await page.waitForFunction(() => !document.querySelector('.alpha-engine .docx-pages').textContent.includes('Ops register'));
  await page.keyboard.press(mod + '+v');
  await paint(page, 'register', '');

  await find(page, 'Ops register');
  await page.locator(sheet).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowUp');
  await page.keyboard.press('Shift+ArrowUp');
  await page.waitForFunction(() => {
    const text = getSelection().toString();
    return text.includes('Shift readiness') && text.includes('Ops register');
  });
  await page.keyboard.press(mod + '+a');
  await page.waitForFunction(() => {
    const text = getSelection().toString();
    return text.includes('Field engineering') && text.includes('Ops register');
  });

  await find(page, 'Ops register');
  await page.locator(sheet).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  const paragraph = ' The field team compares source readings against the receiving shift record and documents every exception in the incident register.';
  await page.keyboard.insertText(paragraph.repeat(54) + ' End of reconciliation report.');
  await page.locator('.alpha-status').getByText(/Page [4-9] \/ [4-9]/).waitFor();
  await page.waitForFunction(viewport => {
    const scroll = document.querySelector(viewport).getBoundingClientRect();
    const caret = document.querySelector('.alpha-engine [data-docx-caret]')?.getBoundingClientRect();
    return caret && caret.y >= scroll.top && caret.bottom <= scroll.bottom + 1;
  }, viewport);
  const xml = strFromU8(unzipSync(await exportDocx(page))['word/document.xml']);
  assert.match(xml, /End of reconciliation report\./);
  assert.match(xml, /Shift readiness[\s\S]{0,800}<w:br\s*\/>[\s\S]{0,800}Ops register/);

  await button(page, 'Appearance').click();
  await page.getByRole('menuitem', { name: 'Dark', exact: true }).click();
  await button(page, 'Interface language').click();
  await page.getByRole('menuitem', { name: 'فارسی', exact: true }).click();
  await page.waitForFunction(() => document.documentElement.dir === 'rtl' && document.documentElement.dataset.theme === 'dark');
  await wheelToBottom(page);
  if (name === 'chrome') await screenshot(page, 'a4-scroll-rtl-dark');
  console.log(name, 'bilingual caret typing, editing keys, clipboard, automatic reflow and RTL dark UI');
}

async function verifyLayout(page, name) {
  const first = await scrollMetrics(page);
  assert.ok(Math.abs(first.page.width / first.page.height - 210 / 297) < .003);
  const firstBottom = await wheelToBottom(page);
  await page.locator('.alpha-status').getByText('Page 3 / 3', { exact: true }).waitFor();
  if (name === 'chrome') await screenshot(page, 'a4-scroll-bottom');
  assert.ok(firstBottom.y > 2000, JSON.stringify(firstBottom));
  await pick(page, 'Zoom', '160');
  await page.waitForFunction(viewport => {
    const box = document.querySelector(viewport);
    return box.scrollWidth - box.clientWidth > 100;
  }, viewport);
  await wheelToBottom(page);
  for (const side of ['left', 'right']) {
    await page.locator(viewport).evaluate((box, side) => {
      box.scrollLeft = side === 'left' ? 0 : box.scrollWidth;
    }, side);
    await page.waitForFunction(({ viewport, pages, side }) => {
      const box = document.querySelector(viewport);
      const last = [...box.querySelectorAll(pages)].at(-1);
      const sheet = last.getBoundingClientRect();
      const x = side === 'left' ? sheet.left + 2 : sheet.right - 2;
      return document.elementFromPoint(x, sheet.bottom - 80)?.closest(pages) === last;
    }, { viewport, pages, side });
  }
  await pick(page, 'Zoom', '100');
  await wheelToBottom(page);
  await pick(page, 'Zoom', '60');
  await wheelToBottom(page);
  await pick(page, 'Zoom', 'fit');
  await button(page, 'Focus mode').click();
  await page.locator('.format-bar').waitFor({ state: 'hidden' });
  await wheelToBottom(page);
  await button(page, 'Focus mode').click();
  await button(page, 'Document navigation').click();
  await wheelToBottom(page);
  await button(page, 'Document navigation').click();
  const before = await page.locator(viewport).boundingBox();
  const resizer = page.getByRole('separator', { name: 'Resize file inspector' });
  await resizer.focus();
  await resizer.press('ArrowLeft');
  const after = await page.locator(viewport).boundingBox();
  assert.notEqual(after.width, before.width);
  const gripWidth = await resizer.getAttribute('aria-valuenow');
  await resizer.hover({ position: { x: 6, y: 90 } });
  const grip = await resizer.boundingBox();
  await page.mouse.down();
  await page.mouse.move(grip.x - 25, grip.y + 90, { steps: 6 });
  await page.mouse.up();
  await page.waitForFunction(width => document.querySelector('.inspector .resizer').getAttribute('aria-valuenow') !== width, gripWidth);
  assert.notEqual((await page.locator(viewport).boundingBox()).width, after.width);
  await page.setViewportSize({ width: 690, height: 590 });
  await page.locator('.inspector').waitFor({ state: 'hidden' });
  await wheelToBottom(page);
  await button(page, 'File inspector').click();
  await select(page, 'Orientation').waitFor();
  await button(page, 'File inspector').click();
  await page.setViewportSize({ width: 1512, height: 982 });
  await pick(page, 'Orientation', 'landscape');
  await page.waitForFunction(pages => {
    const rect = document.querySelector(pages).getBoundingClientRect();
    return Math.abs(rect.width / rect.height - 297 / 210) < .003;
  }, pages);
  await wheelToBottom(page);
  await pick(page, 'Orientation', 'portrait');
  await pick(page, 'Go to page', '1');
  await page.locator('.alpha-status').getByText('Page 1 / 3', { exact: true }).waitFor();
  console.log(name, 'A4 fit/60/100/160%, horizontal and vertical ends, canvas resize and panels');
}

async function workflow(browser, name, url, check) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 }, colorScheme: 'light' });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto(url);
    await button(page, 'Open Alpha sample').click();
    await saved(page).waitFor();
    await check(page, name);
    assert.deepEqual(errors, []);
  } catch (error) {
    await page.screenshot({ path: resolve(process.env.TMPDIR || '/tmp', 'zeroword-' + name + '-' + check.name + '.png') }).catch(() => {});
    throw error;
  } finally {
    await page.close();
  }
}

const server = await serve(resolve('dist-alpha'));
const checks = { layout: verifyLayout, highlight: verifyHighlight, editing: verifyEditing };
const cases = process.env.ZEROWORD_ALPHA_CASES?.split(',') ?? Object.keys(checks);
try {
  for (const name of requested.length ? requested : Object.keys(targets)) {
    const [engine, options] = targets[name];
    const browser = await engine.launch({ ...options, headless: !process.env.ZEROWORD_HEADED });
    console.log(name, browser.version());
    try {
      for (const scenario of cases) {
        try {
          await workflow(browser, name, server.url, checks[scenario]);
        } catch (error) {
          process.exitCode = 1;
          console.error(name, scenario, error);
        }
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
