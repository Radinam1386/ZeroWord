# ZeroWord Phase 2 engineering review

The application foundation is ready to run and review. It manages real local DOCX files in a persistent Obsidian workspace. Editing, rendering and PDF export remain gated. EigenPal is still the preferred qualification candidate. The existing editor and design prototypes remain separate.

## Delivered functionality

- Real dashboard, settings and file-detail routes with browser history, a keyboard command palette, workspace dialogs, context menus and status feedback.
- Local DOCX import by native picker or drop, package screening and byte-exact download of the original. Folder creation and renaming, file renaming and moving, favorites, recents, search, sort, filter, grid and list views, trash, restore and permanent deletion.
- IndexedDB records for files, originals, revisions, metadata, folders, preferences, templates and recovery. Audited transaction rollback, stale revision rejection and schema migration.
- Verified ZIP backups with SHA-256 integrity checks and non-destructive restoration as copies. Preference restoration is opt-in.
- Persisted theme, English/Persian UI, system appearance, reduced motion and sidebars. Document language, direction, page size and zoom are stored future editor preferences.
- Versioned static offline assets, fault-safe update installation and offline access to workspace files across new tabs.

The document route identifies the file and exposes its real metadata and source bytes. Imported-file cards use a DOCX icon. The editor toolbar displays the approved composition with disabled editing actions. Templates, document rendering, text editing, valid DOCX creation, in-place writeback, PDF output and editing autosave remain unavailable.

## Representative screens

### Workspace in Obsidian light

![A workspace with imported DOCX files, a folder, and file actions](screenshots/workspace-en-light.png)

### File details and the editor layout

![The file details view with disabled editing tools and the original download action](screenshots/document-en-light.png)

### Persian settings in Obsidian dark

![RTL settings with persisted appearance and editor defaults](screenshots/settings-fa-dark.png)

[Persian dashboard](screenshots/workspace-fa-dark.png) · [Persian file view offline](screenshots/document-fa-offline.png) · [First launch](screenshots/empty-en-light.png) · [English dark settings](screenshots/settings-en-dark.png)

## Architecture and verification

The selected editorial layout and Hybrid toolbar are inherited from the design lab's default view. The main app uses a static hash router, selective Radix and Lucide, local fonts, Dexie and an app-shell Service Worker. Each deployed origin owns its workspace. The storage and platform modules carry no editor dependency. See the [application architecture](application-foundation.md) and [storage contract](storage-model.md).

| Check | Result |
| --- | --- |
| Strict TypeScript, syntax checks, notices and production build | Passed on Node.js 24.15.0. |
| Chrome 158.0.8127.108 | Production and storage workflows passed. Browser-process restart, offline startup, 390–1440 px editor widths and interrupted and completed worker updates checked. Axe reported no automatically detected violations in the tested English light and Persian dark views. |
| Playwright Firefox 159.0 | Production and storage workflows passed, including original download, migration and clean offline tab. |
| Playwright WebKit 27.2 | Production and storage workflows passed, including original download, migration and clean offline tab. |
| Installed Safari 18.5 | Native picker imported the lab DOCX. The file-detail route and source filename remained visible after reload. Persian dark settings and the worker-ready status were verified. Safari WebDriver was disabled on the host. This was an actual Safari UI smoke, with full scenarios covered by automated WebKit. |
| Failure cases | Corrupt DOCX and corrupted backup rejection, atomic failed import batch, simulated transaction abortion and quota error, conflict on second revision write, delete precondition and failed worker install passed. |
| Privacy | Zero third-party requests from the automated workspace flows. No source bytes were uploaded. |
| CI | Workflow added for Chromium, Firefox and WebKit. Repository-hosted runs will start on a push or pull request. |

Measured on the local macOS host, one final headless run per engine opened the cold dashboard in about 96 ms for Chrome, 189 ms for Firefox and 116 ms for WebKit. Importing the single 41.2 KiB handover fixture took 30–39 ms through the UI. The built startup JavaScript was about 140 kB gzip and CSS about 8 kB gzip, with document view, settings and archive processing in separate chunks. These loopback observations do not characterize larger collections or slower devices.

## Focused editor qualification

The unchanged regression scripts were rerun against the existing source-built EigenPal 2.43.0 candidate and the Phase 0 three-file patch. The application never loaded the candidate. The independent package comparator checked the same four synthetic fixtures in Chrome, Firefox and WebKit.

| Gate | Phase 2 observed result | State |
| --- | --- | --- |
| Run-level RTL | Chrome and automated WebKit preserved the explicit RTL flag in normal, DOM-range, partial and plaintext paste probes. Firefox preserved RTL when its full-range edit succeeded. | Partial |
| Firefox Persian composition | The full-range probe passed. Partial replacement delivered through Playwright composition again emptied the heading. Injected plain paste made no change, and separate clipboard navigation scenarios returned empty strings. Installed Firefox with the native Persian input source was not exercised. | Open |
| Installed Safari Persian selection | In Safari 18.5, the patched candidate's accessibility selection for the heading beginning `بازگشت` exposed a range beginning `زگشت` before any edit. This reproduced the AX path error with the patch. Native pointer selection and VoiceOver remain unqualified. | Open |
| DOCX round-trip | Four fixtures reopened after exercised edits in three browser engines. All 12 saved documents passed the independent selected-text, RTL, style, table/relationship and package checks. The unsupported tracked/field specimen remained read-only with a byte-exact original. Microsoft Word parity and broader inputs remain open. | Partial |
| Table pagination | The register remained six pages in the candidate. The Phase 0 independent comparator rendered it as five. The final browser print split the last footer onto another sheet. | Open |
| Persian PDF | Chrome print gave 4, 7 and 3 PDF sheets for the handover, register and landscape Letter, from 3, 6 and 2 editor pages. The extra Persian fixture sheets were footer-only and the Letter sheet was blank. Persian letters were present in the text layer without NULs. Logical reading order was not established. | Open |

The Firefox corpus runner deliberately exits nonzero when clipboard regressions are present. Its 12 individual DOCX outputs passed the independent comparator. Native Safari's result is an accessibility range observation. It is not evidence that every Safari edit path fails. Prior comparisons with OpenDoc still stand. [Phase 0 criteria](../research/phase-0-final-review.md) · [RTL probes](../research/rtl-validation.md) · [DOCX acceptance set](../research/docx-compatibility.md) · [PDF alternatives](../research/pdf-validation.md).

## Limits and next phase

1. Confirm Firefox partial replacement with the installed Persian input source and Safari selection with pointer, keyboard and VoiceOver. Isolate those native findings before proposing a second engine patch.
2. Keep the existing run-direction patch as an upstream proposal until accepted and independently retested. Test new engine revisions against the current comparator and Microsoft Word baselines. If the candidate remains unsuitable, compare the pinned OpenDoc fallback against the same corpus. It has already failed run preservation and Persian PDF checks.
3. For PDF, qualify an open local path from semantic layout with provable Persian font embedding, extraction and correct sheet anchors. LibreOffice is an offline desktop conversion option and an independent comparator. Its native executable does not provide a browser solution. Keep the browser PDF requirement open.
4. Expand local-first verification to quota pressure and real eviction, larger backup archives, more complex packages and a broader browser/platform matrix. The current backup is unencrypted and capped at 96 MiB of binary payload and 100 MiB on disk. Archive validation and backup assembly currently run within bounded in-memory buffers. A destroyed browser profile requires an independent copy. Document editor integration needs all relevant qualification gates to pass.

[Run the application](application-foundation.md#run-locally) · [Reproduce the verification](testing-strategy.md) · [Storage details](storage-model.md)
