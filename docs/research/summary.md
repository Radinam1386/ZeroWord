# ZeroWord Phase 0 review

8 December 2026

**Recommendation.** Keep MIT and build the web core as a static, local-first app with React, strict TypeScript, Vite and Dexie. Keep **EigenPal DOCX Editor 2.43.0** as the first engine to qualify. The prototype proves a browser-only path for opening, editing and saving DOCX, reflowing A4 pages and using a primed app offline. It also exposed two Persian editing failures. A production engine commitment needs those failures resolved and a broader Word corpus.

**Licensing changed the shortlist.** SuperDoc 2.38.0 presents an AGPL wrapper, but its pinned `@superdoc/docx-engine@0.37.0` is proprietary and separately licensed. I downloaded and inspected the package metadata and terms, then removed it from the lab before any browser execution. The tested EigenPal installation includes its Apache-2.0 core, React adapter and i18n. The vendor’s Pro packages and server PDF package are absent. [SuperDoc engine terms](https://docs.superdoc.dev/resources/docx-engine-license), [EigenPal packages](https://www.docx-editor.dev/docs/latest/installation).

## Decisions

| Area | Preferred direction | Condition |
| --- | --- | --- |
| Engine | EigenPal open core, with OpenDoc as next candidate | Restore consistent Persian run-direction preservation and reliable selection. Test Microsoft Word fidelity and open printing before final adoption. |
| Web | React, strict TypeScript, Vite, logical CSS and CSS variables, selective Radix and Lucide | Avoid project-wide UI or global state dependencies until a concrete need appears. |
| Storage and backend | Dexie and IndexedDB, Service Worker for static assets, file input and Save Copy, explicit backups | No Django/PostgreSQL for MVP. Add optional services only if requested capabilities require them. |
| macOS | Qualify Tauri with actual WKWebView. Keep Electron if Chromium resolves a material compatibility issue. | Validate Safari for the web separately. Measure memory, latency and launch on the same Mac. |

| Engine | Eligibility for this MVP |
| --- | --- |
| EigenPal | Open core and client-side DOCX layout. The recorded RTL and selection findings block production adoption today. |
| SuperDoc 2 | Closed transitive engine rules it out under the product’s license requirement. |
| ONLYOFFICE | Best suited for a fidelity comparator or a deliberately server-backed/standalone architecture. Known historical Persian editing issues require testing. |
| Tiptap / ProseMirror / Lexical | Useful rich-text foundations. Tiptap’s Pro converter documents loss of Word bidi flags. A lower-level implementation would require building most of the DOCX and layout engine. |
| OpenDoc and LibreOffice-based paths | Qualify the Apache-licensed OpenDoc alternative against the same corpus if EigenPal remains blocked. Use LibreOffice as a separate comparator. |

## Prototype results

The [reproducible lab](../../prototypes/docx-lab/README.md) used macOS 15.5 arm64, Playwright Chromium 159.0.8154.6, Firefox 159.0 and WebKit 27.2. The corpus was a full three-page Persian/English metering handover with RTL table, inline image, fields and styled text, and a separately authored two-page public California DOR meeting-minutes example. [California DOR source](https://dor.ca.gov/Home/AHM_Toolkit).

| Check | Result |
| --- | --- |
| Local file open, edit, export and reopen | Both documents opened, edited, downloaded and reopened in all three automated browsers. Independent ZIP/XML checks found the expected text and preserved the tested page setup, table structure, image bytes, header/footer text and page fields. |
| Live A4 pagination | Three rendered page boxes at approximately 794 × 1123 CSS px at 100%. Expanding a paragraph grew the flow from three to five pages in all three automated engines. |
| Persian and mixed-direction round-trip | Text and paragraph direction survived. The edited Persian title lost its run-level `w:rtl` in Chromium and WebKit. Firefox retained it. The independent comparison flags those two files. |
| Custom font | The final browser run reported shaped measurement, resolved the local Vazirmatn TrueType family, and retained its name in the DOCX. The WOFF2 face was rejected in the initial setup. Calibri appeared in the missing-font diagnostic. |
| Offline | After cache priming, a fresh tab loaded, opened a local DOCX, accepted an edit and exported while the origin rejected requests in all three automated browsers. The browsers made zero observed third-party requests. This run covers an unavailable origin after first load, separate from OS-offline/eviction and workspace recovery. |
| Installed Safari 18.5 | Sample opened and showed three pages. Selecting and replacing an English fragment inside Persian text worked. One accessibility-based selection of Persian text targeted the wrong range. Undo restored it. An edited DOCX download was present in Safari and passed the independent structure check for the English edit. |
| Layout preservation | In LibreOffice, the exported fixtures kept three A4 and two Letter pages respectively and looked broadly stable against their source PDFs. The browser wrapped the A4 title differently and moved the next section to a different page. Current Microsoft Word, browser print/PDF, complex layout and large-document budgets are unverified. |

## Decisions requiring approval

1. **Keep the strict Persian and DOCX bar.** I recommend a focused follow-up on the two recorded failures before committing to EigenPal for production. Time-box that work and qualify OpenDoc if the regressions remain.
2. **Approve a supported DOCX subset and explicit compatibility boundary.** I recommend editable A4/Letter business documents first, with an explicit read-only or open-in-original route for unqualified content. Confirm whether any advanced feature, such as tracked changes or section-heavy templates, is required for the first public MVP.
3. **Approve scope for browser and PDF support.** I recommend current desktop Safari, Chrome and Firefox, with the minimum macOS/Safari version determined by qualifying installs. Confirm whether built-in PDF export is a release blocker if the print-to-PDF path fails the quality gate.

Next, use the same fixture to narrow the accessibility-selection and run-direction failures. Build a broader authorized Persian/English corpus and compare page anchors against desktop Word, then run a browser print and a larger-file benchmark. Review the [proposed architecture](../architecture.md) and [roadmap and acceptance criteria](../roadmap.md) before authorizing Phase 1.

## Detailed research

[Editor engines](editor-engines.md) · [Technology stack](technology-stack.md) · [Storage and backend](storage-and-backend.md) · [Desktop strategy](desktop-strategy.md) · [Licensing](licensing.md) · [Technical risks](technical-risks.md)

## Review follow-up

The owner approved the web stack, local-first architecture and common-document scope, and made PDF output a release requirement. The [final qualification review](phase-0-final-review.md) supersedes this initial experiment for release decisions.
