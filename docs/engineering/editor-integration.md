# Editor integration

Phase 3 delivers a copy-only internal preview inside `prototypes/docx-lab`. The root application's Phase 2 workspace and read-only editor route load no EigenPal code. The lab uses a separate localhost origin and cache. It has no writable source-file handle and no connection to the workspace revision database.

## Working preview

Open `/preview.html` on the **lab** server from the [reproduction instructions](../../prototypes/docx-lab/README.md#phase-3-candidate-and-print-regression). Use **Open sample** for the three-page bilingual operations handover or select a disposable DOCX. The preview reuses Obsidian color and interaction tokens. Document colors and fonts remain the engine's own layout output. [Preview screenshot](screenshots/phase-3/editor-preview.png).

| State | Capability |
| --- | --- |
| Functional in the lab | Local file and sample import, real text editing and rendered pages, Bold, Italic, Underline, Undo and Redo, live pressed and availability states, page count, original download, copy download and reopen. |
| Experimental | Persian keyboard and clipboard behavior outside the validated matrix, browser print on the lab's research page, and standalone storage experiments. |
| Unsupported in the preview | Tracked changes, macros, unsupported fields and section features according to preflight policy. Editable copies are disabled for the known incompatible specimens. |
| Unverified for production | Full toolbar/inspector, valid blank creation, workspace editing and revision recovery, typing and selection beyond the measured range, font and paragraph controls, lists and links, find/replace UI, page setup controls, table/image authoring, and focus mode and command palette integration. |

`main.jsx` owns local byte loading, preflight, the engine lifecycle, and copy downloads. `preview-controls.mjs` uses the engine's `can`, `exec`, `isActive` and selection/change subscriptions. Supported export passes preflight again before a download is offered. Original download uses the input bytes. Opening a different document or closing the tab discards in-memory edits. The preview shows the copy-download instruction before editing.

## Storage boundary

The existing root storage flow already enforces atomic revision writes, optimistic conflict detection, and original preservation. The lab verified offline edit/copy, failed and quota-limited transaction rollback, the absence of orphan revisions, competing expected heads, and backup recovery. These tests use the lab's own database and do not establish a production autosave implementation. [Production storage model](storage-model.md), [lab storage harness](../../prototypes/docx-lab/storage-lab.mjs).

After the editing gate clears, use the existing persistence interface. Save from an observed engine generation, validate the returned DOCX before committing against the expected head, and keep newer in-memory changes dirty if a save finishes late. Exercise quota failure, backup/import, manual Save and Save Copy, and closing or switching documents against the actual editor before enabling workspace edits.
