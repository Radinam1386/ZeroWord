# ZeroWord architecture

The project owner approved the web architecture during the Phase 0 review. The editor remains a separate production decision. See the [final qualification](research/phase-0-final-review.md) and [implementation gates](roadmap.md).

Phase 2 implements the static application shell, engine-independent library and offline storage foundation. The document route provides file metadata and access to immutable originals. See the [application foundation](engineering/application-foundation.md), [storage model](engineering/storage-model.md) and [Phase 2 gate review](engineering/phase-2-review.md).

## Approved web stack

Use React, strict TypeScript and Vite with a statically deployed, locally running document path. Use CSS variables and logical properties, and adopt Radix and Lucide selectively. Persist locally through Dexie and IndexedDB and install the app shell through a Service Worker. Keep workspace checkpoints, document exports and explicit backups available without an account or a backend. Preserve MIT for ZeroWord code and comply with the licenses of independently distributed dependencies and assets. Django and PostgreSQL are options only if a future opt-in online feature requires them.

Web ships first. macOS is the first desktop target. Qualify Tauri with actual WKWebView before choosing it for desktop production, with Electron available if the Chromium runtime materially improves compatibility. Desktop implementation is outside this phase.

## Boundaries and dependency direction

```mermaid
flowchart LR
  UI[React application]
  Session[Document session]
  Engine[DOCX engine adapter]
  Workspace[Workspace repository]
  Bridge[Platform file and print adapters]
  UI --> Session
  UI --> Workspace
  Session --> Engine
  Session --> Workspace
  Session --> Bridge
  Engine --> EigenPal[EigenPal browser core, provisional]
  Workspace --> IDB[Dexie and IndexedDB]
  Bridge --> Web[Browser APIs]
  Bridge -. future .-> Desktop[macOS native bridge]
```

- **Application shell.** Workspace, document editor, settings, command palette, localization and themes. Left-to-right or right-to-left interface direction follows the app locale. Document direction belongs to the underlying DOCX and selection.
- **Document session.** Coordinates import, capability checks, dirty status, autosave, explicit save, export and recovery. Public state includes logical document ID, session and revision, permission/read-only status, current output feasibility and an understandable error. Save operations serialize a known revision.
- **Editor adapter.** Build around validated operations only. Open an immutable byte source, mount an editable surface, subscribe to document and command state, execute supported commands, produce a DOCX snapshot, dispose. Include capability and compatibility information for currently unsupported input. Keep engine text nodes, private layout objects and toolbar event formats inside this boundary.
- **Workspace repository.** Store document metadata, current and immutable prior revision bytes, imported originals, trash state and versioned backup descriptors. IndexedDB transactions coordinate writes and revision comparisons. A folder or item rename changes metadata without serializing the document. See the [storage design](research/storage-and-backend.md).
- **Platform adapters.** Browser Open, download and optional file handles. Desktop can implement native file dialogs and atomic writeback, application menus, OS association and print without changing the engine or storage contracts. Keep workspaces portable through the same export format. Evaluate a native workspace store later if desktop durability demands it.
- **Offline app delivery.** Publish a static versioned app bundle. The service worker keeps a complete offline-capable version and its dependencies. Document bytes belong to workspace or user files. Store nothing in Cache Storage that the user expects to be an independent backup.

## Document lifecycle

1. **Open an external file.** Read local bytes and preserve them. Inspect container size, format, package structure and compatibility before permitting edits. Determine which unsupported features can reliably be detected and preserved by the exact engine. Offer read-only, save a copy with a named compatibility warning, or direct the user to the original editor when the safe edit path is unavailable. Handle an unsupported Word file with a clear message and keep the original accessible.
2. **Open or create in the workspace.** Read the current committed revision or create the initial A4 document with explicit locale and direction. Keep an editor instance per open document session unless validated caching proves helpful. Separate recent-document metadata from the bytes and rendering lifetime.
3. **Change and checkpoint.** Engine state is authoritative during edits. The session increments its dirty revision independently of React render cycles. Stage the serialized snapshot outside the transaction, then atomically write it and update the pointer if the expected revision remains current. Storage failure leaves the last committed version and a recoverable unsaved state.
4. **Save a copy, write back or print.** Export DOCX bytes without silently flattening unsupported content. Treat writing to disk as a distinct operation with separate success and error status. Independent source files default to Save Copy across all browsers. In-place writeback needs an explicit picker-granted destination and a source-change check. PDF is a release requirement. Browser print may satisfy it only after the paginated, searchable output passes the supported browser and document matrix. Evaluate a separate open local rendering path if browser print cannot meet the gate. [PDF qualification](research/pdf-validation.md).
5. **Recover and migrate.** Inspect the last good revision and offer recovery branches without replacing live work. Backup and restore work across supported platforms with a versioned manifest and checksum validation. Make a migration rollback or export possible before cleaning up migrated records.

## Trust boundaries

Treat imported DOCX and backup files as untrusted packages. Validate size and structure before expensive rendering where possible. Test malformed ZIP/XML, controlled maximum expanding sizes, damaged relationships and image decoding errors. Prevent unexpected network activity from relationships, templates, links, fonts and other external content. Restrict navigations and link schemes and ensure the renderer cannot invoke native file or process capabilities directly. Limit and validate the desktop bridge. Keep logs free of document text, file paths and identifiers by default, with opt-in local diagnostics. Confirm international filename handling, Unicode normalization and accessibility as part of browser and desktop acceptance.

## Deferred architecture

Reserve no live server interfaces in the edit path. Optional sync or accounts can later consume versioned workspace snapshots and have their own authentication, consent and conflict policy. Treat collaborative editing as a separate model-selection decision. Keep document adapters specific until a second proven engine or platform use case needs further abstraction.
