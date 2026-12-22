---
name: Sattle canvas
description: A drawing sheet for reading graphs and editing the projections that write them, on Fluent UI v9.
world: "a93cd76e85b1e30e"
colors:
  drafting-blue: "#1d5fa6"
  drafting-blue-light: "#8fb0d4"
  drafting-tint: "#dae5f1"
  paper: "#ffffff"
  paper-2: "#f6f7f8"
  paper-3: "#eceef1"
  ink: "#202124"
  ink-2: "#46484d"
  ink-3: "#5f6268"
  rule: "#868990"
  rule-2: "#c9cbd0"
  rule-3: "#e3e5e8"
  night: "#1b1d20"
  night-2: "#17191c"
  night-3: "#121316"
  night-4: "#0e0f11"
  chalk: "#e6e7e9"
  chalk-2: "#c3c5ca"
  chalk-3: "#a4a7ad"
  night-rule: "#80838a"
  night-rule-2: "#3a3d42"
  night-rule-3: "#2c2e32"
typography:
  body:
    fontFamily: "Segoe UI Variable Text, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "20px"
  title:
    fontFamily: "Segoe UI Variable Text, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "13px"
    fontWeight: 600
  label-mono:
    fontFamily: "Cascadia Mono, SF Mono, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "11px"
    fontWeight: 400
rounded:
  sm: "1px"
  md: "2px"
  lg: "3px"
  xl: "4px"
components:
  badge:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.md}"
---

# Design System: Sattle canvas

## Overview

**Creative North Star: "The Drawing Sheet"**

The canvas looks like an engineering drawing. It has paper, ink, a ruled frame and one drafting blue. A projection is a sheet. The sheet shows its GKQL program drawn as verbs and wires, or as text. Below it, the sheet shows the verdict of the engine on the draft. Operators, reviewers and authors all read the same sheet. So the surface is quiet, dense and exact. It is for long sessions in light and dark.

Fluent UI v9 components and tokens are the base for everything. The look is in one theme file. The file overrides the palette, corners, shadows and fonts of Fluent. So the shell gets the sheet without styling for each component. High contrast is the Teams high contrast theme of Fluent, unchanged.

Color has a meaning only where something is selected, focused or wrong. Ink does the structural work.

**Key Characteristics:**
- Paper and ink neutrals, near square corners (1 to 4px), hairline rules.
- One hue: drafting blue, for selection, focus, caret and live wires.
- Amber and red are for diagnostics and errors.
- Tabular figures everywhere. Monospace for ids, GKQL and verb names.
- Technical drawing furniture: a framed sheet, square cards and hairline wires.

## Colors

A cool-neutral paper and ink scale with a single blue accent. Light and dark are both full themes. Neither is an inversion.

### Primary
- **Drafting Blue** (#1d5fa6, ramp from #060d19 to #f2f6fb): brand background, selection strokes, selected cards, the caret, the focus-adjacent accent color and the active wire. In dark mode the foreground and link role changes to Light Drafting Blue (#8fb0d4). The compound stroke changes to #759dc9.
- **Drafting Tint** (#dae5f1): the selection highlight and marquee fill (Fluent brand background 2, at 30% for the marquee).

### Neutral (light)
- **Paper** (#ffffff): sheet, cards, header and status bar.
- **Paper 2** (#f6f7f8), **Paper 3** (#eceef1), **Paper 4** (#e4e6ea): panels and the graph view floor. Paper 3 is the WebGL graph background.
- **Ink** (#202124): text, frame, card outlines, wires. Ink 2 (#46484d), Ink 3 (#5f6268, also the accessible stroke) and Ink 4 (#696b70) are for secondary text and quiet drawing lines.
- **Rule** (#868990): control strokes. Rule 2 (#c9cbd0): panel dividers. Rule 3 (#e3e5e8): faint separators.

### Neutral (dark)
- **Night** (#1b1d20), Night 2 (#17191c), Night 3 (#121316), Night 4 (#0e0f11): sheet through floor. The WebGL graph background and panel are the same as Night 3 and Night.
- **Chalk** (#e6e7e9), Chalk 2 (#c3c5ca), Chalk 3 (#a4a7ad, also the accessible stroke): text steps.
- **Night Rule** (#80838a), Night Rule 2 (#3a3d42), Night Rule 3 (#2c2e32): strokes, dividers, hairlines.

### Diagnostics
- The palette red border of Fluent marks a card with an error (dashed outline). The warning intent of Fluent marks notices. Do not use either for decoration.
- Status colors (success, warning, danger) are for states and diagnostics only. Roles, counts and changes are neutral.

### Graph floor (WebGL, `src/render/theme.ts`)
- Floor and panel: Paper 3 and Paper in light, Night 3 and Night in dark. Labels in Ink or Chalk. Quiet labels in Ink 3 or Chalk 3. Edges in Rule or Night Rule.
- Drafting blue (#1d5fa6, dark #8fb0d4): the selection and hover outline, search matches, the same element in other graphs (solid ring above, dashed ring below, and their edges), and the live telemetry flow and gauge.
- Ink (Ink, dark Chalk): an element that was added, changed or removed in the highlighted revision. The ring shows which: solid, double, dashed ghost.
- The danger and warning foregrounds of Fluent (from the light or dark theme of Fluent): error and warning rings, the way to the part to blame, telemetry over its threshold.
- Category tints, for entity types, edge kinds and the roles of the developer guide: OKLCH at one lightness and low chroma (light L 0.55 C 0.08, dark L 0.78 C 0.075; edge kinds L 0.66 C 0.07 in both, with composition, the structure, in a neutral), hues teal 195, violet 300, clay 55, mauve 350, olive 110 and sage 160, plus a neutral. None is blue, so none can look selected. The low chroma keeps them apart from the status colors. Shape, pattern and label repeat each tint.

### Named Rules
**The One Blue Rule.** Drafting blue means selected, focused or live. Any other use of blue is wrong.

**The Ink Does the Work Rule.** Draw structure in ink and rule weights, not in tinted fills. Amber and red are for diagnostics only.

## Typography

**Body Font:** Segoe UI Variable Text (with Segoe UI, system-ui, -apple-system, sans-serif)
**Mono Font:** Cascadia Mono (with SF Mono, ui-monospace, Menlo, Consolas)

**Character:** A plain system face for words. A monospace for each item that is a reference: ids, GKQL text, verb names, change steps. Figures are tabular across the whole provider.

### Hierarchy
- **Brand** (600, 14px): the product name in the header.
- **Body** (400, 14px, 20px line): panels, forms, tables.

### Named Rules
**The Reference Is Mono Rule.** Set in the monospace each item that names a place or an id (a line, a verb, a projection id, a change step).

## Layout

The editor is one column. It has the projection bar and the toolbar, the steps of the projection, its GKQL graph and a side panel with the selected operation or the text (tabs Operation and GKQL). The draft details are below (at least 140px, 28% of the height). The shell is a four row grid at 100dvh: header, view tabs, content, status bar.

Toolbars and tab lists that overflow scroll horizontally. They fade their last 32px, so a cut label shows that the list scrolls. The header wraps. Below 700px the view tabs scroll with the same fade.

Spacing uses the spacing tokens of Fluent (XXS to L). There is no custom spacing scale beyond the card constants above.

## Elevation & Depth

Flat by default. Rule weights show depth, not shadow: card outline 1.5px ink, wires 1px (2px drafting blue when they belong to the selected card), panel dividers 1px.

### Shadow Vocabulary
- **shadow2** (`0 1px 2px rgba(0,0,0,.10)`), **shadow4** (`0 1px 3px rgba(0,0,0,.12)`), **shadow8** (`0 2px 6px rgba(0,0,0,.14)`), **shadow16** (`0 4px 12px rgba(0,0,0,.16)`): the soft shadow slots of Fluent, flattened and tightened. They are for menus, popovers and dialogs only.

### Named Rules
**The Rule Weight Rule.** On the sheet, stroke width and dash pattern show importance. A selected item is thicker and blue.

## Shapes

Near square. Corners are 1px (small), 2px (medium), 3px (large), 4px (extra large). Cards are fully square. Badges have medium (2px) corners and an outline.

## Components

### Verb card
Square, paper fill, 1.5px ink outline, 150 by 58px. The verb is in an outline badge over the id of the operation in semibold. A card that reads an input of the program (graph match, rows) has a dashed outline. Selected: brand tint and a 2px drafting blue stroke. A card with a problem: 2px dashed red outline, with the problem as its description. A 16px square handle on the right edge starts a wire. While a wire is made, the other cards get a dashed drafting blue ring. Wires are 1px ink curves. A selected wire is 2px drafting blue. A wire with a problem is dashed red.

### Badges
Outline, 2px corners (`canvas.css` overrides the pill shape once), informative (neutral) color. A badge names a role, a count or a reference: `projection`, `8 supporting`, `ontology acme.ops@1.0.0`. Only a state or a diagnostic gets a status color (Healthy, Unhealthy, origin, a meter over its threshold). The default badge color of Fluent is brand, so each badge states its color. A badge never stretches. The width of a badge is limited to the width of its content.

The direction badge adds a glyph to the label for the direction class of a projection (forward only, bidirectional, mixed).

### Revision counts
The `+ added`, `− removed` and `Δ changed` of the timeline are neutral badges. The glyph and the word carry the meaning. A zero count loses its outline (ghost appearance).

### Header, tabs, toolbars
Paper header with a 1px rule underneath, a 16px sheet mark (a frame with zone ticks, stroked in current color) beside the product name, and a Fluent tab list for the views. Toolbars are small, with subtle icon buttons. The draft toolbar has the single primary button, Commit, at the right.

### Question bar
A strip above the graph, with a 1px rule underneath. It holds the question of the example as a heading, the answer, the primary button "Show me" and the button "Open all tools". At each width, the strip keeps the space for the answer and for the longest button label. So the graph does not move when the answer comes. The filters, the element list, the ids and the digests are hidden while the strip is open. The strip opens without active filters, because a person cannot see them there.

### Status bar
Paper strip with a 1px top rule and small text that wraps. It shows what the user looks at: the graph and its counts, edges not drawn, layout progress while it runs, the engine state (reconnects and filled gaps once there are any) and the source. The own timings of the canvas (layout, frame, labels, ingest, load) are behind a subtle Timings toggle at the right end.

## Do's and Don'ts

### Do:
- **Do** use Fluent components and theme tokens. Change the look in `theme.ts`, not for each component.
- **Do** draw the sheet in ink. Let stroke weight and dash pattern carry meaning.
- **Do** use drafting blue only for selection, focus, caret and live wires.
- **Do** keep corners at 4px or less. Keep cards square.
- **Do** set GKQL, verb names and ids in the monospace.
- **Do** keep high contrast as the own theme of Fluent. Test each new surface in light, dark and contrast.
- **Do** let long toolbars scroll with the 32px fade. Do not clip them silently.

### Don't:
- **Don't** put amber or red on anything that is not a diagnostic or an error.
- **Don't** use soft large shadows, gradients as fills or rounded cards.
- **Don't** let a badge stretch to the width of its column.
- **Don't** leave a badge on the default brand color of Fluent. Do not put a sentence in a badge.
- **Don't** mark a role or a kind with a colored side stripe. Use a small square swatch before the label, as the type legend does.
- **Don't** introduce a second accent hue.

## Not canonized

- The 9px caption and 9px port label sizes are smaller than the smallest text token of Fluent. They are recorded because the build uses them. Do not use them as a size to add elsewhere.
