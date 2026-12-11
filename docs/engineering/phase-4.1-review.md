# ZeroWord Phase 4.1 review

The Developer Alpha can now remove and change highlights, report mixed colors, and keep the caret’s typing format in sync with the inspector. The document viewport scrolls independently of the inspector and navigation. The status bar and page picker follow the page in view.

## Reproduction and fixes

| Issue | Reproduction in the Phase 4 build | Fix |
| --- | --- | --- |
| Highlight state and removal | Open the Operations handover sample, find “Field engineering”, and choose Yellow, then Cyan. Both colors painted in Chrome, but the inspector kept showing its placeholder. There was no way to clear the color explicitly or distinguish a mixed range from an unhighlighted one. | Read the vendor’s effective selection and pending caret formatting. Dispatch `setMarkAttr` with the selected OOXML color or `none`. Use the engine’s selection pin while the native picker has focus. |
| Text color state | Select part of a word or paragraph and change its text color. The inspector displayed the same placeholder before and after the edit. | Show the effective color, Automatic, or Mixed colors. The pinned-engine patch adds mixed-state flags to the existing selection snapshot and equality check. |
| Inaccessible A4 pages | On macOS Chrome at 1280 × 760, wheel down in the sample. The 554 px app canvas clipped the engine’s 3,308 px tall viewport. The viewport’s scroll offset stayed at zero. | Bound the engine viewport to the available canvas height. Keep the document geometry and caret in the engine’s coordinate system. Reserve scrollbar space on the viewport so the A4 edges remain reachable at high zoom. |
| Page indicator stayed on the caret page | Wheel to the third page without clicking in the document. The footer showed page 3 while the UI still showed page 1. | Read the engine’s viewport page on scroll, coalesced once per animation frame. Keep the caret and its formatting active while reading another page. |
| Panel grip covered the paper edge | At 160%, scroll right in Firefox or WebKit with the inspector open. The final pixels of the page hit-tested as the panel resize grip. | Keep the resize grips inside their panels. The page carries the full pointer area to either horizontal limit. |

[Before the A4 fix](screenshots/phase-4.1/a4-scroll-before.png) · [After scrolling to page 3](screenshots/phase-4.1/a4-scroll-bottom.png) · [Mixed highlight selection](screenshots/phase-4.1/mixed-highlight.png) · [Dark Persian interface](screenshots/phase-4.1/a4-scroll-rtl-dark.png)

## Validation

| Check | Result |
| --- | --- |
| Phase 4.1 browser regression | Passed in installed Chrome 158, Playwright Firefox 159, and Playwright WebKit 27.2. |
| Alpha lifecycle and storage regression | Passed in all three browser engines. |
| Foundation workflow, TypeScript, build and license notices | Passed. The first Foundation run in WebKit timed out during library search. A focused reproduction and the full rerun passed. |
| RTL and DOCX lab | Passed six targeted Persian edits and 12 independent DOCX package comparisons. |

- The integrated sample exercised English, Persian and mixed-direction ranges, including ZWNJ. The regression checks apply, recolor, and clear, caret inheritance, undo/redo, font and size synchronization, and bold, italic, underline and strike. Independent DOCX XML inspection checked the saved color values, and the app reloaded the saved revision.
- Layout checks measure actual A4 page boxes in portrait and landscape, wheel to the bottom, and hit-test both physical sheet edges at 160%. They exercise fit width, 60%, 100%, 160%, focus mode, panel toggles and resizing, and 690 × 590 through 1512 × 982 viewports.
- The editing workflow exercises macOS shortcuts for copy, cut, paste, undo and select all, along with Enter, Shift+Enter, Backspace and Delete. Appending a long paragraph creates new pages and scrolls the caret into view. The Persian input check supplies Unicode text through the browser input path. In Chrome, clicking an outline heading jumped to its page and opening the link dialog by keyboard preserved the selected text in the exported hyperlink.
- The existing integration suite checks autosave, offline reopen, immutable originals, revision conflicts, quota rollback and retry, backup and recovery, unsupported-file handling, and table and image preservation. The lab separately verified 12 edited DOCX files across four documents using the pinned candidate and an independent OOXML verifier.
- Chrome’s three trials per length on the generated 10-, 50- and 100-page documents reached the first usable edit in approximately 0.83, 0.88 and 1.09 seconds respectively at the median. Chrome also scrolled 109,144 px to the bottom of the 100-page document and displayed page 100 in the status bar. These are local results for the supplied corpus and hardware.

## Browser limits and readiness

The macOS Chrome run uses the installed Chrome with a visible window controlled by Playwright. Firefox and WebKit use Playwright browser builds. Installed Safari declined the WebDriver session because **Allow remote automation** is off. Native Safari interaction, VoiceOver selection, and the macOS Persian input source in installed Firefox still require separate verification.

**Developer Alpha remains the recommended scope for review.** The production gates still cover Safari accessibility selection, native Persian input in Firefox, broader DOCX fidelity, and logical Persian text extraction from PDF. Review this stabilization build before authorizing Phase 5. [Production gates and prior evidence](phase-4-review.md)

To reproduce from the repository root, run `npm run setup:alpha`, `npm run build:alpha`, then `npm run preview:alpha`. The focused regression is `npm run test:alpha:stabilization -- chrome firefox webkit`. [Pinned-engine formatting patch](../../prototypes/docx-lab/eigenpal-formatting-state.patch) · [Browser regression](../../tests/alpha-stabilization.mjs)
