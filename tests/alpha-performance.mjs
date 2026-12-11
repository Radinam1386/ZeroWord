import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { serve } from '../prototypes/docx-lab/qual-server.mjs';

const out = resolve(process.env.ZEROWORD_ALPHA_RESULTS ?? 'test-results');
const corpus = resolve('prototypes/docx-lab/results/corpus');
const server = await serve('dist-alpha');
const browser = await chromium.launch({ channel: 'chrome' });
const protocol = await browser.newBrowserCDPSession();
const rows = [];
const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
async function rss() {
  const { processInfo } = await protocol.send('SystemInfo.getProcessInfo');
  try {
    const ids = processInfo.map(process => process.id).join(',');
    const values = execFileSync('ps', ['-o', 'rss=', '-p', ids], { encoding: 'utf8' });
    return values.trim().split(/\s+/).reduce((sum, value) => sum + Number(value), 0) / 1024;
  } catch { return null; }
}

try {
  for (const pages of [10, 50, 100]) {
    for (let trial = 1; trial <= 3; trial++) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
      try {
        const tab = await context.newPage();
        const startup = performance.now();
        await tab.goto(server.url);
        await tab.getByRole('button', { name: 'New document', exact: true }).waitFor();
        const startupMs = performance.now() - startup;
        const beforeRSS = await rss();
        const opened = performance.now();
        await tab.getByLabel('Local DOCX input').setInputFiles(resolve(corpus, 'benchmark-' + String(pages).padStart(3, '0') + '.docx'));
        const surface = tab.locator('.alpha-engine .docx-pages[contenteditable=true]');
        await tab.locator('[data-save-state=saved]').getByText('Saved locally').waitFor();
        const openMs = performance.now() - opened;
        const pagination = tab.waitForFunction(count =>
          document.querySelectorAll('.alpha-page-picker select option').length === count, pages)
          .then(() => performance.now() - opened);
        const timing = await tab.evaluate(() => performance.getEntriesByType('resource')
          .filter(entry => /\/AlphaEditor-.*\.js$/.test(entry.name)).map(entry => entry.duration));
        await surface.focus();
        const typed = [];
        for (let index = 0; index < 5; index++) {
          const key = String(index + 1);
          await tab.evaluate(key => {
            window.alphaInputLag = null;
            const target = document.querySelector('.alpha-engine .docx-pages');
            target.addEventListener('beforeinput', () => {
              const start = performance.now();
              const observer = new MutationObserver(() => {
                if (![...target.querySelectorAll('.docx-paragraph-fragment')].some(fragment => fragment.textContent.includes('zx' + key))) return;
                observer.disconnect();
                requestAnimationFrame(() => requestAnimationFrame(() => { window.alphaInputLag = performance.now() - start; }));
              });
              observer.observe(target, { childList: true, subtree: true, characterData: true });
            }, { once: true });
          }, key);
          await tab.keyboard.insertText('zx' + key);
          await tab.waitForFunction(() => window.alphaInputLag !== null);
          typed.push({ lag: await tab.evaluate(() => window.alphaInputLag), fromOpen: performance.now() - opened });
        }
        const selectionStart = performance.now();
        await tab.keyboard.press('Shift+ArrowLeft');
        await tab.waitForFunction(() => getSelection().toString().length === 1);
        const selectionMs = performance.now() - selectionStart;
        const saveStart = performance.now();
        await tab.keyboard.press(mod + '+s');
        await tab.locator('[data-save-state=saved]').getByText('Saved locally').waitFor();
        const manualSaveMs = performance.now() - saveStart;
        // A separate edit waits for the real debounce rather than forcing Command–S.
        const autoStart = performance.now();
        await tab.keyboard.insertText('x');
        await tab.locator('[data-save-state=unsaved]').waitFor();
        await tab.locator('[data-save-state=saved]').getByText('Saved locally').waitFor();
        const autosaveMs = performance.now() - autoStart;
        const timings = await tab.evaluate(() => Object.fromEntries(
          performance.getEntriesByType('measure').filter(entry => entry.name.startsWith('zeroword:alpha:'))
            .map(entry => [entry.name.split(':').at(-1), entry.duration]),
        ));
        const row = { version: browser.version(), pages, trial, startupMs, editorChunkMs: timing[0],
          openMs, paginationMs: await pagination, firstUsableEditMs: typed[0].fromOpen,
          inputMs: typed.map(item => item.lag), selectionMs, manualSaveMs, autosaveMs,
          ...timings, beforeRSS, afterRSS: await rss() };
        rows.push(row);
        console.log(JSON.stringify(row));
        await mkdir(out, { recursive: true });
        await writeFile(resolve(out, 'alpha-performance.json'), JSON.stringify(rows, null, 2) + '\n');
      } finally { await context.close(); }
    }
  }
} finally {
  await browser.close();
  await server.close();
}
