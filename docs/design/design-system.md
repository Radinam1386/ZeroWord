# ZeroWord design system

## Tokens and theme hierarchy

**Obsidian** is the shared interface palette for all three concepts and toolbar variants. [tokens.css](../../prototypes/design-lab/src/tokens.css) defines the semantic roles in both themes. System appearance follows the browser's color scheme. The same role names apply to the dashboard, editor and portal surfaces.

| Foundation role | CSS token | Light | Dark |
| --- | --- | --- | --- |
| Background | `base` | `#F4F4F5` | `#141416` |
| Surface | `surface` | `#FFFFFF` | `#1D1D21` |
| Sidebar | `pane` | `#EBEBEE` | `#26262B` |
| Primary / accent | `accent` | `#303036` | `#BDBDCB` |
| Selection | `accent-wash` | `#E7E7EA` | `#26262B` |
| Primary text | `ink` | `#18181B` | `#DBDBE4` |
| Border | `line` | `#DADAE0` | `#34343C` |

| Derived role | CSS token | Light | Dark |
| --- | --- | --- | --- |
| Secondary text | `muted` | `#51515C` | `#ADADBA` |
| Quiet text | `faint` | `#60606C` | `#A2A2B1` |
| Raised surface | `raised` | `#FFFFFF` | `#2B2B32` |
| Canvas behind the page | `canvas` | `#E2E2E7` | `#18181C` |
| Hover / press | `hover` / `pressed` | `#E0E0E6` / `#D8D8E0` | `#303037` / `#393941` |
| Accent text and fill states | `on-accent` / `accent-hover` / `accent-pressed` | `#FFFFFF` / `#414148` / `#232329` | `#232329` / `#D0D0DC` / `#ACACBC` |
| Structural edge / input edge | `line-strong` / `control-line` | `#B6B6C1` / `#858591` | `#4A4A55` / `#747482` |
| Selected control / state edge | `selected-control` / `state-edge` | `#FFFFFF` / `#727281` | `#313139` / `#9A9AAA` |
| Keyboard focus | `focus-ring` | `#4E4E5E` | `#D0D0E0` |
| Disabled label / fill | `disabled-ink` / `disabled-fill` | `#696975` / `#ECECF0` | `#9B9BA8` / `#303037` |
| Chrome text selection / scrollbar thumb | `text-selection` / `scrollbar-thumb` | `#D9D9E3` / `#7D7D8A` | `#474753` / `#9191A1` |
| Modal overlay | `scrim` | `#18181B66` | `#0D0D10A8` |
| Success | `success` | `#226448` | `#91D4B0` |
| Warning | `warning` | `#80521A` | `#EAC28A` |
| Error or destructive action | `danger` | `#A02E37` | `#F3A5AB` |
| Information | `info` | `#365B87` | `#ADC9F2` |

`accent-ink` follows `accent`. Window, thumbnail, sheet and popup shadows have neutral theme-matched recipes. A preview's paper, body ink, table styles and deliberate document colors belong to the document layer. Its temporarily selected text uses a fixed paper-safe highlight in both appearances.

| Area | Values in the lab | Use |
| --- | --- | --- |
| Typography | 11–14 px chrome, 15–21 px secondary headings, 31–44 px dashboard titles, proportional manuscript type | DM Sans for Latin chrome, Newsreader for editorial and English document type, Vazirmatn for Persian |
| Spacing | 4 / 8 / 12 / 16 / 20 / 24 / 32 px base steps, plus responsive page insets | Related items use tighter gaps than cross-section spacing |
| Radii | 7 px controls, 8–12 px containers, 16 px native window | Use 1 px on paper; keep small segment corners inside their outer track |
| Elevation | Flat base and pane, one sheet shadow, one popup shadow | Use borders for most grouping. Reserve raised shadows for paper and temporary overlays. |
| Controls and icons | 34 px default, 28–32 px dense chrome, 38 px search, 15–18 px icons | Pair icon-only button labels with their keyboard-focus targets. |
| Motion | 120 ms hover/selection, 165 ms entrance with ease-out, 0 ms under reduced motion | Short menu and document entrances, scroll to a chosen page, immediate focus and theme changes |

## Components and states

| Component | Available in the prototype |
| --- | --- |
| Button and icon button | Primary, secondary, quiet, destructive menu item, disabled, hover, pressed and focus-visible. Icon buttons expose names and native title tooltips. |
| Input, search and select | Labeled native inputs, search fields with “no results”, select controls for filters/formatting and range controls for widths, zoom and line spacing. |
| Menus and dialogs | Selective Radix use for keyboard navigation, dismissal, modal focus and portal positioning. The app owns the active action, labels and focus return. |
| Tabs and segmented controls | Buttons expose pressed state in labeled groups. Visible labels and focus order persist across toolbar changes. |
| Sidebars and panels | Workspace navigation, document outline, page thumbnails and resize handles with pointer and arrow-key support. Inspector exposes explicit context selection and an Object/Document switch. |
| Document cards and lists | Shared miniature pages from real sample text, metadata, item menu and visible selection in a preview-led list. |
| Toolbar and command layer | Three toolbar organizations, reusable formatting controls, contextual formatting on selection and a command dialog with search and arrow/Enter navigation. |
| Feedback and empty states | Toasts announce updates, dialogs describe simulated actions, blank and no-match states supply relevant actions or guidance. |

## Accessibility and internationalization

The [browser QA suite](../../prototypes/design-lab/README.md#checks-and-boundaries) checks foundation values across all concepts, text and control contrast in both themes, keyboard focus, and the same authored colors before and after a system appearance change. Browser-native tooltips follow the platform presentation. The lab has no loading screen to theme.

Aim for WCAG AA with at least 4.5:1 for ordinary text and 3:1 for large text and meaningful control indicators. Maintain visible, unclipped focus. Keep interactive targets at least 24 by 24 CSS px unless an applicable exception exists. Provide a clear accessible name as well as a visible label when the label would otherwise be absent. Use the current state programmatically and visibly. The dark selection fill and sidebar intentionally share a palette value. An edge indicates the current row, segmented options retain a selected surface and edge, and checked menu items keep their checkmarks. Reserved feedback colors carry a label or icon. Disabled controls retain native disabled semantics and use explicit ink and fill values.

Direction belongs on the interface root and on every sample paper independently. Prefer `inline` and `block` properties and retain native reading direction for numeric inputs, tool shortcuts and isolated text fragments. Check keyboard navigation, larger text, logical start/end icons, approved Persian wording and screen-reader behavior throughout further design work. [WCAG 2.2](https://www.w3.org/TR/WCAG22/), [W3C guidance on inline bidi markup](https://www.w3.org/International/articles/inline-bidi-markup/).

The shared components and label pairs are scoped to exploration. Maintain a proper translation inventory, keyboard interaction specification and reusable accessible primitives if the approved direction moves to production.
