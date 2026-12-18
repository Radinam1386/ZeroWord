# ZeroWord Phase 5C review

Phase 5C extends the Developer Alpha with direct table editing, a contextual table inspector, picture management, captions, symbols and bookmarks. The editor remains EigenPal 2.43.0 at commit `a3be68083166340ee50fbfe9718b838835cc013a`. Six local patches now build from that pinned source. The two new patches activate validated table operations and expose the model anchor of the selected picture. ZeroWord remains MIT, the engine and React adapter remain Apache-2.0, and no new dependency, server, or external image conversion service is required. Original uploads and edited Alpha revisions use the existing independent local storage paths. [Engine setup](../../scripts/setup-alpha.mjs) · [Phase 5B review](phase-5b-review.md) · [Compatibility boundary](../research/docx-compatibility.md)

## Table capability matrix

| Operation | Status | Scope and evidence |
| --- | --- | --- |
| Insert table | Implemented and verified | Numeric rows and columns plus a visual 6 × 8 grid. The suite inserts a 4 × 3 receiving record and inspects `w:tbl`, `w:tr`, `w:tc` and `w:tblGrid`. |
| Add/delete rows and columns, delete table | Implemented and verified | Both row and column insertion directions are available. Delete table requires confirmation and is reversible. Export and reload checks use the actual table topology. |
| Cell, rectangular range, full row, full column, full table selection | Implemented and verified | The inspector and native drag selection use the engine's canonical cell selection. Axis selection expands through merged cells using the engine topology. Tab and Shift+Tab traverse cells. |
| Merge and split cells | Implemented and verified | The test merges two neighboring horizontal cells, checks `w:gridSpan`, splits them and confirms the restored row. Complex vertical merges and intersections with page breaks require broader qualification. |
| Column width and row height | Implemented and verified | Native divider dragging changes the serialized grid widths and `w:trHeight`. The inspector provides keyboard-accessible table selection and preferred table width. Exact keyboard entry for an individual divider has yet to be qualified. |
| Preferred width and alignment | Implemented and verified | Automatic, percent and point widths and left/center/right alignment. Width commands write `w:tblW`, and table alignment uses `w:jc`. Word's table layout can constrain the actual width. RTL alignment accounts for the direction of the grid. |
| Horizontal and vertical cell alignment | Implemented | Standard paragraph alignment applies to text within a cell. Direct cell vertical alignment writes `w:vAlign`; middle vertical alignment is checked by the new suite. |
| Cell fill and borders | Implemented and verified in the tested subset | Selection-scoped background and border operations write direct cell properties. Solid, dashed, dotted and double border choices, edge scopes, color, thickness and removal use the engine. Tests check direct fill and clear, dashed 1.5 pt edges, neighboring cell isolation, removal, history, and a 2 pt border on an imported RTL cell. Each combination of edge and style still needs extended matrix coverage. |
| First repeating header | Implemented and verified | An explicit `w:tblHeader` flag can be toggled on the first row. The UI refuses changes to imported multi-row header declarations. The six-sheet register repeats the heading on its continuation pages. |
| Imported styles and alternating fills | Preserved in the verified corpus | Direct edits retain the register's existing table style identifier, visible alternating fills, unaffected cells, and content. Reusable style creation, style previews and automatic banding authoring are unavailable. |
| Imported RTL table | Verified within the fixture | The 46-row Persian/English register preserves `w:bidiVisual`, mixed text and digit order. New-table direction authoring, extensive RTL keyboard movement and interaction with arbitrary combinations of merges are unqualified. |
| Distribution, cell padding, complex fragmentation | Unsupported for authoring | No equal-distribution, exact individual keyboard dimensions, padding, or row splitting-policy controls are exposed. Imported row behavior remains subject to the existing compatibility checks. Very tall cells, vertical merges crossing pages and other complex layout cases require qualification. |

## Picture capability matrix

| Operation | Status | Scope and evidence |
| --- | --- | --- |
| Image insertion and local validation | Implemented and verified | PNG, JPEG and GIF are decoded on-device, with signature and size checks for the file chooser and replacement. The 10 MB limit applies to those app-managed inputs. The suite rejects malformed input and checks byte-exact JPEG and GIF exports after reopening. Existing engine paste and drop paths use their own image handling. |
| File drop and clipboard image paste | Verified with synthetic file transfers | The normal browser event handlers receive file data and insert actual image parts. Firefox's synthetic ClipboardEvent constructor discards a supplied file list in the test environment; the harness supplies the same DataTransfer on the event. Native OS clipboard and drag sessions require manual verification. |
| Selection and resize | Implemented and verified | The contextual inspector reads the engine's selected picture, model size and capabilities. Native drag handles and exact point controls change drawing dimensions. The size dialog links dimensions by default and allows the proportions to be unlocked. Its bounds use the current available paper or cell width when painted. |
| Replace, delete, reset dimensions | Implemented and verified | Replacement requires the same selection and package revision after decoding and keeps the original display dimensions. Deletion is undoable. Reset uses the image's natural size when the resulting dimensions fit the page. PNG replacement and original bytes are independently compared. |
| Crop and rotation | Implemented and verified | Four crop percentages write `a:srcRect`; quarter-turn rotation writes DrawingML transform units. The test checks a 5% crop, 90° rotation, and original image bytes. Controls reject impossible crops and restrict rotations to the available extent. |
| Alternative text | Implemented and verified | Persian and Latin alt text round-trips through `wp:docPr/@descr`. |
| Caption | Implemented and verified in a bounded context | An isolated inline picture in the main document body with an available Caption paragraph style can receive a new styled paragraph immediately after it. The model anchor avoids deriving position from DOM text selection. The Persian caption is a real paragraph and the whole insertion is one undoable history group. Automatic numbering and captions of floating or in-cell objects remain unqualified. |
| Inline, square, top-and-bottom | Implemented and partially verified | The engine stores `wp:inline`, `wp:anchor`, `wp:wrapSquare` and `wp:wrapTopAndBottom`. The feature is limited to supported selected pictures outside tables. The square picture's extent, media reference and both stored anchor positions survive the landscape and margin changes and reopening before conversion back to inline. Complex interactions with surrounding text, cross-renderer placement and anchored multi-page flows require additional visual qualification. |
| Alignment and free positioning | Partial | Inline pictures can participate in ordinary paragraph alignment. No arbitrary absolute or page-relative coordinate authoring is exposed. Tight, through, behind-text and in-front-of-text authoring are unavailable, as is a guaranteed duplicate-image command. Imported drawing variants remain subject to preflight. |

## Other elements and object interactions

- External hyperlinks retain the existing safe URL insertion workflow. A selected link exposes its target and a contextual removal action. In all three browsers the suite inserts a bilingual labeled link, checks its relationship, removes the link while retaining its visible text, and restores it with Undo before reopening.
- The Insert menu includes actual Unicode characters, notably U+00A0 non-breaking space, U+200C Persian half-space, en/em dashes, degree and section signs, and guillemets. These are stored in the document text. Non-breaking space is checked in the new OOXML test.
- Named body bookmarks can be inserted, navigated to, removed and restored through Undo. Names accept an ASCII letter followed by letters, digits or underscores, with a 40-character limit. The export test independently checks bookmark start and end markers. Hidden bookmarks and foreign stories are excluded from this authoring UI.
- The table inspector opens before the typography and paragraph controls. It exposes the actual current cell or selection size, operations allowed by the engine, and an expandable layout/style group. The picture inspector follows the selected object, and the engine owns the selection while toolbar controls and dialogs are open. Native table handles use localized labels. The existing engine context menu is available where its selection rules permit it.
- Structural horizontal separators, arbitrary text boxes, basic shape authoring, charts, SmartArt and advanced embedded objects remain unavailable in the present authoring surface. Unsupported input continues through the safe original-download workflow.

## Bugs fixed during this phase

- Public table commands for preferred width, justification, repeated first-row header and row/column selection were previously defined but refused by the pinned engine. The local patch connects them to its validated table topology and store transactions. It rejects unsupported shapes of selection or header configuration.
- A selected drawing lacked a text-selection range, so placing a caption by reading the text caret could target the wrong place. The selected drawing now carries its actual model paragraph and offset. Caption insertion uses grouped paragraph split, named style and text replacement, with rollback if the group fails.
- The renderer's image selection overlay could intercept pointer events in an application dialog. The editor is now an isolated stacking context.
- Print copies explicitly remove caret, table-selection rectangles, table resize previews and picture selection overlays alongside existing interaction furniture.

## Document integrity, RTL and pagination

The new [Phase 5C browser suite](../../tests/alpha-phase5c.mjs) downloads the edited DOCX and parses its ZIP, story XML, DrawingML and relationships outside the engine. It checks row/column topology, `w:tblW`, `w:jc`, `w:tblHeader`, cell shading, border size, vertical alignment, merge spans, image extents, crop, rotation, alternative text and media byte identity. Each drawing relationship must resolve to real embedded bytes. Table deletion/restore, image deletion/restore, caption history and bookmark removal/restore exercise Undo and Redo where applicable. Saved revisions are reloaded before comparison, and the original download is checked byte for byte.

The realistic corpus is the Persian/English equipment register with 46 rows, a repeated header, an embedded PNG, a Persian caption, header/footer and numbered records. All three browsers imported it as six A4 sheets. With the browser offline, a targeted cell background and border changed and a diagram was added to that cell. The changes survived offline reload. The exported table retained its original style and direction metadata. Logical body text and the original diagram bytes were unchanged. After switching to landscape, half-inch margins and 75% zoom, the last sheet remained accessible with both panels collapsed at 1,280 × 760. The Persian UI was also inspected in the dark theme. The historic browser-vs-LibreOffice register discrepancy of six versus five sheets remains open.

The lab independently passed all twelve exported documents (four documents × three browsers) against its original corpus verifier, with zero external requests. The unsupported tracked-revision/field fixture retained a byte-exact original and refused edited export. The lab separately rechecked mixed and Persian caret movement, deletion, undo/redo and ZWNJ clipboard text. [Lab verifier](../../prototypes/docx-lab/verify_qualification.py) · [RTL research](../research/rtl-validation.md)

## Browser and regression results

| Suite | Chrome 159.0.8154.59 | Playwright Firefox 159.0 | Playwright WebKit 27.2 |
| --- | --- | --- | --- |
| Phase 5C tables | Pass | Pass | Pass |
| Phase 5C pictures, captions, symbols, bookmarks, synthetic transfers | Pass | Pass | Pass |
| Phase 5C JPEG/GIF, invalid file, hyperlink undo | Pass | Pass | Pass |
| Phase 5C realistic RTL corpus, offline persistence and layout | Pass | Pass | Pass |
| Phase 5A typography, formatting, styles, lists and search | Pass | Pass | Pass |
| Alpha stabilization, including highlighting and A4 full scrolling | Pass | Pass | Pass |
| Phase 5B layout, headers, footers, numbering, breaks and print preview | Pass | Pass | Pass |
| Alpha lifecycle, immutable originals, revision conflict, quota rollback, recovery, offline and backup/restore | Pass | Pass | Pass |
| Independent engine lab corpus | 4/4 | 4/4 | 4/4 |

The production foundation also passed in installed Chrome, including browser restart, IndexedDB rollback, and service-worker update isolation. Both production and Alpha builds, TypeScript checks, and third-party notices verification passed. All six patches also apply in order to clean pinned source. The previous A4 scrolling and highlighting regressions were specifically rechecked at Fit Width, 60%, 100%, and 160%. The complete Phase 5C suite passed a headed Chrome run on macOS, with real pointer actions, editor dialogs, sidebar/zoom interactions, and online/offline transitions. The Phase 5C format test initially attempted to insert a second file on a selected drawing; the final test places the caret in distinct labeled paragraphs and verifies both real image formats. The native OS clipboard and accessibility gates remain separate from these automated browser sessions.

## Experimental PDF

Chrome produced six tagged A4 pages from the edited register. The independent [PDF verifier](../../tests/verify-alpha-phase5c-pdf.py) checks pypdf and Poppler text probes on every page, paper dimensions, running headers and footers, first/last record IDs, and real embedded diagrams on sheets 1 and 6. A rasterized direct green cell fill passes an exact color pixel probe. The six rendered sheets were inspected for repeated headers, cell borders, banding, visible Persian glyphs, captions, and the two diagrams. Print DOM checks exclude editor selection UI. Native Firefox/Safari PDF and physical printing remain unqualified.

Persian logical text extraction, search, punctuation and assistive reading remain public release blockers. The six Phase 5B Chrome PDF fixtures were regenerated and independently rechecked with the Phase 5C build. They retained their expected page counts and sizes, and the same two extractors reproduced different Persian text order, including pypdf's failed exact Persian title search and Poppler's changed mixed-direction parentheses. The Phase 5C PDF test checks bounded structural and visual probes. [Phase 5B PDF findings](phase-5b-review.md#pdf-qualification) · [Independent PDF investigation](../research/pdf-validation.md)

## Performance observations

Elapsed browser workflow timings on the reference arm64 macOS machine. These include browser automation and UI work, and are indicative observations from individual runs. The in-cell image uses a real diagram from the bilingual handover fixture. The heap figure is Chrome CDP JavaScript heap used after the edited register reopens; it excludes renderer/native allocations and system memory.

| Register workflow | Chrome | Firefox | WebKit |
| --- | ---: | ---: | ---: |
| Open to locally saved state | 827 ms | 833 ms | 892 ms |
| Open and apply cell background | 129 ms | 161 ms | 183 ms |
| Insert picture into cell to painted image | 92 ms | 113 ms | 103 ms |
| Autosave settle after last image | 781 ms | 788 ms | 781 ms |
| Edited DOCX download and independent parse | 80 ms | 75 ms | 57 ms |
| JavaScript heap used | 60 MiB | — | — |

Repeated runs varied, including a 1.65-second Firefox register open and Chrome JavaScript heap observations of approximately 50–68 MiB. Native table divider tests completed a six-step pointer drag in roughly 38–131 ms end-to-end across the three engines. In the separate image scenario, file insertion to the painted diagram took 82/85/86 ms in Chrome/Firefox/WebKit. The six-step corner resize took 119/68/26 ms respectively, with an independent check of the resulting drawing extent. These interaction measurements include synthetic pointer step scheduling. Sustained memory growth and very large images require separate stress tests.

The established 10/50/100-page mixed record benchmark ran three times per size in installed Chrome at 75% zoom with thumbnails open. The values for reflow are medians, and the final column is the slowest observed two-frame scroll step. The fixture evaluates general layout and scrolling with explicit record page starts. All nine runs could reach the lower edge of the final landscape sheet. [Benchmark harness](../../tests/alpha-performance.mjs)

| Pages | Initial page count | Landscape reflow | Slowest two-frame scroll step |
| ---: | ---: | ---: | ---: |
| 10 | 803 ms | 54 ms | 51 ms |
| 50 | 852 ms | 114 ms | 59 ms |
| 100 | 1,010 ms | 179 ms | 61 ms |

Large, continuously flowing documents containing hundreds of tables or images, native memory consumption and sustained object resizing are separate qualification work.

## Representative screenshots

- [Cell rectangle selection and contextual table controls](screenshots/phase-5c/table-selection.png)
- [Selected picture and Persian Caption paragraph](screenshots/phase-5c/picture-inspector.png)
- [Edited RTL register with a real in-cell diagram](screenshots/phase-5c/register-edit.png)
- [Compact Persian Obsidian UI and the last landscape sheet at 75%](screenshots/phase-5c/rtl-register-landscape.png)
- [Actual PDF first sheet, with the edited cell](screenshots/phase-5c/register-pdf-first-sheet.png)
- [Actual PDF final sheet with original diagram and caption](screenshots/phase-5c/register-pdf-final-sheet.png)

## Reproduce

Run in the existing repository. The Python corpus generator uses python-docx and Pillow; the PDF verifier requires pypdf, Pillow and Poppler on PATH. The browser suite uses the installed Chrome and matching Playwright Firefox and WebKit builds.

```sh
npm run setup:alpha
npm run build:alpha
python3 prototypes/docx-lab/make_qualification_corpus.py
npm run test:alpha:phase5c -- chrome firefox webkit
ZEROWORD_ALPHA_PDF_DIR=/tmp/zeroword-5c-pdf npm run test:alpha:phase5c -- chrome
python3 tests/verify-alpha-phase5c-pdf.py /tmp/zeroword-5c-pdf/phase-5c-register.pdf
ZEROWORD_ALPHA_LAYOUT_PERF=1 node tests/alpha-performance.mjs
npm run preview:alpha
```

## Release gates and readiness

Phase 5C's supported subset is a candidate for Developer Alpha review and Phase 5.1 stabilization. The native installed Safari WebDriver returned HTTP 500 because Allow Remote Automation is disabled. Playwright WebKit is a separately qualified browser. Native Safari VoiceOver selection, native Firefox Persian input/IME, native clipboard/file dragging, independent Word layout fidelity and Persian PDF logical extraction remain open. Broader table fragmentation, advanced drawing positions and exhaustive DOCX fidelity require qualification before increasing the editable boundary. Browser PDF remains experimental.

The recommended next phase is the user-approved Phase 5.1 reliability and quality review, including the outstanding native macOS checks and the documented unsupported object layouts. Public release and desktop packaging require their own approval and qualification. [Manual Alpha checklist](manual-alpha-testing.md)
