# Toolbar comparison

Change **Toolbar approach** in the editor's review strip. Any of the three approaches can be used in any concept and appearance. The command palette and File menu are shared. The editor uses the same inspector and sample changes for all three.

| Approach | Default | Structure | Strength | Cost |
| --- | --- | --- | --- | --- |
| Modern Ribbon | C | Home, Insert, Layout and Review with a second command row | The named groups teach where advanced features belong and give categories room to grow. | Uses the most vertical canvas space. Switching categories adds steps when work crosses tasks. |
| Adaptive | B | Short row with undo, type, emphasis and alignment, plus an inspector and More formatting | Gives frequent text work a predictable spot and preserves canvas height. | Image, table, margin and header settings require inspector knowledge or a labeled menu path. |
| Hybrid | A | Core row with compact Insert and Layout entry points, plus the same inspector | Keeps named routes to document operations alongside the frequent text actions. | Uses more horizontal space and needs a policy for which advanced commands earn a direct route. |

## Task path counts

Counts describe pointer actions from the default toolbar state at desktop width, with the text inspector open. A native select counts as open and choose. The paths model the lab and are subject to refinement after usability sessions.

| Task | Modern Ribbon | Adaptive | Hybrid |
| --- | --- | --- | --- |
| Toggle bold | 1 | 1 | 1 |
| Choose Letter | 3, Layout → open Paper size → Letter | 3, Document inspector → open Paper size → Letter | 3, Layout → open Paper size → Letter |
| Reach margins | 2, Layout → Margins | 1, Document inspector | 1, Layout |
| Reach image settings from the toolbar without selecting the image | 2, Insert → Image controls | 2, More formatting → Image, then scroll to the existing image if needed | 2, Insert → Image controls |
| Reach header and footer settings | 2, Layout → Header & footer | 2, More formatting → Header & footer | 2, Insert → Header & footer |
| Open Find and Replace | 1 via the shared search action | 1 via the shared search action | 1 via the shared search action |

The ribbon visibly teaches the difference between layout and review. Adaptive depends more on active selection and the inspector. Hybrid saves width compared with a fully expanded command surface, though it still needs testing at smaller viewport widths. In the prototype, all options use labeled buttons, reachable menus, keyboard focus and the shared command dialog. A dedicated ribbon keyboard model with arrow-key traversal and optional Key Tips is still open.

Use Hybrid as the first usability baseline. Ask users to change paper size, format an image and find a paragraph in each approach. Measure task completion, missteps and confidence before deciding which toolbar to adopt.
