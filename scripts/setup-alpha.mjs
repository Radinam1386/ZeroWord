import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const cache = resolve(root, '.zeroword-engine');
const version = '2.43.0';
const destination = resolve(cache, version);
const revision = 'a3be68083166340ee50fbfe9718b838835cc013a';
const lab = resolve(root, 'prototypes/docx-lab');
const run = (binary, args, cwd) => execFileSync(binary, args, { cwd, stdio: 'inherit' });
const exists = path => access(path).then(() => true, () => false);
const stamp = 'zeroword-phase-5c';
const buildStamp = dir => resolve(dir, 'packages/core/dist', stamp);
const build = (dir, pkg) => run('bun', ['run', '--filter', '@docx-editor.dev/' + pkg, 'build'], dir);
const head = dir => execFileSync('git', ['rev-parse', 'HEAD'], { cwd: dir, encoding: 'utf8' }).trim();
const patches = ['eigenpal-rtl-replacement.patch', 'eigenpal-composition-fragment.patch', 'eigenpal-formatting-state.patch', 'eigenpal-mixed-format.patch', 'eigenpal-table-properties.patch', 'eigenpal-picture-anchor.patch']
  .map(name => resolve(lab, name));
const hash = createHash('sha256');
for (const patch of patches) hash.update(await readFile(patch));
const fingerprint = hash.digest('hex');

await mkdir(cache, { recursive: true });
if (await exists(destination)) {
  if (head(destination) !== revision || !(await exists(resolve(destination, 'node_modules')))) {
    throw new Error('Move the incomplete or unrecognized editor cache aside before rebuilding: ' + destination);
  }
  for (const patch of patches) {
    const applied = spawnSync('git', ['apply', '--check', '--reverse', patch], { cwd: destination }).status === 0;
    if (!applied) run('git', ['apply', patch], destination);
  }
  const built = await readFile(buildStamp(destination), 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return '';
  });
  if (built !== fingerprint || !(await exists(resolve(destination, 'packages/core/dist/editor.css')))) {
    await rm(buildStamp(destination), { force: true });
    build(destination, 'core');
    await writeFile(buildStamp(destination), fingerprint);
  }
  console.log('Pinned Alpha editor ready.');
  process.exit(0);
}

const scratch = await mkdtemp(resolve(cache, 'build-'));
const checkout = resolve(scratch, 'source');
try {
  run('git', ['clone', '--depth', '1', '--branch', 'v' + version, 'https://github.com/eigenpal/docx-editor.git', checkout], scratch);
  const commit = head(checkout);
  if (commit !== revision) throw new Error('Unexpected EigenPal commit ' + commit);
  run('git', ['apply', ...patches], checkout);
  run('bun', ['install', '--ignore-scripts', '--frozen-lockfile'], checkout);
  for (const pkg of ['i18n', 'core']) build(checkout, pkg);
  await writeFile(buildStamp(checkout), fingerprint);
  await rename(checkout, destination);
} finally {
  await rm(scratch, { recursive: true, force: true });
}
