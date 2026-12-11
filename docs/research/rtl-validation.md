# Persian and bidirectional editing

## Phase 4 input and selection

Firefox 159 discards `ClipboardEventInit.clipboardData` when the test constructs a clipboard event, including outside the editor handler. Chrome and WebKit retained the object. Assigning the fixture DataTransfer directly to the synthetic event exercised the same handler with actual data and fixed both exact-copy and replacement probes. The original constructor discrepancy is preserved by a dedicated diagnostic. In a separate keyboard trial, Firefox emitted trusted copy and paste events for a textarea control and the editor; the pasted Persian input matched `گیت‌وی اصلی` including U+200C. Versions 2.43.0 and 2.44.0 behaved the same on that clipboard check. The result qualifies the automated browser keyboard path. Native Firefox, macOS input sources and input method composition still need the manual run. [Firefox constructor issue](https://bugzilla.mozilla.org/show_bug.cgi?id=2027025), [clipboard trace](../engineering/evidence/phase-4/clipboard-2.43.json).

An integrated save immediately after Firefox composition initially observed the old workspace head while input was still visible on the surface. The engine coalesces some composing text before emitting a model change. The Alpha's explicit Save now asks the serializer to land pending input before evaluating the resulting edit counter. The test verifies the serialized text and head immediately after Save.

Integrated Safari 18.5 loaded the bilingual sample, exposed the outline and displayed the Persian content. Asking Accessibility to select the page 2 heading visibly highlighted a character in the following paragraph. The request used the engine's rendered content area through macOS Accessibility. The result confirms the failure can occur in the integrated canvas before an edit. It does not identify whether the engine's AX text offsets, Safari's raw offset conversion, or the interaction bridge caused it. No replacement was made at the wrong range. Physical trackpad selection and VoiceOver still need human verification. [Steps and expected values](../engineering/manual-alpha-testing.md#please-run-these-native-checks).

## Phase 3 RTL results

| Path | Result | Observation |
| --- | --- | --- |
| Chrome 158, Firefox 159 and WebKit 27.2, automated partial edit | **PASS** | Replacing only `سرویس` or `بازگشت` preserves the rest of the heading. One Undo restores it and one Redo returns the edit. The saved copy reopens and the source bytes are unchanged. |
| Independent DOCX round-trip | **PASS** for the exercised edits | Combined logical RTL run text, paragraph bidi flags, table direction and the unchanged text containing Persian/Latin digits, punctuation and ZWNJ matched expectations in the independent package checks. |
| Firefox injected clipboard | **FAIL** in the harness | The direct text-paste probe makes no change. The corpus clipboard-data probe sees an empty string for English and Persian. Native clipboard remains **UNVERIFIED**. |
| Installed Safari 18.5, Persian pointer and native paste | **PASS** for sampled ranges | Drag selected the whole heading and then only `سرویس`. Pasting `بهره‌برداری` produced exactly `بازگشت به بهره‌برداری` with the next paragraph intact. Undo restored the heading. |
| Installed Safari 18.5, keyboard and copy/paste | **PASS** for sampled ranges | Two Shift–Right presses from the visual left edge selected `یس`. Copying the full heading and pasting over the last word produced `بازگشت به بازگشت به سرویس`. Undo restored it. |
| Installed Safari 18.5, mixed direction | **PASS** for sampled pointer range | Pointer drag across Persian and English runs selected `گیت‌وی اصلی با شناسه GW-42 (West Wing) هر پنج دقیقه` with intact punctuation and ZWNJ. Cross-line or separate character-style boundaries remain unverified. |
| Installed Safari 18.5, Accessibility | **FAIL** | Requested `بازگشت به سرویس`. Selected `زگشت به سرویس` followed by a newline and `ب` from the next paragraph before any edit. No edit was applied to that range. The test used Accessibility selection and did not run VoiceOver. |
| Physical trackpad, VoiceOver, native Persian Firefox input | **UNVERIFIED** | The Safari drag used the native pointer API. The installed Firefox control session did not complete. Direct Unicode insertion and clipboard transfer do not cover the macOS input source. |

[Focused regression evidence](../engineering/evidence/phase-3/editor-regression.json), [OOXML standard, Part 1](https://ecma-international.org/publications-and-standards/standards/ecma-376/).

### Phase 3 manual verification

1. Run the patched lab build from its README and open the sample in installed Firefox. Switch macOS to a Persian input source. In the heading on page 2, drag over just `سرویس` and type a replacement using the input source, with and without a ZWNJ. Repeat on `بازگشت` and with a reversed drag. If the source commits one key at a time, record that event path alongside the automated composition case. Check the full heading and the following paragraph, then Undo, Redo, Download DOCX copy and reopen. Cancel an active composition where the input source supports cancellation and check that the old heading remains complete.
2. In Firefox, select the mixed phrase on page 1. Use Command–C and Command–V to paste into the same document, then compare the whole logical phrase including parentheses and ZWNJ. Verify cut, Undo and copy download. Record whether the system clipboard holds the exact text and whether only the selected range changed.
3. In installed Safari, repeat the page 2 drag with a physical trackpad. Select from Persian through `GW-42 (West Wing)` on page 1 from both ends and extend with Shift–Left/Right. Apply Bold to the English substring, then extend a selection from the Persian substring across that boundary. Compare clipboard contents before editing. Replace and export a copy only when the selected text is exact.
4. With VoiceOver on in installed Safari, interact with **Document content**, navigate to the same heading, select it and read the selected text back. Compare both ends to the expected range and verify the following paragraph stays outside it. If the selection is correct, repeat with the mixed phrase and one copy, replacement and Undo. If the endpoints differ, record the selected text and stop before applying a replacement.

## Historical Phase 0 matrix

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
