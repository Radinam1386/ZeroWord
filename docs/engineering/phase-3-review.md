# Phase 3 review

December 9–10, 2026. The pinned EigenPal candidate fixes the reproduced Firefox edit that emptied a heading. Installed Safari still exposes an incorrect Persian range through Accessibility. The PDF experiment produces the expected sheets, but the exported Persian text layer does not reliably preserve logical reading order. Phase 3B production editing and public release remain gated.

## Release assessment

| Decision | Assessment | Evidence and remaining gate |
| --- | --- | --- |
| Core document editing | **CONDITIONAL GO** for the internal preview | Two partial edits, save/reopen, and working formatting controls passed in Chrome, Playwright Firefox, and Playwright WebKit. Production requires the Safari selection and native Firefox checks below. |
| Persian and RTL editing | **NO-GO** for production | The reproduced Firefox composition no longer empties the heading. Installed Safari's Accessibility range can include text from the following paragraph. Native Persian input in Firefox and VoiceOver remain unverified. |
| DOCX saving and fidelity | **CONDITIONAL GO** for qualified lab copies | Independent OOXML comparisons passed for the four-document browser corpus and the two focused partial edits in each browser. Word fidelity, a larger format corpus, and the editor-to-workspace revision path remain unverified. |
| PDF output | **NO-GO** for public output | Chrome generated 3 A4 handover, 6 A4 register, and 2 landscape Letter pages. Safari generated 3 A4 handover pages. Persian extraction and tagged reading order remain defective. |
| Public release readiness | **NO-GO** | Resolve the Persian selection and PDF integrity gates and validate the production revision path. |

## Acceptance evidence

| Requirement | Status | Observed result |
| --- | --- | --- |
| No destructive text editing | **PARTIAL** | Both targeted Firefox partial selections passed with Undo, Redo, exact paragraph text, byte-exact original, and reopened copy. Safari Accessibility still selects the wrong range before any edit. |
| Reliable Persian selection and replacement | **PARTIAL** | Installed Safari pointer drag, Shift–Right, clipboard replacement, and Undo passed on the sample. Mixed Persian/English pointer selection passed. Safari Accessibility failed. Native Persian input and VoiceOver remain unverified. |
| RTL preservation | **PASS** for the exercised automated files | OOXML retained direction flags and exact logical text outside each expected edit, including Persian/Latin digits, punctuation, and ZWNJ in the corpus. Firefox clipboard probes remain red. |
| Supported DOCX round-trip and structures | **PARTIAL** | Twelve corpus copies and six focused copies passed package checks. Tables, image data, page setup, and tested header/footer fields survived. Native Word and broader format coverage are unavailable. |
| Basic pagination | **PASS** for the exercise | The editable corpus opened at 3, 1, 6, and 2 pages. End-of-document expansion grew the handover from three to five pages in each browser. The independent Phase 0 comparator rendered the register in five pages, so cross-renderer pagination remains partial. |
| Compatible licensing | **PASS** for the lab stack | EigenPal Core and React are Apache-2.0. ZeroWord code remains MIT and bundled Persian fonts retain their font notices. The separately licensed EigenPal PDF exporter is excluded. |
| Unsupported-content handling | **PASS** for tested cases | The tracked-change/field specimen stayed read-only, edited download stayed disabled, and original output was byte-exact. |
| Editor revision saving and recovery | **UNVERIFIED** in production | Lab checkpoint testing passed for offline editing, rollback, injected quota failure, revision conflict, and backup recovery. The production workspace and lab retain separate data stores. |

## Baseline and verification

Before the first Phase 3 edit, the root lint, dependency notices, build and installed Chrome workspace suite passed. The unmodified Phase 2 engine candidate reproduced the Firefox regression. After the changes, root lint, notices, build, and workspace regression suites were rerun. The lab used EigenPal 2.43.0 at `a3be68083166340ee50fbfe9718b838835cc013a`, the existing run-direction patch, and the new composition patch. Chrome 158, Firefox 159 and WebKit 27.2 were automated on macOS 15.5 arm64. Installed Safari 18.5 supplied separate pointer, keyboard, Accessibility, and print evidence from the lab build before the final Firefox-specific guard adjustment. Microsoft Word and LibreOffice were unavailable for a fresh desktop comparison.

- [Internal preview screenshot](screenshots/phase-3/editor-preview.png) and [rasterized PDF contact sheet](screenshots/phase-3/pdf-sheets.png)
- [Focused regression evidence](evidence/phase-3/editor-regression.json) and [raw benchmark measurements](evidence/phase-3/performance.json)
- [Reproduction commands](../../prototypes/docx-lab/README.md#phase-3-candidate-and-print-regression) and [manual Firefox and Safari checks](../research/rtl-validation.md#phase-3-manual-verification)
- [Editor integration](editor-integration.md), [engine qualification](../research/engine-qualification.md), [DOCX checks](../research/docx-compatibility.md), and [PDF checks](../research/pdf-validation.md)

## Review decisions

Keep the two small patches against the pinned open-source candidate while upstream reviews a local reproduction. EigenPal 2.44.0 is available and has its own release notes. It needs the same baseline tests before substituting it for the pin. The public release gate requires native Firefox Persian input and clipboard, reliable Safari accessibility selection, and readable Persian output in two PDF readers. A local LibreOffice PDF companion or a dedicated PDF renderer would change the architecture and needs a separate decision if the browser text-layer defects prove irreducible. [EigenPal releases](https://github.com/eigenpal/docx-editor/releases).
