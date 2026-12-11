import Dexie, { liveQuery, type EntityTable } from 'dexie';
import {
  checkedName, checkedOriginalFilename, defaults, WorkspaceError,
  type DocumentRecord, type Folder, type Original, type Preferences, type PreparedDocument,
  type Recovery, type Revision, type Snapshot, type Template, type Workspace,
} from './model';

export class WorkspaceDb extends Dexie {
  documents!: EntityTable<DocumentRecord, 'id'>;
  folders!: EntityTable<Folder, 'id'>;
  originals!: EntityTable<Original, 'documentId'>;
  revisions!: EntityTable<Revision, 'id'>;
  recovery!: EntityTable<Recovery, 'documentId'>;
  templates!: EntityTable<Template, 'id'>;
  preferences!: EntityTable<Preferences, 'id'>;

  constructor(name = 'zeroword-workspace') {
    super(name);
    this.version(1).stores({
      documents: 'id, folderId, openedAt, trashedAt', folders: 'id, &name',
      originals: 'documentId', revisions: 'id, documentId', recovery: 'documentId',
      templates: 'id', preferences: 'id',
    });
    this.version(2).stores({}).upgrade(async transaction => {
      const table = transaction.table<Preferences>('preferences');
      const previous = await table.get('preferences');
      if (previous) await table.put({ ...defaults, ...previous });
    });
  }
}

const id = () => crypto.randomUUID();

export class WorkspaceRepository {
  constructor(public readonly db = new WorkspaceDb(), public readonly scope: 'alpha' | 'trusted' = 'trusted') {}

  async readWorkspace(): Promise<Workspace> {
    return this.db.transaction('r', [this.db.documents, this.db.folders, this.db.templates, this.db.preferences], async () => {
      const [documents, folders, templates, preferences] = await Promise.all([
        this.db.documents.toArray(), this.db.folders.toArray(), this.db.templates.toArray(), this.db.preferences.get('preferences'),
      ]);
      return { documents, folders, templates, preferences: { ...defaults, ...preferences } };
    });
  }

  observe() {
    return liveQuery(() => this.readWorkspace());
  }

  async setPreferences(patch: Partial<Omit<Preferences, 'id'>>) {
    return this.db.transaction('rw', this.db.preferences, async () => {
      const previous = await this.db.preferences.get('preferences');
      await this.db.preferences.put({ ...defaults, ...previous, ...patch });
    });
  }

  async saveFolder(value: string, folderId?: string) {
    const name = checkedName(value);
    return this.db.transaction('rw', this.db.folders, async () => {
      const folders = await this.db.folders.toArray();
      if (folders.some(folder => folder.id !== folderId && folder.name.toLowerCase() === name.toLowerCase())) {
        throw new WorkspaceError('duplicate');
      }
      const existing = folders.find(folder => folder.id === folderId);
      if (folderId && !existing) throw new WorkspaceError('missing');
      const folder = existing ? { ...existing, name } : { id: id(), name, createdAt: Date.now() };
      await this.db.folders.put(folder);
      return folder.id;
    });
  }

  async importFiles(files: PreparedDocument[], folderId: string | null) {
    const stamp = Date.now();
    const records = files.map(file => {
      const originalName = checkedOriginalFilename(file.filename);
      const document: DocumentRecord = {
        id: id(), name: checkedName(originalName.replace(/\.docx$/i, '') || originalName), originalName,
        size: file.bytes.byteLength, folderId, importedAt: stamp, updatedAt: stamp,
        openedAt: null, trashedAt: null, favorite: false, currentRevisionId: id(),
      };
      return { document, file };
    });
    const { db } = this;
    await db.transaction('rw', [db.documents, db.originals, db.revisions, db.folders], async () => {
      if (folderId && !(await db.folders.get(folderId))) throw new WorkspaceError('missing');
      await db.documents.bulkAdd(records.map(({ document }) => document));
      await db.originals.bulkAdd(records.map(({ document, file }) => ({ documentId: document.id, bytes: file.bytes })));
      await db.revisions.bulkAdd(records.map(({ document }) => ({
        id: document.currentRevisionId, documentId: document.id, createdAt: stamp, bytes: null,
      })));
    });
    return records.map(({ document }) => document.id);
  }

  async renameDocument(documentId: string, value: string) {
    const name = checkedName(value);
    await this.change(documentId, () => ({ name, updatedAt: Date.now() }));
  }

  async moveDocument(documentId: string, folderId: string | null) {
    await this.db.transaction('rw', this.db.folders, this.db.documents, async () => {
      if (folderId && !(await this.db.folders.get(folderId))) throw new WorkspaceError('missing');
      await this.change(documentId, () => ({ folderId, updatedAt: Date.now() }));
    });
  }

  toggleFavorite(documentId: string) {
    return this.change(documentId, document => ({ favorite: !document.favorite }));
  }

  markOpened(documentId: string) {
    return this.change(documentId, document => document.trashedAt ? {} : { openedAt: Date.now() });
  }

  setTrashed(documentId: string, trashed: boolean) {
    return this.change(documentId, () => ({ trashedAt: trashed ? Date.now() : null }));
  }

  private async change(documentId: string, patch: (document: DocumentRecord) => Partial<DocumentRecord>) {
    return this.db.transaction('rw', this.db.documents, async () => {
      const document = await this.db.documents.get(documentId);
      if (!document) throw new WorkspaceError('missing');
      await this.db.documents.update(documentId, patch(document));
    });
  }

  async original(documentId: string) {
    return this.db.transaction('r', this.db.documents, this.db.originals, async () => {
      const [document, entry] = await Promise.all([this.db.documents.get(documentId), this.db.originals.get(documentId)]);
      if (!document || !entry) throw new WorkspaceError('missing');
      return { filename: document.originalName, bytes: entry.bytes };
    });
  }

  async editingSource(documentId: string) {
    const { db } = this;
    return db.transaction('r', [db.documents, db.originals, db.revisions], async () => {
      const document = await db.documents.get(documentId);
      if (!document || document.trashedAt) throw new WorkspaceError('missing');
      const [original, revision] = await Promise.all([
        db.originals.get(documentId), db.revisions.get(document.currentRevisionId),
      ]);
      if (!original || revision?.documentId !== documentId) throw new WorkspaceError('missing');
      return { head: revision.id, bytes: revision.bytes ?? original.bytes };
    });
  }

  async previousRevision(documentId: string) {
    const { db } = this;
    return db.transaction('r', [db.documents, db.recovery, db.originals, db.revisions], async () => {
      const [document, recovery] = await Promise.all([db.documents.get(documentId), db.recovery.get(documentId)]);
      if (!document || document.trashedAt || !recovery) return null;
      const revision = await db.revisions.get(recovery.revisionId);
      if (revision?.documentId !== documentId) return null;
      return revision.bytes ?? (await db.originals.get(documentId))?.bytes ?? null;
    });
  }

  async deleteForever(documentId: string) {
    const { db } = this;
    await db.transaction('rw', [db.documents, db.originals, db.revisions, db.recovery], async () => {
      const document = await db.documents.get(documentId);
      if (!document?.trashedAt) throw new WorkspaceError('conflict');
      await db.revisions.where('documentId').equals(documentId).delete();
      await db.recovery.delete(documentId);
      await db.originals.delete(documentId);
      await db.documents.delete(documentId);
    });
  }

  /** Atomically commit a validated Alpha snapshot or bytes prepared by an existing caller. */
  async commitRevision(documentId: string, expected: string, bytes: ArrayBuffer) {
    if (this.scope === 'alpha') {
      const { inspectAlphaDocx } = await import('../platform/alpha-docx');
      inspectAlphaDocx(bytes);
    }
    const { db } = this;
    const revision = { id: id(), documentId, createdAt: Date.now(), bytes };
    return db.transaction('rw', [db.documents, db.revisions, db.recovery], async () => {
      const document = await db.documents.get(documentId);
      if (!document || document.trashedAt || document.currentRevisionId !== expected) throw new WorkspaceError('conflict');
      await db.revisions.add(revision);
      await db.recovery.put({ documentId, revisionId: expected, createdAt: revision.createdAt });
      await db.documents.update(documentId, { currentRevisionId: revision.id, updatedAt: revision.createdAt });
      return revision.id;
    });
  }

  async snapshot(maxBytes = Number.POSITIVE_INFINITY): Promise<Snapshot> {
    const { db } = this;
    return db.transaction('r', db.tables, async () => {
      // Check lengths while streaming records, before assembling the entire in-memory snapshot.
      let total = 0;
      const addBytes = (bytes: ArrayBuffer | null) => {
        total += bytes?.byteLength ?? 0;
        if (total > maxBytes) throw new WorkspaceError('limit');
      };
      const originals: Original[] = [];
      const revisions: Revision[] = [];
      await db.originals.each(row => { addBytes(row.bytes); originals.push(row); });
      await db.revisions.each(row => { addBytes(row.bytes); revisions.push(row); });
      return { ...await this.readWorkspace(), originals, revisions, recovery: await db.recovery.toArray() };
    });
  }

  async restore(snapshot: Snapshot, restorePreferences: boolean) {
    const { db } = this;
    const folderIds = new Map(snapshot.folders.map(folder => [folder.id, id()]));
    const docIds = new Map(snapshot.documents.map(document => [document.id, id()]));
    const revisionIds = new Map(snapshot.revisions.map(revision => [revision.id, id()]));
    return db.transaction('rw', db.tables, async () => {
      const names = new Set((await db.folders.toArray()).map(folder => folder.name.toLowerCase()));
      const nextName = (original: string) => {
        let candidate = original;
        for (let counter = 2; names.has(candidate.toLowerCase()); counter++) {
          const suffix = ' (' + counter + ')';
          candidate = original.slice(0, 255 - suffix.length) + suffix;
        }
        names.add(candidate.toLowerCase());
        return candidate;
      };
      await db.folders.bulkAdd(snapshot.folders.map(folder => ({ ...folder, id: folderIds.get(folder.id)!, name: nextName(folder.name) })));
      await db.documents.bulkAdd(snapshot.documents.map(document => ({
        ...document, id: docIds.get(document.id)!, folderId: document.folderId ? folderIds.get(document.folderId)! : null,
        currentRevisionId: revisionIds.get(document.currentRevisionId)!,
      })));
      await db.originals.bulkAdd(snapshot.originals.map(original => ({ ...original, documentId: docIds.get(original.documentId)! })));
      await db.revisions.bulkAdd(snapshot.revisions.map(revision => ({
        ...revision, id: revisionIds.get(revision.id)!, documentId: docIds.get(revision.documentId)!,
      })));
      await db.recovery.bulkAdd(snapshot.recovery.map(record => ({
        ...record, documentId: docIds.get(record.documentId)!, revisionId: revisionIds.get(record.revisionId)!,
      })));
      await db.templates.bulkAdd(snapshot.templates.map(template => ({ ...template, id: id() })));
      if (restorePreferences) await db.preferences.put(snapshot.preferences);
    });
  }
}

export const alphaEnabled = import.meta.env.MODE === 'alpha';
export const workspace = alphaEnabled
  ? new WorkspaceRepository(new WorkspaceDb('zeroword-workspace-alpha'), 'alpha')
  : new WorkspaceRepository();
