# ZeroWord Phase 5B review

Phase 5B adds document-level page setup, rulers, genuine running headers and footers, manual break management, and experimental browser print to the Developer Alpha. The editing path still uses EigenPal 2.43.0 at commit `a3be68083166340ee50fbfe9718b838835cc013a` with the established four patches. The core and React adapter remain Apache-2.0. ZeroWord remains MIT and Phase 5B adds no runtime dependencies. The Alpha still stores DOCX revisions on-device and retains the original upload byte for byte. [Phase 5A baseline](phase-5a-review.md) · [Pinned engine setup](../../scripts/setup-alpha.mjs)

## Capability matrix

| Area | State | Scope |
| --- | --- | --- |
| Paper and orientation | Implemented and verified | A3, A4, A5, Letter, Legal and custom width and height in a single document section. Orientation changes swap physical dimensions. The editor reflows and saves `w:pgSz`. |
| Margins | Implemented and verified | Four independent margins, presets of 0.5, 1 and 1.5 inches, mm/cm/in input, validation for usable width and height, and a single undo step for custom setup. The DOCX stores integer twips. |
| Rulers | Implemented | Opt-in horizontal and vertical scales follow the actual rendered sheet, zoom, margins, indentation and supported tab stops reported by the engine. Rulers are read-only. Edit page margins in Page layout and indentation in Paragraph. Dragging, tab-stop editing and the full imported tab-stop range remain unqualified. |
| Manual page breaks | Implemented and verified | **Insert → Page break** writes `w:br w:type="page"`. **Remove a page break…** lists the authored breaks in document order with nearby text. It removes the selected break while preserving the paragraphs on either side. Undo and redo retain the break's original model position. |
| Headers and footers | Implemented and verified | Edit the default region from the inspector, format it with standard controls and click **Done editing**. Spacing is measured from the paper edge and edited while a region is open. Removal is explicit and undoable. Native double-click is available on simple regions. First-page and odd/even region authoring are outside the qualified subset and hidden for imports using them. |
| Page numbering | Implemented and verified | `PAGE`, `NUMPAGES` and the combined **Page X of Y** insert genuine DOCX fields into an open header or footer. Use the existing physical alignment controls. The verified combined format uses decimal digits and the English separator ` of `. Backspace at the end of the field removes that field, and removal can be undone. Custom starts, Roman numerals and Persian digit formatting remain unqualified. |
| Paragraph pagination | Implemented and partially verified | Keep with next, keep lines together and widow/orphan control reflect the current selection. The engine writes the corresponding paragraph flags. Keep-with-next and keep-lines writes were verified, including history for keep-lines. Widow/orphan layout and interactions with long paragraphs and tables need broader coverage. |
| Navigation and zoom | Implemented and verified | Page picker, viewport-based page indication, optional thumbnails from actual page paint near the viewport, Fit Width, Fit Page, fixed zoom and Actual Size. Zoom remains a viewing operation. Focus Mode stays available. |
| Print | Experimental | A local preview and browser Print dialog use the engine's laid-out pages. The Alpha prepares every page, including those outside the editing viewport. Chrome PDF verification covers dimensions, page count, real text, fields, a table and an image. Native Firefox and Safari PDF output remain unqualified. |
| Sections and secondary layout | Unsupported for authoring | Multi-section input stays outside the editable subset and the original remains downloadable. No section-break, independent numbering, multi-column, page-border, background or watermark controls are exposed. Imported features continue through the existing compatibility checks. |

## Fixed during implementation

- Fit Page now accounts for the paper's actual top inset and the usable viewport. The checks include ruler origin and vertical margin bands as well as the full paper extent.
- Offscreen sheet boxes could pass a page-count check while their content was still virtualized. Print now materializes every sheet before copying it and restores the editing viewport. It retains local image bytes for the lifetime of the print preview because the engine can release a page's image URLs when the sheet leaves the viewport. The PDF verifier requires body text on every fixture page in both extractors and checks the dimensions of embedded images.
- Keyboard deletion at a hard page break was sensitive to the neighboring paragraph boundary. The break manager uses the engine's model offsets and checks that the target still contains a page-break character before writing.
- The furniture spacing command needs the section index when writing outside the engine's built-in chrome. ZeroWord supplies the single supported section explicitly and reads the current offsets from the active region.

## DOCX and browser checks

The [Phase 5B suite](../../tests/alpha-phase5b.mjs) exercises custom setup and reflow, ruler geometry, page breaks, mixed text, running fields, removal, undo/redo, and export/reopen. The custom portrait fixture round-trips at 11,906 × 14,173 twips with explicit top/right/bottom/left margins of 1,134/1,020/1,531/1,701 twips. Header and footer distances serialize as 454 and 624 twips. The test parses OOXML namespaces and follows the document relationships to find the running stories and field instructions. It also checks that the immutable original is byte-exact.

For the Persian–English handover report, the test changes paper orientation and margins and compares the body text, running stories, image bytes, and styles against the initial export. Original bytes are compared independently. The 3-page portrait and 4-page landscape outputs reflect the engine's actual pagination. English and mixed fixtures include hyperlinks, tables, graphics, and page fields. The app's interface direction remains independent of the document's paragraph direction.

| Suite | Result |
| --- | --- |
| Phase 5A and Alpha stabilization | Chrome 159.0.8154.59, Playwright Firefox 159.0 and Playwright WebKit 27.2 passed. These checks cover the prior highlighting and full A4 scroller at Fit Width, 60%, 100%, and 160%. |
| Alpha lifecycle | All three browsers passed immutable originals, revision conflicts, quota rollback, offline reopen, crash recovery checkpoint and backup/restore. Chrome also passed browser restart. |
| Phase 5B browser workflows | Passed in Chrome, Firefox and WebKit. Chrome also passed the headed run. The checks include physical RTL header alignment, RTL hanging indents, real thumbnails, field removal, field updates when a page is removed and restored, and byte-exact download of a multi-section fixture excluded from editing. |
| Independent editor lab | All 12 DOCX round trips across the patched engine and the four corpus documents passed the independent OOXML verifier. The stock engine still reproduced the previously recorded explicit Persian run-formatting defect. |
| Production foundation | Passed in installed Chrome, including storage rollback, immutable originals, service-worker update isolation and browser restart. |
| Installed Safari 18.5 | Native WebDriver refused session creation because **Allow remote automation** is disabled, and the native UI connection could not attach to a Safari window. Playwright WebKit ran separately. VoiceOver selection and native macOS input still require their own qualification. |

## PDF qualification

Five realistic fixture/layout combinations and one authored controls fixture printed to tagged Chrome PDFs. The suite uses **pypdf 6.21.4** and **Poppler pdftotext** independently. It checks complete page counts, dimensions, text on every page, text bounds, furniture, English body probes and isolation from the application UI. Existing fixture images remained in the matching output sheets. Poppler rendered the sample image, RTL table, Persian glyphs and footer on A4. Its font inspection reports embedded subsets of Vazirmatn and the used Latin faces. [Independent verifier](../../tests/verify-alpha-phase5b-pdf.py) · [PDF investigation](../research/pdf-validation.md)

| Chrome output | Pages | Size in points |
| --- | ---: | --- |
| Custom portrait with newly authored `PAGE` and `NUMPAGES` | 2 | 594.96 × 708.96 |
| Persian–English handover | 3 | 594.96 × 841.92 |
| Same handover after landscape and margin changes | 4 | 841.92 × 594.96 |
| English landscape Letter memorandum | 2 | 792 × 612 |
| Persian academic report | 1 | 594.96 × 841.92 |
| Persian–English equipment register | 6 | 594.96 × 841.92 |

The portrait handover body began at approximately 59.4 pt from the left edge, consistent with the document margin. The landscape 0.5-inch preset moved the body edge to approximately 36 pt. The two extractors found `1 of 2` and `2 of 2` in the authored footer. Both found searchable text and produced different Persian reading orders. pypdf failed the exact handover title search. Poppler recovered the title but emitted the parentheses around `GW-42 (West Wing)` in a different order. The results leave Persian copy/paste, search and assistive reading unqualified. Reader UI copy and paste and physical printer behavior require separate testing.

## Large-document performance

Installed Chrome on arm64 macOS 15.5, 1,440 × 1,000 viewport, 75% zoom. Three runs per fixture. Reflow starts at the orientation control event and stops when the first and last sheet layout boxes show landscape. The scroll trial performs 18 actual viewport updates across all pages with thumbnails open, waiting for two animation frames per step. These are elapsed browser timings for this machine and do not measure trackpad latency. [Performance harness](../../tests/alpha-performance.mjs)

| Pages | Initial page count, median | Landscape reflow, median | Jump last to first, median | Two-frame scroll step, median of trial means | Slowest two-frame step |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 799 ms | 48 ms | 37 ms | 32.5 ms | 48.3 ms |
| 50 | 861 ms | 121 ms | 32 ms | 34.1 ms | 53.9 ms |
| 100 | 1,038 ms | 186 ms | 40 ms | 38.2 ms | 67.5 ms |

All nine runs reached the lower edge of the last reflowed sheet. The 100-page edit, print preparation, and very large or complex documents have separate performance profiles.

## Screenshots

- [Persian Obsidian UI with RTL indent markers and page thumbnails](screenshots/phase-5b/rtl-rulers.png)
- [Fit Page and calibrated rulers](screenshots/phase-5b/rulers-fit-page.png)
- [Experimental print preview of the bilingual handover](screenshots/phase-5b/handover-print-preview.png)
- [First page rendered from the actual Chrome PDF](screenshots/phase-5b/handover-print-result.png)
- [Register page 6 in the actual PDF, including the offscreen diagram](screenshots/phase-5b/register-last-print-sheet.png)

## Reproduce

Run from the existing repository. The Python corpus generator needs `python-docx` and Pillow. Use an installed Chrome and the matching Playwright Firefox and WebKit builds. The PDF script additionally requires `pypdf` and Poppler's `pdftotext` on PATH.

```sh
npm run setup:alpha
npm run build:alpha
npm run preview:alpha
python3 prototypes/docx-lab/make_qualification_corpus.py
npm run test:alpha:phase5b -- chrome firefox webkit
ZEROWORD_ALPHA_PDF_DIR=/tmp/zeroword-5b-pdf npm run test:alpha:phase5b -- chrome
python3 tests/verify-alpha-phase5b-pdf.py /tmp/zeroword-5b-pdf
ZEROWORD_ALPHA_LAYOUT_PERF=1 node tests/alpha-performance.mjs
```

## Manual macOS checklist

1. Open the Alpha at [127.0.0.1:4188](http://127.0.0.1:4188/), create a document and import the bilingual handover. Switch paper and orientation, use asymmetric margins, undo and redo. Compare the edited DOCX in a separate reader and confirm the original download.
2. With the document at Actual Size, reach the bottom of the last A4 page with a trackpad. Try Fit Width and Fit Page, resize both panels, toggle the rulers, and use the thumbnails. Change the UI to Persian and repeat with an RTL body paragraph.
3. Insert a page break, remove it in Page layout and undo. Add a Persian header and a centered footer using **Page X of Y**. Change the region spacing, add or remove a page and confirm the fields update after saving.
4. Save, reload offline and check the edited copy and original. Open the experimental print preview, inspect the first and last sheets and use Actual Size in the system print dialog. Compare Persian selection and copy/paste in two PDF readers.
5. In installed Safari, try selecting Persian text with VoiceOver and replacing it without moving into the neighboring paragraph. In installed Firefox, enter Persian with the macOS input source across a page boundary. Track both separately from Playwright results. [Existing native checks](manual-alpha-testing.md)

## Readiness

Phase 5B is suitable for Developer Alpha review. Phase 5C should begin after that review. Production editing and public release remain gated on native Safari accessibility selection, native Firefox Persian input, broader DOCX fidelity, and Persian logical text extraction from PDF. Browser print stays experimental. An open-source local converter or a glyph-aware PDF pipeline are still research options and require a separate architecture decision. [Release gates](phase-4-review.md) · [PDF alternatives](../research/pdf-validation.md)
