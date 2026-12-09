# Storage model

ZeroWord stores its workspace in origin-scoped IndexedDB through Dexie. The database is independent of the file viewer and any future document engine. A separate origin, browser profile or private browsing session has its own storage.

## Records and invariants

| Store | Key | Data |
| --- | --- | --- |
| `documents` | `id` | Display title, source filename and size, timestamps, folder, favorite, trash marker and committed revision ID |
| `originals` | `documentId` | Immutable imported bytes held as an `ArrayBuffer` |
| `revisions` | `id` | Immutable revision with owner and timestamp. The import baseline references the original, so the file is stored once. |
| `folders` | `id` | Folder name and creation time. Names are compared case-insensitively when saved. |
| `preferences` | fixed `preferences` row | Theme, reduced motion, interface language, editor defaults, sidebars and library view, sort and filter |
| `recovery` | `documentId` | Pointer to the prior committed revision and checkpoint time |
| `templates` | `id` | Template metadata reserved for a future qualified editor |

Recents and trash are views over document metadata. Search scans file names, original names, the folder and the document type in the current workspace. Search terms are session state. IndexedDB queries do not read document bytes to show the library. All imported originals keep their own filename independent of the UI title.

## Atomic operations

Import validates every file before opening IndexedDB. A single transaction adds metadata, originals and initial references. A revision commit compares the expected head ID, stages immutable bytes, writes the recovery pointer and advances the current head in one transaction. Competing writers cannot both commit from the same head. Quota errors and interrupted transactions leave existing committed data intact. The UI surfaces operation errors without recording filenames, document text or file paths in production logs.

Trash preserves originals and revisions. Permanent removal requires the file to be in trash and deletes the metadata and its dependent records atomically. The application asks for confirmation before permanent removal. The versioned Dexie schema includes an additive v1 to v2 migration for saved preferences. Keep earlier schemas in the version chain and run migration tests with a previous-version database before adding new changes.

## Package validation

The file layer accepts a `.docx` suffix and validates the package independently of its MIME metadata. It checks ZIP boundaries, entry counts, compressed and expanded lengths, CRCs, main Word relationships and the applicable document content type. It rejects duplicate or unsafe entry names, malformed XML, encryption, multi-disk ZIP and ZIP64. It parses the required XML as data and makes no network requests for package relationships. This is format screening for storage. Full Office conformance and safe rendering require engine qualification.

Current development limits are 25 MiB per DOCX, 96 MiB of expanded entries, 2,048 entries per file and 12 files or 50 MiB per import batch. Classic ZIP packages using unsupported encodings or structures can be refused. Originals are preserved without repacking.

## Portable backup and restore

A backup is a ZIP with a versioned UTF-8 manifest and binary original/revision entries. It includes folder links, trash, favorites, recents, recovery pointers, templates and preferences. Binary entries carry SHA-256 digests. Restore checks paths, archive integrity, limits, types, ownership and graph references before opening a write transaction. Originals are screened again as DOCX.

Restore adds copies under fresh IDs in one transaction, preserves relationships and disambiguates folder names. Destination preferences stay in use unless the user opts to restore the saved preferences. Importing the same backup twice creates two sets of copies. Backups are unencrypted and capped at 96 MiB of binary payload and 100 MiB on disk during this phase. Export individual originals from larger workspaces while a streaming backup path is evaluated.

Browser estimates represent the whole origin, including offline assets where the platform counts them. Browser storage eviction or cleared site data can remove local state. A downloaded backup in a separate location provides the recovery option.
