# ZeroWord design principles

## The work should lead

On the dashboard, the first useful answer is “What can I open or continue?” In the editor, paper, text and the position in the document carry more weight than the controls. Warm surfaces, dark surfaces and native-looking frames each express that priority differently. The document name remains the primary label across the workspace, file menu, preview and editor.

Keep New document and Open local file together as peer entry points. An independently opened file should have a clear identity and should enter the workspace only through an explicit action. Reserve save indicators for verifiable states and keep the original file and workspace copy distinguishable when storage is implemented.

## Structure tools around the work

Keep common text actions close to the paper. Keep advanced properties under predictable names and repeat critical actions in a keyboard-reachable destination. Put object settings in the same inspector position when the user moves from a paragraph to an image or table. Use a short visible label when an icon depends on knowledge of a word processor.

Use color, structure and text together. Selection is a position and a state, so outline rows, file rows and toggle controls expose both. Focus mode removes formatting chrome while retaining a way back, page position and zoom. Secondary surfaces stay still while the document changes.

## Design for two independently directed surfaces

The interface follows its language. The document sets its own language, direction, fonts and paragraph alignment. Use CSS logical properties for the surrounding shell and isolate embedded Latin names, times and codes in the Persian test documents. Run the reverse combination as well. Focus order follows the reading order of the interface. Document text direction determines the meaning of paragraph start and end.

Include clear controls, visible keyboard focus, readable contrast and a reduced-motion mode. Use semantic native controls when they carry the needed behavior. Review layout and screen-reader announcements separately from editing behavior.

## Visual references and decisions

The review used publisher screenshots and before/after illustrations where available. The patterns below were observed in the published surfaces and applied to ZeroWord's own document workflows.

| Reference | Visual or interaction finding | ZeroWord decision |
| --- | --- | --- |
| Craft | A sidebar organizes the library while rich document previews add recognition. The writing view can reveal formatting in the context of a selection. | In A, the recently used manuscript supplies the dashboard's largest preview. Keep a small, contextual text toolbar in all editor concepts. [Craft product updates](https://www.craft.do/blog/craft-update-3-7-3), [Craft library changes](https://www.craft.do/fr/blog/craft-update-3-3-7) |
| Apple Pages | The published editor examples show page thumbnails or a table of contents on the left and object/document controls on the right. | Give page navigation a stable position. C adds a quiet, centered title and an inset window with a separate preview pane. [Pages quick navigation](https://support.apple.com/guide/pages/quick-navigation-tan72488052/15.4/mac/1.0), [Pages sidebars](https://support.apple.com/en-ca/guide/pages/tan0870f78aa/mac) |
| Linear | The 2026 comparison illustrations show a dimmer sidebar, more compact tabs and softer borders around dense work. | B uses a flat navigation rail, a small recent strip, one dense document list and a shorter toolbar. [Linear design refresh](https://linear.app/now/behind-the-latest-design-refresh) |
| Figma | The illustrated properties sidebar changes what it exposes according to the active selection and mode. | Text, paragraphs, images, tables and document settings appear in one consistent inspector with an explicit context control. [Figma properties sidebar](https://help.figma.com/hc/en-us/articles/360039832014-Design-prototype-and-explore-layer-properties-in-the-right-sidebar) |
| Microsoft Word | Classic and simplified ribbon illustrations show the trade-off between command visibility and vertical space. Search and overflow retain access to less visible commands. | Prototype a modern ribbon, a one-row adaptive toolbar and a hybrid. Keep the alternatives interchangeable so shape, density and task cost can be evaluated independently. [Word ribbon comparison](https://support.microsoft.com/en-us/word/using-the-simplified-ribbon-in-word-for-the-web), [Ribbon keyboard access](https://support.microsoft.com/en-gb/accessibility/windows/use-the-keyboard-to-work-with-the-ribbon?nochrome=true) |
| macOS Human Interface Guidelines | Sidebars and material hierarchy depend on legibility and spatial consistency. A small accent can clarify selection. | C uses a soft tonal window surround, stable controls and a restrained accent. Treat native appearance as a separate desktop integration decision. [Sidebars](https://developer.apple.com/design/human-interface-guidelines/sidebars), [Materials](https://developer.apple.com/design/human-interface-guidelines/materials), [Color](https://developer.apple.com/design/human-interface-guidelines/color) |
