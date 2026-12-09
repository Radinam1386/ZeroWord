import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';
import { unzipSync, strFromU8 } from 'fflate';
import { serve } from './qual-server.mjs';

const output = resolve(process.env.ZEROWORD_RESULTS ?? 'results/qualification');
const corpus = resolve('results/corpus');
const fixture = resolve('public/fixtures/handover-fa-en.docx');
const cases = {
  handover: [fixture, 'بازگشت به سرویس', 'بازگشت به بهره‌برداری'],
  academic: [resolve(corpus, 'academic-fa.docx'), 'نشانۀ بازبینی پژوهش', 'یادداشت نهایی پژوهش'],
  register: [resolve(corpus, 'register-fa-en.docx'), 'گزارش میدانی', 'گزارش بهره‌برداری'],
  letter: [resolve(corpus, 'business-en-letter.docx'), 'Appendix. Independent measurements', 'Appendix. Verified measurements'],
};
if (process.env.ZEROWORD_EXTERNAL_DOCX) {
  cases.external = [process.env.ZEROWORD_EXTERNAL_DOCX, 'Meeting Minutes [Example]', 'Meeting Minutes [Reviewed]'];
}
const engines = { chrome: [chromium, { channel: 'chrome' }], firefox: [firefox, {}], webkit: [webkit, {}] };
const requested = process.argv[2] ?? 'corpus';
const only = process.argv.slice(3);
await mkdir(output, { recursive: true });
const server = await serve(process.env.ZEROWORD_DIST ?? 'dist');
const reports = [];

async function doc(page, input) {
  await page.locator('#file').setInputFiles(input);
  const marker = page.locator('#status:is([data-state="ready"], [data-state="error"], [data-state="readonly"], [data-state="blocked"])');
  await marker.waitFor({ timeout: 40_000 });
  return { state: await marker.getAttribute('data-state'), message: await marker.textContent() };
}

async function edit(page, before, after, via = 'keyboard') {
  const match = await page.evaluate(({ before, after, via }) => {
    const { editor, focus } = window.phaseZero;
    const [range] = editor.findMatches(before);
    if (!range) throw new Error('Missing fixture target: ' + before);
    focus();
    const result = via === 'command'
      ? editor.exec({ type: 'replaceMatch', match: range, text: after })
      : editor.selectMatch(range);
    if (!result.ok) throw new Error('Editor refused the operation: ' + JSON.stringify(result));
    return range;
  }, { before, after, via });
  if (via === 'keyboard') await page.keyboard.insertText(after);
  await page.waitForFunction(text => window.phaseZero.editor.findMatches(text).length > 0, after.slice(0, 100), { timeout: 5000 });
  return match;
}

async function exportUsingButton(page, filename, button = '#export') {
  const pending = page.waitForEvent('download', { timeout: 10_000 });
  await page.locator(button).click();
  const download = await pending;
  if (filename) await download.saveAs(filename);
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
}

async function ready(page, file) {
  const opened = await doc(page, file);
  assert.equal(opened.state, 'ready', opened.message);
  await page.waitForFunction(() => window.phaseZero.editor.fontMeasurement().resolving === false);
}

function readStory(data) {
  const parts = unzipSync(data, { filter: part => part.name === 'word/document.xml' });
  assert(parts['word/document.xml']);
  return strFromU8(parts['word/document.xml']);
}

async function observeLayout(page) {
  return page.evaluate(() => {
    const { editor } = window.phaseZero;
    return {
      totalPages: editor.getTotalPages(), setup: editor.getPageSetup(),
      fontMeasurement: editor.fontMeasurement().measurer,
      missingFonts: editor.snapshot().fontSubstitutions ?? [],
      pageBoxes: [...document.querySelectorAll('#editor .docx-page[data-page-index]')].map(node => {
        const { width, height } = node.getBoundingClientRect();
        return [Math.round(width), Math.round(height)];
      }),
    };
  });
}

async function nativeKeyboard(page) {
  await ready(page, cases.handover[0]);
  const result = {};
  async function check(name, run) {
    try { await run(); result[name] = 'PASS'; }
    catch (error) { result[name] = 'FAIL ' + error.message.trim().split('\n').filter(Boolean).join(' '); }
  }
  async function place(offset, term = 'West Wing') {
    return page.evaluate(({ offset, term }) => {
      const { editor, focus } = window.phaseZero;
      focus();
      const [match] = editor.findMatches(term);
      const point = { blockId: match.blockId, offset: match.start + offset };
      assertOk(editor.exec({ type: 'setSelection', range: { anchor: point, head: point } }));
      return point;
      function assertOk(operation) { if (!operation.ok) throw new Error('Could not set caret.'); }
    }, { offset, term });
  }
  const exact = text => page.evaluate(q => window.phaseZero.editor.findMatches(q).length, text);
  const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
  await check('arrowLeftRight', async () => {
    const point = await place(3);
    await page.keyboard.press('ArrowLeft');
    const left = await page.evaluate(() => window.phaseZero.editor.getSelectionRange().head);
    assert.deepEqual(left, { blockId: point.blockId, offset: point.offset - 1 });
    await page.keyboard.press('ArrowRight');
    assert.deepEqual(await page.evaluate(() => window.phaseZero.editor.getSelectionRange().head), point);
  });
  await check('backspaceUndoRedo', async () => {
    await place(3);
    await page.keyboard.press('Backspace');
    assert.equal(await exact('Wet Wing'), 1);
    await page.keyboard.press(mod + '+z');
    assert.equal(await exact('West Wing'), 1);
    await page.keyboard.press(mod + '+Shift+z');
    assert.equal(await exact('Wet Wing'), 1);
    await page.keyboard.press(mod + '+z');
    assert.equal(await exact('West Wing'), 1);
  });
  await check('forwardDeleteUndo', async () => {
    await place(3);
    await page.keyboard.press('Delete');
    assert.equal(await exact('Wes Wing'), 1);
    await page.keyboard.press(mod + '+z');
    assert.equal(await exact('West Wing'), 1);
  });
  await check('persianArrowLeftRight', async () => {
    const point = await place(2, 'پایش مصرف آب');
    await page.keyboard.press('ArrowLeft');
    assert.deepEqual(await page.evaluate(() => window.phaseZero.editor.getSelectionRange().head),
      { blockId: point.blockId, offset: point.offset + 1 });
    await page.keyboard.press('ArrowRight');
    assert.deepEqual(await page.evaluate(() => window.phaseZero.editor.getSelectionRange().head), point);
  });
  await check('persianBackspaceAndDelete', async () => {
    const heading = 'صورت‌جلسه تحویل سامانه پایش مصرف آب';
    const offset = heading.indexOf('پایش') + 2;
    await place(offset, heading);
    await page.keyboard.press('Backspace');
    assert.equal(await exact(heading.replace('پایش', 'پیش')), 1);
    await page.keyboard.press(mod + '+z');
    await place(offset, heading);
    await page.keyboard.press('Delete');
    assert.equal(await exact(heading.replace('پایش', 'پاش')), 1);
    await page.keyboard.press(mod + '+z');
    assert.equal(await exact(heading), 1);
  });
  await check('plainCopyPaste', async () => {
    const copied = await page.evaluate(() => {
      const { editor, focus } = window.phaseZero;
      focus();
      const [match] = editor.findMatches('West Wing');
      if (!editor.selectMatch(match).ok) throw new Error('Copy selection failed.');
      const data = new DataTransfer();
      document.activeElement.dispatchEvent(new ClipboardEvent('copy', { clipboardData: data, bubbles: true, cancelable: true }));
      const value = data.getData('text/plain');
      const [target] = editor.findMatches('End of record.');
      if (!editor.selectMatch(target).ok) throw new Error('Paste selection failed.');
      document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
      return value;
    });
    assert.equal(copied, 'West Wing');
    assert.equal(await exact('West Wing'), 2);
    await page.keyboard.press(mod + '+z');
    assert.equal(await exact('West Wing'), 1);
  });
  await check('persianCopyPasteWithZwnj', async () => {
    const copied = await page.evaluate(() => {
      const { editor, focus } = window.phaseZero;
      focus();
      const [match] = editor.findMatches('گیت‌وی اصلی');
      if (!editor.selectMatch(match).ok) throw new Error('Persian copy selection failed.');
      const copy = new DataTransfer();
      document.activeElement.dispatchEvent(new ClipboardEvent('copy', { clipboardData: copy, bubbles: true, cancelable: true }));
      const value = copy.getData('text/plain');
      const [target] = editor.findMatches('بازگشت به سرویس');
      if (!editor.selectMatch(target).ok) throw new Error('Persian paste selection failed.');
      const paste = new DataTransfer();
      paste.setData('text/plain', value);
      document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: paste, bubbles: true, cancelable: true }));
      return value;
    });
    assert.equal(copied, 'گیت‌وی اصلی');
    assert.equal(await exact('گیت‌وی اصلی'), 2);
    await page.keyboard.press(mod + '+z');
    assert.equal(await exact('گیت‌وی اصلی'), 1);
  });
  return result;
}

async function corpusSuite(page, name) {
  const results = [];
  for (const [label, [file, before, after]] of Object.entries(cases)) {
    const record = { fixture: label };
    results.push(record);
    try {
      if (label === 'external') {
        const observed = await doc(page, file);
        if (observed.state === 'readonly' || observed.state === 'blocked') {
          const original = await exportUsingButton(page, undefined, '#original');
          assert(original.equals(await readFile(file)), 'Original file bytes changed.');
          assert(await page.locator('#export').isDisabled());
          record.status = 'PASS';
          record.policy = 'Original preserved. ' + observed.message;
          continue;
        }
      }
      await ready(page, file);
      record.before = await observeLayout(page);
      await edit(page, before, after);
      const exported = resolve(output, name + '-' + label + '.docx');
      const data = await exportUsingButton(page, exported);
      record.exportedText = readStory(data).includes(after);
      assert(record.exportedText, 'Export does not contain expected edit.');
      await ready(page, exported);
      record.reopenedText = await page.evaluate(text => window.phaseZero.editor.findMatches(text).length > 0, after);
      record.after = await observeLayout(page);
      assert(record.reopenedText, 'Reopen does not contain expected edit.');
      record.status = 'PASS';
    } catch (error) {
      record.status = 'FAIL';
      record.error = error.message.split('\n')[0];
    }
  }
  await ready(page, fixture);
  const before = await page.evaluate(() => window.phaseZero.editor.getTotalPages());
  await edit(page, 'End of record.', 'Continuous-flow expansion. ' + 'Each sample was archived after comparing it with the original shift sheet. '.repeat(110));
  await page.waitForFunction(count => window.phaseZero.editor.getTotalPages() > count, before, { timeout: 12_000 });
  const reflow = { before, after: await page.evaluate(() => window.phaseZero.editor.getTotalPages()) };
  const advanced = resolve(corpus, 'unsupported-review.docx');
  const opened = await doc(page, advanced);
  const original = await exportUsingButton(page, undefined, '#original');
  const protection = {
    ...opened,
    editedExportDisabled: await page.locator('#export').isDisabled(),
    originalByteExact: original.equals(await readFile(advanced)),
  };
  return { documents: results, reflow, unsupported: protection, navigation: await nativeKeyboard(page) };
}

async function storageSuite(page, context) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.reload();
  await ready(page, fixture);
  await page.evaluate(async () => {
    const lab = window.phaseZero;
    const s = await lab.storageModule();
    const db = s.workspace('qualification-saved');
    const original = new Blob([lab.getOriginal()]);
    await s.beginWorkspace(db, 'report', original);
    let revision = 0;
    window.storageTest = {
      db, s,
      get revision() { return revision; },
      autosave: s.autosaver(
        async () => new Blob([await lab.save()]),
        async blob => { revision = await s.checkpoint(db, 'report', revision, blob); },
      ),
    };
  });
  await edit(page, 'West Wing', 'West Annex', 'command');
  await page.evaluate(() => window.storageTest.autosave.schedule());
  await page.waitForFunction(() => window.storageTest.revision === 1);
  await page.evaluate(() => window.storageTest.autosave.flush());
  const recent = await page.evaluate(async () => {
    const { s, db } = window.storageTest;
    const recovery = await s.recover(db, 'report');
    return [await s.digest(await recovery.latest.arrayBuffer()), await s.digest(await recovery.original.arrayBuffer())];
  });

  // A second tab reads the same DB. Its stale or concurrent updates cannot overwrite the winner.
  const second = await context.newPage();
  await second.goto(server.url + '/');
  const attempts = await Promise.all([page, second].map((tab) => tab.evaluate(async () => {
    const s = await window.phaseZero.storageModule();
    const db = s.workspace('qualification-saved');
    const { latest } = await s.recover(db, 'report');
    try { await s.checkpoint(db, 'report', 1, latest); return 'committed'; }
    catch (error) { return error.message; }
    finally { db.close(); }
  })));
  await second.close();
  assert(attempts.includes('committed') && attempts.includes('Revision conflict.'));
  const faults = await page.evaluate(async () => {
    const { s, db } = window.storageTest;
    const rejected = [];
    for (const kind of ['AbortError', 'QuotaExceededError']) {
      const { latest } = await s.recover(db, 'report');
      try {
        await s.checkpoint(db, 'report', 2, latest, () => { throw new DOMException('Injected save interruption', kind); });
      } catch (error) { rejected.push(error.name); }
    }
    const { current } = await s.recover(db, 'report');
    return { rejected, current, stagedOrphan: !!await db.revisions.get(['report', 3]) };
  });
  assert.deepEqual(faults, { rejected: ['AbortError', 'QuotaExceededError'], current: 2, stagedOrphan: false });

  const fingerprint = await page.evaluate(async () => {
    const { s, db } = window.storageTest;
    const backup = await s.createBackup(await s.recover(db, 'report'));
    const restored = s.workspace('qualification-restored');
    try {
      await s.restoreBackup(restored, 'from-backup', backup);
      const recovered = await s.recover(restored, 'from-backup');
      const latest = await s.digest(await recovered.latest.arrayBuffer());
      const original = await s.digest(await recovered.original.arrayBuffer());
      return { latest, original, backupBytes: backup.byteLength, storage: await navigator.storage.estimate(), persisted: await navigator.storage.persisted() };
    } finally { restored.close(); }
  });
  assert.equal(fingerprint.latest, recent[0]);
  assert.equal(fingerprint.original, recent[1]);

  await page.close();
  server.offline();
  try {
    const offline = await context.newPage();
    await offline.goto(server.url, { timeout: 25_000 });
    const recovered = await offline.evaluate(async () => {
      const s = await window.phaseZero.storageModule();
      const db = s.workspace('qualification-saved');
      try {
        const item = await s.recover(db, 'report');
        return { digest: await s.digest(await item.latest.arrayBuffer()), revision: item.current, bytes: Array.from(new Uint8Array(await item.latest.arrayBuffer())) };
      } finally { db.close(); }
    });
    assert.equal(recovered.digest, recent[0]);
    assert.equal(recovered.revision, 2);
    await ready(offline, {
      name: 'recovered.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: Buffer.from(recovered.bytes),
    });
    assert.equal(await offline.evaluate(() => window.phaseZero.editor.findMatches('West Annex').length), 1);
    const copy = await exportUsingButton(offline);
    assert(readStory(copy).includes('West Annex'));
    return { revision: recovered.revision, faults, attempts, fingerprint, offline: true, offlineRequests: server.offlineRequests };
  } finally { server.online(); }
}

function rssMiB(info) {
  const ids = info.processInfo.map(process => process.id).join(',');
  try {
    return execFileSync('ps', ['-o', 'rss=', '-p', ids], { encoding: 'utf8' })
      .trim().split(/\s+/).reduce((sum, item) => sum + Number(item), 0) / 1024;
  } catch { return null; }
}

async function bench(browser, sampleCount = 3) {
  const protocol = await browser.newBrowserCDPSession();
  const rows = [];
  for (const count of [10, 50, 100]) {
    const path = resolve(corpus, 'benchmark-' + String(count).padStart(3, '0') + '.docx');
    for (let trial = 1; trial <= sampleCount; trial++) {
      const context = await browser.newContext({ viewport: { width: 1400, height: 1100 } });
      try {
        const page = await context.newPage();
        await page.goto(server.url);
        const initialRSS = rssMiB(await protocol.send('SystemInfo.getProcessInfo'));
        const started = Date.now();
        await ready(page, path);
        const openMs = Date.now() - started;
        const firstPageCount = await page.evaluate(() => window.phaseZero.editor.getTotalPages());
        const fullPagination = page.waitForFunction(
          expected => window.phaseZero.editor.getTotalPages() >= expected, count, { timeout: 15_000 },
        ).then(() => Date.now() - started, () => null);
        const openRSS = rssMiB(await protocol.send('SystemInfo.getProcessInfo'));
        const inputs = [];
        const selectionMs = [];
        let firstUsableEditMs;
        for (let key = 0; key < 8; key++) {
          const expected = 'گزارش میدانی' + 'x'.repeat(key + 1);
          selectionMs.push(await page.evaluate(expected => {
            const { editor, focus } = window.phaseZero;
            focus();
            const previous = expected.slice(0, -1);
            const [match] = editor.findMatches(previous);
            if (!match) throw new Error('Typing target was lost.');
            const caret = { blockId: match.blockId, offset: match.start + match.length };
            const began = performance.now();
            const selected = editor.exec({ type: 'setSelection', range: { anchor: caret, head: caret } });
            if (!selected.ok) throw new Error('Could not place benchmark caret.');
            const selectMs = performance.now() - began;
            const surface = document.querySelector('#editor .docx-pages');
            window.inputLag = null;
            surface.addEventListener('beforeinput', () => {
              const start = performance.now();
              const observer = new MutationObserver(() => {
                if (editor.findMatches(expected).length === 0) return;
                observer.disconnect();
                requestAnimationFrame(() => requestAnimationFrame(() => { window.inputLag = performance.now() - start; }));
              });
              observer.observe(surface, { subtree: true, childList: true, characterData: true });
            }, { capture: true, once: true });
            return selectMs;
          }, expected));
          await page.keyboard.press('x');
          await page.waitForFunction(() => window.inputLag !== null, undefined, { timeout: 15_000 });
          if (key === 0) firstUsableEditMs = Date.now() - started;
          inputs.push(await page.evaluate(() => window.inputLag));
        }
        const fullPaginationMs = await fullPagination;
        const after = await observeLayout(page);
        const save = await page.evaluate(async () => {
          const lab = window.phaseZero;
          const storage = await lab.storageModule();
          const db = storage.workspace('performance-checkpoint');
          await storage.beginWorkspace(db, 'sample', new Blob([lab.getOriginal()]));
          const started = performance.now();
          try {
            const bytes = await lab.save();
            const ms = performance.now() - started;
            await storage.checkpoint(db, 'sample', 0, new Blob([bytes]));
            return { ms, commitMs: performance.now() - started - ms, size: bytes.byteLength };
          } finally { db.close(); }
        });
        const endRSS = rssMiB(await protocol.send('SystemInfo.getProcessInfo'));
        rows.push({ count, trial, firstPageCount, after: after.totalPages,
          openMs, fullPaginationMs, firstUsableEditMs, selectionMs, inputs, exportMs: save.ms,
          checkpointMs: save.commitMs, bytes: save.size, initialRSS, openRSS, endRSS });
        console.log('benchmark', JSON.stringify(rows.at(-1)));
        await writeFile(resolve(output, 'performance.json'), JSON.stringify(rows, null, 2) + '\n');
      } finally { await context.close(); }
    }
  }
  return rows;
}

try {
  for (const [name, [engine, options]] of Object.entries(engines)) {
    if (only.length && !only.includes(name)) continue;
    if (['benchmark', 'pdf'].includes(requested) && name !== 'chrome') continue;
    const browser = await engine.launch(options);
    const result = { name, version: browser.version(), errors: [], externalRequests: [] };
    reports.push(result);
    try {
      const context = await browser.newContext({ viewport: { width: 1400, height: 1160 } });
      context.on('page', (tab) => tab.on('pageerror', error => result.errors.push(error.message)));
      await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => {
        result.externalRequests.push(route.request().url());
        return route.abort();
      });
      const page = await context.newPage();
      await page.goto(server.url);
      if (requested === 'corpus') result.corpus = await corpusSuite(page, name);
      else if (requested === 'storage') result.storage = await storageSuite(page, context);
      else if (requested === 'benchmark') result.bench = await bench(browser);
      else if (requested === 'pdf') {
        if (process.env.ZEROWORD_PRINT_MODE === 'baseline') {
          await page.goto(server.url + '/?print=baseline');
        }
        result.pdf = {};
        for (const fixtureName of ['handover', 'register', 'letter']) {
          try {
            await ready(page, cases[fixtureName][0]);
            result.pdf[fixtureName] = await page.evaluate(() => window.phaseZero.preparePrint());
            await page.pdf({ path: resolve(output, 'chrome-' + fixtureName + '.pdf'), preferCSSPageSize: true, printBackground: true, tagged: true });
          } catch (error) {
            result.pdf[fixtureName] = { error: error.message.split('\n')[0] };
          }
        }
      } else throw new Error('Unknown qualification suite: ' + requested);
    } catch (error) {
      result.error = error.stack;
    } finally { await browser.close(); }
  }
} finally { await server.close(); }
await writeFile(resolve(output, requested + '.json'), JSON.stringify(reports, null, 2) + '\n');
for (const result of reports) console.log(result.name, result.version, result.error ?? JSON.stringify({ errors: result.errors, external: result.externalRequests.length, pdf: result.pdf, storage: result.storage, docs: result.corpus?.documents.map(doc => [doc.fixture, doc.status, doc.before?.totalPages, doc.after?.totalPages, doc.error]), unsupported: result.corpus?.unsupported, navigation: result.corpus?.navigation }));
if (reports.some(report => report.error || report.errors.length || report.externalRequests.length ||
  report.corpus?.documents.some(doc => doc.status !== 'PASS') ||
  Object.values(report.corpus?.navigation ?? {}).some(status => status !== 'PASS') ||
  Object.values(report.pdf ?? {}).some(result => result.error))) process.exitCode = 1;
