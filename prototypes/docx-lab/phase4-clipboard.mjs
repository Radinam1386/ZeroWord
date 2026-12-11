import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';
import { serve } from './qual-server.mjs';

const phrase = 'گیت‌وی اصلی';
const heading = 'بازگشت به سرویس';
const browsers = { chrome: [chromium, { channel: 'chrome' }], firefox: [firefox, {}], webkit: [webkit, {}] };
const reports = {};
const requested = process.argv.slice(2);
const output = resolve(process.env.ZEROWORD_RESULTS ?? 'results/phase4-clipboard');
const server = await serve(process.env.ZEROWORD_DIST ?? 'dist');
const mod = process.platform === 'darwin' ? 'Meta' : 'Control';

try {
  for (const [name, [engine, options]] of Object.entries(browsers)) {
    if (requested.length && !requested.includes(name)) continue;
    const browser = await engine.launch(options);
    try {
      const page = await browser.newPage();
      await page.goto(server.url);
      await page.locator('#sample').click();
      await page.locator('#status[data-state=ready]').waitFor();
      const synthetic = await page.evaluate(({ phrase, heading }) => {
        const { editor, focus } = window.phaseZero;
        const pick = text => {
          focus();
          const [match] = editor.findMatches(text);
          if (!match || !editor.selectMatch(match).ok) throw new Error('Missing range ' + text);
        };
        const test = new DataTransfer();
        test.setData('text/plain', phrase);
        const injected = new ClipboardEvent('paste', { clipboardData: test, bubbles: true, cancelable: true });
        const constructorRetainedData = injected.clipboardData?.getData('text/plain') === phrase;
        const constructorRetainedIdentity = injected.clipboardData === test;
        pick(heading);
        document.activeElement.dispatchEvent(injected);
        const injectedChangedEditor = editor.findMatches(phrase).length > 1;
        if (injectedChangedEditor) editor.exec({ type: 'undo' });

        const clipboard = new DataTransfer();
        const controlled = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
        clipboard.setData('text/plain', phrase);
        Object.defineProperty(controlled, 'clipboardData', { value: clipboard });
        pick(heading);
        document.activeElement.dispatchEvent(controlled);
        const explicitDataChangedEditor = editor.findMatches(phrase).length > 1;
        if (explicitDataChangedEditor) editor.exec({ type: 'undo' });

        pick(phrase);
        const copied = new DataTransfer();
        const copy = new ClipboardEvent('copy', { bubbles: true, cancelable: true });
        Object.defineProperty(copy, 'clipboardData', { value: copied });
        document.activeElement.dispatchEvent(copy);
        const explicitCopyExact = copied.getData('text/plain') === phrase;
        window.pickClipboardRange = pick;
        window.clipboardEventChecks = [];
        for (const type of ['copy', 'paste']) {
          document.addEventListener(type, event => {
            window.clipboardEventChecks.push({
              type, trusted: event.isTrusted, editable: !!event.target.closest('.docx-pages'),
              expectedText: type === 'paste' && event.clipboardData?.getData('text/plain') === phrase,
            });
          }, true);
        }
        // A non-editor control is the baseline for the same shortcut inputs.
        const area = document.createElement('textarea');
        area.id = 'clipboard-control';
        area.value = phrase;
        document.querySelector('header').append(area);
        area.select();
        return { constructorRetainedData, constructorRetainedIdentity, injectedChangedEditor, explicitDataChangedEditor, explicitCopyExact };
      }, { phrase, heading });
      await page.keyboard.press(mod + '+c');
      await page.locator('#clipboard-control').clear();
      await page.keyboard.press(mod + '+v');
      const control = await page.locator('#clipboard-control').inputValue() === phrase;
      await page.evaluate(text => window.pickClipboardRange(text), phrase);
      await page.keyboard.press(mod + '+c');
      await page.evaluate(text => window.pickClipboardRange(text), heading);
      await page.keyboard.press(mod + '+v');
      const keyboard = await page.evaluate(text => ({
        events: window.clipboardEventChecks, edited: window.phaseZero.editor.findMatches(text).length > 1,
      }), phrase);
      reports[name] = { version: browser.version(), synthetic, control, keyboard };
    } catch (error) {
      reports[name] = { version: browser.version(), error: error.message };
      process.exitCode = 1;
    } finally { await browser.close(); }
  }
} finally { await server.close(); }
await mkdir(output, { recursive: true });
await writeFile(resolve(output, 'clipboard.json'), JSON.stringify(reports, null, 2) + '\n');
console.log(JSON.stringify(reports, null, 2));
