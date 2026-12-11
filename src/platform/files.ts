import { checkedOriginalFilename, WorkspaceError, type PreparedDocument } from '../storage/model';
import { readZip } from './zip';

export const DOCX_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const MAX_DOCX_BYTES = 25 * 1024 * 1024;

export function parseXml(bytes: Uint8Array | undefined) {
  if (!bytes) throw new WorkspaceError('invalid-docx');
  const charset = bytes[0] === 255 && bytes[1] === 254 ? 'utf-16le'
    : bytes[0] === 254 && bytes[1] === 255 ? 'utf-16be' : 'utf-8';
  let text: string;
  try { text = new TextDecoder(charset, { fatal: true }).decode(bytes); }
  catch { throw new WorkspaceError('invalid-docx'); }
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new WorkspaceError('invalid-docx');
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror')) throw new WorkspaceError('invalid-docx');
  return doc.documentElement;
}

const typeNs = 'http://schemas.openxmlformats.org/package/2006/content-types';
const relationshipNs = 'http://schemas.openxmlformats.org/package/2006/relationships';
const transitional = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument';
const strict = 'http://purl.oclc.org/ooxml/officeDocument/relationships/officeDocument';

export function readDocx(bytes: ArrayBuffer) {
  if (!bytes.byteLength) throw new WorkspaceError('invalid-docx');
  if (bytes.byteLength > MAX_DOCX_BYTES) throw new WorkspaceError('limit');
  const zip = readZip(bytes, { entries: 2048, total: 96 * 1024 * 1024, entry: 48 * 1024 * 1024 }, 'invalid-docx');
  const types = parseXml(zip['[Content_Types].xml']);
  const root = parseXml(zip['_rels/.rels']);
  if (types.namespaceURI !== typeNs || types.localName !== 'Types' ||
      root.namespaceURI !== relationshipNs || root.localName !== 'Relationships') throw new WorkspaceError('invalid-docx');
  const relationships = Array.from(root.getElementsByTagNameNS(relationshipNs, 'Relationship')).filter(
    item => [strict, transitional].includes(item.getAttribute('Type') ?? ''),
  );
  const target = relationships[0]?.getAttribute('Target')?.replace(/^\//, '');
  if (relationships.length !== 1 || !target || relationships[0].getAttribute('TargetMode') === 'External') {
    throw new WorkspaceError('invalid-docx');
  }
  const override = Array.from(types.getElementsByTagNameNS(typeNs, 'Override')).some(item =>
    item.getAttribute('PartName') === '/' + target &&
    item.getAttribute('ContentType') === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml',
  );
  if (!override) throw new WorkspaceError('invalid-docx');
  const document = parseXml(zip[target]);
  if (document.localName !== 'document' || ![
    'http://schemas.openxmlformats.org/wordprocessingml/2006/main', 'http://purl.oclc.org/ooxml/wordprocessingml/main',
  ].includes(document.namespaceURI ?? '')) throw new WorkspaceError('invalid-docx');
  return { zip, document, target };
}

export function validateDocx(bytes: ArrayBuffer) {
  readDocx(bytes);
}

export async function prepareDocx(file: File): Promise<PreparedDocument> {
  const filename = checkedOriginalFilename(file.name);
  if (file.size > MAX_DOCX_BYTES) throw new WorkspaceError('limit');
  const bytes = await file.arrayBuffer();
  validateDocx(bytes);
  return { filename, bytes };
}

export function download(filename: string, bytes: ArrayBuffer, type: string) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  // Browsers consume an anchor's object URL asynchronously.
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
