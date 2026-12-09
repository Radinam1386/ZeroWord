import { unzipSync } from 'fflate';
import { WorkspaceError } from '../storage/model';

const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  return value;
});
const crc32 = (bytes: Uint8Array) => {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
  return (crc ^ 0xffffffff) >>> 0;
};

export function readZip(bytes: ArrayBuffer, limits: { entries: number; total: number; entry: number }, invalid: 'invalid-docx' | 'invalid-backup') {
  const view = new DataView(bytes);
  const u16 = (offset: number) => view.getUint16(offset, true);
  const u32 = (offset: number) => view.getUint32(offset, true);
  const bad = () => { throw new WorkspaceError(invalid); };
  let end = bytes.byteLength - 22;
  const lowest = Math.max(0, end - 65535);
  while (end >= lowest && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.byteLength)) end--;
  if (end < lowest || u16(end + 4) || u16(end + 6) || u16(end + 8) !== u16(end + 10)) bad();

  const count = u16(end + 10);
  if (!count) bad();
  if (count > limits.entries) throw new WorkspaceError('limit');
  const start = u32(end + 16);
  if (start + u32(end + 12) !== end) bad();

  let total = 0;
  let offset = start;
  const directory = new Map<string, { size: number; crc: number }>();
  const ranges: [number, number][] = [];
  const decoder = new TextDecoder('utf-8', { fatal: true });
  for (let entry = 0; entry < count; entry++) {
    if (offset + 46 > end || u32(offset) !== 0x02014b50) bad();
    const flags = u16(offset + 8);
    const method = u16(offset + 10);
    const compressed = u32(offset + 20);
    const size = u32(offset + 24);
    const nameSize = u16(offset + 28);
    const next = offset + 46 + nameSize + u16(offset + 30) + u16(offset + 32);
    const local = u32(offset + 42);
    // Stored/deflated, single disk, no encryption or ZIP64.
    if (!nameSize || next > end || (flags & ~0x080e) || ![0, 8].includes(method) || u16(offset + 34) ||
        local + 30 > start || u32(local) !== 0x04034b50 || u16(local + 6) !== flags ||
        u16(local + 8) !== method || u16(local + 26) !== nameSize ||
        (!(flags & 8) && (u32(local + 14) !== u32(offset + 16) || u32(local + 18) !== compressed || u32(local + 22) !== size))) bad();
    const payload = local + 30 + nameSize + u16(local + 28);
    if (payload + compressed > start || (method === 0 && compressed !== size)) bad();
    let name = '';
    try {
      name = decoder.decode(new Uint8Array(bytes, offset + 46, nameSize));
      if (decoder.decode(new Uint8Array(bytes, local + 30, nameSize)) !== name) bad();
    } catch { bad(); }
    const parts = name.replace(/\/$/, '').split('/');
    if (parts.some(part => !part || part === '.' || part === '..' || ['__proto__', 'constructor', 'prototype'].includes(part)) ||
        /[\\:\u0000-\u001f]/u.test(name) || directory.has(name)) bad();
    total += size;
    if (total > limits.total || size > limits.entry) throw new WorkspaceError('limit');
    directory.set(name, { size, crc: u32(offset + 16) });
    ranges.push([local, payload + compressed]);
    offset = next;
  }
  ranges.sort((left, right) => left[0] - right[0]);
  if (offset !== end || ranges.some(([position], index) => index > 0 && ranges[index - 1][1] > position)) bad();

  let contents: Record<string, Uint8Array>;
  try {
    contents = unzipSync(new Uint8Array(bytes));
  } catch {
    throw new WorkspaceError(invalid);
  }
  for (const [name, entry] of directory) {
    const data = contents[name];
    if (!data || data.length !== entry.size || crc32(data) !== entry.crc) bad();
  }
  return contents;
}
