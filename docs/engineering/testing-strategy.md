# Testing strategy

Install dependencies and pinned browser engines from the repository root.

```sh
npm ci
npm run lint
npm run notices -- --check
npm run build
npx playwright install chromium firefox webkit
npm test -- chromium
npm test -- firefox
npm test -- webkit
```

Use `npm test -- chrome` to exercise installed Chrome. The test runner launches a development server for storage tests and serves the production bundle for real UI and offline checks. Supply `ZEROWORD_DEV_URL` and `ZEROWORD_URL` to reuse running servers. Set `ZEROWORD_SCREENSHOTS` to capture a workflow. Each run isolates browser data. The Chrome/Chromium restart check uses a temporary persistent profile that it removes after verification.

| Scope | Evidence |
| --- | --- |
| Application | Hash navigation, mixed-script import through picker and drag/drop, folders, rename, move, favorites, recents, search, filter and view persistence |
| Preferences and accessibility | Light/dark switching, English and Persian UI, reduced motion and document defaults after reload, command dialog and keyboard resizing. Chrome runs axe on representative English light and Persian dark views. |
| Data integrity | Original download SHA-256, stale revision rejection, simulated interruption and quota failure after staging, v1 to v2 preferences migration, untouched original and recovery pointer |
| Backup and recovery | ZIP manifest, exact source hash, corrupt checksum rejection, non-destructive restore, trash restoration and confirmed deletion |
| Offline | Fresh tab with network disabled, locally stored roster, folder create/reload, lazy file view and exact original download. Chrome/Chromium also exercise an incomplete and a completed worker update under a deployment subpath. |
| Installed Safari | Separate interactive check of native picker, a real DOCX import, read-only route, refresh and Persian dark settings. Playwright WebKit supplies automated engine coverage. |
| Editor | Existing pinned engine probes, corpus comparator and PDF inspection run independently. Workspace success carries no editor qualification. |

CI runs the Chromium, Firefox and WebKit matrix with read-only repository permissions. The workflow is stored in the repository so it can run on pushes and pull requests. [CI workflow](../../.github/workflows/ci.yml) · [Engine reproduction](../../prototypes/docx-lab/README.md#final-qualification).

A measured loopback startup or import is a development observation. Publish production thresholds only after larger libraries, low-memory hosts, supported real browsers and storage pressure have been characterized.
