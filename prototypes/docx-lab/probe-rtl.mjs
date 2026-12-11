import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';
import { strFromU8, unzipSync } from 'fflate';
import { serve } from './qual-server.mjs';
import { clipboardFixture } from './clipboard-fixture.mjs';

const target = 'بازگشت به سرویس';
const replacement = 'بازگشت به بهره‌برداری';
const output = resolve(process.env.ZEROWORD_RTL_RESULTS ?? 'results/rtl-probe');
await mkdir(output, { recursive: true });
const server = await serve(process.env.ZEROWORD_DIST ?? 'dist');
const reports = [];
const engines = { chrome: [chromium, { channel: 'chrome' }], chromium: [chromium, {}], firefox: [firefox, {}], webkit: [webkit, {}] };
const requested = process.argv.slice(2);

try {
  for (const [name, [engine, options]] of Object.entries(engines)) {
    if (requested.length && !requested.includes(name)) continue;
    const browser = await engine.launch(options);
    try {
      const context = await browser.newContext({ viewport: { width: 1400, height: 1100 } });
      await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (route) => route.abort());
      const page = await context.newPage();
      await clipboardFixture(page);
      await page.goto(server.url);
      await page.evaluate(() => {
        window.rtlEvents = [];
        for (const kind of ['beforeinput', 'input', 'compositionstart', 'compositionend', 'paste']) {
          document.addEventListener(kind, (event) => {
            if (!event.target.closest('.docx-pages')) return;
            window.rtlEvents.push({
              type: event.type,
              inputType: event.inputType,
              composition: event.isComposing,
              trusted: event.isTrusted,
              dataLength: event.data?.length,
              selection: getSelection().toString(),
              model: window.phaseZero.editor.getSelectionRange(),
            });
          }, true);
        }
      });
      for (const path of ['keyboard', 'command', 'dom-range', 'partial', 'paste']) {
        await page.locator('#file').setInputFiles('public/fixtures/handover-fa-en.docx');
        await page.locator('[data-state=ready]').waitFor();
        const desired = path === 'partial' ? 'بهره‌برداری' : replacement;
        const before = path === 'partial' ? 'سرویس' : target;
        const state = await page.evaluate(({ before, desired, path }) => {
          window.rtlEvents = [];
          const lab = window.phaseZero;
          lab.focus();
          const [match] = lab.editor.findMatches(before);
          if (!match) throw new Error('Probe target missing.');
          if (path === 'command') return { result: lab.editor.exec({ type: 'replaceMatch', match, text: desired }) };
          if (path === 'dom-range') {
            const select = lab.editor.selectMatch(match);
            if (!select.ok) throw new Error('Could not materialize target page.');
            const spans = [...document.querySelectorAll('[data-paragraph-id][data-start]')]
              .filter(span => span.dataset.paragraphId === match.blockId);
            function domPoint(modelOffset, edge) {
              const span = spans.find(node => {
                const start = Number(node.dataset.start);
                const end = Number(node.dataset.end);
                return edge === 'start' ? start <= modelOffset && modelOffset < end
                  : start < modelOffset && modelOffset <= end;
              });
              if (!span) throw new Error('Painted target missing at offset ' + modelOffset);
              const walker = document.createTreeWalker(span, NodeFilter.SHOW_TEXT);
              let remaining = modelOffset - Number(span.dataset.start);
              for (let text = walker.nextNode(); text; text = walker.nextNode()) {
                if (remaining <= text.length) return [text, remaining];
                remaining -= text.length;
              }
              throw new Error('DOM selection offset is not addressable.');
            }
            const [anchor, from] = domPoint(match.start, 'start');
            const [head, to] = domPoint(match.start + match.length, 'end');
            getSelection().setBaseAndExtent(anchor, from, head, to);
            return { domSelection: getSelection().toString(), expected: match };
          }
          return { result: lab.editor.selectMatch(match), match };
        }, { before, desired, path }).catch(error => ({ error: error.message }));
        const report = { browser: name, version: browser.version(), path, state };
        reports.push(report);
        if (state.error || state.result?.ok === false) continue;
        if (path === 'paste') {
          await page.evaluate((plain) => {
            const transfer = new DataTransfer();
            transfer.setData('text/plain', plain);
            document.activeElement.dispatchEvent(window.fixtureClipboardEvent('paste', transfer));
          }, desired);
        } else if (path !== 'command') {
          await page.keyboard.insertText(desired);
        }
        await page.waitForFunction(value => window.phaseZero.editor.findMatches(value).length === 1, replacement, { timeout: 5000 }).catch(() => {});
        report.events = await page.evaluate(() => window.rtlEvents);
        report.logicalTextFound = await page.evaluate(text => window.phaseZero.editor.findMatches(text).length === 1, replacement);
        const pending = page.waitForEvent('download');
        await page.locator('#export').click();
        const download = await pending;
        const file = resolve(output, name + '-' + path + '.docx');
        const stream = await download.createReadStream();
        const chunks = [];
        for await (const chunk of stream) chunks.push(chunk);
        const bytes = Buffer.concat(chunks);
        await writeFile(file, bytes);
        const xml = strFromU8(unzipSync(bytes, { filter: part => part.name === 'word/document.xml' })['word/document.xml']);
        const paragraph = [...xml.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)]
          .find(match => match[0].includes('بهره‌برداری') && match[0].includes('بازگشت'));
        report.runRtl = paragraph ? /<w:rtl(?:\s|\/|>)/.test(paragraph[0]) : null;
        report.editedParagraph = paragraph?.[0] ?? null;
        assert(bytes.byteLength > 0);
      }
    } finally { await browser.close(); }
  }
} finally { await server.close(); }
await writeFile(resolve(output, 'trace.json'), JSON.stringify(reports, null, 2) + '\n');
for (const report of reports) {
  console.log(report.browser, report.path, report.logicalTextFound, report.runRtl, JSON.stringify(report.events?.map(({ type, inputType, selection }) => [type, inputType, selection]) ?? report.state));
}
