# Phase 4 review

December 10, 2026. ZeroWord Developer Alpha opens in the real application at `http://127.0.0.1:4188/`. It creates blank DOCX files, opens copies of eligible imported documents, shows real pages and formatting, and saves validated revisions to an isolated local workspace. The ordinary build retains the existing workspace and its read-only document route.

## Decisions

| Area | Decision | Evidence |
| --- | --- | --- |
| Developer Alpha readiness | **GO** | The real app was built and run. Chrome, Playwright Firefox and WebKit exercised the local file lifecycle and rollback checks. The build flag is required. |
| Core document editing | **CONDITIONAL GO** | Live text, search/replace, typography, undo/redo, tables, local images and page settings are wired to the engine. Full command combinations and larger authored documents need broader testing. |
| Persian and RTL editing | **CONDITIONAL GO** for isolated copies | The two Firefox partial-heading checks passed under automation. Exact mixed text, ZWNJ and direction were checked in OOXML. Native Persian and screen-reader acceptance remain open. |
| Firefox native input and clipboard | **CONDITIONAL GO** for browser-keyboard evidence | Trusted browser clipboard events and both bound synthetic data checks passed. The installed browser using an actual macOS Persian input source still requires the manual check. |
| Safari accessibility and selection | **NO-GO** | Installed Safari again selected past the heading into the next paragraph via Accessibility. Normal pointer and keyboard checks from Phase 3 remain separate. VoiceOver has not been verified. |
| DOCX fidelity | **CONDITIONAL GO** for tested files | All 12 corpus exports from the retained candidate and six focused partial edits passed independent OOXML checks. Word parity and larger enterprise documents remain unverified. |
| Editor-to-workspace persistence | **GO** for Alpha scope | A real serialize/validate/commit path advances a revision atomically. Concurrent stale writes fail, and the original and preceding checkpoint survive. |
| Autosave and recovery | **CONDITIONAL GO** | Automated evidence covers save, immediate save after Firefox input, quota rollback and retry, competing tabs, offline close/reopen, prior-copy recovery and backup restoration. Chrome reopened the exact revision after a browser process restart. Uncommitted composition is subject to browser lifecycle limits. |
| PDF output | **NO-GO** | Fixed sheets keep the expected count and geometry. Footer order improved in a lab trial. Persian logical text extraction still fails in pypdf and Poppler checks. |
| Production editor integration | **NO-GO** | The Alpha build and its local database are deliberately separate. Native input, accessibility and broader compatibility must clear their gates. |
| Public web release | **NO-GO** | Editing and PDF acceptance remain open. |

## Where to review the work

- [Manual checklist and fixture list](manual-alpha-testing.md)
- [Integrated editor and revision design](editor-integration.md)
- [Engine choice and Firefox/Safari evidence](../research/engine-qualification.md)
- [DOCX compatibility](../research/docx-compatibility.md), [PDF experiment](../research/pdf-validation.md), and [performance](../research/performance-benchmarks.md)
- [Integrated browser evidence](evidence/phase-4/alpha-integration.json)
- [Light editor screenshot](screenshots/phase-4/alpha-editing.png) and [bilingual dark screenshot](screenshots/phase-4/alpha-bilingual-dark.png)
