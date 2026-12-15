# PDF and printing qualification

## Phase 5B browser print in the Developer Alpha

ZeroWord now exposes fixed-sheet print through an **Experimental print preview**. A page may exist as a layout box before the engine builds its paint. Preparation reveals each missing page, freezes its actual content, retains local image bytes across viewport changes, preserves the DOCX paper size independently of editor zoom, and restores the on-screen viewport. A failed image decode or missing page stops preparation before printing. [Alpha print surface](../../src/editor/AlphaPrint.tsx) · [Shared fixed-sheet helper](../../src/editor/print-sheets.ts)

Chrome 159 produced all 18 expected sheets across six outputs, including custom portrait with author-created PAGE/NUMPAGES, a 3-sheet A4 handover, its 4-sheet landscape revision, a 2-sheet landscape Letter memorandum, a one-sheet academic report and a six-sheet equipment register. Geometry remained within 1 pt of the requested sizes. The two extractors found body text, the running furniture and English probes. Poppler's raster of the handover showed the RTL table, PNG diagram, visible Vazirmatn shaping and both running regions. Poppler reports the used Vazirmatn and Latin faces as embedded subsets. [Phase 5B results and reproduction](../engineering/phase-5b-review.md) · [Two-extractor verifier](../../tests/verify-alpha-phase5b-pdf.py)

The extractors still disagree. pypdf failed the exact Persian handover title search and returned the English parenthetical phrase. Poppler recovered the title and displaced a parenthesis around `GW-42 (West Wing)`. Visual shaping and selectable text therefore establish only a subset of the release requirements. Search, copy/paste and reading order for Persian remain a **public PDF release blocker**. Native Safari and Firefox PDF output still need separate verification.

Keep the browser path experimental. The least invasive follow-up is to compare emitted Unicode spans and structure order using the same fixtures, including across page boundaries. A local LibreOffice comparator can test whether semantic extraction improves with matched fonts, with the existing risk of different pagination. A browser-local glyph-aware exporter would require verified access to shaped clusters and logical order before a tool or dependency is selected. The alternatives below remain open. No external conversion service is needed for Phase 5B.

## Phase 4 text layer experiment

We produced 12 actual Chrome PDFs covering the one-page Persian academic report, three-page bilingual handover, six-page Persian register, and two-page landscape Letter memo. For each fixture the control used the Phase 3 fixed sheets, one variant moved the visual footer later in the clone's DOM, and one additionally supplied logical paragraph text as accessible labels. We compared page geometry, Poppler 60 dpi rasters, the tagged structure, and text from pypdf and Poppler. [Reproduction script](../../prototypes/docx-lab/phase4-pdf.mjs).

All three variants kept the 1/3/6/2 counts. A4 was 594.96 × 841.92 pt and landscape Letter was 792 × 612 pt. The tested variants rendered pixel-identically across all 12 corresponding pages. The control serializes the footer before the body because the engine paints header/footer furniture before its body layer. Moving just the print clone's footer improved the order in pypdf while preserving these fixtures' pixels. Overlapping footer artwork was outside this experiment.

Persian logical order stayed defective. The handover title was assembled with its first words reordered by pypdf, early academic text broke word order, and Poppler did not return the exact `GW-42 (West Wing)` phrase with intact punctuation. Chromium created paragraph structure entries from the labeled DOM but did not expose a corrected logical extraction layer from those labels. PDF remains a separate release blocker.

| Approach | Feasibility | Fidelity, cost, and deployment |
| --- | --- | --- |
| Improve browser print | Low effort for sheet geometry or semantic furniture order. High uncertainty for glyph mapping | Preserves current page geometry and local privacy. Browser controls text encoding and accessibility tags. Safari and Chrome need separate qualification |
| Open-source PDFKit-based renderer | Medium to high effort if measured engine pages and glyph clusters can be consumed without relayout | Permissive tooling and browser support. Requires font subsetting, logical run mapping, PDF structure and repeating-table semantics. Rendering latency and Mac compatibility unmeasured. [PDFKit documentation](https://pdfkit.org/docs/guide.pdf) |
| Client-side WASM shaping and emission | High effort | HarfBuzz can shape glyphs and clusters, but the client must supply bidi order, Unicode mapping, tagged structure and PDF serialization. Extra payload and CPU on Safari need measurement. Existing OpenDoc WASM output failed the Persian fixture. [HarfBuzzJS](https://github.com/harfbuzz/harfbuzzjs) |
| Optional local LibreOffice Writer companion | Medium packaging and integration effort | Local handling and tagged/PDF/UA options are available. Archived geometry differs on the register. Requires a separate desktop component, font inventory, and actual Mac fidelity/latency tests. [LibreOffice PDF CLI](https://help.libreoffice.org/latest/en-US/text/shared/guide/pdf_params.html?DbPAR=SHARED), [tagging](https://help.libreoffice.org/latest/en-US/text/shared/01/ref_pdf_export_general.html) |

At Phase 4, fixed-sheet browser print stayed in the lab. Adopting either a new PDF renderer or the local conversion companion would require a product decision. The separate EigenPal PDF exporter uses its Pro Evaluation license and stays outside the eligible choices.

## Phase 3 browser print

The baseline printed a full-size DOM page inside a zero-margin CSS page of the same nominal dimensions. A detached footer or blank spill sheet appeared after the last intended sheet. Within the same current Chrome build the baseline and fixed-sheet modes produced the following actual PDF files. The experiment isolates each already laid-out sheet with size/layout containment and explicit page breaks. It scales the cloned sheet uniformly into a box with a 1–2 CSS px rounding allowance on the inline and block edges without changing the declared paper size. The helper rejects a required scale below 99%. This tests a packaging fix for browser fragmentation. It does not change EigenPal's pagination model. [Print implementation](../../prototypes/docx-lab/print-sheets.mjs), [CSS Fragmentation](https://www.w3.org/TR/css-break/).

| Output | Baseline pages | Candidate pages | Candidate page dimensions |
| --- | --- | --- | --- |
| Chrome, A4 bilingual handover | 4 | 3 | 594.96 × 841.92 pt |
| Chrome, A4 Persian register | 7 | 6 | 594.96 × 841.92 pt |
| Chrome, landscape Letter business memo | 3 | 2 | 792 × 612 pt |
| Installed Safari 18.5, A4 bilingual handover | 4 in archived run | 3 | 595 × 842 pt |

All 14 candidate sheets contain body text and the expected running header and page number. The output has no app UI or footer-only sheets. The handover image remains on page one and the register diagram remains on page six. Raster inspection showed table continuation, repeated header cells, complete diagram outlines, and visible Persian shaping. No gross clipping was visible on these four outputs. The first-page handover layout and register page count still differ from the archived desktop comparator. Safari Letter and the multi-page register, native Firefox PDF, and wider clip-bound testing remain unverified. [Rasterized pages](../engineering/screenshots/phase-3/pdf-sheets.png), [PDF structural checker](../../prototypes/docx-lab/inspect_pdf.py).

**Reading-order gate failed.** In Chrome, pypdf extracts the opening title as `جلسهصورتتحویل سامانه پایش مصرف آب` and puts the footer before body content, while Poppler's `pdftotext -layout` recovered much of the text visually but displaced a parenthesis around `GW-42 (West Wing)` and emitted some lam-alef words out of logical order. Chrome stores text in nested resources and shows font subsets in Poppler. A font count from the page-level resource dictionary alone is insufficient. Safari's second page included duplicate Persian words in pypdf and one NUL. The displayed document can look correct while search, copying or assistive reading gives different results. The geometry regression therefore leaves PDF as **NO-GO** for public output.

### Alternatives if logical reading order cannot be fixed in browser print

- Keep browser print internal while comparing logical paint order against the PDF structure tree and test selection and extraction with at least two readers. This remains the path with the least integration work.
- LibreOffice Writer can export a local DOCX to PDF via `--headless --convert-to pdf:writer_pdf_Export`. This is a possible optional desktop companion. The archived comparison showed a different register pagination. It would require platform packaging, font matching and explicit approval of a desktop-only path. [LibreOffice CLI documentation](https://help.libreoffice.org/latest/en-US/text/shared/guide/start_parameters.html).
- A browser-local PDF renderer driven by the engine's measured pages would need explicit glyph mapping, logical reading order and structure tagging. Preserve the same corpus and release checks before committing to that architecture. OpenDoc's existing WASM fallback already failed Persian glyph/rendering checks in Phase 0. EigenPal's own Node package has a Pro Evaluation license and is outside ZeroWord's open-source dependency policy. [Pinned package license metadata](https://github.com/eigenpal/docx-editor/blob/v2.43.0/packages/docx-to-pdf/package.json).

## Earlier print evidence

**FAIL for public MVP release.** PDF output is required. The experimental browser-print surface can print selectable text from the rendered pages without a service, but its sheet breaks are incorrect on installed Chrome and Safari. OpenDoc's local PDF is a credible alternative to compare, but its Persian text extraction failed.

## Browser outputs

| Route and document | Document pages | Output | Observed result |
| --- | ---: | --- | --- |
| Installed Chrome 158 print pipeline, mixed handover | 3 | 4 A4 pages, 594.96 × 841.92 pt | Required body text, image and table are visible. The final footer moved onto a fourth sheet. |
| Installed Chrome, multi-page register | 6 | 7 A4 pages, 594.96 × 841.92 pt | RTL table, caption and numbered footer appear, with footer/body split across sheet boundaries. |
| Installed Chrome, landscape English Letter | 2 | 3 pages, 792 × 612 pt | Orientation and sheet geometry match. The third page is blank. |
| Installed Safari 18.5 native Print → Save as PDF | 3 | 4 A4 pages, 595 × 842 pt | Browser page headers/footers were disabled and print backgrounds enabled. The last sheet contains the document's final footer without body text. |
| OpenDoc browser-side WASM PDF, mixed handover | 3 | 3 A4 pages, 595.3 × 841.90 pt | The rendered Persian glyphs appear as boxes. Extracted Persian text on pages 1–3 yielded 625, 1000 and 61 NULs respectively, with no Persian letters. English and page numbers remained readable. The tested OpenDoc mirror did not have a qualified custom Persian PDF font configuration. |
| LibreOffice Writer independent conversion | 3 handover, 5 register, 2 Letter | Corresponding counts and A4/Letter sizes | Useful independent comparison and a local native conversion candidate. Browser layout and rendering need separate qualification. |

The initial browser experiment cloned the rendered A4 and Letter boxes into a print-only surface using the DOCX geometry via CSS. The PDFs excluded the application controls. Chrome and Safari produced readable Persian glyphs and exposed Persian text in their PDF text layers. Visual and script checks verified the presence of the handover table, image, running header and page numbers. They also exposed footer placement and pagination failures, plus extraction that does not establish semantic bidi reading order. Chromium tags were present on the test files and do not resolve those defects. Safari's output was untagged. [CSS print media](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Media_queries/Printing), [CSS page sizes](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/%40page/size).

A 1 pt page-edge allowance did not correct pagination. A separate contained-sheet wrapper reduced reliability further. Chrome produced 5, 11 and 3 sheets respectively with useful text missing from the later pages. The prototype retains the simpler pre-wrapper path for reproducibility. The lab rejects print when it cannot materialize the complete editable page set. This blocked path is not a production feature.

## Alternatives

1. **Open local PDF rendering from semantic layout.** EigenPal’s open core exposes export sessions and semantic layout. Its reference print integration consumes PDF bytes from a configured handler, and the vendor’s PDF package is proprietary. Qualify an independently implemented open renderer if it can consume fonts, text ranges and geometry without recreating the editor. Check font embedding and Unicode mappings, then test selectable Persian text and logical order in more than one reader. [EigenPal print integration](https://www.docx-editor.dev/docs/2.x/export/printing), [EigenPal core export surface](https://github.com/eigenpal/docx-editor/blob/a3be68083166340ee50fbfe9718b838835cc013a/packages/core/src/export/index.ts).
2. **LibreOffice conversion as a comparator and future desktop option.** Headless Writer already produced PDFs locally from the lab fixtures. A native converter could remain offline on a packaged desktop edition. A browser MVP would need a separate, proven WASM/local or semantic export path. Evaluate ZetaOffice's browser deployment footprint and font/reading-order fidelity before promising it. [LibreOffice CLI](https://help.libreoffice.org/latest/en-US/text/shared/guide/start_parameters.html), [ZetaJS](https://github.com/allotropia/zetajs).
3. **OpenDoc PDF as a fallback experiment.** It supplies a real local PDF without invoking the browser print layout. Require successful Persian character mapping, selection and copy order, plus page count, clipping, headers, footers, table geometry and fonts across the qualification fixtures before reconsidering it. [OpenDoc source](https://github.com/CasualOffice/opendoc/tree/106345bc5d5f2ac370d2ad4eafa360400911b759).

Release acceptance requires correct sheet size within 1 mm, matching document page count and anchors, no UI or blank spill sheets, all running furniture and page fields on the intended page, visible tables/images, and verified Persian glyphs and selectable logical text. Results are incomplete for multi-section printing and for Firefox’s native print workflow. The [PDF inspection script](../../prototypes/docx-lab/inspect_pdf.py) reports geometry, text-layer signals and UI leakage separately from visual review.
