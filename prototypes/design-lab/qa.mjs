import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright';
import axe from 'axe-core';

const base = process.env.ZEROWORD_URL ?? 'http://127.0.0.1:4179';
const screenshots = fileURLToPath(new URL('../../docs/design/screenshots/obsidian', import.meta.url));
const draftDir = process.env.ZEROWORD_DRAFT_SHOTS;
const doCapture = process.argv.includes('--capture') || Boolean(draftDir);
const onlyCapture = process.argv.includes('--capture-only');
const runWebKit = process.argv.includes('--webkit');
const runZoom = process.argv.includes('--zoom');
const viewport = [
  [1280, 800], [1440, 900], [1512, 982], [1920, 1080], [1120, 760], [960, 720], [768, 720], [640, 760],
];
const url = (params) => base + '/?' + new URLSearchParams(params);
const byName = (page, name) => page.getByRole('button', { name, exact: true });

async function ready(page, params) {
  const response = await page.goto(url(params));
  assert.ok([200, 304].includes(response?.status()), "Could not load preview");
  await page.locator('#main-content:visible').waitFor();
  await page.evaluate(() => document.fonts.ready);
}
const close = async page => {
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
};

async function capture(page) {
  const dir = draftDir ?? screenshots;
  await mkdir(dir, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  const scene = [
    ['a-dashboard', { concept: 'a', theme: 'light' }],
    ['a-editor', { concept: 'a', theme: 'light', view: 'editor' }],
    ['a-editor-dark', { concept: 'a', theme: 'dark', view: 'editor' }],
    ['b-dashboard', { concept: 'b', theme: 'dark' }],
    ['b-editor', { concept: 'b', theme: 'dark', view: 'editor' }],
    ['c-dashboard', { concept: 'c', theme: 'light' }],
    ['c-dashboard-dark', { concept: 'c', theme: 'dark' }],
    ['c-editor', { concept: 'c', theme: 'light', view: 'editor' }],
    ['fa-editor', { concept: 'c', ui: 'fa', theme: 'dark', view: 'editor', doc: 'tehran' }],
    ['fa-dashboard', { concept: 'a', ui: 'fa', theme: 'light', doc: 'tehran' }],
    ['en-persian-document', { concept: 'b', theme: 'light', view: 'editor', doc: 'tehran' }],
    ['letter-page', { concept: 'a', ui: 'fa', theme: 'light', view: 'editor', doc: 'letter' }],
    ['first-launch', { concept: 'c', theme: 'dark', start: 'empty' }],
  ];
  for (const [name, params] of scene) {
    await ready(page, params);
    await page.screenshot({ path: resolve(dir, name + '.png'), animations: 'disabled' });
  }
  await ready(page, { concept: 'a' });
  await byName(page, 'Settings').click();
  await byName(page, 'Visual identity').click();
  await page.screenshot({ path: resolve(dir, 'visual-identity.png'), animations: 'disabled' });
  await ready(page, { concept: 'c', theme: 'dark', ui: 'fa', view: 'editor', doc: 'tehran' });
  await page.keyboard.press('Control+k');
  await page.getByRole('dialog').waitFor();
  await page.screenshot({ path: resolve(dir, 'fa-command-palette.png'), animations: 'disabled' });
}

async function assertLayout(page, engine) {
  for (const [width, height] of viewport) {
    await page.setViewportSize({ width, height });
    for (const concept of ['a', 'b', 'c']) {
      const language = width === 1512 || width === 960 ? 'fa' : 'en';
      for (const view of ['dashboard', 'editor']) {
        await ready(page, { concept, view, ui: language, doc: language === 'fa' ? 'tehran' : 'quiet' });
        const layout = await page.evaluate(() => {
          const main = document.querySelector('#main-content:not([hidden]):is(.canvas,.dashboard-main)');
          const visibleMain = Array.from(document.querySelectorAll('#main-content')).find(element => element.getBoundingClientRect().width > 0) ?? main;
          const paper = document.querySelector('.paper');
          const overflow = document.documentElement.scrollWidth > innerWidth + 1;
          const appNav = document.querySelector('.lab-header');
          return { overflow, barOverflow: appNav.scrollWidth > appNav.clientWidth + 1,
            mainWidth: visibleMain?.getBoundingClientRect().width, paperWidth: paper?.getBoundingClientRect().width };
        });
        assert.ok(!layout.overflow && !layout.barOverflow, JSON.stringify({ engine, width, concept, view, layout }));
        assert.ok(layout.mainWidth > 200, JSON.stringify({ engine, width, concept, view, layout }));
        if (view === 'editor') assert.ok(layout.paperWidth > 175, JSON.stringify({ engine, width, concept, layout }));
      }
    }
  }
  console.log(engine + ' layout: ' + viewport.length * 6 + ' viewport/concept/view combinations');
}

async function interactions(page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await ready(page, {});
  const settings = byName(page, 'Settings');
  await settings.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('dialog').waitFor();
  await close(page);
  assert.ok(await settings.evaluate(button => button === document.activeElement));
  const search = page.getByRole('searchbox', { name: 'Search documents' });
  await search.fill('letter');
  assert.equal(await page.locator('.document-card').count(), 1);
  await search.fill('no such manuscript');
  await page.getByRole('heading', { name: 'No matching documents' }).waitFor();
  await search.fill('');
  await page.getByLabel('Filter by language').selectOption('fa');
  assert.equal(await page.locator('.document-card').count(), 2);
  await page.getByLabel('Filter by language').selectOption('all');
  await byName(page, 'List view').click();
  await byName(page, 'Sort documents').click();
  await page.getByRole('menuitem', { name: 'Name', exact: true }).click();
  assert.equal(await page.locator('.row-title strong').first().textContent(), 'Fieldwork proposal');
  await byName(page, 'Options for Fieldwork proposal').click();
  await page.getByRole('menuitem', { name: 'Add to favorites' }).click();
  await byName(page, 'Favorites').click();
  assert.equal(await page.locator('.document-row').count(), 3);
  await byName(page, 'Studio').click();
  assert.equal(await page.locator('.document-row').count(), 3);
  await byName(page, 'Trash').click();
  await byName(page, 'Options for Reading room draft').click();
  await page.getByRole('menuitem', { name: 'Restore' }).click();
  await page.getByRole('heading', { name: 'Nothing here yet' }).waitFor();
  await byName(page, 'Templates').click();
  await page.getByRole('button', { name: /Formal letter/ }).click();
  await byName(page, 'Persian').click();
  await byName(page, 'Use template').click();
  await page.locator('.paper.letter-paper[dir=rtl]').waitFor();
  assert.equal(await page.locator('html').getAttribute('dir'), 'ltr');

  await page.keyboard.press('Control+k');
  const command = page.getByRole('searchbox', { name: 'Search commands' });
  await command.fill('shape of quiet');
  await command.press('Enter');
  await page.locator('.paper-front h1').getByText('The shape of quiet').waitFor();
  const firstPassage = page.locator('#page-1 .paper-prose p').first();
  await firstPassage.evaluate(paragraph => {
    const range = document.createRange();
    range.selectNodeContents(paragraph);
    window.getSelection().removeAllRanges();
    window.getSelection().addRange(range);
  });
  const floating = page.getByRole('group', { name: 'Selection formatting' });
  await floating.waitFor();
  await floating.getByRole('button', { name: 'Bold', exact: true }).click();
  assert.equal(await firstPassage.evaluate(paragraph => getComputedStyle(paragraph).fontWeight), '700');
  await page.keyboard.press('Escape');
  await byName(page, 'Toolbar approach').click();
  await page.getByRole('menuitem', { name: 'Modern Ribbon' }).click();
  await byName(page, 'Layout').click();
  await page.getByLabel('Paper size', { exact: true }).selectOption('Letter');
  await page.locator('.letter-paper').first().waitFor();
  await byName(page, 'Undo').click();
  assert.equal(await page.locator('.letter-paper').count(), 0);
  await byName(page, 'Redo').click();
  await page.locator('.letter-paper').first().waitFor();
  await byName(page, 'Pages').click();
  await byName(page, 'Go to page 2').click();
  await page.locator('.page-status').getByText('Page 2 of 2').waitFor();
  await page.locator('.paper-figure img').waitFor();
  assert.ok(await page.locator('.paper-figure img').evaluate(image => image.complete && image.naturalWidth > 0));
  const handle = page.getByRole('separator', { name: 'Resize formatting inspector' });
  await handle.focus();
  await page.keyboard.press('ArrowLeft');
  assert.equal(await handle.getAttribute('aria-valuenow'), '260');
  const nav = page.getByRole('separator', { name: 'Resize document navigation' });
  const box = await nav.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 35);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 28, box.y + 35);
  await page.mouse.up();
  assert.equal(await nav.getAttribute('aria-valuenow'), '224');
  await byName(page, 'Focus mode').click();
  assert.equal(await page.locator('.editor-nav').count(), 0);
  await page.keyboard.press('Escape');
  await page.locator('.editor-nav').waitFor();
  await page.keyboard.press('Control+f');
  await page.getByLabel('Find text').fill('city');
  await page.getByLabel('Replace with').fill('town');
  await byName(page, 'Replace all').click();
  await close(page);
  await page.locator('.paper-prose').getByText(/the town is still deciding/).waitFor();
  await byName(page, 'Export').click();
  await page.getByText('It does not generate a DOCX or PDF.', { exact: false }).waitFor();
  await close(page);
  await byName(page, 'Interface language').click();
  await page.getByRole('menuitem', { name: 'Persian' }).click();
  assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
  assert.equal(await page.locator('.paper').first().getAttribute('dir'), 'ltr');
  await ready(page, { concept: 'b', doc: 'tehran', view: 'editor' });
  assert.equal(await page.locator('html').getAttribute('dir'), 'ltr');
  await page.locator('.paper table').waitFor();
  assert.ok(await page.locator('.paper bdi[dir=ltr]').count() > 0);
  await page.getByLabel('Choose a local DOCX').setInputFiles({
    name: 'Outside workspace.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.from('local file name fixture'),
  });
  await page.getByText('The selected file is represented by its name in this lab.').waitFor();
  await byName(page, 'Back to library').click();
  assert.equal(await page.getByText('Outside workspace.docx').count(), 0);
  await ready(page, { concept: 'c', start: 'empty' });
  await page.getByRole('heading', { name: 'Start with a document' }).waitFor();
  await byName(page, 'Explore sample library').click();
  await byName(page, 'Preview Fieldwork proposal').click();
  await page.locator('.file-preview h2').getByText('Fieldwork proposal').waitFor();
  await byName(page, 'Open document').click();
  await page.locator('.paper h1').getByText('Fieldwork proposal').waitFor();
  await ready(page, { concept: 'c', view: 'editor', doc: 'tehran', ui: 'fa', theme: 'dark' });
  await byName(page, 'پوسته').click();
  await page.getByRole('menuitem', { name: 'روشن' }).click();
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
  await byName(page, 'پنل قالب‌بندی').click();
  assert.equal(await page.locator('.inspector').count(), 0);
  await byName(page, 'پنل قالب‌بندی').click();
  await page.getByLabel('حالت پنل قالب‌بندی').selectOption('table');
  await page.getByLabel('خطوط سطر و ستون').uncheck();
  assert.equal(await page.locator('.paper-table.with-lines').count(), 0);
  await page.setViewportSize({ width: 640, height: 760 });
  await ready(page, { concept: 'c', view: 'editor' });
  assert.equal(await page.locator('.inspector').count(), 0);
  await byName(page, 'Format inspector').click();
  const narrowHandle = page.getByRole('separator', { name: 'Resize formatting inspector' });
  const narrowInspector = page.locator('.inspector');
  const before = (await narrowInspector.boundingBox()).width;
  await narrowHandle.focus();
  await page.keyboard.press('ArrowLeft');
  assert.equal((await narrowInspector.boundingBox()).width, before + 12);
  await page.setViewportSize({ width: 1440, height: 900 });
  console.log('Interaction journeys: library, templates, independent file, editor, keyboard, resize, RTL and first launch');
}

async function appearanceChecks(page) {
  const foundations = {
    light: ['244, 244, 245', '255, 255, 255', '235, 235, 238', '48, 48, 54', '231, 231, 234', '24, 24, 27', '218, 218, 224'],
    dark: ['20, 20, 22', '29, 29, 33', '38, 38, 43', '189, 189, 203', '38, 38, 43', '219, 219, 228', '52, 52, 60'],
  };
  const roles = ['base', 'surface', 'pane', 'accent', 'accent-wash', 'ink', 'line'];
  const pairs = [
    ['ink', 'surface', 4.5], ['ink', 'raised', 4.5], ['muted', 'pane', 4.5], ['muted', 'surface', 4.5], ['faint', 'hover', 4.5],
    ['accent-ink', 'accent-wash', 4.5], ['on-accent', 'accent', 4.5], ['on-accent', 'accent-hover', 4.5],
    ['on-accent', 'accent-pressed', 4.5], ['disabled-ink', 'disabled-fill', 4.5],
    ['control-line', 'raised', 3], ['control-line', 'pane', 3], ['state-edge', 'accent-wash', 3],
    ['focus-ring', 'pane', 3], ['focus-ring', 'canvas', 3], ['focus-ring', 'raised', 3],
    ['scrollbar-thumb', 'canvas', 3], ['ink', 'text-selection', 4.5],
    ...['success', 'warning', 'danger', 'info'].map(role => [role, 'raised', 4.5]),
  ];
  const color = names => page.evaluate(names => {
    const probe = document.createElement('span');
    document.body.append(probe);
    const values = names.map(name => {
      probe.style.color = 'var(--' + name + ')';
      return getComputedStyle(probe).color;
    });
    probe.remove();
    return values;
  }, names);
  const luminance = value => {
    const channels = value.match(/[\d.]+/g).map(channel => Number(channel) / 255);
    const linear = channels.map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
    return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
  };
  const assertContrast = async theme => {
    const names = [...new Set(pairs.flatMap(([foreground, background]) => [foreground, background]))];
    const colors = Object.fromEntries((await color(names)).map((value, index) => [names[index], luminance(value)]));
    for (const [foreground, background, minimum] of pairs) {
      const pair = [colors[foreground], colors[background]];
      const contrast = (Math.max(...pair) + 0.05) / (Math.min(...pair) + 0.05);
      assert.ok(contrast >= minimum, theme + ' ' + foreground + ' against ' + background + ': ' + contrast);
    }
  };
  for (const theme of ['light', 'dark']) {
    for (const concept of ['a', 'b', 'c']) {
      await ready(page, { concept, theme });
      assert.deepEqual(await color(roles), foundations[theme].map(rgb => 'rgb(' + rgb + ')'));
      const primary = byName(page, 'New document');
      const initial = await primary.evaluate(button => getComputedStyle(button).backgroundColor);
      await primary.hover();
      const hovered = await primary.evaluate(button => getComputedStyle(button).backgroundColor);
      assert.notEqual(hovered, initial);
      await page.mouse.down();
      assert.notEqual(await primary.evaluate(button => getComputedStyle(button).backgroundColor), hovered);
      await page.mouse.move(0, 0);
      await page.mouse.up();
      await page.keyboard.press('Tab');
      await primary.focus();
      assert.ok(await primary.evaluate(button => button.matches(':focus-visible') && getComputedStyle(button).outlineWidth === '2px'));
    }
    await assertContrast(theme);
    const indicator = await page.locator('.active-row').evaluate(row => {
      const marker = getComputedStyle(row, '::before');
      return { width: marker.width, color: marker.backgroundColor };
    });
    assert.equal(indicator.width, '2px');
    assert.equal(indicator.color, (await color(['state-edge']))[0]);
  }
  await ready(page, { concept: 'c', theme: 'system', view: 'editor', doc: 'tehran' });
  const firstPassage = page.locator('.paper-prose p').first();
  const sheet = page.locator('.paper').first();
  const documentColors = async () => [
    await sheet.evaluate(element => getComputedStyle(element).backgroundColor),
    await firstPassage.evaluate(element => getComputedStyle(element).color),
    await page.locator('.paper-table th').first().evaluate(element => getComputedStyle(element).backgroundColor),
  ];
  const ink = () => firstPassage.evaluate(element => getComputedStyle(element).color);
  await byName(page, 'Emerald').click();
  assert.equal(await ink(), 'rgb(4, 112, 84)');
  const original = await documentColors();
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    assert.deepEqual(await color(roles), foundations[colorScheme].map(rgb => 'rgb(' + rgb + ')'));
    assert.deepEqual(await documentColors(), original);
    assert.ok(await byName(page, 'Emerald').getAttribute('aria-pressed') === 'true');
  }
  await page.emulateMedia({ colorScheme: null });
  console.log('Obsidian: exact palette in all concepts, text and control contrast, hover, pressed, keyboard focus, system appearance and unchanged document colors');
}

async function axeChecks(page) {
  const audit = async label => {
    await page.evaluate(axe.source);
    const results = await page.evaluate(async () => window.axe.run({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } }));
    const failures = results.violations.map(item => ({ id: item.id, nodes: item.nodes.map(node => ({ target: node.target, summary: node.failureSummary })) }));
    return { label, failures, incomplete: results.incomplete.map(item => ({ id: item.id, targets: item.nodes.map(node => node.target) })) };
  };
  const reports = [];
  for (const concept of ['a', 'b', 'c']) {
    for (const theme of ['light', 'dark']) {
      for (const view of ['dashboard', 'editor']) {
        await ready(page, { concept, theme, view });
        reports.push(await audit([concept, theme, view].join(' ')));
      }
    }
  }
  await ready(page, { concept: 'c', theme: 'dark', ui: 'fa', view: 'editor', doc: 'tehran' });
  reports.push(await audit('RTL editor'));
  await page.keyboard.press('Control+k');
  const palette = page.getByRole('dialog');
  await palette.waitFor();
  for (let step = 0; step < 13; step += 1) {
    await page.keyboard.press('Tab');
    assert.ok(await palette.evaluate(dialog => dialog.contains(document.activeElement)));
  }
  reports.push(await audit('RTL command palette'));
  console.log('Axe: ' + JSON.stringify(reports));
  assert.ok(reports.every(item => !item.failures.length), 'Axe reported violations');
}

async function browserZoom() {
  const temp = await mkdtemp(resolve(tmpdir(), 'zeroword-zoom-'));
  const extension = resolve(temp, 'extension');
  let context;
  try {
    await mkdir(extension);
    await writeFile(resolve(extension, 'manifest.json'), JSON.stringify({
      manifest_version: 3, name: 'ZeroWord local zoom test', version: '1.0',
      background: { service_worker: 'worker.js' },
    }));
    await writeFile(resolve(extension, 'worker.js'), 'chrome.runtime.onInstalled.addListener(() => {});');
    context = await chromium.launchPersistentContext(resolve(temp, 'profile'), {
      channel: 'chromium', headless: true, viewport: null, reducedMotion: 'reduce',
      args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension, '--window-size=1440,900'],
    });
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
    const page = context.pages()[0];
    for (const concept of ['a', 'b', 'c']) {
      for (const view of ['dashboard', 'editor']) {
        await ready(page, { concept, view, ui: 'fa', doc: 'tehran' });
        const zoom = (factor) => worker.evaluate(async factor => {
          await chrome.tabs.setZoom(undefined, factor);
          return chrome.tabs.getZoom();
        }, factor);
        assert.equal(await zoom(1), 1);
        const initialWidth = await page.evaluate(() => innerWidth);
        for (const factor of [1.25, 1.5, 2]) {
          assert.equal(await zoom(factor), factor);
          await page.waitForFunction(({ initialWidth, factor }) => Math.abs(innerWidth - initialWidth / factor) < 3,
            { initialWidth, factor });
          const fits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1
            && document.querySelector('#main-content').getBoundingClientRect().width > 200);
          assert.ok(fits, JSON.stringify({ concept, view, factor }));
        }
      }
    }
    console.log('Chromium tab zoom: 125%, 150% and 200% in both views across all six RTL concept/view combinations');
  } finally {
    await context?.close();
    await rm(temp, { recursive: true, force: true });
  }
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
console.log('Chrome ' + browser.version());
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  if (doCapture || onlyCapture) await capture(page);
  if (!onlyCapture) {
    await appearanceChecks(page);
    await assertLayout(page, 'Chrome');
    await interactions(page);
    await axeChecks(page);
    assert.deepEqual(errors, []);
  }
} finally {
  await browser.close();
}
if (runWebKit) {
  const safariEngine = await webkit.launch();
  console.log('Playwright WebKit ' + safariEngine.version());
  try {
    const page = await safariEngine.newPage({ reducedMotion: 'reduce' });
    await appearanceChecks(page);
    await assertLayout(page, 'WebKit');
    await interactions(page);
  } finally {
    await safariEngine.close();
  }
}

if (runZoom) await browserZoom();
