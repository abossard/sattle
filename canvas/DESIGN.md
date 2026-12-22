# Design of Canvas

Canvas looks like an engineering drawing. It has paper, ink, a ruled frame and one drafting blue. A projection is a sheet. The sheet shows its GKQL program as verbs and wires, or as text. Below it, the sheet shows the result of the engine check of the draft.

Fluent UI v9 components and tokens are the base for all parts. One theme file, `src/ui/theme.ts`, changes the palette, the corners, the shadows and the fonts of Fluent. Change the look there and not in a component. High contrast is the Teams high contrast theme of Fluent without changes. Test each new surface in light, dark and high contrast.

## Principles

- Each element on the screen comes from the output of the engine at a revision.
- A view answers a question. The layout, the labels and the defaults support that question.
- Precision is more important than decoration. Give units, counts and states.

## Colors

Structure uses ink and line weights, not filled areas. The light theme and the dark theme have separate colors.

### Blue

Drafting blue means that an item is selected, focused or live. Do not use blue for a different purpose, and do not add a second accent color.

- **Drafting blue** (#1d5fa6, from #060d19 to #f2f6fb): the brand background, the selection, the text caret and the active wire. In the dark theme, text and links use #8fb0d4 and the compound stroke uses #759dc9.
- **Drafting tint** (#dae5f1): the highlight of a selection.

### Neutral colors, light theme

- **Paper** (#ffffff): the sheet, the cards, the header and the status bar.
- **Paper 2** (#f6f7f8), **Paper 3** (#eceef1), **Paper 4** (#e4e6ea): the panels and the floor of the graph view. The WebGL background is Paper 3.
- **Ink** (#202124): text, the frame, card outlines and wires. Secondary text and quiet lines use Ink 2 (#46484d), Ink 3 (#5f6268, also the accessible stroke) and Ink 4 (#696b70).
- **Rule** (#868990): the strokes of controls. Rule 2 (#c9cbd0) divides panels. Rule 3 (#e3e5e8) makes weak separators.

### Neutral colors, dark theme

- **Night** (#1b1d20), Night 2 (#17191c), Night 3 (#121316), Night 4 (#0e0f11): from the sheet to the floor. The WebGL background is Night 3 and its panel is Night.
- **Chalk** (#e6e7e9), Chalk 2 (#c3c5ca), Chalk 3 (#a4a7ad, also the accessible stroke): text.
- **Night rule** (#80838a), Night rule 2 (#3a3d42), Night rule 3 (#2c2e32): strokes, dividers and thin lines.

### Status colors

Success, warning and danger are for states and diagnostics only. Roles, counts and changes are neutral. A card with an error has the palette red border of Fluent. A notice uses the warning intent of Fluent.

### Graph view (`src/render/theme.ts`)

- Labels use Ink or Chalk. Quiet labels use Ink 3 or Chalk 3. Edges use Rule or Night rule.
- Drafting blue shows the selection, the item under the pointer and the search matches. It also shows the same element in other graphs, and the live telemetry. A solid ring is above the selected element, and a dashed ring is below it.
- Ink shows an element that the selected revision added, changed or removed. The ring is solid for added, double for changed and dashed for removed.
- The danger and warning colors of Fluent show errors, warnings, the path to the cause, and telemetry above its limit.
- Entity types, edge kinds and the roles of the developer guide have muted tints in OKLCH. The light theme uses L 0.55 and C 0.08. The dark theme uses L 0.78 and C 0.075. Edge kinds use L 0.66 and C 0.07 in both themes, and composition is neutral.
- The hues are teal 195, violet 300, clay 55, mauve 350, olive 110 and sage 160, plus a neutral. None is blue, so no type looks selected. A shape, a pattern or a label repeats each tint.

## Typography

- Text uses Segoe UI Variable Text, then Segoe UI, system-ui, -apple-system and sans-serif. The body has 14px and a line of 20px. The product name has weight 600.
- Names that refer to an item use Cascadia Mono, then SF Mono, ui-monospace, Menlo and Consolas. Examples are ids, GKQL text, verb names and change steps.
- Figures are tabular in all parts.

## Layout

- The shell is a grid with four rows and a height of 100dvh: header, notices, content and status bar.
- The editor is one column. It has the projection bar, the toolbar, the steps of the projection, the GKQL graph and a side panel. The draft details are below it, with 28% of the height and at least 140px.
- A toolbar that is too long scrolls and fades its last 32px. Below 700px, the view tabs do the same.
- Spacing uses the tokens of Fluent from XXS to L.

## Lines, corners and shadows

- Line weight shows importance, not shadow. A card outline has 1.5px ink. A wire has 1px, or 2px in drafting blue when it is selected. A panel divider has 1px.
- Corners have 1, 2, 3 or 4px. Cards are square. Badges have corners of 2px and an outline.
- Shadows are for menus, popovers and dialogs only: shadow2 (`0 1px 2px rgba(0,0,0,.10)`), shadow4 (`0 1px 3px rgba(0,0,0,.12)`), shadow8 (`0 2px 6px rgba(0,0,0,.14)`) and shadow16 (`0 4px 12px rgba(0,0,0,.16)`).
- Do not fill an area with a gradient. Do not mark a role or a kind with a colored side stripe. Put a small square before the label.

## Components

### Verb card

- The verb is in an outline badge above the id of the operation.
- A card that reads an input of the program has a dashed outline.
- A selected card has the drafting tint and a blue outline of 2px.
- A card with a problem has a dashed red outline of 2px, and the problem is its description. A wire with a problem is dashed red.
- A square handle on the right edge starts a wire. During that operation, the possible destinations have a dashed blue ring.

### Badges

- A badge names a role, a count or a reference: `projection`, `8 supporting`, `ontology acme.ops@1.0.0`. It does not contain a sentence.
- Only a state or a diagnostic has a status color. The default badge color of Fluent is the brand color, so each badge states its color.
- A badge is as wide as its content.
- The direction badge adds a glyph for the direction class of a projection.

### Revision counts

The badges `+ added`, `− removed` and `Δ changed` of the timeline are neutral. The glyph and the word give the meaning. A count of zero has no outline.

### Header and toolbars

The header has a rule of 1px below it and a sheet mark of 16px before the product name. The views are a Fluent tab list. The draft toolbar has one primary button, **Commit**, at the right.

### Question bar

- The bar is above the graph. It has the question of the example as a heading, the answer, the primary button **Show me** and the button **Open all tools**.
- The bar keeps the space for the answer and for the longest button label. So the graph does not move when the answer comes.
- While the bar is open, the filters, the element list, the ids and the digests are hidden. The bar opens without active filters, because a person cannot see them there.

### Status bar

The status bar shows the graph, its counts and the edges that are not drawn. It also shows the layout progress, the state of the engine and the source. The **Timings** button at the right end shows the time for layout, frame, labels, ingest and load.
