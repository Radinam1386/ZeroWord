import { zipSync } from 'fflate';
import { MAX_DOCX_BYTES, validateDocx } from '../platform/files';
import { readZip } from '../platform/zip';
import {
  checkedName, checkedOriginalFilename, defaults, WorkspaceError,
  type DocumentRecord, type Folder, type Preferences, type Recovery, type Revision, type Snapshot, type Template,
} from './model';
import type { WorkspaceRepository } from './workspace';

const mib = 1024 * 1024;
const MAX_PAYLOAD = 96 * mib;
const MAX_ARCHIVE = 100 * mib;
const MAX_MANIFEST = 2 * mib;
const MAX_ENTRIES = 4096;
const format = 'zeroword-workspace';
const manifestPath = 'manifest.json';

type Manifest = {
  format: typeof format;
  version: 1;
  scope?: 'alpha';
  documents: DocumentRecord[];
  folders: Folder[];
  templates: Template[];
  preferences: Preferences;
  recovery: Recovery[];
  revisions: (Omit<Revision, 'bytes'> & { sha256: string | null })[];
  originals: { documentId: string; sha256: string }[];
};

const originalPath = (id: string) => 'originals/' + id + '.docx';
const revisionPath = (id: string) => 'revisions/' + id + '.docx';
const invalid = (): never => { throw new WorkspaceError('invalid-backup'); };
const digest = async (bytes: ArrayBuffer) => Array.from(
  new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
  byte => byte.toString(16).padStart(2, '0'),
).join('');

export async function makeBackup(repository: WorkspaceRepository) {
  const snapshot = await repository.snapshot(MAX_PAYLOAD);
  const { originals, revisions, ...metadata } = snapshot;
  const entries: Record<string, Uint8Array> = {};
  const manifest: Manifest = {
    ...metadata, format, version: 1, scope: repository.scope === 'alpha' ? 'alpha' : undefined,
    originals: [], revisions: [],
  };
  for (const { documentId, bytes } of originals) {
    entries[originalPath(documentId)] = new Uint8Array(bytes);
    manifest.originals.push({ documentId, sha256: await digest(bytes) });
  }
  for (const { bytes, ...revision } of revisions) {
    if (bytes) entries[revisionPath(revision.id)] = new Uint8Array(bytes);
    manifest.revisions.push({ ...revision, sha256: bytes ? await digest(bytes) : null });
  }
  const description = new TextEncoder().encode(JSON.stringify(manifest));
  if (description.byteLength > MAX_MANIFEST || Object.keys(entries).length >= MAX_ENTRIES) throw new WorkspaceError('limit');
  entries[manifestPath] = description;
  const zip = zipSync(entries, { level: 0 });
  if (zip.byteLength > MAX_ARCHIVE) throw new WorkspaceError('limit');
  return zip.slice().buffer;
}

type Row = Record<string, unknown>;
const isRow = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value);
const id = (value: unknown): value is string => typeof value === 'string' && /^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value);
const name = (value: unknown) => {
  try { return typeof value === 'string' && checkedName(value) === value; }
  catch { return false; }
};
const sourceName = (value: unknown) => {
  try { return typeof value === 'string' && checkedOriginalFilename(value) === value; }
  catch { return false; }
};
const time = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 8.64e15;
const choice = (value: unknown, ...choices: string[]) => typeof value === 'string' && choices.includes(value);
const boolean = (value: unknown) => typeof value === 'boolean';
const hash = (value: unknown) => typeof value === 'string' && /^[a-f\d]{64}$/.test(value);
const lang = (value: unknown) => choice(value, 'en', 'fa');
const paper = (value: unknown) => choice(value, 'A4', 'Letter');

function rows<T>(value: unknown, key: 'id' | 'documentId', check: (row: Row) => boolean): T[] {
  if (!Array.isArray(value) || value.length > MAX_ENTRIES) return invalid();
  const keys = new Set<string>();
  for (const row of value as unknown[]) {
    if (!isRow(row) || !id(row[key]) || keys.has(row[key]) || !check(row)) return invalid();
    keys.add(row[key]);
  }
  return value as T[];
}

function decode(bytes: Uint8Array, scope: WorkspaceRepository['scope']): Manifest {
  if (!bytes || bytes.byteLength > MAX_MANIFEST) return invalid();
  let value: unknown;
  try { value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { return invalid(); }
  if (!isRow(value) || value.format !== format || value.version !== 1) return invalid();
  if (value.scope !== (scope === 'alpha' ? 'alpha' : undefined)) return invalid();

  const preferences = value.preferences;
  if (!isRow(preferences) || preferences.id !== 'preferences' || !choice(preferences.theme, 'light', 'dark', 'system') ||
      !choice(preferences.motion, 'system', 'reduced') || !lang(preferences.language) || !lang(preferences.documentLanguage) ||
      !choice(preferences.documentDirection, 'auto', 'ltr', 'rtl') || !paper(preferences.pageSize) ||
      typeof preferences.zoom !== 'number' || !Number.isInteger(preferences.zoom) || preferences.zoom < 60 || preferences.zoom > 160 ||
      !boolean(preferences.librarySidebar) || !boolean(preferences.editorOutline) || !boolean(preferences.editorInspector) ||
      !choice(preferences.view, 'grid', 'list') ||
      (preferences.librarySort !== undefined && !choice(preferences.librarySort, 'date', 'name', 'size')) ||
      (preferences.libraryFilter !== undefined && !choice(preferences.libraryFilter, 'any', 'starred', 'unfiled'))) return invalid();

  return {
    format, version: 1, preferences: { ...defaults, ...preferences } as Preferences,
    documents: rows(value.documents, 'id', row =>
      name(row.name) && sourceName(row.originalName) &&
      typeof row.size === 'number' && Number.isSafeInteger(row.size) && row.size > 0 && row.size <= MAX_DOCX_BYTES &&
      time(row.importedAt) && time(row.updatedAt) && (row.openedAt === null || time(row.openedAt)) &&
      (row.trashedAt === null || time(row.trashedAt)) && boolean(row.favorite) && id(row.currentRevisionId) &&
      (row.folderId === null || id(row.folderId))),
    folders: rows(value.folders, 'id', row => name(row.name) && time(row.createdAt)),
    templates: rows(value.templates, 'id', row => name(row.name) && lang(row.locale) && paper(row.pageSize)),
    revisions: rows(value.revisions, 'id', row => id(row.documentId) && time(row.createdAt) && (row.sha256 === null || hash(row.sha256))),
    originals: rows(value.originals, 'documentId', row => hash(row.sha256)),
    recovery: rows(value.recovery, 'documentId', row => id(row.revisionId) && time(row.createdAt)),
  };
}

export async function readBackup(file: File, scope: WorkspaceRepository['scope'] = 'trusted'): Promise<Snapshot> {
  if (file.size > MAX_ARCHIVE) throw new WorkspaceError('limit');
  const entries = readZip(await file.arrayBuffer(), {
    entries: MAX_ENTRIES, total: MAX_PAYLOAD + MAX_MANIFEST, entry: MAX_PAYLOAD,
  }, 'invalid-backup');
  const { originals: metadata, revisions: history, ...manifest } = decode(entries[manifestPath], scope);
  const documents = new Map(manifest.documents.map(document => [document.id, document]));
  const folders = new Set(manifest.folders.map(folder => folder.id));
  const revisionsById = new Map(history.map(revision => [revision.id, revision]));
  const originalDocuments = new Set(metadata.map(source => source.documentId));

  if (manifest.documents.some(document =>
    !originalDocuments.has(document.id) || (document.folderId && !folders.has(document.folderId)) ||
    revisionsById.get(document.currentRevisionId)?.documentId !== document.id) ||
    history.some(revision => !documents.has(revision.documentId)) ||
    manifest.recovery.some(record => revisionsById.get(record.revisionId)?.documentId !== record.documentId)) invalid();

  delete entries[manifestPath];
  const extract = async (path: string, expected: string) => {
    const data = entries[path];
    if (!data) return invalid();
    const bytes = data.slice().buffer;
    if (expected !== await digest(bytes)) return invalid();
    delete entries[path];
    return bytes;
  };
  const originals = [];
  for (const source of metadata) {
    const bytes = await extract(originalPath(source.documentId), source.sha256);
    if (documents.get(source.documentId)?.size !== bytes.byteLength) invalid();
    try { validateDocx(bytes); } catch { invalid(); }
    originals.push({ documentId: source.documentId, bytes });
  }
  const revisions: Revision[] = [];
  for (const { sha256, ...revision } of history) {
    const bytes = sha256 ? await extract(revisionPath(revision.id), sha256) : null;
    if (bytes && scope === 'alpha') {
      const { inspectAlphaDocx } = await import('../platform/alpha-docx');
      try { inspectAlphaDocx(bytes); } catch { invalid(); }
    }
    revisions.push({ ...revision, bytes });
  }
  if (Object.keys(entries).length) invalid();
  return { ...manifest, originals, revisions };
}
