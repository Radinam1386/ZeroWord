# ZeroWord design lab

An isolated React, strict TypeScript and Vite prototype for the Phase 1 design review. Its contents and changes are session previews.

## Run locally

Use Node.js 22.12+ or 24 and npm.

```sh
cd prototypes/design-lab
npm ci
npm run dev -- --port 4179 --strictPort
```

Open [the design lab](http://127.0.0.1:4179/). The review strip switches concept, Library/Editor, toolbar, appearance and English/Persian UI. Change the UI language and open an opposite-direction document to review independent direction. In the library, **Settings → Visual identity** opens the icon studies. **Settings → Preview first launch** shows an empty workspace.

## Direct review links

- [A · Editorial Luxury library](http://127.0.0.1:4179/?concept=a&theme=light) and [Hybrid editor](http://127.0.0.1:4179/?concept=a&theme=light&view=editor)
- [B · Modern Professional library](http://127.0.0.1:4179/?concept=b&theme=dark) and [Adaptive editor](http://127.0.0.1:4179/?concept=b&theme=dark&view=editor)
- [C · Native Elegance library](http://127.0.0.1:4179/?concept=c&theme=light) and [Ribbon editor](http://127.0.0.1:4179/?concept=c&theme=light&view=editor)
- [Persian manuscript in an English interface](http://127.0.0.1:4179/?concept=b&view=editor&doc=tehran&ui=en&theme=light)
- [English letter in a Persian interface](http://127.0.0.1:4179/?concept=a&view=editor&doc=letter&ui=fa&theme=light)
- [First launch](http://127.0.0.1:4179/?concept=c&start=empty)

The initial URL accepts `concept=a|b|c`, `view=dashboard|editor`, `theme=light|dark|system`, `toolbar=ribbon|adaptive|hybrid`, `ui=en|fa`, `doc=quiet|tehran|field|letter|studio|brief` and `start=empty`. Toolbar choice is independent of concept after manual selection. An untouched toolbar selector follows the concept's suggested default.

## Checks and boundaries

```sh
npm run build
npm run qa
npx playwright install chromium webkit
npm run qa -- --webkit --zoom
npm run qa -- --capture
```

Run browser checks while the dev server is listening. The suite uses installed Chrome, and optional flags add Playwright WebKit and browser tab zoom in bundled Chromium. The zoom test uses a throwaway local extension and profile. Set `ZEROWORD_URL` to test another localhost port. Capture writes to `docs/design/screenshots/obsidian`. Use `ZEROWORD_DRAFT_SHOTS` for an alternate capture directory.

The file chooser displays the selected DOCX filename without reading its contents. Export presents a dialog and generates no file. The editor renders authored sample pages with fixed A4 or Letter geometry, in-memory formatting, first-paragraph selection formatting and literal replace-all. Freeform editing, document reflow, native input, persistence and production file I/O belong to later qualification. Independent file previews stay outside the workspace list. Fonts and the sample image load locally.

Application code is MIT. React, Radix and Vite are MIT, Lucide is ISC, TypeScript and Playwright are Apache-2.0, and the development-only axe-core is MPL-2.0. Latin fonts and Vazirmatn use the SIL Open Font License. Font notices ship in `public/fonts`. The workspace has no runtime integration with an AI service. See the [Phase 1 design review](../../docs/design/phase-1-review.md) for the comparison, evidence and approval decisions.
