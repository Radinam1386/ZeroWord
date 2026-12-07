import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';
import { serve } from './qual-server.mjs';

const root = process.env.ZEROWORD_OPENDOC_WEB;
if (!root) throw new Error('Set ZEROWORD_OPENDOC_WEB to a local copy of the exact OpenDoc deployment.');
const corpus = 'results/corpus';
const output = resolve(process.env.ZEROWORD_OPENDOC_BENCH ? 'results/opendoc-bench' : 'results/opendoc');
await mkdir(output, { recursive: true });
const inputs = [
  ['handover', 'public/fixtures/handover-fa-en.docx', 'بازگشت به سرویس', 'بازگشت به بهره‌برداری'],
  ['academic', corpus + '/academic-fa.docx', 'نشانۀ بازبینی پژوهش', 'یادداشت نهایی پژوهش'],
  ['register', corpus + '/register-fa-en.docx', 'گزارش میدانی', 'گزارش بهره‌برداری'],
  ['letter', corpus + '/business-en-letter.docx', 'Appendix. Independent measurements', 'Appendix. Verified measurements'],
  ['unsupported', corpus + '/unsupported-review.docx', 'Existing table of contents result', null],
];
if (process.env.ZEROWORD_EXTERNAL_DOCX) inputs.push(['external', process.env.ZEROWORD_EXTERNAL_DOCX, 'Meeting Minutes [Example]', 'Meeting Minutes [Reviewed]']);
if (process.env.ZEROWORD_OPENDOC_BENCH) {
  inputs.length = 0;
  for (const size of ['010', '050', '100']) {
    inputs.push(['bench-' + size, corpus + '/benchmark-' + size + '.docx', 'گزارش میدانی', 'گزارش بهره‌برداری']);
  }
}
const all = { chrome: [chromium, { channel: 'chrome' }], firefox: [firefox, {}], webkit: [webkit, {}] };
const requested = process.argv.slice(2);
const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
const server = await serve(root, { entry: 'editor.html' });
const results = [];

async function contains(page, needle) {
  await page.waitForFunction(text => document.querySelector('#a11yDocument')?.textContent.includes(text), needle, { timeout: 15_000 });
}

try {
  for (const [browserName, [engine, options]] of Object.entries(all)) {
    if (requested.length && !requested.includes(browserName)) continue;
    const browser = await engine.launch(options);
    const result = { browser: browserName, version: browser.version(), documents: [], external: [], pageErrors: [], localFailures: [] };
    results.push(result);
    try {
      const context = await browser.newContext({ viewport: { width: 1400, height: 1100 } });
      await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => {
        result.external.push(route.request().url());
        return route.abort();
      });
      const page = await context.newPage();
      page.on('pageerror', error => result.pageErrors.push(error.message));
      page.on('response', response => {
        if (response.status() >= 400 && response.url().startsWith(server.url)) result.localFailures.push(response.url().replace(server.url, ''));
      });
      await page.addInitScript(() => {
        window.localPrintArtifacts = [];
        const original = URL.createObjectURL.bind(URL);
        URL.createObjectURL = (obj) => {
          if (obj instanceof Blob && obj.type === 'application/pdf') window.localPrintArtifacts.push(obj);
          return original(obj);
        };
        window.print = () => {};
      });
      await page.goto(server.url + '/editor.html');
      await page.waitForFunction(() => document.querySelector('.page-wrap'), undefined, { timeout: 45_000 });
      for (const [label, file, before, after] of inputs) {
        const observation = { label };
        result.documents.push(observation);
        try {
          const started = Date.now();
          await page.locator('#file').setInputFiles(file);
          await contains(page, before);
          observation.openMs = Date.now() - started;
          observation.visiblePages = await page.locator('.page-wrap').count();
          observation.pageLabelAtOpen = await page.locator('#statPages').textContent();
          if (label.startsWith('bench-')) {
            const count = Number(label.slice(-3));
            await page.waitForFunction(count => {
              const text = document.querySelector('#statPages').textContent;
              return new RegExp('of '+count+'$').test(text);
            }, count, { timeout: 15_000 }).catch(() => {});
            observation.pageLabelAfterLayout = await page.locator('#statPages').textContent();
            observation.layoutMs = Date.now() - started;
          }
          if (!after) {
            observation.statusText = await page.locator('#status').textContent();
            observation.status = 'OPENED, editing policy unchecked';
            continue;
          }
          await page.keyboard.press(mod + '+f');
          await page.locator('#findInput').fill(before);
          await page.waitForFunction(() => /\b1 match/i.test(document.querySelector('#findStatus').textContent));
          await page.keyboard.press('Escape');
          const startText = await page.locator('#a11yDocument').textContent();
          await page.keyboard.insertText(after);
          await contains(page, after);
          // The accessibility mirror covers all body text. Require the exact intended change.
          const endText = await page.locator('#a11yDocument').textContent();
          if (startText.replace(before, after) !== endText) throw new Error('Body text diff exceeded the intended replacement.');
          const pending = page.waitForEvent('download', { timeout: 12_000 });
          const saveAt = Date.now();
          await page.keyboard.press(mod + '+s');
          const download = await pending;
          const path = resolve(output, browserName + '-' + label + '.docx');
          await download.saveAs(path);
          observation.exportMs = Date.now() - saveAt;
          await page.locator('#file').setInputFiles(path);
          await contains(page, after);
          observation.status = 'PASS';
          if (label === 'handover') {
            await page.keyboard.press(mod + '+p');
            await page.waitForFunction(() => window.localPrintArtifacts.length > 0, undefined, { timeout: 20_000 });
            const pdf = await page.evaluate(async () => Array.from(new Uint8Array(await window.localPrintArtifacts.at(-1).arrayBuffer())));
            await writeFile(resolve(output, browserName + '-handover.pdf'), Buffer.from(pdf));
            observation.pdf = true;
          }
        } catch (error) {
          observation.status = 'FAIL';
          observation.error = error.message.split('\n')[0];
        }
      }
    } catch (error) { result.error = error.message; }
    finally { await browser.close(); }
  }
} finally { await server.close(); }
await writeFile(resolve(output, 'comparison.json'), JSON.stringify(results, null, 2) + '\n');
for (const row of results) console.log(row.browser, row.version, JSON.stringify(row.documents), row.error, row.pageErrors.slice(0, 3), row.localFailures.slice(0, 6), row.external.length);
if (results.some(row => row.error || row.documents.some(doc => doc.status === 'FAIL'))) process.exitCode = 1;
