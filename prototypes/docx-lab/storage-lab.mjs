import Dexie from 'dexie';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

export function workspace(name) {
  const db = new Dexie(name);
  db.version(1).stores({ documents: 'id', revisions: '[id+revision]' });
  return db;
}

export async function beginWorkspace(db, id, original) {
  const bytes = await original.arrayBuffer();
  await db.transaction('rw', db.documents, db.revisions, async () => {
    await db.documents.add({ id, current: 0 });
    await db.revisions.add({ id, revision: 0, bytes });
  });
}

export async function checkpoint(db, id, expected, bytes, midway) {
  // Store bytes in IndexedDB. The ephemeral WebKit profile refused Blob records.
  const data = await bytes.arrayBuffer();
  return db.transaction('rw', db.documents, db.revisions, async () => {
    const head = await db.documents.get(id);
    if (head?.current !== expected) throw new Error('Revision conflict.');
    const revision = expected + 1;
    await db.revisions.add({ id, revision, bytes: data });
    // The test can fail deliberately after staging the immutable blob and before moving the head.
    midway?.();
    await db.documents.put({ id, current: revision });
    return revision;
  });
}

export async function recover(db, id) {
  return db.transaction('r', db.documents, db.revisions, async () => {
    const { current } = await db.documents.get(id);
    const [head, source] = await db.revisions.bulkGet([[id, current], [id, 0]]);
    if (!head || !source) throw new Error('Workspace revision is missing.');
    return { current, latest: new Blob([head.bytes]), original: new Blob([source.bytes]) };
  });
}

export async function digest(bytes) {
  const result = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(result), value => value.toString(16).padStart(2, '0')).join('');
}

export async function createBackup(record) {
  const original = new Uint8Array(await record.original.arrayBuffer());
  const latest = new Uint8Array(await record.latest.arrayBuffer());
  const manifest = {
    version: 1,
    original: await digest(original),
    latest: await digest(latest),
  };
  return zipSync({
    'manifest.json': strToU8(JSON.stringify(manifest)),
    'original.docx': original,
    'latest.docx': latest,
  });
}

export async function restoreBackup(db, id, bytes) {
  if (bytes.byteLength > 50 * 1024 * 1024) throw new Error('Backup exceeds the lab limit.');
  const expected = new Set(['manifest.json', 'original.docx', 'latest.docx']);
  const entries = unzipSync(bytes, { filter(part) {
    if (!expected.delete(part.name)) throw new Error('Unexpected backup entry.');
    if (part.originalSize > 25 * 1024 * 1024) throw new Error('Backup entry exceeds the lab limit.');
    return true;
  }});
  if (expected.size) throw new Error('Incomplete backup.');
  const manifest = JSON.parse(strFromU8(entries['manifest.json']));
  if (manifest.version !== 1 || manifest.original !== await digest(entries['original.docx']) ||
    manifest.latest !== await digest(entries['latest.docx'])) throw new Error('Backup integrity validation failed.');
  await db.transaction('rw', db.documents, db.revisions, async () => {
    await db.revisions.add({ id, revision: 0, bytes: entries['original.docx'].slice().buffer });
    await db.revisions.add({ id, revision: 1, bytes: entries['latest.docx'].slice().buffer });
    await db.documents.add({ id, current: 1 });
  });
}

export function autosaver(capture, persist, { delay = 250 } = {}) {
  let timer;
  let queue = Promise.resolve();
  return {
    schedule() {
      clearTimeout(timer);
      timer = setTimeout(() => {
        timer = undefined;
        queue = queue.then(async () => persist(await capture()));
      }, delay);
    },
    async flush() {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
        queue = queue.then(async () => persist(await capture()));
      }
      return queue;
    },
  };
}
