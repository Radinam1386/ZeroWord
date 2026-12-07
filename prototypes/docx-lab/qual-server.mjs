import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';

const contentTypes = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.mjs': 'application/javascript',
  '.css': 'text/css',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
};

export async function serve(root, { entry = 'index.html', port = 0 } = {}) {
  const dist = resolve(root);
  let live = true;
  let offlineRequests = 0;
  const server = createServer(async (req, res) => {
    if (!live) {
      offlineRequests++;
      req.socket.destroy();
      return;
    }
    try {
      const { pathname } = new URL(req.url, 'http://localhost');
      const path = resolve(dist, '.' + decodeURIComponent(pathname === '/' ? '/' + entry : pathname));
      if (!path.startsWith(dist + sep)) throw new Error('Path outside fixture directory.');
      const data = await readFile(path);
      res.writeHead(200, {
        'Content-Type': contentTypes[extname(path)] ?? 'application/octet-stream',
        'Cache-Control': 'no-store',
      }).end(data);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((ok, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', ok);
  });
  return {
    url: 'http://127.0.0.1:' + server.address().port,
    offline() { live = false; },
    online() { live = true; },
    get offlineRequests() { return offlineRequests; },
    async close() {
      server.closeAllConnections();
      await new Promise((ok) => server.close(ok));
    },
  };
}
