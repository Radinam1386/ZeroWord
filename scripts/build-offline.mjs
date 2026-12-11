import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = new URL(process.argv[2] === 'alpha' ? '../dist-alpha/' : '../dist/', import.meta.url);
const worker = await readFile(new URL('./offline-worker.js', import.meta.url), 'utf8');
const files = (await readdir(dist, { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile() && entry.name !== 'sw.js')
  .map(entry => relative(fileURLToPath(dist), join(entry.parentPath, entry.name)).split(sep).join('/'))
  .sort();
const digest = createHash('sha256').update(worker);
for (const filename of files) {
  digest.update(filename);
  digest.update(await readFile(new URL(filename, dist)));
}
const version = digest.digest('hex').slice(0, 20);
await writeFile(new URL('sw.js', dist), 'const VERSION = ' + JSON.stringify(version) + ';\nconst FILES = ' + JSON.stringify(files) + ';\n' + worker);
