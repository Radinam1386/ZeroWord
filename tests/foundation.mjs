import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';
import axe from 'axe-core';
import { checkOfflineUpdate } from './offline-update.mjs';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

const fixture = await readFile(new URL('../prototypes/docx-lab/public/fixtures/handover-fa-en.docx', import.meta.url));
const file = (name = 'Mixed handover.docx', buffer = fixture) => ({
  name, mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer,
});
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const name = (page, role, label) => page.getByRole(role, { name: label, exact: true });
const button = (page, label) => name(page, 'button', label);
const link = (page, label) => name(page, 'link', label);
const heading = (page, label) => name(page, 'heading', label);
const modal = page => page.getByRole('dialog');
const menuItem = (page, label) => name(page, 'menuitem', label);
const screenshots = process.env.ZEROWORD_SCREENSHOTS;
const mode = process.argv[2] ?? 'chromium';
const launchers = {
  chromium: [chromium, {}],
  chrome: [chromium, { channel: 'chrome' }],
  firefox: [firefox, {}],
  webkit: [webkit, {}],
};
assert.ok(mode in launchers, 'Choose chrome, chromium, firefox or webkit');

async function serve(kind, configured) {
  if (configured) return { url: configured, close: () => undefined };
  const tcp = createServer();
  const port = await new Promise((ok, fail) => {
    tcp.on('error', fail);
    tcp.listen(0, '127.0.0.1', () => ok(tcp.address().port));
  });
  await new Promise(ok => tcp.close(ok));
  const child = spawn(process.execPath, [
    'node_modules/vite/bin/vite.js', ...(kind === 'preview' ? ['preview'] : []),
    '--host', '127.0.0.1', '--port', String(port), '--strictPort',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  const url = 'http://127.0.0.1:' + port + '/';
  let output = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => { output += chunk; });
  try {
    for (let attempt = 0; attempt < 150; attempt++) {
      if (child.exitCode !== null) throw new Error(output);
      if (await fetch(url).then(response => response.ok).catch(() => false)) return { url, close: () => child.kill() };
      await new Promise(ok => setTimeout(ok, 60));
    }
    throw new Error('Vite did not start: ' + output);
  } catch (error) {
    child.kill();
    throw error;
  }
}

async function shot(page, filename) {
  if (!screenshots) return;
  await mkdir(screenshots, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: resolve(screenshots, filename + '.png'), animations: 'disabled' });
}

async function downloaded(page, click) {
  const [download] = await Promise.all([page.waitForEvent('download'), click()]);
  return { filename: download.suggestedFilename(), bytes: await readFile(await download.path()) };
}

async function audit(page, label) {
  await page.evaluate(axe.source);
  const violations = await page.evaluate(async () => (await window.axe.run({
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
  })).violations.map(item => [item.id, item.nodes.map(node => node.target)]));
  assert.deepEqual(violations, [], label);
}

async function browserWorkflow(context, base) {
  const page = await context.newPage();
  const errors = [];
  const external = [];
  page.on('pageerror', error => errors.push(error.message));
  context.on('request', request => { if (!request.url().startsWith(base) && /^https?:/.test(request.url())) external.push(request.url()); });
  const begin = Date.now();
  await page.goto(base);
  await heading(page, 'Documents').waitFor();
  const startup = Date.now() - begin;
  await shot(page, 'empty-en-light');

  await button(page, 'New folder').click();
  await page.getByLabel('Name', { exact: true }).fill('Studio');
  await button(page, 'Save').click();
  await heading(page, 'Studio').waitFor();
  await button(page, 'Folder actions').click();
  await menuItem(page, 'Rename folder').click();
  await page.getByLabel('Name', { exact: true }).fill('Editorial');
  await button(page, 'Save').click();
  await heading(page, 'Editorial').waitFor();
  await button(page, 'New folder').click();
  await page.getByLabel('Name', { exact: true }).fill('editorial');
  await button(page, 'Save').click();
  await modal(page).getByRole('alert').getByText(/already has/).waitFor();
  await button(page, 'Cancel').click();

  const picker = page.getByLabel('Local DOCX input');
  await picker.setInputFiles(file('Broken.docx', Buffer.from('not a document')));
  await page.getByRole('alert').getByText(/valid, unencrypted DOCX/).waitFor();
  assert.equal(await page.locator('.document-card').count(), 0);
  await page.locator('.lab[aria-busy=false]').waitFor();
  await picker.setInputFiles([file(), file('Broken.docx', Buffer.from('broken'))]);
  await page.getByRole('alert').getByText(/valid, unencrypted DOCX/).waitFor();
  assert.equal(await page.locator('.document-card').count(), 0);
  await page.locator('.lab[aria-busy=false]').waitFor();
  const importStart = Date.now();
  await picker.setInputFiles(file());
  await button(page, 'Options for Mixed handover').waitFor();
  const importTime = Date.now() - importStart;
  await page.evaluate(payload => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([new Uint8Array(payload)], 'یادداشت تهران.docx', { type: 'application/octet-stream' }));
    document.querySelector('.lab').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
  }, Array.from(fixture));
  await button(page, 'Options for یادداشت تهران').waitFor();

  await button(page, 'Options for Mixed handover').click();
  await menuItem(page, 'Rename document').click();
  await page.getByLabel('Name', { exact: true }).fill('Studio handover');
  await button(page, 'Save').click();
  await button(page, 'Options for Studio handover').click();
  await menuItem(page, 'Add to favorites').click();
  await link(page, 'Favorites').click();
  await heading(page, 'Favorites').waitFor();
  await button(page, 'Options for Studio handover').waitFor();
  assert.equal(await page.locator('.document-card').count(), 1);
  await button(page, 'Options for Studio handover').click();
  await menuItem(page, 'Move to folder').click();
  await page.getByLabel('Destination').selectOption({ label: 'Without a folder' });
  await button(page, 'Move file').click();
  await modal(page).waitFor({ state: 'hidden' });
  await link(page, 'All documents').click();
  await heading(page, 'Documents').waitFor();
  const search = page.getByRole('searchbox', { name: 'Search documents' });
  await search.fill('Mixed handover.docx');
  await page.waitForFunction(() => document.querySelectorAll('.document-card').length === 1);
  await search.fill('');
  await page.waitForFunction(() => document.querySelectorAll('.document-card').length === 2);
  await page.getByLabel('Filter files').selectOption('unfiled');
  await page.waitForFunction(() => document.querySelectorAll('.document-card').length === 1);
  await page.getByLabel('Filter files').selectOption('any');
  await button(page, 'List view').click();
  await page.locator('.document-row').first().waitFor();
  await button(page, 'Sort documents').click();
  await menuItem(page, 'Name').click();
  await button(page, 'Sort documents').click();
  await menuItem(page, 'Name').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.document-row').count(), 2);

  await page.reload();
  await page.locator('.document-row').first().waitFor();
  assert.equal(await page.locator('.document-row').count(), 2);
  assert.match(await page.locator('.document-row').first().innerText(), /Studio handover/);
  await button(page, 'Grid view').click();
  await page.locator('.document-card').first().waitFor();
  await shot(page, 'workspace-en-light');
  if (mode === 'chromium' || mode === 'chrome') await audit(page, 'English light dashboard');

  await page.keyboard.press('Control+k');
  const searchCommands = modal(page).getByRole('searchbox', { name: 'Search commands' });
  await searchCommands.fill('Studio handover');
  await searchCommands.press('Enter');
  await heading(page, 'Studio handover').waitFor();
  await page.getByText('Preview and editing are unavailable in this build.', { exact: false }).waitFor();
  assert.ok(await button(page, 'Bold').isDisabled());
  const original = await downloaded(page, () => button(page, 'Download original').first().click());
  assert.equal(original.filename, 'Mixed handover.docx');
  assert.equal(hash(original.bytes), hash(fixture));
  await page.getByRole('separator', { name: 'Resize file inspector' }).focus();
  await page.keyboard.press('ArrowLeft');
  assert.equal(await page.getByRole('separator', { name: 'Resize file inspector' }).getAttribute('aria-valuenow'), '260');
  await button(page, 'Focus mode').click();
  assert.equal(await page.locator('.inspector').count(), 0);
  await button(page, 'Focus mode').click();
  await shot(page, 'document-en-light');
  if (mode === 'chromium' || mode === 'chrome') await audit(page, 'English read-only document');
  for (const width of [1280, 960, 640, 390]) {
    await page.setViewportSize({ width, height: 800 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  }
  await page.locator('.inspector').waitFor({ state: 'hidden' });
  await button(page, 'File inspector').click();
  await page.locator('.inspector').waitFor();
  await button(page, 'Document navigation').click();
  await page.locator('.inspector').waitFor({ state: 'hidden' });
  await page.setViewportSize({ width: 1440, height: 900 });

  await link(page, 'Back to library').click();
  await heading(page, 'Documents').waitFor();
  await link(page, 'Recent').click();
  await heading(page, 'Recent').waitFor();
  await button(page, 'Options for Studio handover').waitFor();
  await button(page, 'Options for Studio handover').click();
  await menuItem(page, 'Move to trash').click();
  await link(page, 'Trash').click();
  await heading(page, 'Trash').waitFor();
  await button(page, 'Options for Studio handover').click();
  await menuItem(page, 'Restore document').click();
  await heading(page, 'Trash is empty').waitFor();

  await link(page, 'Settings').click();
  await heading(page, 'Settings').waitFor();
  await button(page, 'Dark').click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
  await page.getByLabel('Default text direction').selectOption('rtl');
  await page.getByLabel('Default page size').selectOption('Letter');
  await page.getByLabel('Always reduce motion').check();
  await shot(page, 'settings-en-dark');
  const backup = await downloaded(page, () => button(page, 'Download workspace backup').click());
  assert.match(backup.filename, /^ZeroWord-.*\.zip$/);
  const archive = unzipSync(backup.bytes);
  const manifest = JSON.parse(strFromU8(archive['manifest.json']));
  assert.equal(manifest.documents.length, 2);
  assert.equal(manifest.preferences.pageSize, 'Letter');
  const source = manifest.originals[0];
  const entry = 'originals/' + source.documentId + '.docx';
  assert.equal(hash(archive[entry]), hash(fixture));
  archive['manifest.json'] = strToU8(JSON.stringify({ ...manifest, originals: manifest.originals.map(item => ({ ...item, sha256: '0'.repeat(64) })) }));
  const restoreInput = page.getByLabel('Workspace backup input');
  await restoreInput.setInputFiles({ name: 'damaged.zip', mimeType: 'application/zip', buffer: Buffer.from(zipSync(archive)) });
  await page.getByRole('alert').getByText(/backup is damaged/).waitFor();
  assert.equal(await modal(page).count(), 0);

  await link(page, 'Back to library').click();
  await heading(page, 'Documents').waitFor();
  await button(page, 'Options for Studio handover').click();
  await menuItem(page, 'Move to trash').click();
  await link(page, 'Trash').click();
  await heading(page, 'Trash').waitFor();
  await button(page, 'Options for Studio handover').click();
  await menuItem(page, 'Delete permanently').click();
  await button(page, 'Cancel').click();
  await button(page, 'Options for Studio handover').click();
  await menuItem(page, 'Delete permanently').click();
  await modal(page).getByRole('button', { name: 'Delete permanently' }).click();
  await heading(page, 'Trash is empty').waitFor();
  await link(page, 'Settings').click();
  await heading(page, 'Settings').waitFor();
  await restoreInput.setInputFiles({ name: backup.filename, mimeType: 'application/zip', buffer: backup.bytes });
  await heading(page, 'Restore workspace backup').waitFor();
  await button(page, 'Restore backup').click();
  await modal(page).waitFor({ state: 'hidden' });
  await button(page, 'Persian').click();
  await page.waitForFunction(() => document.documentElement.dir === 'rtl');
  await page.reload();
  await heading(page, 'تنظیمات').waitFor();
  assert.equal(await page.getByLabel('اندازهٔ پیش‌فرض کاغذ').inputValue(), 'Letter');
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
  assert.equal(await page.locator('html').getAttribute('data-motion'), 'reduced');
  await shot(page, 'settings-fa-dark');
  await page.getByRole('link', { name: 'بازگشت به کتابخانه', exact: true }).click();
  await heading(page, 'اسناد').waitFor();
  assert.equal(await page.locator('.document-card').count(), 3);
  assert.ok(await page.getByRole('link', { name: 'Editorial (2)', exact: true }).isVisible());
  await shot(page, 'workspace-fa-dark');
  if (mode === 'chromium' || mode === 'chrome') await audit(page, 'Persian dark dashboard');

  await page.waitForFunction(() => Boolean(navigator.serviceWorker?.controller));
  await context.setOffline(true);
  const offline = await context.newPage();
  const failed = [];
  offline.on('requestfailed', request => failed.push([request.url(), request.failure()?.errorText]));
  offline.on('pageerror', error => failed.push(error.message));
  await offline.goto(base);
  try { await heading(offline, 'اسناد').waitFor({ timeout: 8000 }); }
  catch {
    const details = await offline.evaluate(async () => ({
      text: document.body.innerText, caches: await caches.keys(), controlled: Boolean(navigator.serviceWorker?.controller),
    }));
    throw new Error('Offline startup: ' + JSON.stringify({ failed, ...details }));
  }
  assert.equal(await offline.locator('.document-card').count(), 3);
  await offline.getByText('آفلاین', { exact: true }).waitFor();
  await button(offline, 'پوشهٔ جدید').click();
  await offline.getByLabel('نام', { exact: true }).fill('آفلاین');
  await button(offline, 'ذخیره').click();
  await heading(offline, 'آفلاین').waitFor();
  await offline.reload();
  await heading(offline, 'آفلاین').waitFor();
  await offline.getByRole('link', { name: 'همهٔ اسناد', exact: true }).click();
  await offline.getByRole('link', { name: 'باز کردن Studio handover', exact: true }).click();
  await heading(offline, 'Studio handover').waitFor();
  const offlineOriginal = await downloaded(offline, () => button(offline, 'دانلود فایل اصلی').first().click());
  assert.equal(hash(offlineOriginal.bytes), hash(fixture));
  await shot(offline, 'document-fa-offline');
  await context.setOffline(false);
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log('Production workflow passed. Local cold dashboard ' + startup + ' ms. Small DOCX import ' + importTime + ' ms. Zero third-party requests.');
}

async function storageWorkflow(browser, base) {
  const page = await browser.newPage();
  await page.goto(base);
  const result = await page.evaluate(async input => {
    const { WorkspaceDb, WorkspaceRepository } = await import('/src/storage/workspace.ts');
    const { prepareDocx } = await import('/src/platform/files.ts');
    const { default: Dexie } = await import('/node_modules/.vite/deps/dexie.js');
    const dbName = 'zero-revision-' + crypto.randomUUID();
    const repo = new WorkspaceRepository(new WorkspaceDb(dbName));
    const other = new WorkspaceRepository(new WorkspaceDb(dbName));
    const experimental = new WorkspaceRepository(new WorkspaceDb(dbName + '-alpha'), 'alpha');
    const fail = (message) => { throw new Error(message); };
    const expect = (test, message) => { if (!test) fail(message); };
    try {
      const old = new Dexie(dbName);
      old.version(1).stores({
        documents: 'id, folderId, openedAt, trashedAt', folders: 'id, &name',
        originals: 'documentId', revisions: 'id, documentId', recovery: 'documentId',
        templates: 'id', preferences: 'id',
      });
      await old.table('preferences').put({ id: 'preferences', theme: 'light', language: 'en' });
      old.close();
      await repo.db.open();
      const migrated = await repo.db.preferences.get('preferences');
      expect(migrated.theme === 'light' && migrated.librarySort === 'date', 'Migration must keep existing settings and add defaults');
      const file = await prepareDocx(new File([new Uint8Array(input)], 'Cafe\u0301.docx'));
      const [id] = await repo.importFiles([file], null);
      const initial = await repo.db.documents.get(id);
      const expected = initial.currentRevisionId;
      const outcomes = await Promise.allSettled([
        repo.commitRevision(id, expected, new Uint8Array([5]).buffer),
        other.commitRevision(id, expected, new Uint8Array([6]).buffer),
      ]);
      expect(outcomes.filter(item => item.status === 'fulfilled').length === 1, 'Expected one committed writer');
      expect(outcomes.some(item => item.status === 'rejected' && item.reason.code === 'conflict'), 'Expected revision conflict');
      const committed = await repo.db.documents.get(id);
      expect((await repo.db.recovery.get(id)).revisionId === expected, 'Recovery must reference prior revision');
      for (const kind of ['AbortError', 'QuotaExceededError']) {
        const inject = () => { throw new DOMException('Injected storage failure', kind); };
        repo.db.documents.hook('updating', inject);
        const outcome = await repo.commitRevision(id, committed.currentRevisionId, new Uint8Array([8]).buffer)
          .then(() => null, error => error);
        repo.db.documents.hook('updating').unsubscribe(inject);
        expect(outcome?.name === kind, 'Expected injected ' + kind);
        expect((await repo.db.documents.get(id)).currentRevisionId === committed.currentRevisionId, 'Failed write moved revision pointer');
        expect(await repo.db.revisions.count() === 2, 'Failed write left orphan revision');
      }
      expect(await repo.deleteForever(id).then(() => false, error => error.code === 'conflict'), 'Active file deletion must fail');
      const source = await repo.original(id);
      expect(source.filename === 'Cafe\u0301.docx', 'Original filename normalization changed its spelling');
      const original = Array.from(new Uint8Array(source.bytes));
      expect(original.length === input.length && original.every((value, index) => value === input[index]), 'Original mutated');
      const [copy] = await experimental.importFiles([file], null);
      const copyHead = (await experimental.editingSource(copy)).head;
      const invalid = await experimental.commitRevision(copy, copyHead, new Uint8Array([5, 6]).buffer).then(() => null, error => error);
      expect(invalid?.code === 'invalid-docx', 'Alpha must reject invalid serialization before storage');
      expect((await experimental.editingSource(copy)).head === copyHead && await experimental.db.revisions.count() === 1,
        'Invalid Alpha serialization moved the head or inserted a revision');
      await repo.setPreferences({ theme: 'dark' });
      await other.setPreferences({ language: 'fa' });
      expect((await repo.readWorkspace()).preferences.theme === 'dark', 'Partial preference update lost sibling values');
      await other.db.close();
      repo.db.close();

      const newer = new Dexie(dbName);
      newer.version(3).stores({ documents: 'id, folderId, openedAt, trashedAt, updatedAt' });
      const upgraded = await newer.table('documents').get(id);
      expect(upgraded.currentRevisionId === committed.currentRevisionId, 'Version upgrade lost workspace head');
      newer.close();
      return ['concurrency', 'rollback', 'immutable originals', 'recovery pointer', 'preference merge', 'schema upgrade', 'Alpha invalid serialization'];
    } finally {
      repo.db.close(); other.db.close(); experimental.db.close();
      await Promise.all([Dexie.delete(dbName), Dexie.delete(dbName + '-alpha')]);
    }
  }, Array.from(fixture));
  await page.close();
  console.log('IndexedDB checks passed: ' + result.join(', '));
}

const app = await serve('preview', process.env.ZEROWORD_URL);
const dev = await serve('dev', process.env.ZEROWORD_DEV_URL);
const [launcher, options] = launchers[mode];
try {
  const browser = await launcher.launch(options);
  try {
    console.log(mode + ' ' + browser.version());
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', acceptDownloads: true });
    try { await browserWorkflow(context, app.url); } finally { await context.close(); }
    await storageWorkflow(browser, dev.url);
    if (mode === 'chrome' || mode === 'chromium') await checkOfflineUpdate(browser, fixture);
  } finally { await browser.close(); }

  if (mode === 'chromium' || mode === 'chrome') {
    const profile = await mkdtemp(resolve(tmpdir(), 'zeroword-restart-'));
    try {
      for (const pass of [1, 2]) {
        const context = await launcher.launchPersistentContext(profile, options);
        try {
          const page = context.pages()[0] ?? await context.newPage();
          await page.goto(app.url);
          await heading(page, 'Documents').waitFor();
          if (pass === 1) {
            await page.getByLabel('Local DOCX input').setInputFiles(file('Restart check.docx'));
          }
          await button(page, 'Options for Restart check').waitFor();
        } finally { await context.close(); }
      }
      console.log('Browser process restart retained the workspace.');
    } finally { await rm(profile, { recursive: true, force: true }); }
  }
} finally {
  app.close(); dev.close();
}
