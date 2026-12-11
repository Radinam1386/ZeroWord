import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { serve } from './qual-server.mjs';

const out = resolve(process.env.ZEROWORD_RESULTS ?? 'results/phase4-pdf');
const files = {
  handover: 'public/fixtures/handover-fa-en.docx',
  academic: 'results/corpus/academic-fa.docx',
  register: 'results/corpus/register-fa-en.docx',
  letter: 'results/corpus/business-en-letter.docx',
};
const server = await serve(process.env.ZEROWORD_DIST ?? 'dist');
const browser = await chromium.launch({ channel: 'chrome' });
await mkdir(out, { recursive: true });

try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 1160 } });
  await page.goto(server.url);
  for (const [fixture, input] of Object.entries(files)) {
    await page.locator('#file').setInputFiles(input);
    await page.locator('#status[data-state=ready]').waitFor();
    await page.waitForFunction(() => !window.phaseZero.editor.fontMeasurement().resolving);
    for (const variant of ['fixed', 'footer-last', 'tagged-paragraphs']) {
      const geometry = await page.evaluate(async variant => {
        const { editor, preparePrint } = window.phaseZero;
        const geometry = await preparePrint();
        for (const copy of document.querySelectorAll('#print-pages .docx-page')) {
          if (variant !== 'fixed') {
            const footer = copy.querySelector(':scope > [data-docx-hf=footer]');
            if (footer) copy.append(footer);
          }
          if (variant !== 'tagged-paragraphs') continue;
          for (const fragment of copy.querySelectorAll('.docx-page-content .docx-paragraph-fragment[data-fragment-index="0"]')) {
            const text = editor.getParagraphText(fragment.dataset.paragraphId)?.acceptedText;
            if (!text?.trim() || text.includes('\uFFFC')) continue;
            fragment.setAttribute('role', 'paragraph');
            fragment.setAttribute('aria-label', text);
          }
        }
        return geometry;
      }, variant);
      await page.pdf({ path: resolve(out, variant + '-' + fixture + '.pdf'), preferCSSPageSize: true, printBackground: true, tagged: true });
      console.log(JSON.stringify({ fixture, variant, geometry }));
    }
  }
} finally {
  await browser.close();
  await server.close();
}
