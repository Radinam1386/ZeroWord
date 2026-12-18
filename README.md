# ZeroWord

ZeroWord is a local-first, open-source document workspace. The application foundation manages source DOCX files in English or Persian and runs offline after installation. Document content editing and PDF output remain subject to engine qualification.

## Development

Requires Node.js 24 and npm.

```sh
npm ci
npm run dev
```

For offline testing, run `npm run build` then `npm run preview`. Open the loopback address shown by Vite. ZeroWord stores files in the browser profile for that origin. Use **Settings → Download workspace backup** for a portable copy.

## Developer Alpha

The opt-in Alpha integrates editing into the application with a separate local workspace. It requires Bun and Git to build the pinned editor once.

```sh
npm run setup:alpha
npm run build:alpha
npm run preview:alpha
```

Open [ZeroWord Developer Alpha](http://127.0.0.1:4188/) and choose **New document** or **Open Alpha sample**. See the [Phase 5C review](docs/engineering/phase-5c-review.md), [Phase 5B review](docs/engineering/phase-5b-review.md), [Phase 5A review](docs/engineering/phase-5a-review.md), [Phase 4.1 validation](docs/engineering/phase-4.1-review.md), and [macOS testing checklist](docs/engineering/manual-alpha-testing.md).

- [Phase 2 review and screenshots](docs/engineering/phase-2-review.md)
- [Application structure](docs/engineering/application-foundation.md)
- [Storage and backups](docs/engineering/storage-model.md)
- [Tests and CI](docs/engineering/testing-strategy.md)
- [Obsidian design system](docs/design/design-system.md)
- [Editor qualification](docs/research/phase-0-final-review.md) and [isolated lab](prototypes/docx-lab/README.md)

[MIT license](LICENSE) · [Third-party notices](public/notices.txt)
