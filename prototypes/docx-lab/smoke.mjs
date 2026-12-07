import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { basename, extname, resolve, sep } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';

const pages = '.docx-page[data-page-index]';
const bundled = resolve('public/fixtures/handover-fa-en.docx');
const external = process.env.ZEROWORD_EXTERNAL_DOCX;
const output = resolve('results');
const dist = resolve('dist');
const types = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
};
const browsers = { chromium, firefox, webkit };
const selected = process.argv.slice(2);
const names = selected.length ? selected : Object.keys(browsers);
let available = true;
let blockedOriginRequests = 0;

const server = createServer(async (req, res) => {
  if (!available) {
    blockedOriginRequests++;
    req.socket.destroy();
    return;
  }
  try {
    const { pathname } = new URL(req.url, 'http://localhost');
    const file = resolve(dist, '.' + (pathname === '/' ? '/index.html' : pathname));
    assert(file.startsWith(dist + sep));
    const data = await readFile(file);
    res.writeHead(200, {
      'Content-Type': types[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    }).end(data);
  } catch {
    res.writeHead(404).end();
  }
});
await mkdir(output, { recursive: true });
await new Promise((ok, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', ok);
});
const origin = 'http://127.0.0.1:' + server.address().port;

async function open(page, file, expectedState = 'ready') {
  await page.locator('#file').setInputFiles(file);
  const status = page.locator('#status:is([data-state="ready"], [data-state="readonly"], [data-state="blocked"], [data-state="error"])');
  await status.waitFor({ timeout: 20_000 });
  assert.equal(await status.getAttribute('data-state'), expectedState, await status.textContent());
  if (expectedState === 'ready') await page.locator(pages).first().waitFor();
}

async function edit(page, before, after) {
  const changeCount = await page.evaluate((text) => {
    const lab = window.phaseZero;
    lab.focus();
    const [match] = lab.editor.findMatches(text);
    if (!match) throw new Error('Text not found: ' + text);
    const selection = lab.editor.selectMatch(match);
    if (!selection.ok) throw new Error('Selection failed: ' + text);
    return lab.changeCount;
  }, before);
  await page.keyboard.insertText(after);
  await page.waitForFunction(({ minCount, needle }) => {
    const lab = window.phaseZero;
    return lab.changeCount > minCount && lab.editor.findMatches(needle).length > 0;
  }, { minCount: changeCount, needle: after.slice(0, 100) }, { timeout: 5000 });
}

async function save(page, filename, button = '#export') {
  const pending = page.waitForEvent('download', { timeout: 20_000 });
  await page.locator(button).click();
  const download = await pending;
  const target = resolve(output, filename);
  await download.saveAs(target);
  const bytes = await readFile(target);
  assert.equal(bytes.subarray(0, 2).toString(), 'PK');
  return target;
}

async function measure(page) {
  await page.waitForFunction(() => window.phaseZero.editor.fontMeasurement().resolving === false);
  return page.evaluate(async (selector) => {
    await document.fonts.ready;
    const lab = window.phaseZero;
    const boxes = Array.from(document.querySelectorAll(selector), (el) => ({
      width: el.offsetWidth,
      height: el.offsetHeight,
    }));
    return {
      totalPages: lab.editor.getTotalPages(),
      boxes,
      readyMs: Number(document.querySelector('#status').dataset.readyMs),
      fonts: lab.editor.getDocumentFonts(),
      fontMeasurement: lab.editor.fontMeasurement().measurer,
      missingFonts: lab.editor.snapshot().fontSubstitutions ?? [],
      fontErrors: lab.fontErrors,
      fontRequested: performance.getEntriesByName(location.origin + '/fonts/Vazirmatn-Regular.ttf').length > 0,
      visibleImages: Array.from(document.querySelectorAll('.docx-page img')).filter((el) => el.complete && el.naturalWidth).length,
      userFilePicker: typeof window.showOpenFilePicker === 'function',
      privateFileSystem: typeof navigator.storage?.getDirectory === 'function',
      indexedDB: !!window.indexedDB,
    };
  }, pages);
}

const results = [];
try {
  for (const name of names) {
    blockedOriginRequests = 0;
    const result = { browser: name, checks: {} };
    results.push(result);
    let browser;
    async function check(key, run) {
      try {
        result.checks[key] = { pass: true, ...(await run()) };
      } catch (error) {
        result.checks[key] = { pass: false, error: error.message };
      }
    }
    try {
      assert(browsers[name], 'Unknown browser: ' + name);
      browser = await browsers[name].launch();
      result.version = browser.version();
      const context = await browser.newContext({ viewport: { width: 1400, height: 1180 } });
      result.externalRequests = [];
      result.pageErrors = [];
      await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, async (route) => {
        result.externalRequests.push(route.request().url());
        await route.abort();
      });
      context.on('page', (newPage) => newPage.on('pageerror', (error) => result.pageErrors.push(error.message)));
      const page = await context.newPage();
      await page.goto(origin);
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      await page.reload();
      await check('a4AndFont', async () => {
        await open(page, bundled);
        await page.waitForFunction(() => [...document.querySelectorAll('.docx-page img')].some((image) => image.complete && image.naturalWidth));
        const layout = await measure(page);
        result.initialLayout = layout;
        assert.equal(layout.totalPages, 3);
        assert.equal(layout.boxes.length, layout.totalPages);
        assert(layout.boxes.every(({ width, height }) => width === 794 && height === 1123));
        assert(layout.fontRequested && layout.fonts.includes('Vazirmatn') && !layout.fontErrors.length);
        assert.equal(layout.fontMeasurement, 'shaped');
        assert(!layout.missingFonts.includes('Vazirmatn'));
        assert(layout.visibleImages > 0);
        await page.screenshot({ path: resolve(output, name + '-a4.png') });
      });
      await check('keyboardAndDocx', async () => {
        await edit(page, 'West Wing', 'West Annex');
        await edit(page, 'بازگشت به سرویس', 'بازگشت به بهره‌برداری');
        const target = await save(page, name + '-edited.docx');
        await open(page, target);
        const found = await page.evaluate(() => {
          const editor = window.phaseZero.editor;
          return editor.findMatches('West Annex').length === 1 &&
            editor.findMatches('بازگشت به بهره‌برداری').length === 1;
        });
        assert(found, 'Reopened DOCX is missing an edit.');
        return { export: basename(target), reopened: await measure(page) };
      });
      await check('automaticReflow', async () => {
        const before = await page.evaluate(() => window.phaseZero.editor.getTotalPages());
        const content = 'Continuous-flow expansion. ' + 'Each sample was archived after the receiving operator compared it with the original shift sheet. '.repeat(110);
        await edit(page, 'End of record.', content);
        await page.waitForFunction((count) => window.phaseZero.editor.getTotalPages() > count, before, { timeout: 7000 });
        const after = await page.evaluate(() => window.phaseZero.editor.getTotalPages());
        return { before, after };
      });
      if (external) {
        await check('externalDocx', async () => {
          await open(page, external, 'readonly');
          assert(await page.locator('#export').isDisabled());
          const target = await save(page, name + '-external-original.docx', '#original');
          assert.deepEqual(await readFile(target), await readFile(external));
          return { export: basename(target), policy: 'original copy only' };
        });
      }
      await check('offlineNewTab', async () => {
        available = false;
        await page.close();
        const offline = await context.newPage();
        // The origin cuts the connection for every request. HTTP responses use no-store.
        await offline.goto(origin, { timeout: 15_000 });
        assert(await offline.evaluate(() => !!navigator.serviceWorker.controller));
        await open(offline, bundled);
        await edit(offline, 'West Wing', 'Offline Annex');
        const target = await save(offline, name + '-offline.docx');
        return { export: basename(target), blockedOriginRequests };
      });
      assert.deepEqual(result.externalRequests, []);
      assert.deepEqual(result.pageErrors, []);
    } catch (error) {
      result.error = error.message;
    } finally {
      available = true;
      await browser?.close();
    }
  }
} finally {
  server.closeAllConnections();
  await new Promise((ok) => server.close(ok));
}
await writeFile(resolve(output, 'smoke.json'), JSON.stringify(results, null, 2) + '\n');
for (const result of results) {
  console.log(result.browser, result.version ?? '', JSON.stringify(result.checks), result.error ?? '');
}
if (results.some(({ error, checks }) => error || Object.values(checks).some(({ pass }) => !pass))) {
  process.exitCode = 1;
}
