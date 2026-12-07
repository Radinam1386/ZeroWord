# Performance benchmarks

**PARTIAL.** The patched candidate is responsive after pagination in a controlled, text-heavy macOS Chrome workload. At first-edit time, long documents can expose a partial page count and incur an input-latency spike when editing overlaps pagination. The evidence supports a progress/readiness distinction. It does not set a cross-platform performance guarantee.

## Method

The standalone lab generated deterministic mixed Persian-English bundles intended to fill 10, 50 and 100 A4 pages. Each record starts at an authored page break. A separate overflow exercise used an ordinary paragraph. The reference machine ran macOS 15.5 arm64 and installed Chrome 158.0.8127.108. Use the same source-built EigenPal 2.43.0 patch and same local font in repeated runs.

The instrumented harness opened each DOCX in a fresh context, timed local file selection to editorial readiness, recorded the first available and eventual page counts, placed a caret before input, ran eight real browser keystrokes, and timed DOCX serialization from the editor. Input duration runs from the browser input event to DOM update and two animation frames as a paint proxy. The browser process tree’s sampled RSS was obtained via Chrome DevTools Protocol process IDs and `ps`. Measurements report sums at defined sampling points and may count pages shared by Chrome processes. They are not peak or incremental per-document memory allocations. Browser process reuse and context startup make the RSS deltas more informative than the absolute values.

## Three trials per size, input after full pagination

Times in milliseconds. Input p95 uses the 24 samples per size. Median RSS is rounded to MiB.

| Nominal pages | First reported pages | First editable median | All pages median | Input p95 | Export median | RSS rise at complete open, median | End total RSS, median |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 10 | 346 | 347 | 36.4 | 47.3 | 92 | 1,036 |
| 50 | 50 | 440 | 459 | 43.4 | 61.2 | 136 | 1,119 |
| 100 | 4 | 505 | 604 | 35.3 | 70.7 | 171 | 1,241 |

All three document families reached the intended page count and held it over the eight small keystrokes. The corresponding saved file sizes were about 40, 50 and 62 KB because the test is text-heavy and compresses well.

## Editing as soon as the first page was ready

A separate three-trial run performed its first edit without waiting for full pagination. P95 input duration was 42.3 ms at 10 pages, 46.1 ms at 50 pages, and 159.9 ms at 100 pages. The maximum measured input durations at 50 and 100 pages were 156.7 ms and 167 ms respectively. The 100-page progress placeholder initially exposed only four pages in each trial and reached 100 after normal editing. Avoid publishing a final page count or enabling print until layout is complete.

The late-start workload stayed within the 100 ms p95 responsiveness target proposed during the first review. The early-start 100-page workflow exceeded it. The trials did not stress embedded assets, massive paste, rapid scrolling, simultaneous documents, weaker hardware, native Safari, or other operating systems. Verify these separately before setting supported file-size and memory budgets. The working 10-page LibreOffice conversion also produced 10 pages. Word is unavailable on the reference host.

```sh
ZEROWORD_DIST=results/patched-dist node qualify.mjs benchmark
```

The runner writes trial-level timing and memory samples in `results/qualification/performance.json`. [Lab setup](../../prototypes/docx-lab/README.md#final-qualification).

## OpenDoc fallback

A single installed Chrome trial of the same files reported 10, 50 and 100 pages and successfully inserted and saved a sample Persian edit in each. The editor's accessible view exposed target text after 170, 263 and 298 ms. The page-label check completed after 263, 478 and 453 ms. These are sample-level signals only. The OpenDoc probe had a different readiness event, no comparable input-to-paint or memory sample, and no separate full-fidelity structural pass for those large outputs. It does not change the fallback decision. [OpenDoc comparison](engine-qualification.md#opendoc-fallback).
