# Persian and bidirectional editing

The qualification exercised a Persian academic report, a bilingual operations handover and a Persian equipment register with a right-to-left table. The documents contain mixed headings, Persian and ASCII digits, punctuation, ZWNJ, a numbered Persian list, dissimilar font runs, and LTR identifiers in RTL paragraphs.

| Editing path | Baseline EigenPal 2.43.0 | Source-built candidate | Scope |
| --- | --- | --- | --- |
| Chrome and WebKit, full RTL heading by input event | **FAIL.** Expected text remained but explicit `w:rtl` disappeared. | **PASS.** Text and explicit RTL flag survived save and reopen. | Model selection plus the browser input-event path. Installed Chrome, Playwright Chromium and WebKit. |
| Chrome and WebKit, full RTL heading by injected plain paste | **FAIL.** Text survived, run flag disappeared. | **PASS.** Run flag survived. | Synthetic event entered the editor's actual clipboard handler. |
| Chrome and WebKit, replace only the last Persian word | **PASS** | **PASS** | Partial selection kept the existing run. |
| Editor Replace command, full RTL heading | **PASS** | **PASS** | Programmatic replacement with an exact engine match. |
| Firefox full RTL range using Playwright text insertion | **PASS** | **PASS** | Firefox emitted composition events. |
| Firefox partial RTL range using Playwright text insertion | **FAIL** | **FAIL.** The saved heading was empty. | Model range and simulated composition path. A real Persian input-source reproduction is required. |
| Firefox injected plain paste | **FAIL** | **FAIL.** The heading was unchanged. | Native Firefox clipboard behavior is unverified. |
| DOM range over painted spans | Verified input path reproduced run loss | **PASS** on the targeted full-heading case | The probe resolves both DOM span endpoints and sends text through the browser input path. |
| Installed Safari 18.5, AX selection | **FAIL** | **UNVERIFIED** with the candidate inside installed Safari | Safari exposed the wrong range to the AX-based tool before editing. |
| Installed Safari 18.5, keyboard operations inside a mixed paragraph | **PASS** on the exercised Latin fragment | **UNVERIFIED** with the candidate inside installed Safari | Set a known `West Wing` selection, used Right and Shift-Left to select its final `g`, pasted `e`, observed `West Wine`, and undid to the exact original. |

## Safari boundary

Before paste, the AX-based selection for `بازگشت به سرویس` was:

```text
زگشت به سرویس
ب
```

The suffix came from the following paragraph. The prior wrong-paragraph edit followed an incorrect selection. Native keyboard operations in the separate verified selection worked. The result does not establish that pointer selection succeeds for Persian text or whether the underlying AX issue occurs with VoiceOver. Coordinate input on this host could not target the Safari window, so the pointer scenario remains unverified.

## Structure and remaining edit tests

The patched browser-output comparator passed on the academic and register fixtures for exact logical body text, positions of RTL paragraphs, RTL run text by tested selection, repeat-header and table structure, section setup, page fields and image hashes. Representative mixed punctuation, dates, digits and ZWNJ were preserved through these saves. Visual flow also depends on font attributes and measured geometry.

In the final browser run, all three engines passed expected arrow directions, Backspace and Forward Delete on a unique Persian heading, and restoration by undo. The mixed-run Latin scenarios also passed keyboard navigation, deletion, undo and redo. Chrome and WebKit passed the injected copy/paste path for the Latin fragment and a Persian phrase containing ZWNJ. Firefox's injected copy returned empty text in both cases. Test the live Persian input source, ZWNJ-adjacent deletion, selections crossing line/page boundaries, real Firefox clipboard and composition, and VoiceOver before accepting a production browser range. [Reproduction commands](../../prototypes/docx-lab/README.md#final-qualification), [precise cause and patch](engine-qualification.md).
