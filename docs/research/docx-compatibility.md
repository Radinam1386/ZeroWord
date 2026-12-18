# DOCX compatibility boundary

## Phase 5C — extended Alpha editing

The pinned 2.43.0 engine uses two additional local patches for table selection and direct table properties, and for reading the anchor of a selected picture. The original package allowlist remains the boundary for experimental editing. The patches use the existing guarded document operations and native layout model. These controls have a narrower scope than the complete DOCX table, drawing and embedded-object vocabulary. [Phase 5C review](../engineering/phase-5c-review.md)

## Phase 4 application boundary

Alpha import shares the normal workspace's strict ZIP and OOXML validation. Editable Alpha opens and saves also require a conservative package allowlist. It rejects macros, comments and revisions, unknown package parts, linked resources other than supported hyperlinks, advanced fields, complex sections, arbitrary custom XML, embedded content and unqualified drawing variants. Normal Word bibliography shells are allowed when empty. The narrower experimental policy may block a valid DOCX. The source remains available from **Download original**.

The exercised ordinary subset includes the existing four-document lab corpus, rendered and saved bilingual text, typical images and tables, and generated blank A4 or Letter packages. Original hashes are checked independently after edited copy download, quota failure and offline reopen. Both 2.43.0 and 2.44.0 passed the 12 corpus structure checks; 2.44.0 still failed the separate Firefox partial composition check. The application uses the patched 2.43.0 build. [Package preflight](../../src/platform/alpha-docx.ts), [Alpha verification](../engineering/phase-4-review.md).

## Phase 3 round-trips

Chrome 158, Playwright Firefox 159, and Playwright WebKit 27.2 each opened, edited, saved and reopened the bilingual handover, Persian academic report, Persian equipment register, and landscape Letter business memo. The independent XML checks passed for 12 corpus copies and 6 focused partial-heading copies. They compare package paths, body paragraphs, paragraph and run direction, page setup and breaks, header/footer text and PAGE fields, table dimensions and media hashes. The corpus pass also checks heading/list styles, numbering, repeated table headers and hyperlink targets. A byte comparison confirmed the original for both targeted edits in each browser. [Independent comparator](../../prototypes/docx-lab/verify_qualification.py).

The tracked-change and unsupported-field fixture opened read-only in all three engines. Edited download was unavailable and the original download remained byte-exact. The preview also runs independent package preflight before offering its copy download. LibreOffice and Microsoft Word were unavailable for fresh visual comparison here. The archived Phase 0 rendering is the independent geometry comparator. The six-page browser register versus five pages there is still a layout discrepancy. XML equivalence for these tests does not measure Word rendering or qualify macros, advanced fields, complex sections, or general enterprise templates. [Phase 0 findings](phase-0-final-review.md).

## Earlier corpus evidence

The owner approved common business, personal and academic documents as the first release target. Define the editable set by validated document features. Keep the original file byte-for-byte, surface uncertainty, and block edited export if the input falls outside that set.

| Document | Data and operations | Observed result |
| --- | --- | --- |
| Bilingual metering handover, A4 | Persian/English mixed runs, table, PNG/caption, header/footer, PAGE field, explicit break | Patched browser save/reopen, exact logical text after the intended edit, and structural comparison passed in Chrome, Firefox and WebKit. Three pages in both browser layout and LibreOffice. |
| Persian academic report, A4 | Persian list, mixed heading, dates, decimals/percentages, ZWNJ and indented paragraphs | Patched browser save/reopen and independent XML checks passed on all three engines. One page in browser and LibreOffice. |
| Equipment register, A4 | Multi-page RTL table with repeated header, 46 rows, image and caption | Patched browser save/reopen and table/header structure checks passed. Browser layout made six pages, LibreOffice five. Different page starts are a material fidelity limitation. |
| English commissioning memorandum, landscape Letter | List, styling, external hyperlink target, forced page break and running page number | Patched browser save/reopen and independent structure checks passed. Two pages in browser and LibreOffice. |
| California DOR public meeting minutes, Letter | Published business-style document and SharePoint/custom XML parts | First exploration could edit it. The qualification policy put it in read-only and provided a byte-identical download of the original. [Published document](https://dor.ca.gov/Home/AHM_Toolkit). |
| Restricted review sample | Existing tracked insertion and TOC field, detection before editing | Read-only with explicit reason in all three automated engines. Edited export disabled. Original download matched the supplied bytes. |
| 10, 50 and 100 record bundles | Long mixed text with known explicit page starts and active edits | See [benchmark results](performance-benchmarks.md). The separate continuous-flow test distinguishes live repagination from preserved authored breaks. |

Desktop Microsoft Word was unavailable on the reference host. LibreOffice serves as an independent comparison renderer. Browser and LibreOffice page counts and changed layout anchors do not establish fidelity in Word.

## MVP feature matrix

| Feature group | Intended MVP scope | Evidence and status |
| --- | --- | --- |
| Local file open and Save Copy | DOCX, preserved original, downloadable edited copy | **PARTIAL.** Four accepted fixtures passed all tested automated engines, with installed Safari smoke evidence. Cross-OS/minimum-version and corpus breadth remain open. |
| Page geometry, margins, orientation, automatic flow | A4 and Letter, portrait/landscape, normal margins, page numbering | **PARTIAL.** Live overflow, authored breaks, page dimensions, interactive margin/orientation edits and stored setup passed across Chrome, Firefox and WebKit. The multi-page register differed from the archived LibreOffice rendering by one page. [Phase 5B layout evidence](../engineering/phase-5b-review.md). |
| Text formatting, style headings and custom fonts | Basic emphasis, paragraph styles, directions and active fonts | **PARTIAL.** Existing named styles, direction metadata and the local Vazirmatn face passed the tested round-trips. Font substitution surfaced Calibri as unavailable. Full formatting edits and arbitrary font compatibility remain outside the tests. |
| Tables | Common table structure, direct cell formatting, resize and selection | **PARTIAL.** Across three browser engines, the new suite checks grid/row changes, merge/split, preferred width, alignment, repeating headers, scoped shading/borders, history and reload. The six-sheet RTL register retains its style, logical text and direction after offline editing. Distribution, padding, reusable style authoring and complex fragmentation are unqualified. [Phase 5C validation](../engineering/phase-5c-review.md). |
| Pictures and captions | Local images, size and layout, alt text, styled captions | **PARTIAL.** Direct OOXML checks cover image relationship and byte preservation, replacement, deletion, dimensions, crop, rotation, alt text, caption history and simple inline/square/top-and-bottom layout. Complex anchors and unsupported drawings remain outside the qualified subset. [Phase 5C validation](../engineering/phase-5c-review.md). |
| Named bookmarks and symbols | Body bookmarks, Unicode characters | **PARTIAL.** Body bookmark start/end, navigation, removal and history, and non-breaking space insertion are exercised. Arbitrary bookmark stories, shapes, text boxes and paragraph-border separator authoring remain unqualified. |
| Lists and hyperlinks | Basic numbering and external HTTPS links | **PARTIAL.** Structure and link targets survived sample edits. Editable numbering variants and click behavior are unverified. The lab records an external hyperlink without fetching it in normal editing. |
| Headers, footers, and page numbers | Simple single-section running text, PAGE and simple total-page fields | **PARTIAL.** Tested headers, footers and page fields survived DOCX export. Browser printing sometimes puts the final footer on an extra sheet. Complex section variants remain outside the editable requirement. |
| Persian, ZWNJ, script mixing, find/replace, undo/redo | Common Persian editing behaviors as a release requirement | **FAIL** as a production gate. The source patch fixed observed same-run direction loss. Firefox partial input and installed Safari AX selection remain open. [RTL validation](rtl-validation.md). |
| Tracked changes, macros, advanced fields, complex sections, embeds and unknown metadata | Intentional read-only/warning or external original workflow | **PARTIAL.** The tested tracked insertion/TOC and actual custom XML file safely fell into read-only. General detection, unknown namespaces, uncommon producers and every field syntax remain unverified. |
| Browser PDF | Required output with intended layout and readable Persian text | **FAIL** as a public release gate. The edited six-page register passes Chrome structural and visual print probes for table fill, header/footer, embedded pictures, and complete A4 sheets. Persian logical text extraction and native browser PDF are unqualified. See [Phase 5C PDF findings](../engineering/phase-5c-review.md#experimental-pdf) and [PDF validation](pdf-validation.md). |

## Safe handling

The lab inspects the package and supported field/feature patterns before constructing the editor. It admits the empty default bibliography metadata observed in common Word-derived files. It refuses to open a live preview when a non-hyperlink external resource relationship would compromise local handling. Advanced features found by preflight disable edited export and expose the unmodified original. This detector intentionally rejects some files that the engine may be able to preserve. Its accepted subset and the independence of all content-preservation checks should grow together.

The comparator parses XML and ZIP separately from the editor, checks intended body edits, part paths, header/footer and PAGE field text, section attributes, list/heading styles, RTL flags, repeat-header rows, external link targets and image hashes. An unchanged part name does not prove semantic preservation. Compare advanced OOXML and representative page anchors with installed Word before broadening support. [ECMA-376](https://ecma-international.org/publications-and-standards/standards/ecma-376/), [EigenPal feature matrix](https://www.docx-editor.dev/docs/2.x/docx-fidelity).
