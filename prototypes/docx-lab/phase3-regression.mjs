import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';
import { serve } from './qual-server.mjs';

const fixture = resolve('public/fixtures/handover-fa-en.docx');
const output = resolve(process.env.ZEROWORD_RESULTS ?? 'results/phase3');
const targets = [
  ['سرویس', 'بهره‌برداری', 'بازگشت به بهره‌برداری'],
  ['بازگشت', 'آغاز مجدد', 'آغاز مجدد به سرویس'],
];
const originalHeading = 'بازگشت به سرویس';
const browsers = { chrome: chromium, firefox, webkit };
const requested = process.argv.slice(2);
const results = {};
await mkdir(output, { recursive: true });
const server = await serve(process.env.ZEROWORD_DIST ?? 'dist');

async function openFixture(page, input = fixture) {
  await page.locator('#file').setInputFiles(input);
  await page.locator('#status[data-state=ready]').waitFor();
  await page.waitForFunction(() => !window.phaseZero.editor.fontMeasurement().resolving);
}

async function select(page, text) {
  return page.evaluate(text => {
    const { editor, focus } = window.phaseZero;
    focus();
    const [match] = editor.findMatches(text);
    if (!match || !editor.selectMatch(match).ok) throw new Error('Could not select ' + text);
    if (getSelection().toString() !== text) throw new Error('DOM selection disagrees with match.');
    return match.blockId;
  }, text);
}

async function expectParagraph(page, block, text) {
  await page.waitForFunction(({ block, text }) => {
    return window.phaseZero.editor.getParagraphText(block)?.acceptedText === text;
  }, { block, text }, { timeout: 3500 });
}

async function history(page, type) {
  const result = await page.evaluate(type => window.phaseZero.editor.exec({ type }), type);
  assert(result.ok, JSON.stringify(result));
}

async function download(page, selector) {
  const pending = page.waitForEvent('download', { timeout: 8000 });
  await page.locator(selector).click();
  return pending;
}

try {
  for (const [name, type] of Object.entries(browsers)) {
    if (requested.length && !requested.includes(name)) continue;
    const browser = await type.launch(name === 'chrome' ? { channel: 'chrome' } : {});
    const report = results[name] = { version: browser.version(), edits: [], errors: [] };
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1160 } });
      page.on('pageerror', error => report.errors.push(error.message));
      const preview = process.env.ZEROWORD_PHASE3_BASELINE !== '1';
      await page.goto(server.url + (preview ? '/preview.html' : '/'));
      for (const [before, replacement, after] of targets) {
        await openFixture(page);
        const block = await select(page, before);
        await page.keyboard.insertText(replacement);
        await expectParagraph(page, block, after);
        await history(page, 'undo');
        await expectParagraph(page, block, originalHeading);
        await history(page, 'redo');
        await expectParagraph(page, block, after);
        const editedPath = resolve(output, `${name}-${report.edits.length}-edited.docx`);
        const edited = await download(page, '#export');
        assert.match(edited.suggestedFilename(), /-edited\.docx$/);
        await edited.saveAs(editedPath);
        const original = await download(page, '#original');
        assert.deepEqual(await readFile(await original.path()), await readFile(fixture));
        await openFixture(page, editedPath);
        await expectParagraph(page, block, after);
        report.edits.push({ before, after, undoRedo: true, reopened: true, originalByteExact: true });
      }
      if (!preview) continue;
      await openFixture(page);
      await select(page, 'Field engineering');
      for (const label of ['Bold', 'Italic', 'Underline']) {
        const control = page.getByRole('button', { name: label, exact: true });
        const initial = await control.getAttribute('aria-pressed');
        await control.click();
        assert.notEqual(await control.getAttribute('aria-pressed'), initial, label);
        await page.getByRole('button', { name: 'Undo', exact: true }).click();
        assert.equal(await control.getAttribute('aria-pressed'), initial, label);
        await page.getByRole('button', { name: 'Redo', exact: true }).click();
        assert.notEqual(await control.getAttribute('aria-pressed'), initial, label);
      }
      assert.equal(await page.locator('#preview-page-count').textContent(), '3 pages');
      report.preview = { formattingUndoRedo: ['Bold', 'Italic', 'Underline'], pageCount: 3 };
      if (name === 'chrome' && process.env.ZEROWORD_PREVIEW_SCREENSHOT) {
        await page.screenshot({ path: process.env.ZEROWORD_PREVIEW_SCREENSHOT });
      }
    } catch (error) {
      report.errors.push(error.stack);
      process.exitCode = 1;
    } finally { await browser.close(); }
  }
} finally { await server.close(); }
await writeFile(resolve(output, 'phase3-regression.json'), JSON.stringify(results, null, 2) + '\n');
console.log(JSON.stringify(results, null, 2));
if (Object.values(results).some(report => report.errors.length)) process.exitCode = 1;
