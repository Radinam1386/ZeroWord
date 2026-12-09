# ZeroWord Phase 1 design review

Phase 1 delivers three runnable dashboard and editor concepts, three interchangeable toolbars and an initial visual identity. It is ready for design review. The [Phase 0 production NO-GO](../research/phase-0-final-review.md) remains in force.

## Review the concepts

The six primary captures use the same English sample and a 1440 × 900 viewport. For a controlled comparison, keep the same concept, appearance and document while switching toolbar approaches.

### A · Editorial Luxury

A creates continuity between the library and the manuscript through warm neutrals, Newsreader display type and actual text in the previews. The featured manuscript gives the dashboard a strong starting point. The editorial outline includes a small page preview. The dashboard exposes fewer list details at the fold than B.

![A dashboard with a featured manuscript and a grid of document thumbnails](screenshots/a-dashboard.png)

![A editor with warm paper, a page preview and the Hybrid toolbar](screenshots/a-editor.png)

### B · Modern Professional

B gives recent files a short lane, then uses a denser list with consistent metadata columns. The Adaptive toolbar and compact outline leave more room for the page. B is the fastest layout to scan for a known title in this dataset. New users may need the inspector and command palette to find less frequent actions.

![B dashboard with a recent strip and document list in dark mode](screenshots/b-dashboard.png)

![B editor with graphite surfaces and the Adaptive toolbar](screenshots/b-editor.png)

### C · Native Elegance

C puts a file's preview and details next to the library list, then uses a centered document title, an inset window and a distinct command area in the editor. Its two-step selection model helps when checking a file before opening it. The separate preview and Ribbon consume more space.

![C dashboard showing file selection and a manuscript preview](screenshots/c-dashboard.png)

![C editor with a centered title, inset window and Modern Ribbon](screenshots/c-editor.png)

## Direction, paper and first launch

- [Persian dashboard](screenshots/fa-dashboard.png) and [Persian editor in dark mode](screenshots/fa-editor.png).
- [Persian document in an English interface](screenshots/en-persian-document.png) and [English Letter document in a Persian interface](screenshots/letter-page.png).
- [Empty workspace on first launch](screenshots/first-launch.png) and [three selectable application marks](screenshots/visual-identity.png).

## What the prototypes demonstrate

| Functional in the lab | Simulated document behavior |
| --- | --- |
| Concept, view, toolbar, appearance and language switches. Search, filters, sorting, folders, recents, favorites, templates, trash/restore, first launch and the command dialog. | The fixture library exists in memory. An independently opened local DOCX contributes its filename through the system picker. |
| Outline and thumbnail navigation, page/word indicators, zoom, focus mode, panel toggles, keyboard/pointer resizing, object and document inspector routes. | A4 and Letter use authored pages with proportional geometry. The sample displays Persian and mixed-direction text, tables, an image, a running header and page numbers. |
| Bounded typography and layout changes, literal find/replace in sample body text and undo/redo within the editor session. | The floating toolbar is a first-paragraph demonstration. Export is a labeled workflow preview with no generated file. |

## Validation and refinement

The desktop check includes 1280 × 800, 1440 × 900, 1512 × 982 and 1920 × 1080. Additional widths cover 1120, 960, 768 and 640 CSS pixels. The automated checks cover viewport overflow, readable paper width, dashboard and editor actions, plain sample formatting/replacement, keyboard access, panel resizing, theme switching and both interface/document direction combinations. The suite can capture all primary states and run Chrome, optional Playwright WebKit and genuine Chromium tab zoom in a temporary profile. See [running the checks](../../prototypes/design-lab/README.md#checks-and-boundaries).

The first browser screenshots showed Persian and English metadata pulling apart within a single recent card. The second pass isolated reading direction while keeping card alignment consistent, keyed typeface to the sample language, simplified redundant dashboard labels, replaced ambiguous alignment glyphs and anchored the floating toolbar to the selected text. The keyboard audit also led to a tabbable paper canvas and explicit labels on compact font and paper controls.

| Check | Result |
| --- | --- |
| Strict TypeScript and Vite build | Passed on Node 24.15.0. Vite emitted the usual client-directive notices from Radix while building the static app. |
| Chrome 158.0.8127.108 and Playwright WebKit 27.2 | All 48 viewport/concept/view combinations per engine passed. Both completed the interaction scenarios. Playwright WebKit is an engine check. |
| Chromium browser tab zoom | 125%, 150% and 200% passed in both views across all three concepts in the Persian interface. |
| Axe WCAG A/AA rules | No automatic violations in eight Chrome states. Axe deferred the light editorial dashboard's select, nearby card titles and miniature paper text. The specified foreground/background pairs for those elements ranged from 5.72:1 to 15.15:1. Axe also flagged the command dialog's Radix focus guards for review. Keyboard checks exercised focus trapping and focus return. |
| Visual review | Inspected rendered dashboard and editor captures, including smaller desktop screenshots and a 390 px check of the folded navigation. Miniature paper text is intentionally scaled for recognition, with accessible names and separate reading-size samples. The editorial palette, display-title size and Persian font pairing are deliberate variant choices. |

Fixture rendering and automated accessibility are design evidence. Native screen reader interaction, production keyboard editing, Persian input methods and browser-version support still require separate testing.

## Recommendation for discussion

Start by assessing A's dashboard and identity, C's file handling and window composition, and B's dark density. Use Hybrid as the first toolbar baseline because it preserves direct paths to text, insert and layout controls without requiring a second ribbon row. Compare those paths with Ribbon discoverability and Adaptive canvas space before approving their combination. [Concept comparison](concept-comparison.md) · [Toolbar comparison](toolbar-comparison.md).

## Decisions for review

1. Choose a lead visual direction or combination. Treat library, editor shell and toolbar as separate choices.
2. Choose the app-icon study to refine, and decide whether the Latin-only wordmark is sufficient for the Persian interface.
3. Choose the default toolbar for first launch and which formatting or file actions warrant permanent visibility.
4. Decide whether narrow windows should remember a compact layout preference, and whether C's preview should open files on a single click or double click.
5. Review the Persian terminology, interface density, thumbnail sizing and whether paper should remain light when the surrounding chrome is dark.

## Technical dependencies

EigenPal remains a qualification candidate. Production requires the open Phase 0 gates for Persian composition and partial-range replacement, installed Safari selection, DOCX round-trip fidelity, pagination discrepancies and reliable, free Persian-compatible PDF output. Phase 1 has no engine or storage dependency. The approved local-first storage and desktop strategy remain documented in the existing architecture and research. [Final Phase 0 review](../research/phase-0-final-review.md) · [Architecture](../architecture.md).

## Run the review

```sh
cd prototypes/design-lab
npm ci
npm run dev -- --port 4179 --strictPort
```

Open [the design lab](http://127.0.0.1:4179/). Choose a concept and view in the review strip. In the editor, switch all three toolbars on one sample. Try opening the Persian field report in the English UI, then switch the UI to Persian and open the English letter. In the library, **Settings → Visual identity** opens the marks, and **Settings → Preview first launch** opens the empty state. [Direct review links](../../prototypes/design-lab/README.md#direct-review-links) · [Design principles](design-principles.md) · [Visual identity](visual-identity.md) · [Design system](design-system.md).
