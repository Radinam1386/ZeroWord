import Dexie, { type EntityTable } from 'dexie';
import type { FontSource } from '@docx-editor.dev/core';
import { createFontSource } from '@docx-editor.dev/core/editor';

type LocalFace = { id: string; family: string; weight: number; style: 'normal' | 'italic'; bytes: ArrayBuffer };
const fontsDb = new Dexie('zeroword-alpha-fonts') as Dexie & { faces: EntityTable<LocalFace, 'id'> };
fontsDb.version(1).stores({ faces: 'id' });
const byteLimit = 8 * 1024 * 1024;
const libraryLimit = 32 * 1024 * 1024;

function sourceOf(face: LocalFace) {
  return createFontSource(new Uint8Array(face.bytes), face, { id: 'local:' + face.id, maxFontBytes: byteLimit });
}

export async function readLocalFonts(): Promise<FontSource[]> {
  return (await fontsDb.faces.toArray()).flatMap(face => {
    const result = sourceOf(face);
    return 'source' in result ? [result.source] : [];
  });
}

/** Read one sfnt face; the engine independently validates the font before use. */
function readFace(bytes: ArrayBuffer) {
  const data = new DataView(bytes);
  const flavor = data.getUint32(0);
  if (flavor !== 0x00010000 && flavor !== 0x4f54544f) throw new Error('Unsupported sfnt flavor');
  const tables = new Map<number, { offset: number; length: number }>();
  const count = data.getUint16(4);
  for (let i = 0; i < count; i++) {
    const at = 12 + i * 16;
    const offset = data.getUint32(at + 8);
    const length = data.getUint32(at + 12);
    if (offset > data.byteLength - length) throw new Error('Truncated font table');
    tables.set(data.getUint32(at), { offset, length });
  }
  const names = tables.get(0x6e616d65);
  if (!names || names.length < 6) throw new Error('Missing font names');
  const table = new DataView(bytes, names.offset, names.length);
  const strings = table.getUint16(4);
  const decoder = new TextDecoder('utf-16be', { fatal: true });
  let family = '';
  let rank = -1;
  for (let i = 0; i < table.getUint16(2); i++) {
    const at = 6 + i * 12;
    const platform = table.getUint16(at);
    const name = table.getUint16(at + 6);
    if ((platform !== 0 && platform !== 3) || (name !== 1 && name !== 16)) continue;
    const start = strings + table.getUint16(at + 10);
    const length = table.getUint16(at + 8);
    const priority = (name === 16 ? 2 : 0) + (table.getUint16(at + 4) === 0x409 ? 1 : 0);
    if (priority <= rank || start + length > table.byteLength || length % 2 !== 0) continue;
    const value = decoder.decode(new Uint8Array(bytes, names.offset + start, length)).trim();
    if (value) { family = value; rank = priority; }
  }
  if (!family) throw new Error('Missing family name');
  const os2 = tables.get(0x4f532f32);
  const metrics = os2 && new DataView(bytes, os2.offset, os2.length);
  const weight = metrics && metrics.byteLength >= 6 ? metrics.getUint16(4) : 400;
  const style = metrics && metrics.byteLength >= 64 && (metrics.getUint16(62) & 1) ? 'italic' : 'normal';
  return { family, weight: Math.max(100, Math.min(900, weight)), style } as const;
}

export async function importLocalFont(file: Blob) {
  if (!file.size || file.size > byteLimit) throw new Error('Font size limit');
  const bytes = await file.arrayBuffer();
  const metadata = readFace(bytes);
  const face: LocalFace = { id: JSON.stringify([metadata.family.toLowerCase(), metadata.weight, metadata.style]), ...metadata, bytes };
  const result = sourceOf(face);
  if (!('source' in result)) throw new Error('Font was rejected');
  await fontsDb.transaction('rw', fontsDb.faces, async () => {
    const all = await fontsDb.faces.toArray();
    const others = all.filter(existing => existing.id !== face.id);
    if (others.length >= 24 || others.reduce((sum, existing) => sum + existing.bytes.byteLength, file.size) > libraryLimit) {
      throw new Error('Local font library is full');
    }
    await fontsDb.faces.put(face);
  });
  return result.source;
}

export type InstalledFont = { family: string; fullName: string; blob(): Promise<Blob> };
export function installedFontAccess() {
  const host = window as Window & { queryLocalFonts?: () => Promise<InstalledFont[]> };
  return host.isSecureContext ? host.queryLocalFonts?.bind(host) : undefined;
}
