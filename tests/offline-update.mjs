import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

export async function checkOfflineUpdate(browser, fixture) {
  const dist = resolve('dist');
  const scope = '/workspace/';
  const worker = await readFile(resolve(dist, 'sw.js'), 'utf8');
  let variant = 'original';
  const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.txt': 'text/plain' };
  const server = createServer(async (request, response) => {
    const path = new URL(request.url, 'http://127.0.0.1').pathname;
    if (!path.startsWith(scope)) return response.writeHead(404).end();
    const relative = path.slice(scope.length) || 'index.html';
    const target = resolve(dist, relative);
    if (!target.startsWith(dist + sep)) return response.writeHead(404).end();
    try {
      let body = await readFile(target);
      if (relative === 'sw.js' && variant !== 'original') {
        const updated = worker.replace(/\bconst VERSION = "[^"]+";/, 'const VERSION = "' + variant + '";');
        body = Buffer.from(variant === 'broken' ? updated.replace(/(const FILES = \[[^;]+;)/, '$1\nFILES.push("missing.js");') : updated);
      }
      response.writeHead(200, {
        'content-type': types[extname(target)] ?? 'application/octet-stream',
        'cache-control': 'no-store',
        vary: 'Origin',
      }).end(body);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(0, '127.0.0.1', ok);
  });
  const url = 'http://127.0.0.1:' + server.address().port + scope;
  const context = await browser.newContext();
  try {
    let page = await context.newPage();
    await page.goto(url);
    await page.getByRole('heading', { name: 'Documents', exact: true }).waitFor();
    await page.getByLabel('Local DOCX input').setInputFiles({
      name: 'Update check.docx', mimeType: 'application/octet-stream', buffer: fixture,
    });
    const details = () => page.getByRole('button', { name: 'Options for Update check', exact: true }).waitFor();
    await details();
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    const previousKey = (await page.evaluate(() => caches.keys()))[0];
    assert.ok(previousKey?.includes(scope));

    variant = 'broken';
    const failed = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      await registration.update();
      const worker = registration.installing;
      if (!worker) return true;
      return new Promise(resolve => worker.addEventListener('statechange',
        () => { if (['redundant', 'installed'].includes(worker.state)) resolve(worker.state === 'redundant'); }));
    });
    assert.ok(failed);
    await page.waitForFunction(key => caches.keys().then(keys => keys.length === 1 && keys[0] === key), previousKey);
    await context.setOffline(true);
    await page.reload();
    await details();
    await context.setOffline(false);

    variant = 'qualified-test-update';
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update().then(() => undefined));
    await page.waitForFunction(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting));
    assert.ok((await page.evaluate(() => caches.keys())).includes(previousKey));
    await details();
    await page.close();

    page = await context.newPage();
    await page.goto(url);
    await page.waitForFunction(() => caches.keys().then(keys => keys.length === 1 && keys[0].endsWith(':qualified-test-update')));
    await context.setOffline(true);
    await page.reload();
    await details();
  } finally {
    await context.close();
    await new Promise(resolve => server.close(resolve));
  }
  console.log('Offline update: a failed install kept the old cache and workspace; a complete update activated after all old tabs closed.');
}
