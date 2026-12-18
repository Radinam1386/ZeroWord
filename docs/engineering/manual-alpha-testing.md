# Test the ZeroWord Alpha on macOS

## Open the app

Open [ZeroWord Developer Alpha](http://127.0.0.1:4188/) in Chrome, Firefox or Safari. The header should say **Developer Alpha**. **Open Alpha sample** on the empty library or in the command palette creates a fresh copy of the bilingual handover.

To start the app yourself from the repository root, use Node, npm, Git and Bun.

```sh
npm ci
npm run setup:alpha
npm run build:alpha
npm run preview:alpha
```

Setup builds the pinned EigenPal source with the recorded local patches. The server binds to localhost. Use the same address each time to reopen the same workspace. Preferences, imported sources, saved revisions and backups have an Alpha scope. A normal `npm run build` builds the existing read-only workspace. For offline testing, use the built preview above and wait for **Preferences → Offline installation → Ready**.

## Sample documents

| What to try | File or action | What to expect |
| --- | --- | --- |
| Valid blank | **New document**, type a title, then **Create DOCX** | One editable A4 page by default. Change the default size or direction in Preferences before creating another document. |
| English business | `business-en-letter.docx` | Two landscape Letter pages, a heading, and an external hyperlink. |
| Persian academic | `academic-fa.docx` | Persian font, heading, list, and a mixed dataset identifier. |
| Mixed text, tables and images | **Open Alpha sample**, or import [handover-fa-en.docx](../../prototypes/docx-lab/public/fixtures/handover-fa-en.docx) | Three A4 pages with Persian and English, an equipment table and a diagram. |
| Multipage | `register-fa-en.docx` | Six A4 pages in the engine, repeating table headings and a diagram. |
| Unsupported | `unsupported-review.docx` | Editable surface is unavailable. **Download original** is still available. |

Generate the named files under `prototypes/docx-lab/results/corpus` with `python3 prototypes/docx-lab/make_qualification_corpus.py` from the repository root. The generator uses Python with `python-docx` and Pillow. It also creates 10-, 50- and 100-page documents.

## Everyday workflow

1. **Create and save.** Create **My Alpha note**. Type two paragraphs, select a complete word and use Bold, Italic, Underline and the font picker. Look for each control's state to follow the selection. Press Command–Z and Command–Shift–Z. Try selecting Letter and Landscape in the inspector. Use Command–S and wait for **Saved locally**.
2. **Close and reopen.** Return to the Library with the editor's back arrow. Reopen **My Alpha note**. The latest text and formatting should be visible. **Download edited DOCX copy** should end in `-alpha-copy.docx`. **Download original** should still be the original blank.
3. **Check a previous copy.** Make another edit and wait for **Saved locally**. In the inspector under **Recovery**, choose **Open previous saved copy**. It should open a new record named **(recovered)** with the previous content. Your latest edited record remains available in the library.
4. **Try the document elements.** In a blank copy choose **Insert → Insert table…**, choose rows and columns, and type English and Persian in adjacent cells. Use **Tab** and **Shift–Tab** to navigate. Select two cells and merge/split them, then try the row/column/table selection buttons. In **Layout and style**, change one cell's fill and border, toggle the first row as a repeating header, and change the preferred table width. Drag a row or column divider and exercise Undo/Redo. Insert a local PNG through **Image**, select it, resize with a corner handle or **Picture size…**, add alternative text, and replace it. Reopen the edited copy and check the table, caption and media. Use **Insert → Page break** after body text, then verify the page picker and page count. Reopen the edited DOCX copy to check the elements.
5. **Offline.** Open a document after the offline indicator in Preferences is ready. Disconnect the network or use the browser's offline developer setting. Edit and wait for **Saved locally**. Close the tab, reopen the same address and check the text. Reconnect and use **Preferences → Download workspace backup**, then restore it. Restored documents appear as copies in your Alpha library.
6. **Conflict and preservation.** Open the same record in two tabs before editing. Save a change in the first tab. In the second tab type a different change and wait for **Revision conflict**. Download the second tab's edited copy and reopen the saved record to see the winning edit. If you have the original file on disk, compare it with **Download original** using `shasum -a 256` for both paths.

## Please run these native checks

### Firefox on macOS

Open the bilingual sample, then use an actual Persian input source from the macOS input menu. In the page 2 heading `بازگشت به سرویس`, select just `سرویس` and type a replacement with a half-space, such as `بهره‌برداری`. The unselected prefix and the following paragraph should stay intact. Repeat with the first word selected backwards. Undo and redo, save immediately after typing, then reopen. Also type `آزمایش نیم‌فاصله` into a fresh blank and save immediately.

Select `گیت‌وی اصلی با شناسه GW-42 (West Wing)` on page 1. Copy with Command–C, paste once into a separate blank Alpha document and once from that document back into the sample. Verify the parentheses and half-space, then cut and Undo. Report Firefox and macOS versions, the input source name, and the actual text before and after the edit.

### Safari, trackpad and VoiceOver

Use the trackpad to select `سرویس` only. Extend and reduce the selection with Shift–Left/Right, then copy to a blank Alpha document to check the endpoints. Try a range crossing the Persian/Latin boundary on page 1, with Bold applied only to the Latin identifier. In each case the result should match your intended text exactly.

Turn on VoiceOver using your usual macOS shortcut or Accessibility settings. Navigate into **Document content**, move to the page 2 heading and select it. Ask VoiceOver to read the selected text and check both endpoints before typing. The expected selection is exactly `بازگشت به سرویس`. A known failure excludes the beginning and includes a `ب` from the following paragraph. If that happens, stop before replacing the text. Report the spoken or copied result and the exact keystrokes or gestures.

### Objects and multi-page tables

Import the six-page equipment register. Select a body cell on page 1, use **Cell background…** and **Cell borders…**, and insert an image into that cell. Scroll through the table and verify the repeated header and the diagram on the last page. Change orientation and margins and navigate to the bottom at 75% and 100% zoom with both panels collapsed. Repeat with the Persian interface.

Select an isolated inline picture in a blank document. Try cropping, rotating, alternate text, a square or top-and-bottom wrap, and restoration to inline. Add a caption if the document defines the Caption style. Test PNG/JPEG/GIF insertion from the file chooser, drag-and-drop and clipboard. Check the original file and the edited DOCX in a separate reader. Repeat one table and picture edit while offline and reload the saved copy.

### Experimental PDF

Open **Print preview** in the Alpha, inspect every sheet and choose **Print document…**. Use Actual Size. Save as PDF in the print dialog, check that the handover is three pages, and copy a Persian heading and a line containing `GW-42 (West Wing)` from the PDF into a text editor. Report the PDF reader, page count, and copied text. [PDF results](../research/pdf-validation.md).

## Run the automated checks

With the patched engine already built and local Chrome installed, run from the repository root.

```sh
npx playwright install firefox webkit
python3 prototypes/docx-lab/make_qualification_corpus.py
npm run build
npm run build:alpha
npm run test:alpha -- chrome firefox webkit
npm run test:alpha:phase5c -- chrome firefox webkit
node tests/alpha-performance.mjs
```
