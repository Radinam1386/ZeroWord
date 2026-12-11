# ZeroWord DOCX compatibility prototype

An isolated browser experiment using the open-source EigenPal core and React adapter 2.43.0. It opens local DOCX bytes, mounts the paginated editing surface, and offers an edited DOCX download. The service worker intentionally uses a simple warm-cache strategy to test browser operation when the origin stops responding. Workspace persistence, production update handling and the final toolbar are outside the experiment.

## Reproduce

Requires Node.js 22.12+ or a supported newer version, npm, and Python 3 for the independent package comparison. The run recorded here used Node 24.15.0 on macOS 15.5 arm64.

```sh
cd prototypes/docx-lab
npm ci --ignore-scripts
npx playwright install chromium firefox webkit
npm run build
npm test
python3 check_docx.py
```

The browser smoke tests use a fresh loopback origin, reject external HTTP requests, pick files through the harness’s actual input, use the public editor API to position a selection, and supply text through the browser input event path. This exercises the editor’s text input and persistence. It bypasses keyboard navigation to locate the selection and does not simulate native input-method composition. The prior source bytes stay in place. Exports, screenshots and `smoke.json` are written to the ignored `results/` directory, which the verifier reads.

The independent checker exits nonzero when an invariant fails. The measured result contains two failures for edited Persian text. Run an individual browser with `npm test -- chromium`, `npm test -- firefox`, or `npm test -- webkit`. Use a fresh results directory when judging an isolated rerun.

For a manual preview with offline caching, use `npm run build` then `npx vite preview --host 127.0.0.1`. Open the sample, select and edit in the document, then download a copy. To exercise offline mode, first allow the service worker to control the page, reload online, and open the sample once so its editor assets and font are cached. Stop the origin server and try opening the warmed URL in a new tab in the same profile. The main-layer editing and export tests do not require a separate conversion service.

## Documents tested

- **[Metering pilot handover](public/fixtures/handover-fa-en.docx).** A project-authored operations report with Persian and English, an explicit A4 page setup, automatic overflow and an explicit page break, English identifiers and Western/Persian digits, ZWNJ, a right-to-left three-column table, a real PNG, a header, and a PAGE field. Its [generator](make_fixture.py) uses `python-docx` and Pillow. The checked-in sample is ready to use. SHA-256 `8239707329c3551084ab826c158ef084c4d86fcc8f2f2cc0e1d986064db5d99c`.
- **California Department of Rehabilitation’s Accessible Meeting Minutes Example.** A published two-page Letter document with headings, lists, links and page numbering. The lab downloads it outside the repository. SHA-256 `62ce605b3700410fa7ac18f99206cd437a0d35f81014c29533d85eaa6443a324`. [Publication page](https://dor.ca.gov/Home/AHM_Toolkit).

Enable the published-file scenario with the original selected at the local file input during the run.

```sh
curl -fL 'https://publicaccessstorage.blob.core.usgovcloudapi.net/publicsitefiles/DOR%20Documents/Disability%20Access%20Services/AHM%20Toolkit/Meeting%20Minutes%20%5BExample%5D_Final.docx' -o /tmp/zeroword-ca-meeting-minutes.docx
ZEROWORD_EXTERNAL_DOCX=/tmp/zeroword-ca-meeting-minutes.docx npm test
python3 check_docx.py --external /tmp/zeroword-ca-meeting-minutes.docx
```

The upstream Vazirmatn 33.003 regular TrueType file is distributed with the [OFL notice](public/fonts/OFL.txt). Its SHA-256 is `b69fd4c680b8f3f225feabcc655a2c585d97627b8f5f5c0f9985e894069f3a56`. [Font release](https://github.com/rastikerdar/vazirmatn/tree/v33.003).

## Recorded results

| Check | Chromium 159.0.8154.6 | Firefox 159.0 | WebKit 27.2 |
| --- | --- | --- | --- |
| Local file, keyboard input, download, reopen | Pass on both documents | Pass on both documents | Pass on both documents |
| A4 geometry and reflow | 794 × 1123 px, 3 → 5 pages | 794 × 1123 px, 3 → 5 pages | 794 × 1123 px, 3 → 5 pages |
| Visual and packaged media | Image rendered and byte hash preserved. Table cells, RTL table order flag, margins, header/footer text and page field preserved in XML. | Same | Same |
| Custom font | Engine reported shaped measurement and resolved the local Vazirmatn face. Calibri was missing. | Same | Same |
| A4 document with Persian replacement | Expected logical text and paragraph direction present. **Explicit run RTL flag absent on the replacement.** | Checked XML invariants passed, including explicit run RTL. | Expected logical text and paragraph direction present. **Explicit run RTL flag absent on the replacement.** |
| External and offline copies | Independent package comparison passed | Independent package comparison passed | Independent package comparison passed |
| Offline fresh tab after warming | Open, input and export passed | Open, input and export passed | Open, input and export passed |
| Capability detection | User-file picker, IndexedDB and OPFS present | IndexedDB and OPFS present. User-file picker absent. | IndexedDB and OPFS present. User-file picker absent. |

The expected Persian replace case is `بازگشت به سرویس` → `بازگشت به بهره‌برداری`. The specific semantic failure is the disappearance of `w:rPr/w:rtl` from the replaced run in Chromium and WebKit. All three kept the parent paragraph’s `w:bidi`. The independent check compares equivalent run text rather than requiring identical run splits or XML byte ordering.

Installed **Safari 18.5** was also exercised through its UI. Opening the mixed sample displayed three pages, and selection and paste replaced `West Wing` with `West Annex`. The exported file appeared in Safari’s downloads and passed the independent structure comparison for that edit. For a subsequent Persian selection using Safari’s accessibility-exposed text, paste modified the adjacent paragraph instead of the selected heading. Undo restored the heading and paragraph before export. Playwright’s separate WebKit build used an editor-model selection in the automated test. The browser prompt and download are evidence of a separate native path.

I rendered the original and Chromium-exported copies with LibreOffice and inspected all three A4 and two Letter pages in pairs. A4 remained approximately 595.3 × 841.9 pt, Letter 612 × 792 pt, with no material visual change beyond the requested text substitutions in those round-trips. The browser view itself differed from LibreOffice, including A4 title wrapping and the location of the following section. This evidence does not establish Microsoft Word parity, selection reliability with the native Persian input source, printing fidelity, font embedding, or performance on large documents. See the [Phase 0 findings](../../docs/research/summary.md).

## Final qualification

The [final review](../../docs/research/phase-0-final-review.md) supersedes the initial smoke results for acceptance. Run all browser tests from this directory. Generated corpus files, test output and built variants stay in the ignored `results/` directory.

```sh
python3 make_qualification_corpus.py  # python-docx and Pillow
npm ci --ignore-scripts
npx playwright install chromium firefox webkit
npm run build
node probe-rtl.mjs
node qualify.mjs corpus
node qualify.mjs storage
node qualify.mjs pdf               # installed Chrome print backend
node qualify.mjs benchmark         # installed Chrome and ps
python3 verify_qualification.py results/qualification
python3 inspect_pdf.py results/qualification/chrome-*.pdf   # pypdf
```

Set `ZEROWORD_EXTERNAL_DOCX` to the published California DOR fixture above to add its policy check. The original academic, register, business and unsupported fixtures are deterministic in content. Generated ZIP timestamps can differ. The reproduction scripts distinguish a DOM/input probe, a clipboard injection, the installed Safari workflow, and the standalone PDF comparison. Reports are not equivalent to a cross-platform browser support declaration.

To reproduce the narrow candidate without modifying the npm-installed engine or changing its default:

```sh
lab_dir="$(pwd)"
git clone --branch v2.43.0 --depth 1 https://github.com/eigenpal/docx-editor.git /tmp/zeroword-eigen-v243
cd /tmp/zeroword-eigen-v243
git rev-parse HEAD    # a3be68083166340ee50fbfe9718b838835cc013a
git apply "$lab_dir/eigenpal-rtl-replacement.patch"
bun install --ignore-scripts --frozen-lockfile
bun run --filter '@docx-editor.dev/i18n' build
bun run --filter '@docx-editor.dev/core' build
cd "$lab_dir"
ZEROWORD_EIGEN_BUILD=/tmp/zeroword-eigen-v243/packages/core/dist npm run build -- --outDir results/patched-dist
ZEROWORD_DIST=results/patched-dist ZEROWORD_RTL_RESULTS=results/rtl-patched node probe-rtl.mjs
ZEROWORD_DIST=results/patched-dist node qualify.mjs corpus
ZEROWORD_DIST=results/patched-dist node qualify.mjs storage
ZEROWORD_DIST=results/patched-dist node qualify.mjs pdf
ZEROWORD_DIST=results/patched-dist node qualify.mjs benchmark
```

The OpenDoc fallback harness expects a local mirror. Copy the full `webapp/` directory and root `sample.docx` from OpenDoc commit `106345bc5d5f2ac370d2ad4eafa360400911b759`. Place the matching stamped deployment’s `editor.html`, `pkg/casual_doc_wasm.js` and `pkg/casual_doc_wasm_bg.wasm` into that root. The tested HTML carried asset version `106345bc5d5f`. The hosted deployment is mutable, so use artifacts from the same commit, rather than substituting a later deployment. The test did not require a repository copy of the vendor’s 25 MB binary.

| Artifact | SHA-256 |
| --- | --- |
| `casual_doc_wasm.js` | `3fa9220f80d7ccf2c3d4f53394be2e6c0b0e509e28af208808dd4bdbfe0d9e6b` |
| `casual_doc_wasm_bg.wasm` | `988745ab107a963c0f54d2be81329cfd4ae8916336eb97b7275ac8d97f96b1ec` |

```sh
ZEROWORD_OPENDOC_WEB=/tmp/zeroword-opendoc-public node qualify-opendoc.mjs
python3 verify_qualification.py results/opendoc
```

Set `ZEROWORD_OPENDOC_BENCH=1` for the one-trial long-document fallback procedure.

The expected result includes reported failures. The source-built EigenPal probe still reproduces Firefox partial input and injected paste failures. Independent OpenDoc XML checks flag changed run direction and package contents. Safari print can be exercised using `npx vite preview --host 127.0.0.1` and **Print document** → **PDF** in installed Safari. Chromium's test command uses its local print pipeline and writes the generated PDF to the lab results folder.

The eligibility check handles the demonstrated synthetic inputs plus the published file. It is an experiment for preserving original bytes and refusing unsupported edits. The print surface, workspace schema, autosave timer, fault injection and backups are qualification fixtures, independent of production app design. [Pinned OpenDoc source](https://github.com/CasualOffice/opendoc/tree/106345bc5d5f2ac370d2ad4eafa360400911b759).

## Phase 3 candidate and print regression

Run from `prototypes/docx-lab`. Use the original, reproducible bilingual handover in `public/fixtures/` and generate the additional Persian academic, equipment register, Letter memo, unsupported, and benchmark files with `make_qualification_corpus.py`. The patched Core and the React adapter stay pinned at 2.43.0. A clean lab dependency install supplies the package entry points and the platform-specific Vite binding.

```sh
lab_dir="$(pwd)"
python3 make_qualification_corpus.py
npm ci --ignore-scripts
npx playwright install firefox webkit
upstream_dir="$(mktemp -d)/eigenpal"
git clone --branch v2.43.0 --depth 1 https://github.com/eigenpal/docx-editor.git "$upstream_dir"
cd "$upstream_dir"
test "$(git rev-parse HEAD)" = a3be68083166340ee50fbfe9718b838835cc013a
git apply "$lab_dir/eigenpal-rtl-replacement.patch"
bun install --ignore-scripts --frozen-lockfile
bun run --filter '@docx-editor.dev/i18n' build
bun run --filter '@docx-editor.dev/core' build
cd "$lab_dir"
ZEROWORD_EIGEN_BUILD="$upstream_dir/packages/core/dist" npm run build -- --outDir results/phase3-before
ZEROWORD_PHASE3_BASELINE=1 ZEROWORD_DIST=results/phase3-before ZEROWORD_RESULTS=results/phase3-baseline node phase3-regression.mjs firefox
# The baseline test above fails on the partial edit.
git -C "$upstream_dir" apply "$lab_dir/eigenpal-composition-fragment.patch"
cd "$upstream_dir"
bun run --filter '@docx-editor.dev/core' build
cd "$lab_dir"
ZEROWORD_EIGEN_BUILD="$upstream_dir/packages/core/dist" npm run build -- --outDir results/phase3-dist
export ZEROWORD_DIST=results/phase3-dist
ZEROWORD_RESULTS=results/phase3-regression node phase3-regression.mjs
python3 verify_qualification.py --phase3-edits results/phase3-regression
ZEROWORD_RTL_RESULTS=results/phase3-rtl node probe-rtl.mjs chrome firefox webkit
ZEROWORD_RESULTS=results/phase3-corpus node qualify.mjs corpus chrome firefox webkit
python3 verify_qualification.py results/phase3-corpus
ZEROWORD_RESULTS=results/phase3-storage node qualify.mjs storage chrome firefox webkit
ZEROWORD_PRINT_MODE=baseline ZEROWORD_RESULTS=results/phase3-pdf-before node qualify.mjs pdf chrome
ZEROWORD_RESULTS=results/phase3-pdf node qualify.mjs pdf chrome
python3 inspect_pdf.py --phase3-sheets results/phase3-pdf/chrome-*.pdf
ZEROWORD_RESULTS=results/phase3-performance node qualify.mjs benchmark chrome
```

The Phase 3 run reported failures in Firefox's synthetic clipboard path. The Phase 4 harness explicitly supplies that data and retains the original constructor behavior in a separate diagnostic. Use `npx vite preview --outDir results/phase3-dist --host 127.0.0.1 --port 4188` and open `http://127.0.0.1:4188/preview.html` for editing. For native print, open `/` on that origin, open the sample, choose **Print document**, then save to PDF. Use `/?print=baseline` to compare the original print rules. The sheet checker covers geometry and content presence. Read the text in a PDF reader and inspect it with both pypdf and Poppler for the separate extraction gate. [Phase 3 findings](../../docs/engineering/phase-3-review.md), [native verification steps](../../docs/research/rtl-validation.md#phase-3-manual-verification).

## Phase 4 focused regressions

With the patched build from above selected via `ZEROWORD_DIST`, run `node phase4-clipboard.mjs chrome firefox webkit` for the event-constructor and real shortcut traces. The separate `clipboard-fixture.mjs` adapter supplies explicit data to the existing synthetic tests so the assertions continue checking copy, replacement, Unicode and Undo.

Run `node phase4-pdf.mjs` to produce the fixed, reordered-footer and labeled-paragraph PDFs. Compare actual page geometry and text with `inspect_pdf.py`, Poppler's `pdfinfo` and `pdftotext -layout`. Keep the original and modified builds in different output directories when comparing results.

For the 2.44.0 comparison, copy this lab and `src/ui/tokens.css` to the same relative paths inside a temporary folder. Exclude `node_modules`, `dist` and prior reports. Generate the same corpus there, install Core and React with exact version `2.44.0` in that copy, and build without `ZEROWORD_EIGEN_BUILD`. Run the same `phase3-regression.mjs`, `probe-rtl.mjs`, `qualify.mjs corpus`, `qualify.mjs benchmark chrome`, and independent package verification. The Phase 4 regression for the published 2.44.0 remains red for partial Firefox composition. [Version decision](../../docs/research/engine-qualification.md#phase-4-version-decision).
