import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
import { chromium, firefox, webkit } from 'playwright';
import { serve } from '../prototypes/docx-lab/qual-server.mjs';

const lab = new URL('../prototypes/docx-lab/', import.meta.url);
const fixture = await readFile(new URL('public/fixtures/handover-fa-en.docx', lab));
const unsupported = await readFile(new URL('results/corpus/unsupported-review.docx', lab));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const readStory = bytes => strFromU8(unzipSync(bytes)['word/document.xml']);
const file = (name, buffer) => ({ name, buffer, mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
const engines = { chrome: [chromium, { channel: 'chrome' }], firefox: [firefox, {}], webkit: [webkit, {}] };
const requested = process.argv.slice(2);
const results = {};
const output = process.env.ZEROWORD_ALPHA_RESULTS;
const server = await serve(resolve('dist-alpha'));
const stable = await serve(resolve('dist'));
const button = (page, name) => page.getByRole('button', { name, exact: true });
const select = (page, name) => page.getByRole('combobox', { name, exact: true });
const surface = page => page.locator('.alpha-engine .docx-pages[contenteditable=true]');
const saved = page => page.locator('[data-save-state=saved]').getByText('Saved locally', { exact: true });
const platformKey = process.platform === 'darwin' ? 'Meta' : 'Control';

async function download(page, action) {
  const [artifact] = await Promise.all([page.waitForEvent('download'), action()]);
  return { name: artifact.suggestedFilename(), bytes: await readFile(await artifact.path()) };
}

async function newDocument(page, title) {
  await button(page, 'New document').click();
  await page.getByLabel('Document title').fill(title);
  await button(page, 'Create DOCX').click();
  await surface(page).waitFor();
  await saved(page).waitFor();
  return page.url().split('/').at(-1);
}

async function readDatabase(page, id) {
  return page.evaluate(async id => {
    const db = await new Promise((ok, fail) => {
      const open = indexedDB.open('zeroword-workspace-alpha');
      open.onsuccess = () => ok(open.result);
      open.onerror = () => fail(open.error);
    });
    try {
      const tx = db.transaction(['documents', 'originals', 'revisions', 'recovery']);
      const request = (store, method, value) => new Promise((ok, fail) => {
        const operation = tx.objectStore(store)[method](value);
        operation.onsuccess = () => ok(operation.result);
        operation.onerror = () => fail(operation.error);
      });
      const [document, revisions, original, recovery] = await Promise.all([
        request('documents', 'get', id),
        request('revisions', 'getAll'),
        request('originals', 'get', id),
        request('recovery', 'get', id),
      ]);
      const related = revisions.filter(row => row.documentId === id);
      return {
        head: document.currentRevisionId, revisionCount: related.length, recovery: recovery?.revisionId,
        original: Array.from(new Uint8Array(original.bytes)),
        bytes: Array.from(new Uint8Array(related.find(row => row.id === document.currentRevisionId).bytes ?? original.bytes)),
      };
    } finally { db.close(); }
  }, id);
}

async function replace(page, before, after) {
  await button(page, 'Find and replace').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Find', { exact: true }).fill(before);
  await dialog.getByLabel('Replace with', { exact: true }).fill(after);
  await button(dialog, 'Replace one').click();
  await dialog.getByText('One match replaced.', { exact: true }).waitFor();
  await button(dialog, 'Close').click();
}

async function workflow(browser, name) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  const external = [];
  context.on('page', tab => tab.on('pageerror', error => errors.push(error.message)));
  context.on('request', request => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith(server.url) && !request.url().startsWith(stable.url)) {
      external.push(request.url());
    }
  });
  const page = await context.newPage();
  const startup = Date.now();
  await page.goto(server.url);
  await button(page, 'New document').waitFor();
  const startupMs = Date.now() - startup;
  assert.equal((await page.evaluate(() => performance.getEntriesByType('resource').map(e => e.name)))
    .some(url => /AlphaEditor|harfbuzz/.test(url)), false, 'Dashboard requested editor assets.');
  const documentStart = Date.now();
  const id = await newDocument(page, 'Alpha notes');
  const openMs = Date.now() - documentStart;
  const blank = await download(page, () => button(page, 'Download original').click());
  assert.equal(blank.name, 'Alpha notes.docx');
  assert.match(readStory(blank.bytes), /w:pgSz[^>]*w:w="11906"[^>]*w:h="16838"/);
  const marker = 'Blue annex readiness report.';
  await surface(page).focus();
  await page.keyboard.insertText(marker);
  await page.locator('.alpha-engine .docx-paragraph-fragment').filter({ hasText: marker }).waitFor();
  await page.keyboard.press(platformKey + '+s');
  await saved(page).waitFor();
  const first = await readDatabase(page, id);
  assert.match(readStory(Buffer.from(first.bytes)), /Blue annex readiness report\./);
  assert.equal(sha256(Buffer.from(first.original)), sha256(blank.bytes));
  assert.equal(first.revisionCount, 2);

  await button(page, 'Find and replace').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Find', { exact: true }).fill('readiness');
  await button(dialog, 'Find next').click();
  await dialog.getByText('1 / 1', { exact: true }).waitFor();
  await button(dialog, 'Close').click();
  await button(page, 'Bold').click();
  await page.getByRole('button', { name: 'Bold', exact: true, pressed: true }).waitFor();
  await button(page, 'Undo').click();
  await page.getByRole('button', { name: 'Bold', exact: true, pressed: false }).waitFor();
  await button(page, 'Redo').click();
  await page.getByRole('button', { name: 'Bold', exact: true, pressed: true }).waitFor();
  await select(page.locator('.format-bar'), 'Typeface').selectOption({ label: 'Vazirmatn' });
  await page.waitForFunction(() => document.querySelector('.format-bar .font-tools select')?.value === 'Vazirmatn');
  await select(page, 'Paper size').selectOption('Letter');
  await select(page, 'Orientation').selectOption('landscape');
  if (name === 'chrome' && process.env.ZEROWORD_ALPHA_SCREENSHOTS) {
    await page.screenshot({ path: resolve(process.env.ZEROWORD_ALPHA_SCREENSHOTS, 'alpha-editing.png') });
  }
  await saved(page).waitFor();
  const formatted = await download(page, () => button(page, 'Download edited DOCX copy').click());
  assert.equal(formatted.name, 'Alpha notes-alpha-copy.docx');
  const formattedStory = readStory(formatted.bytes);
  assert.match(formattedStory, /<w:b\b/);
  assert.match(formattedStory, /Vazirmatn/);
  assert.match(formattedStory, /w:orient="landscape"/);

  const picker = page.getByLabel('Local DOCX input');
  await picker.setInputFiles(file('Operations handover.docx', fixture));
  await page.waitForURL(url => url.hash.startsWith('#/document/') && !url.hash.endsWith(id));
  await surface(page).waitFor();
  await page.locator('.alpha-status').getByText(/Page 1 \/ 3/).waitFor();
  const importedId = page.url().split('/').at(-1);
  await replace(page, 'بازگشت به سرویس', 'بازگشت به بهره‌برداری');
  await saved(page).waitFor();
  const imported = await readDatabase(page, importedId);
  assert.match(readStory(Buffer.from(imported.bytes)), /بازگشت به بهره‌برداری/);
  assert.equal(sha256(Buffer.from(imported.original)), sha256(fixture));
  const original = await download(page, () => button(page, 'Download original').click());
  assert.equal(sha256(original.bytes), sha256(fixture));

  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    window.undoQuota = () => { IDBObjectStore.prototype.put = original; };
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'documents' && this.transaction.db.name === 'zeroword-workspace-alpha') {
        throw new DOMException('Injected checkpoint quota failure', 'QuotaExceededError');
      }
      return original.apply(this, args);
    };
  });
  await replace(page, 'West Wing', 'West Annex');
  await page.locator('[data-save-state=failed]').getByText(/storage is full/).waitFor();
  const failed = await readDatabase(page, importedId);
  assert.equal(failed.head, imported.head);
  assert.equal(failed.revisionCount, imported.revisionCount);
  await page.evaluate(() => window.undoQuota());
  await button(page, 'Save Alpha revision').click();
  await saved(page).waitFor();
  const retried = await readDatabase(page, importedId);
  assert.match(readStory(Buffer.from(retried.bytes)), /West Annex/);
  assert.equal(retried.recovery, imported.head);

  const second = await context.newPage();
  await second.goto(page.url());
  await saved(second).waitFor().catch(async error => {
    const status = await second.locator('[data-save-state]').allTextContents();
    const painted = await second.locator('.alpha-engine .docx-page').count();
    throw new Error('Second tab status ' + JSON.stringify({ status, painted }), { cause: error });
  });
  await replace(page, 'West Annex', 'North Annex');
  await saved(page).waitFor();
  await replace(second, 'West Annex', 'South Annex');
  await second.locator('[data-save-state=conflict]').waitFor();
  const conflictCopy = await download(second, () => button(second, 'Download edited DOCX copy').click());
  assert.match(readStory(conflictCopy.bytes), /South Annex/);
  const winner = readStory(Buffer.from((await readDatabase(page, importedId)).bytes));
  assert.match(winner, /North Annex/);
  assert.doesNotMatch(winner, /South Annex/);
  await second.close();

  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const documentUrl = page.url();
  await context.setOffline(true);
  await replace(page, 'North Annex', 'Offline Annex');
  await saved(page).waitFor();
  await page.close();
  const reopened = await context.newPage();
  await reopened.goto(documentUrl);
  await saved(reopened).waitFor();
  await reopened.locator('.alpha-engine .docx-paragraph-fragment').filter({ hasText: 'Offline Annex' }).waitFor();
  const offline = await readDatabase(reopened, importedId);
  assert.equal(sha256(Buffer.from(offline.original)), sha256(fixture));
  assert.match(readStory(Buffer.from(offline.bytes)), /Offline Annex/);
  if (name === 'chrome' && process.env.ZEROWORD_ALPHA_SCREENSHOTS) {
    await button(reopened, 'Appearance').click();
    await reopened.getByRole('menuitem', { name: 'Dark', exact: true }).click();
    await reopened.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
    await reopened.screenshot({ path: resolve(process.env.ZEROWORD_ALPHA_SCREENSHOTS, 'alpha-bilingual-dark.png') });
  }

  await reopened.getByRole('link', { name: 'Back to library', exact: true }).click();
  await button(reopened, 'New document').waitFor();
  await reopened.getByRole('link', { name: 'Open Operations handover', exact: true }).click();
  await reopened.locator('.alpha-engine .docx-paragraph-fragment').filter({ hasText: 'Offline Annex' }).waitFor();
  await button(reopened, 'Open previous saved copy').click();
  await reopened.locator('.alpha-engine .docx-paragraph-fragment').filter({ hasText: 'North Annex' }).waitFor();
  assert.notEqual(reopened.url().split('/').at(-1), importedId);
  await context.setOffline(false);
  await reopened.getByRole('link', { name: 'Preferences', exact: true }).click();
  const backup = await download(reopened, () => button(reopened, 'Download workspace backup').click());
  const entries = unzipSync(backup.bytes);
  const manifest = JSON.parse(strFromU8(entries['manifest.json']));
  assert.equal(manifest.scope, 'alpha');
  const backedUp = manifest.documents.find(document => document.name === 'Operations handover');
  assert.match(readStory(entries['revisions/' + backedUp.currentRevisionId + '.docx']), /Offline Annex/);
  assert.equal(sha256(entries['originals/' + backedUp.id + '.docx']), sha256(fixture));
  const backupFile = { name: backup.name, mimeType: 'application/zip', buffer: backup.bytes };
  await reopened.getByLabel('Workspace backup input').setInputFiles(backupFile);
  await reopened.getByRole('dialog', { name: 'Restore workspace backup' }).waitFor();
  await button(reopened, 'Restore backup').click();
  await reopened.getByText('Backup restored.', { exact: true }).waitFor();

  await reopened.getByRole('link', { name: 'Library', exact: true }).click();
  const elementsId = await newDocument(reopened, 'Element checks');
  await select(reopened, 'Insert').selectOption({ label: 'Table (2 × 3)' });
  await reopened.locator('.alpha-engine .docx-page table, .alpha-engine .layout-table').first().waitFor();
  await saved(reopened).waitFor();
  assert.match(readStory(Buffer.from((await readDatabase(reopened, elementsId)).bytes)), /<w:tbl>/);
  const image = Object.entries(unzipSync(fixture)).find(([path]) => /word\/media\/.+\.png$/i.test(path))?.[1];
  assert.ok(image, 'The fixture must include an authored diagram');
  await reopened.locator('.format-bar input[accept^="image/png"]').setInputFiles({
    name: 'operations-diagram.png', mimeType: 'image/png', buffer: Buffer.from(image),
  });
  await reopened.locator('.alpha-engine .docx-page img').first().waitFor();
  await saved(reopened).waitFor();
  const withImage = unzipSync(Buffer.from((await readDatabase(reopened, elementsId)).bytes));
  assert(Object.entries(withImage).some(([path, bytes]) => path.startsWith('word/media/') && sha256(bytes) === sha256(image)));

  await reopened.getByLabel('Local DOCX input').setInputFiles(file('Unsupported review.docx', unsupported));
  await reopened.getByRole('alert').getByText(/outside the Alpha editing scope/).waitFor();
  assert.equal(await surface(reopened).count(), 0);
  const blockedOriginal = await download(reopened, () => button(reopened, 'Download original').first().click());
  assert.equal(sha256(blockedOriginal.bytes), sha256(unsupported));
  const normal = await context.newPage();
  await normal.goto(stable.url + '/#/settings');
  await normal.getByLabel('Workspace backup input').setInputFiles(backupFile);
  await normal.getByRole('alert').getByText(/unsupported format/).waitFor();
  assert.equal(await button(normal, 'New document').count(), 0);
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  await context.close();
  return { startupMs, openMs, originals: 'byte-exact', quotaRollback: true, conflict: true, offline: true, backupRestore: true,
    previousCopy: true, tableAndImage: true };
}

async function restartWorkflow() {
  const directory = await mkdtemp(resolve(tmpdir(), 'zeroword-alpha-restart-'));
  const launch = () => chromium.launchPersistentContext(directory, { channel: 'chrome' });
  let context;
  try {
    context = await launch();
    const tab = context.pages()[0];
    await tab.goto(server.url);
    const id = await newDocument(tab, 'Restart check');
    await surface(tab).focus();
    await tab.keyboard.insertText('Verified after browser restart.');
    await tab.keyboard.press(platformKey + '+s');
    await saved(tab).waitFor();
    const revision = await readDatabase(tab, id);
    const url = tab.url();
    await context.close();
    context = await launch();
    const reopened = context.pages()[0];
    await reopened.goto(url);
    await reopened.locator('.alpha-engine .docx-paragraph-fragment').filter({ hasText: 'Verified after browser restart.' }).waitFor();
    const recovered = await readDatabase(reopened, id);
    assert.equal(recovered.head, revision.head);
    assert.equal(sha256(Buffer.from(recovered.bytes)), sha256(Buffer.from(revision.bytes)));
    assert.equal(sha256(Buffer.from(recovered.original)), sha256(Buffer.from(revision.original)));
  } finally {
    await context?.close();
    await rm(directory, { recursive: true, force: true });
  }
}

try {
  if (process.env.ZEROWORD_ALPHA_SCREENSHOTS) await mkdir(process.env.ZEROWORD_ALPHA_SCREENSHOTS, { recursive: true });
  for (const [name, [engine, options]] of Object.entries(engines)) {
    if (requested.length && !requested.includes(name)) continue;
    const browser = await engine.launch(options);
    try {
      results[name] = { version: browser.version(), ...await workflow(browser, name) };
      if (name === 'chrome') {
        await restartWorkflow();
        results[name].browserRestart = true;
      }
    } catch (error) {
      results[name] = { version: browser.version(), error: error.stack };
      process.exitCode = 1;
    } finally { await browser.close(); }
    console.log(JSON.stringify({ [name]: results[name] }, null, 2));
  }
} finally {
  await Promise.all([server.close(), stable.close()]);
  if (output) {
    await mkdir(output, { recursive: true });
    await writeFile(resolve(output, 'alpha-integration.json'), JSON.stringify(results, null, 2) + '\n');
  }
}
