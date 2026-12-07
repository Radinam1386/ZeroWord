# ZeroWord final Phase 0 review

**NO-GO for production development.** Keep EigenPal as the preferred qualification candidate, with the three-file source patch as an upstream proposal. The patch restores the examined run-direction flag in Chrome and WebKit. It leaves a Firefox composition regression, an unresolved Safari accessibility selection failure, browser/comparator pagination differences and a required PDF capability that has yet to meet the gate. The OpenDoc fallback also fails round-trip and Persian PDF checks. A design-only phase can be authorized separately while those gates remain closed.

## Acceptance matrix

| Criterion | Status | Evidence |
| --- | --- | --- |
| Essential Persian editing | **FAIL** | Firefox partial replacement emptied an RTL heading through the input driver’s composition path. Installed Safari exposed an incorrect AX selection before paste. Native Persian input-source, pointer and VoiceOver coverage remain open. |
| RTL run-direction preservation | **PARTIAL** | The source patch fixed full-range insertion and plain paste in Chrome and WebKit, and structural comparison passed on edited Persian fixtures in all three engines. Firefox partial-range integrity and native Safari coverage remain open. |
| Local DOCX editing and export across supported browsers | **PARTIAL** | Four accepted synthetic documents saved and reopened across Chrome, Firefox and WebKit. Installed Safari 18.5 independently exercised a mixed-paragraph edit and its own print path. Neither minimum OS/browser versions nor cross-platform runs can be asserted. |
| Qualified DOCX round-trip | **PARTIAL** | All twelve patched outputs across the four accepted fixtures and three browser engines passed independent checks for exact selected text, XML features, image hashes, link targets, and file reopening. Desktop Word was unavailable and the six-page register rendered as five pages in LibreOffice. |
| Real pagination | **PARTIAL** | Sample resize by content and the 10/50/100-page files demonstrate live layout. A multi-page table and PDF boundaries still diverge. |
| PDF viability | **FAIL** | Chrome and Safari print added empty or footer-only sheets. OpenDoc’s local PDF had unreadable Persian extraction in the independent check. LibreOffice proves an independent open conversion route on the host. A qualified browser route remains open. |
| Local-first feasibility | **PASS** for the test scope | Dexie checkpoints, aborted and simulated quota-failed transactions, competing writers, restore/backup hashes, independent DOCX download and offline reopen passed on three automated engines using ArrayBuffer records. Browser eviction and real disk-full conditions remain untested. |
| Realistic document performance | **PARTIAL** | 10/50/100-page Chrome trials completed in approximately 0.35–0.61 s to full layout. The 100-page early-input p95 was approximately 160 ms, above the proposed 100 ms goal. Additional platform, image-heavy and lower-memory trials remain open. |
| Open-source dependency compatibility | **PASS** for the proposed lab stack | MIT application code. Apache-licensed EigenPal core, React adapter and Dexie. Other lab code dependencies are permissively licensed. The candidate excludes proprietary commercial modules. Production attribution still needs an output inventory. |
| Safe handling of unsupported features | **PARTIAL** | Tracked insertion/TOC and actual external custom XML cases used read-only with edited export disabled and a byte-identical download of the original. Unknown producer variants and all unsupported features remain broader release work. |

[Engine evidence](engine-qualification.md) · [Persian and RTL tests](rtl-validation.md) · [Supported DOCX feature matrix](docx-compatibility.md#mvp-feature-matrix) · [PDF tests](pdf-validation.md) · [Performance tests](performance-benchmarks.md)

## Local-first evidence

The lab serialized a real edited document before opening the write transaction, then atomically wrote immutable bytes and moved the current revision pointer. A simulated abort or quota error between those two writes left revision 2 intact and no revision 3 orphan. With two separate tabs using the same expected revision, one committed and one received a conflict. After closing the editing tab and making the local server reject requests, a new tab loaded from its primed cache, recovered the exact committed revision, opened it and exported a DOCX copy. A ZIP backup carried checksums for both original and latest bytes and restored them into an independent database. Chrome, Firefox and WebKit completed those checks with zero observed third-party requests.

The first run put document Blobs in IndexedDB and Playwright WebKit refused to prepare the Blob/File for storage in its ephemeral profile. Storing ArrayBuffers removed this failure in the test. The browser's persistence flag remained false on all tested profiles. Simulated quota errors exercised rollback without filling a user disk. No claim is made about eviction across OS restarts or across a real quota exhaustion event. Keep explicit backups outside origin storage and test installed Safari recovery before a production version floor. [Storage architecture](storage-and-backend.md), [WebKit storage policy](https://webkit.org/blog/14403/updates-to-storage-policy/).

## Approved stack and MVP

Keep ZeroWord MIT. Use React, strict TypeScript, Vite, logical CSS and CSS variables, selective Radix and Lucide, Dexie/IndexedDB, a Service Worker and explicit backups, with no required backend, account, cloud service, ads or proprietary paid dependency. Web is first. Tauri is the preferred initial desktop candidate, with Electron available if the actual WKWebView qualification identifies significant problems. Desktop implementation is a separate phase.

The approved editable target is common business, personal and academic documents with A4/Letter, real pagination, paragraph and text formatting, heading styles, custom fonts, Persian and English, bidirectional text, tables and images, lists, links, margins and orientation, simple running headers/footers and page numbers, DOCX and PDF, find/replace and undo/redo. Advanced tracked changes, macros, advanced fields and complex sections are outside the first editable promise. Preserve the original and provide a safe read-only or external-open route. [Architecture](../architecture.md), [roadmap](../roadmap.md).

## Implementation sequence

1. Preserve and minimize the reproducible regressions. Validate the mergeable RTL patch upstream, isolate Firefox on a real input source and rerun installed Safari with pointer and VoiceOver. Qualify editor and browser versions only after these gates pass.
2. In parallel, qualify a free PDF output path and broaden the corpus with independently produced Persian and mixed documents. Use Microsoft Word when genuinely available, and validate page anchors, render geometry, preservation and Persian reading order.
3. Once authorized, pursue visual identity, Emerald design tokens and high-fidelity UI/UX exploration as a separate design deliverable. Begin production editor and dashboard integration only after the relevant engine and PDF gates clear. Re-test the production storage and recovery flows before release.
4. Qualify Tauri and Electron with the common test corpus after the web core is viable. Size the native bridge and permissions from tested user workflows.

The most material remaining risks are incorrect Persian selection/input, content changes outside the accepted subset, pagination drift, PDF print overflow or unreadable text layers, and browser persistence limitations. [Updated risks](technical-risks.md).
