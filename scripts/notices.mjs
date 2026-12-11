import { readFile, readdir, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const lock = JSON.parse(await readFile(new URL('package-lock.json', root), 'utf8'));
const packages = Object.entries(lock.packages).filter(([path, entry]) => path && !entry.dev);
const licenses = new Set(['MIT', 'ISC', 'Apache-2.0', 'OFL-1.1', '0BSD', '(MIT AND Zlib)']);
const appLicense = await readFile(new URL('LICENSE', root), 'utf8');
const parts = ['ZeroWord • Application and third-party notices', appLicense];
for (const [path, entry] of packages.sort(([left], [right]) => left.localeCompare(right, 'en'))) {
  const name = path.split('node_modules/').at(-1);
  if (!licenses.has(entry.license)) throw new Error('Review the license for ' + name + ': ' + entry.license);
  const pkg = new URL(path + '/', root);
  const files = (await readdir(pkg)).filter(file => /^(license|licence|notice|copying)([.-]|$)/i.test(file)).sort();
  parts.push(name + ' ' + entry.version + ' • ' + entry.license);
  for (const file of files) parts.push((await readFile(new URL(file, pkg), 'utf8')).trim());
  if (name.startsWith('@docx-editor.dev/')) {
    parts.push((await readFile(new URL('THIRD_PARTY_NOTICES.md', pkg), 'utf8')).trim());
    if (name === '@docx-editor.dev/core' || name === '@docx-editor.dev/react') {
      for (const notice of (await readdir(new URL('licenses/', pkg))).sort()) {
        parts.push((await readFile(new URL('licenses/' + notice, pkg), 'utf8')).trim());
      }
    }
  }
  if (!files.length && name.startsWith('@radix-ui/') && entry.license === 'MIT') {
    parts.push('Shared Radix Primitives notice: https://github.com/radix-ui/primitives/blob/main/LICENSE');
    parts.push((await readFile(new URL('node_modules/@radix-ui/react-dialog/LICENSE', root), 'utf8')).trim());
  } else if (!files.length && name === 'react-remove-scroll-bar' && entry.version === '2.3.8' && entry.license === 'MIT') {
    const mit = await readFile(new URL('node_modules/react-remove-scroll/LICENSE', root), 'utf8');
    parts.push('Upstream notice: https://github.com/theKashey/react-remove-scroll-bar/blob/master/LICENSE');
    parts.push(mit.replace(/Copyright \(c\) [^\n]+/, 'Copyright (c) 2025 Anton Korzunov <thekashey@gmail.com>').trim());
  } else if (!files.length && name === '@nodable/entities' && entry.version === '3.1.0' && entry.license === 'MIT') {
    parts.push('Upstream notice: https://github.com/nodable/val-parsers/blob/ac48e7ea591da372be023a481875c747535812b3/LICENSE');
    parts.push((await readFile(new URL('docs/research/notices/nodable-entities-3.1.0.txt', root), 'utf8')).trim());
  } else if (!files.length) throw new Error('Missing notice for ' + name);
}
parts.push('Vazirmatn 33.003 • SIL Open Font License 1.1', await readFile(new URL('public/fonts/OFL.txt', root), 'utf8'));
const contents = parts.join('\n\n').trim() + '\n';
const output = new URL('public/notices.txt', root);
if (process.argv.includes('--check')) {
  if (contents !== await readFile(output, 'utf8')) throw new Error('Run npm run notices to regenerate third-party notices.');
} else await writeFile(output, contents);
