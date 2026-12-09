# Application foundation

Phase 2 provides an engine-independent ZeroWord workspace. The default composition follows the approved Obsidian editorial workspace and Hybrid editor shell. It uses the layout that opened by default in the design lab. The earlier prototypes remain available for visual and engine comparison. [Obsidian identity](../design/visual-identity.md) · [Design lab](../../prototypes/design-lab/README.md).

## Module boundaries

| Area | Source | Responsibility |
| --- | --- | --- |
| Bootstrap and shell | [src/app](../../src/app) | Hash routes, theme and language state, dialogs, commands, shortcuts, async status and recovery UI |
| Library | [src/dashboard](../../src/dashboard) | Folder navigation, file metadata, original downloads, search, sort, filtering, recents and trash |
| Document route | [src/editor](../../src/editor) | Read-only file details and controls for the editor shell itself |
| Settings | [src/settings](../../src/settings) | Stored preferences, storage estimates, backup actions and licensing |
| Shared interface | [src/ui](../../src/ui) | Obsidian CSS variables and components carried forward from the design lab |
| Persistence | [src/storage](../../src/storage) | Dexie schema, workspace operations, revision checks and the portable backup format |
| Browser platform | [src/platform](../../src/platform) | File selection and validation, downloads and Service Worker status |
| Verification | [tests](../../tests) | Real browser workflows, fault injection, offline startup and update checks |

React owns transient UI state. Dexie is the source of truth for the workspace and settings, observed through a live query. Preferences update on screen immediately, then roll back with an error message if the write fails. The hash router supports browser history and deep links on static hosts. Settings, document details and archive processing load on demand. The production dependency graph contains no editor engine.

## File workflow

Choose a local DOCX or drop files into the library. Source bytes are copied into the workspace. A rename changes only the display name. **Download original** uses the saved source filename and byte-for-byte contents. The editor route displays metadata and explains why document content is unavailable. The library uses generic DOCX icons. Page geometry, text, thumbnails and document language are never inferred from filenames.

The portable file boundary uses standard file inputs, drag and drop, `File.arrayBuffer()` and Blob downloads. It leaves local files untouched. A future macOS bridge can replace the picker and download implementations when native work is authorized.

## Offline delivery

Build locally or deploy the static `dist/` directory on HTTPS. Loopback preview also supports Service Workers. The build hashes its worker and output files, then writes a worker with the full asset list. The activated version serves its own HTML, modules, fonts and other static assets. Same-origin assets are matched by exact URL so varying request headers do not prevent an offline cache hit. The app stores documents separately in IndexedDB.

A complete update waits until pages controlled by the previous worker close. A failed asset fetch leaves the old worker active and removes the failed install's cache. The app displays offline status and shows installation status in Settings. Dev mode serves uncached assets. Deployment should allow `sw.js` to revalidate and retain versioned assets during rollouts.

## Localization and accessibility

English and Persian labels share the same controls. The app sets its root language and direction independently of stored document defaults. File titles use bidirectional isolation and are kept in their original script. Layout uses logical CSS properties. Dialog and menu behavior comes from the approved shared Radix components. Keyboard access covers navigation, commands, import and inspector resizing.

## Licensing

ZeroWord code is MIT. Build-time and development tools are separate from shipped application code. The notice generator reads the exact installed versions from the dependency lock, verifies allowed runtime license identifiers and assembles license texts from the installed packages with the shared upstream notices for omitted files. Vazirmatn, DM Sans and Newsreader use the SIL Open Font License. Playwright and TypeScript are Apache-2.0 and axe-core is MPL-2.0. [Shipped notices](../../public/notices.txt) · [Notice generator](../../scripts/notices.mjs).

## Run locally

```sh
npm ci
npm run dev
npm run build
npm run preview
```

Open [the production preview](http://127.0.0.1:4173/) to test offline startup. Use the dev URL printed by Vite for development.
