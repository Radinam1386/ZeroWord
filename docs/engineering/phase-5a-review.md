# ZeroWord Phase 5A review

Phase 5A expands the Developer Alpha's typography, paragraph formatting, styles, and editing workflows. The editor uses EigenPal 2.43.0 at commit `a3be68083166340ee50fbfe9718b838835cc013a`. The additional patch publishes mixed run state, authoring for character spacing, and Unicode whole-word boundaries through the existing engine. The original source DOCX and Alpha revisions retain their established storage and recovery paths. [Engine patch](../../prototypes/docx-lab/eigenpal-mixed-format.patch) · [Phase 4.1 baseline](phase-4.1-review.md)

## Feature capability matrix

| Area | State | Implementation and boundaries |
| --- | --- | --- |
| Font families | Implemented and verified | Searchable chooser with previews, recent families, and a compact quick picker. User-supplied TTF and OTF faces live in a separate local IndexedDB font library. Font names are stored in the DOCX. Redistribution and font embedding are outside this release. |
| Installed fonts | Experimental | The optional Chromium-family system picker uses browser permission. File import is the portable path and passed in Chrome, Firefox and WebKit. Enumeration through a native permission prompt remains unverified. Missing families use the engine's resolved substitutes or platform fallback, with a compatibility notice in the inspector. Font-library bytes are device-local and outside workspace backups. [Local Font Access API](https://developer.mozilla.org/en-US/docs/Web/API/Local_Font_Access_API) |
| Run formatting | Implemented and verified | Existing bold, italic, underline and strike, plus superscript, subscript, exact half-point font sizes, size steps and signed character spacing. Presets, recent colors, custom RGB text color and OOXML highlight swatches include Automatic and No Color. Mixed marks and type choices report the effective engine selection. |
| Paragraph formatting | Implemented and verified | Physical alignment, LTR/RTL, multiple/exact/minimum line spacing, space before/after, logical start/end indents and signed first-line/hanging indents. The paragraph dialog applies only changed fields in one undo step. Separate bullet and decimal commands and list-level changes use the pinned engine's existing numbering. |
| Styles and navigation | Implemented and verified | Browse and preview the paragraph styles defined in the DOCX, including imported styles. The blank template defines Normal, Title, Subtitle, Heading 1–9, Quote and Caption. The outline uses genuine headings, nests them by level, supports collapsing branches and shows the heading at the current selection. The page picker follows the viewport. |
| Find and Replace | Implemented and verified | Previous/next, count, case and whole-word filters, temporary highlights, individual replacement and one-undo replace-all for the body. The engine verifies range and text before writing. Bulk replacement is refused if the query also matches content outside the supported body scope. Persian search preserves half-spaces, digits and logical text order. |
| Productivity | Implemented and verified | Existing command palette exposes editor commands, with a formatting context menu over selected text. The status bar reports selection word and character counts. Command/Control–F opens document search while editing. Existing focus mode and save shortcuts remain available. |
| Advanced formatting | Unsupported in this build | Custom style authoring, alternate numbering schemes, explicit restart or continue numbering, and paragraph border or shading authoring lack qualified commands for this Alpha. Imported structures continue to follow the established compatibility policy. |

## Fixed during implementation

- In Firefox, restoring focus directly to a DOM node after closing a formatting dialog could move the selection away from the editor's range. Formatting controls now retain the model range and return focus through the editor. The regression checks mixed formatting and exact run boundaries in exported DOCX.
- Whole-word search treated Persian ZWNJ as a word break. The shared matching path now includes joiners and combining marks, so search and replace-all use the same boundaries.
- Search highlights now live in a temporary display layer and are cleared when the panel closes. They serialize no document runs.
- The selection formatting actions extend the editor's context menu. Clipboard and other established menu items remain available in the same menu.

## Verification

The reproducible baseline runs `npm run build:alpha` followed by `npm run test:alpha:stabilization -- chrome firefox webkit`. Before implementation, the installed Chrome and Playwright WebKit passed the headed run. Headed Firefox timed out in layout and dialog interactions. The complete post-change suite also runs using the browser automation builds without native window focus.

The Phase 5A browser test authors a bilingual receiving record, applies and removes formatting, checks undo and redo, saves, reloads, exports, and imports the resulting DOCX as a new document. It independently parses WordprocessingML for exact run properties, style definitions, RTL direction, paragraph spacing, numbering and text. It checks that an adjacent English run stays untouched, that case-sensitive whole-word replace-all skips other words, and that both original DOCX byte sequences are preserved. [Phase 5A regression](../../tests/alpha-phase5a.mjs)

| Regression | Result |
| --- | --- |
| Phase 5A and Phase 4.1 | Passed in installed Chrome 159, Playwright Firefox 159 and Playwright WebKit 27.2. The Chrome UI check also exercised the right-click menu and the 1280 × 760 dark Persian view. |
| Alpha data lifecycle | Passed in all three engines for byte-exact originals, quota rollback, conflicting revisions, offline reopen, previous-copy recovery and backup restoration. |
| Engine lab | The independent checker passed all 12 DOCX round trips across the English, Persian and mixed-direction corpus. Targeted partial Persian replacements, undo/redo and reopening passed in all three browsers. |
| Installed Safari | Safari opened, but the native UI test did not load the isolated test origin. WebDriver also declined session creation because **Allow remote automation** is off. Safari verification remains open. |

- [Font library](screenshots/phase-5a/font-library.png)
- [Style browser](screenshots/phase-5a/style-browser.png)
- [Find and Replace](screenshots/phase-5a/find-and-replace.png)
- [Dark Persian editor](screenshots/phase-5a/persian-dark.png)

## Review and release

Run `npm run setup:alpha`, `npm run build:alpha` and `npm run preview:alpha` from the repository root. Open [Developer Alpha](http://127.0.0.1:4188/). Run the focused suite with `npm run test:alpha:phase5a -- chrome firefox webkit`.

Phase 5B is appropriate after review of this Developer Alpha. Public editing and release remain gated on Safari accessibility selection, native macOS Persian input in installed Firefox, broader DOCX fidelity, and logical Persian text extraction from PDF. Browser keyboard and Unicode input in Playwright cover a different path from native IME and VoiceOver. [Existing release gates](phase-4-review.md)
