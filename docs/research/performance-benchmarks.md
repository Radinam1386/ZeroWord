# Performance benchmarks

## Phase 3 measurements

Chrome 158 on macOS 15.5 arm64, three fresh browser contexts per size. Each run used the source-built EigenPal 2.43.0 candidate and generated 10-, 50-, or 100-page bilingual corpus documents. These are medians in milliseconds. The benchmark reports the first usable edit after the actual edit and two animation frames. The 100-page fixture initially reports four pages while pagination completes in the background. The full-count measurement records the first observed expected page count.

| Pages | Ready | Full page count | First usable edit from open | First keystroke | Later keystrokes | Selection command | DOCX export | IndexedDB commit |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 341 | 346 | 406 | 40.1 | 31.1 | 0.4 | 48.0 | 1.1 |
| 50 | 439 | 462 | 644 | 40.2 | 31.2 | 0.4 | 60.8 | 1.1 |
| 100 | 508 | 643 | 928 | 356.9 | 31.2 | 0.5 | 68.8 | 1.9 |

The typing measurement includes two animation frames after the editor's painted content changes. Selection is a synchronous engine command to place a caret near the beginning. It does not measure pointer hit testing or selection across pages. IndexedDB commit timing is the lab checkpoint after serialization, excluding a debounce interval and later backup writes. Export size was 40,387, 50,069 and 62,223 bytes. The 100-page first input was 355–373 ms across all trials.

| Pages | Browser process RSS before open | RSS after open | RSS after editing and save | Added RSS after save |
| ---: | ---: | ---: | ---: | ---: |
| 10 | 953 MiB | 1,057 MiB | 1,087 MiB | 133 MiB |
| 50 | 962 MiB | 1,107 MiB | 1,228 MiB | 266 MiB |
| 100 | 967 MiB | 1,137 MiB | 1,340 MiB | 374 MiB |

RSS sums Chrome process-tree readings from `ps`; shared pages may be counted in multiple processes and later trials reused the browser process. It is a host-level comparison, not an editor heap measurement or a mobile/system requirements claim. [Raw measurements](../engineering/evidence/phase-3/performance.json), [reproduction harness](../../prototypes/docx-lab/qualify.mjs).

## Earlier measurements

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

## Phase 4 Alpha and candidate comparison

Chrome 158 on macOS 15.5 arm64, three separate browser contexts per size. The Alpha measurements use an actual library import, editor focus and edits, then a manual save and one timed autosave. The numbers are medians in milliseconds unless marked MiB.

| Alpha pages | Library startup | Import to editor ready | Full page count | First usable edit from import | Selection gesture | First / later input | Autosave | Serialize | Validate and commit |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 69 | 788 | 798 | 814 | 7.1 | 14 / 32 | 798 | 63 | 11 |
| 50 | 70 | 812 | 860 | 1,023 | 8.9 | 21 / 32 | 815 | 73 | 29 |
| 100 | 70 | 894 | 1,328 | 1,386 | 12.5 | 363 / 32 | 832 | 80 | 45 |

The selection measurement includes browser input and waiting for the actual DOM selection. Typing includes through two animation frames after the input appears. Autosave includes the 650 ms debounce. Manual save took about 123, 114, and 262 ms respectively. RSS sums Chrome processes. Before open and after save it was roughly 678 → 872, 688 → 1,026, and 694 → 1,159 MiB. Shared memory may be counted in multiple processes. The browser reused a process between context runs. The local Alpha entry chunk network time was about 1 ms and excludes parsing and evaluation. Startup verification asserts the dashboard initiates no editor or shaping resources in its document resource log. The service worker separately acquires those assets for offline use.

| Lab page count | Patched 2.43.0 ready / full / first edit / export | Published 2.44.0 ready / full / first edit / export |
| ---: | ---: | ---: |
| 10 | 314 / 322 / 388 / 50 | 358 / 362 / 431 / 51 |
| 50 | 424 / 442 / 621 / 58 | 458 / 473 / 648 / 63 |
| 100 | 482 / 844 / 872 / 67 | 495 / 676 / 963 / 73 |

The lab clock starts after its shell opens and differs from the app import clock. Earlier background pagination in the 100-page 2.44.0 run did not translate into an earlier usable edit. Browser timings vary with scheduling.

[Alpha harness](../../tests/alpha-performance.mjs), [Alpha raw measurements](../engineering/evidence/phase-4/alpha-performance.json), [2.43.0 raw measurements](../engineering/evidence/phase-4/engine-2.43-performance.json), [2.44.0 raw measurements](../engineering/evidence/phase-4/engine-2.44-performance.json).
