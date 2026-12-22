# Sattle canvas

Canvas shows the graphs of a Sattle graph space. Use the Projection editor to change the rules. See the [glossary](../GLOSSARY.md) and [previous measurements](PERF.md).

## Run

- [Level 1] [Stillwater](../engine/examples/rattle/README.md#stillwater) follows a heron through a pond above and below the surface. Use the food web to change your path. Test an inlet change against a second pond.

- [Level 1] [Rattle in Sattle](../engine/examples/rattle/README.md#town-archive) has 17 interactive cases. Open a crate. Change a rule. Follow a correction to a train signal. The [original cases](../engine/examples/rattle/README.md#start) are also available.

- `npm install`
- `npm run dev` (starts Vite). `ENGINE_PORT=5091 npm run dev` points the `/engine` proxy at another engine port (default 5080).
- [CORE health model](http://localhost:5173/#guide=core-health). [Start the local replay](../lab/health-mirror/README.md).
- [Developer guide](http://localhost:5173/#guide=start). Eleven Canvas lessons use GKQL and a local, sanitized Azure replay.
- [Follow one submission](http://localhost:5173/#guide=trace-submission) on port 5085. Run `python3 scripts/review-flow.py serve` from the repository root. Follow the observed calls, examine coverage, then correct the receiver in a draft.
- [Change a kiln policy](http://localhost:5173/#guide=kiln-policy) on port 5086. Run `python3 scripts/kiln-guide.py serve` from the repository root. Edit freshness, examine two consumers of one probe and follow a batch to its completion receipt.
- `npm run build` (type check plus production build in `dist/`)
- `npm test` runs both Vitest projects. The `pure` project runs unit and component tests. The `engine` project builds and serves a real engine for integration tests. To check the review form and its agreement with CLI replay, run `npm test -- coverage-review.test` from this directory.
- `npm run a11y`: axe-core with color contrast on each view, theme and dialog in real Chrome, plus keyboard-only walkthroughs with real key events.
  - Start the dev server or `vite preview` on `http://localhost:5173/` first, unless you give a base URL. The engine must run on the proxied port. If the app does not start, the command stops with a clear message.
  - `A11Y_SOURCE` and `A11Y_ENGINE` select the sources.
  - For the browser checks, use the public `deploy-health` fixture on the engine. Run `dotnet engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll serve engine/tests/Sattle.Tests/fixtures/deploy-health --defs engine/definitions --space operations --port 5080` from the repository root. The test uses a revision of `readiness` with both Ready and NotReady. It uses the static `serviceTree` for keyboard checks.
  - For the value roles, no coloring is chosen. A real screenshot of the canvas must contain pixels of each role color of the legend. Each element of a type that has a hinted property must have a role. The legend in the panel must name each role.
- [3] To check a live document, run `./scripts/demo-replay.sh --speed 10` from the repository root. When Canvas starts, run `npm --prefix canvas run document-live` from the same directory in a second terminal. The public estate has five revisions of `readinessReport`. Keep both terminals open. The check compares the last revision and digest with `GET /graphs/{g}/document`. Exit code 2 means the check did not observe an update. Start both commands again at a lower speed if necessary.
- `npm run perf` after `npx vite preview --port 4173`: headless Chrome load and frame-rate harness, see `PERF.md`.
- `npm run demo` runs the built Release binaries of the engine in place (`engine/src/Sattle.Cli/bin/Release/net11.0`) on the synthetic estate fixture (`replay --out`). It writes its output to `public/demo/estate`, the default source of the app.
  - It never builds `engine/`. It stops with a message when the binaries are missing or older than the sources of the engine. `ENGINE_DLL=path/to/sattle.dll` names other binaries. `npm run demo -- --build` builds with `dotnet run`, only on request.
  - [2] The command runs `check --defs engine/definitions --plan` before replay. It requires each graph in `operations` to have nodes. It requires edges for each graph except the report.
  - Run it when the definitions of the engine or the fixture change, and commit the result. Do not edit the directory by hand. One exception is `question` in `manifest.json`.
  - `question` holds the text, the graph, the revision and the element that answers it. The command keeps the question and stops when that revision does not change the element.
  - For each graph, the directory holds the ontology, the snapshots, the patches, the lineage in both directions and, for the report, the rendered document. It also holds the telemetry for each graph (`NAME.meters.json`, `NAME.telemetry.ndjson`) and the references (`NAME.references.ndjson`).
- The saved example opens on its question. "Show me" moves to the revision that answers the question and selects the element. The answer comes from the data of that revision.
  - With the question open, Canvas hides the filters, the element list, the ids and the digests. "Open all tools" shows them. Canvas keeps this choice for the next visit. "Open the question" hides them again and clears the filters of each graph.
  - `node scripts/question-cdp.mjs BASE-URL SCREENSHOT-DIR` checks the first visit in Chrome, on a desktop and on a phone, in light and dark.
- A link holds the source, the view, the graph, the time and the selected element: `#source=demo&view=data&graph=readiness&time=180&node=readiness/ID`. An edge has `edge` in place of `node`. For a source with cuts, `cut` gives the cut at that time.
  - The number of a cut belongs to one run of the engine. If the cut in a link does not have the time of the link, Canvas ignores the cut and uses the time.
  - If the source does not have the graph of a link, Canvas opens its first graph.
  - A link without a graph changes only the parts that it names. A link with a graph and without a time shows the newest data.
  - Back and Forward go through the views, the graphs and the elements that you selected. A change of the time alone adds no step.
- Graph sources: `engine`, `demo`, `demo-stream`, `repo`, `synth-small`, `synth-medium`, `synth-100k`, `synth-100k-stream`. Views (the screens of the canvas): `data` (Data graph), `space` (Graph space), `editor` (Projection editor), `ontology`.
- [1] To use the engine, follow the [playground instructions](../README.md#run-the-playground). Open `#source=engine` in Canvas. Use `?engine=URL` for a different engine address.

## Shell, state and caching

- Fluent v9 components and tokens everywhere (Toolbar, TabList, Tree, DataGrid, Accordion, Dialog, Menu, Select, Combobox, MessageBar, Slider, ...), themes `webLightTheme`, `webDarkTheme` and `teamsHighContrastTheme`, focus handling by the focus manager of Fluent. Custom drawing is limited to the WebGL view (`CanvasHost` mounts it and gets out of the way) and the wires of the Graph tab of the GKQL editor.
- One Zustand store (`src/state/store.ts`) with Redux-style actions (`types.ts`) and a pure reducer (`reducer.ts`). State is plain and serializable: summaries and UI state, never graphs. The mutable side (workspace, histories, GL panes, telemetry stores, the draft session) is in `runtime.ts`.
- `dispatch(action)` runs the effects (`effects.ts`, `editor-effects.ts`) in order, then the reducer. Each server push becomes an action (`feed/patch`, `feed/windows`, `feed/windowsReset`, `feed/evidence`, `feed/resync`, `feed/connection`, `feed/rejected`). The runtime applies the actions in the order in which they arrive. Patches and telemetry frames do not change the state themselves. Effects report throttled summaries (`data/summary` at most every 100 ms, time at most every 250 ms), so frames never render React components.
- Components are functional and select the smallest slice that they need. Data-dependent panels select a `version` counter for each graph and read the runtime.
- Caching (protocol v3): a revision number is unique only in one run of the engine. So revision-addressed URLs (`snapshot?revision=0`, `patches?after=a&to=head`) come with `no-cache` and a content ETag, like the head. The browser keeps them and asks again with `If-None-Match`. The answer is 304 when nothing changed. Only digest-addressed answers (`/releases/{digest}`) are `immutable`. There is no IndexedDB: the HTTP cache needs no code.
- On connection, Canvas checks the run of the engine. The subscription includes the run and the last sequence number. On a new connection, Canvas reads the evidence history again. A different run or a gap requires a new snapshot.

## Views

- Data graph: filters, search, neighbourhood focus, groups, layout, timeline, telemetry, inspector.
  - The left panel has a second tab, Elements. It shows the same graph as a Fluent DataGrid (nodes or edges, filterable, selection synchronized in both directions, 300 rows shown with the selected row always present).
  - The inspector lists connections as a Tree that navigates with Enter.
  - This is the alternative to the canvas for keyboard and screen reader users. It is also the only view when WebGL2 is missing.
- Graph space: all graphs side by side or stacked on one time axis, with shared identity and lineage highlights. Each tile shows what its graph is for at that size:
  - A document graph shows the head of its document.
  - A graph with a hierarchy (a tree) and 24 nodes or more is a list of the top of its tree. The list has the paths to where something is wrong, worst first. If nothing is wrong, it has the top levels. Each row has its state as glyph and word, and its number of links.
  - The master of an estate (40 nodes or more) is a count of what was observed by type and of what relates it.
  - A derived graph with nodes and no edges says why and lists what it holds.
  - Each other graph is drawn, without the nodes that no edge reaches (the caption says how many) and with the edge kinds that are legible at that size.
  - Labels in a tile give way to each other and to other nodes. They try each side of a node in a small graph. They are moved inside the pane. A label that is like a path (a resource id) is its last segment.
- Projection editor: see below.
- Node labels use the property that the ontology names as the label of the type (engine 3.17). If there is none, they use the `name` property, or a property with an id that ends in `.name` (module-qualified). If there is none, they use the required text properties of the type. If there is none, they use the type and a short index. An internal id is never a label.
- Color by property, for nodes and for edges, each with its own control and legend (Filters, "Color by property"). Nodes or edges take the color of the value of one property. The legend lists value, count and, when there is a hint, the role with its glyph and word. Labels have the value and the role glyph (`✓ ⚠ ✖ ?`). Danger edges are dashed. The Elements list gets a column with the value and the role word, so color is never the only cue. Colors follow patches and the timeline. A patch that changes the property recolors the element. A value that the legend has not seen rebuilds the legend. When you move the time slider, the view shows the state at that revision (legend counts included).
- [2] The [current example](public/demo/estate/manifest.json) uses the six graphs of [operations](../engine/definitions/acme.space.module.gkql.json). The graph `master` contains observations. The graph `authored` contains human input. Open `serviceTree` and `capabilities` for the dependency rules. Open `readiness` and `readinessReport` for the policy results. Readiness alone cannot show the result of a user request.
- [2] The [previous 13 graphs](https://github.com/abossard/sattle/tree/28833115d5eb27fa849842e956d37daa88b34127/canvas/public/demo/estate) remain at that revision. The current `readiness` and `readinessReport` replace the deployment views. The public example no longer includes `treeSignals`, `treeStructure`, `treeRollup`, `healthTree`, `healthReport`, `workloadStructure` or `workload`. The [workload fixture](tests/fixtures/workload/) keeps the original ontology, snapshot and patches for tree and layout tests only. Its test manifest loads that graph alone.
  - A graph whose ontology marks a hierarchy opens with the tabs Tree and Graph, Tree first (`src/ui/TreeView.tsx`, model in `src/app/tree-model.ts`, nothing keyed on a name).
  - The ontology marks the hierarchy relationship type (`hierarchy: true` on the type, the parent is the source). The structure of the ontology gives the other relationship types. If both ends are in the tree types, the type is a link between nodes. If an end is outside them, such as evidence or a signal, the type is support.
  - For each entity type, `treeState` names these properties: its own state, rolled-up state, severity, kind (what the row says it is) and count of descendants for each state value. It also names the optional `curatedBy`, `critical`, `hidden`, `mode` and `share` of authored curation. The property ids come from the ontology. The engine serves them as `nodeKind`, `ownState`, `rolledState`, `rolledSeverity`, the three counts, `critical`, `hidden`, `curatedBy`, `rollupMode` and `rollupShare`.
  - Curated rows have a badge and the record. Critical rows have a badge. Hidden elements are left out with their subtree behind "Show hidden". "Why this state" names the roll-up policy. Curation is read only, because the engine has no write path. Value roles say what each state value means.
  - Each row (Fluent `FlatTree`, only the rows in view are rendered) shows these items:
    - the element and its type
    - its rolled-up state
    - its own state, when the state means something and is different (glyph and word, never color alone)
    - its descendants by state (the counts of the engine, otherwise its direct children; `⚠3`)
    - the number of supporting elements and of links
    - `Δ` when the row changed in the revision that the timeline shows
  - The tree opens on the paths to the origins (below), or on its top levels when nothing is wrong. It has these controls: a switch "Only where something is wrong", children sorted worst first or by name, "Expand below selected" (also `*`), "Collapse all", "Open paths to problems" and a search that opens the path to each match.
  - A click, Enter or Space selects the row (the shared selection: the graph view and the Inspector follow). The chevron and the arrow keys open and close the row.
  - An element under several parents shows its children once, at its first row in the walk. Its later rows say "shown above". Enter, Right or a click on that mark go to the first row (Space only selects).
  - The keyboard works over the whole list, also for rows that are not rendered: arrows, Home, End, PageUp, PageDown, Left to close or go to the parent, Right to open or enter, type-ahead.
  - A row is named by its content, so what is drawn and what is read cannot be different (WCAG 2.5.3). Glyphs are drawn and hidden from readers. The words and the role of each state replace them. Level and position come from the tree.
  - The Inspector adds "Why this state": own and rolled-up state, the children that drive the roll-up, the supporting elements with their properties, and the links. The lineage down to the master is the section after it.
- Abstraction (engine 3.11 lineage): when you select an element, the view highlights in each graph what it stands for below it and what it is part of above it.
  - The view follows forward lineage level by level down to the master (a lifted edge names all the lower edges and nodes that it aggregates). It follows reverse lineage up from the master (what a master node is part of).
  - Nodes get a dashed ring for what is below and a solid ring for what is above, both in the selection blue. The edges get the same marks.
  - There are at most 400 lookups for each selection.
  - Where the lineage of the engine is partial, the Inspector says so. It does not show the highlight as complete. An element that comes from a windowed `Group`, `Rollup`, `Threshold` or `Series` has only its group key. A graph that reads through an aggregate is listed in `incompleteIn`.
- References (engine 3.11): a relationship that names an endpoint that the graph does not hold is drawn to a stub node. The stub is hollow with a dashed outline. Its label comes from the identity key that the engine reports (`◌ cluster / namespace / name`). Its type is `<entity type> (reference)`, so the Types filter can hide it. Its edges are dashed.
  - The Inspector says why the endpoint is missing: `absent` (no graph holds it), or in which other graph it is, with a link that opens it there.
  - Canvas reads references for the selected graph revision. It shows a warning if a page fails. Static exports contain references for the final revision.
  - The stubs have generic names until the reasons arrive, and for a source that gives none.
  - There are at most 5000 stubs for each graph. The status line counts edges beyond that as not drawn.
  - The entity that arrives takes the place of its stub.
- Edge kinds (engine 3.17) in a graph view (`src/app/edge-kinds.ts`, pure): each kind has its own line pattern, head and color. Composition is solid with a diamond. Dependency is dash-dot with a spike. Communication is dotted with a triangle. Support is thin and faint. The legend names them from the declaration of the ontology.
  - Support is left out by default. An element that only supports others (a signal, evidence) is not drawn. The element that it supports has `(+N)` and the Inspector lists them. "Edge kinds" in Filters brings any kind back.
  - A relationship type that the ontology declares `rollup` (engine 3.49, the roll-up edge `Affects`) restates the edges that it follows. It is left out by default, with its own checkbox.
  - A graph with a hierarchy and declared kinds is laid out by kind:
    - The hierarchy and the compositions toward what nothing depends on stack the parts top-down (workload, service, deployment, pod, node, pool, cluster).
    - What a part depends on, and the compositions toward what is depended on, stand in columns to the right of it in its row (cache and storage, database server, then its private endpoint, then the network).
    - A gateway that exposes a part stands to its left.
    - Communication is drawn over that layout and does not take part in it.
  - When something is wrong, each origin (below) has `⚑`. The way from the top to the origin through the wrong elements is drawn with thick rings and edges in the danger red.
  - Labels have the name and the glyph of the state. The value is in the Inspector and the element list.
  - A graph whose elements hold no value of the colored property keeps its type colors.
  - The tree view follows the cause of each state:

  ```mermaid
  flowchart TB
    Q{"edges of a rollup type<br/>of kind composition or dependency?"}
    Q -->|yes| R["links: those edges, from the element<br/>whose state takes in the other's"]
    Q -->|no| H["links: the hierarchy and the other<br/>compositions and dependencies"]
    R --> O["origin ⚑: wrong state, own severity<br/>equal to the rolled-up one"]
    H --> O
    O --> P["opens on the path from the top to each origin;<br/>every row above says 'through' which part"]
  ```

  A graph without own severity marks as origin a wrong element that takes in no wrong one. The hierarchy by each declared kind (Composition, Dependency) is a choice beside Cause (`src/app/tree-model.ts`, `hierarchyChoices`).
- [Level 1] Canvas opens the registered default source. The ontology view starts with the active graph's module. A guide can select a different module. A new projection uses the master graph of its space for the first graph input.
- [Level 1] A color role alone does not hide an element. For optional grouping, select **Filters**, **Groups**, then **Supporting elements**. This option uses a relationship with roles at one end only. To show the elements again, select **Expand all**. See the [browser checks](../knowledge-graph/GENERALITY.md#results-after-the-corrections).
- A derived graph with nodes, no edges and relationship types that its ontology declares shows a notice on its canvas (`edgelessNotice`). The notice says that the graph holds no edges, so nobody takes the missing lines for a rendering fault.
- Value roles (engine 3.2): each property entry of the ontology can have `presentation: [{ value, role }]` with the roles `ok`, `warning`, `danger`, `unknown`, `neutral`.
  - When the ontology of a graph has roles for a property of nodes (or of edges), that property colors them by default. The roles map to Fluent status tokens (`colorStatusSuccessForeground1` and the warning and danger ones; `colorNeutralForeground2` and `3` for neutral and unknown). The tokens are from the light or dark theme for the canvas and from the active theme for the legend. The user overrides the default for each graph: another property, or type colors.
  - When a target has roles for several properties (the `workload` graph: `Component.state`, `ComponentSignal.signalState`), the default keeps all of them. An element takes the worst role (danger, warning, unknown, ok, neutral) among the hinted properties that it has. Its text names the property (`state: Healthy`). The legend and the element list say so.
  - A value without a role is neutral. In high contrast, the glyph (`✓ ⚠ ✖ ? ○`) and the word carry the role.
  - `src/source/presentation.ts` reads exactly that shape and removes it from the ontology before schema validation (the contract schema forbids extra fields).
  - You can also edit roles: the Definitions tab, "Value roles", gives a value of a property a role as a `ValueRole` node in the `presentation` slot of the property.
- Ontology: types as a Fluent Tree beside the ontology drawn as a graph. For the engine, the catalog ontology of the module and its text.

### Review a coverage finding

Open a finding at the head of the live coverage or conflicts graph. **Review rule** opens its role, target and rule revision. Use **Preview change** to compare the draft with the published graph. The comparison shows which findings would change and the counts for each affected source and role.

From a conflict, follow **Derived from** to the coverage finding. Expand **BasedOn** in the connections of the Inspector to read each receipt. Two receipts for the same item and role count once in the eligible population. The preview stays open while you examine them. **Publish rule** commits the reviewed change. **Discard draft** closes the preview and drops the edit. [Worked example](../engine/standard/README.md)

## Projection editor (engine source)

An edit session is a **draft** on the engine (`POST /drafts`). The browser keeps its own copy of the catalog graph of the draft. Each projection is a file of its own, written in a language that the engine names for it (`GET /definitions`, `projections`: projection, file, language). `src/ui/editor/languages.tsx` maps GKQL to its editor. Other languages open as read-only source (`GET /definitions/{file}`).

The phase of the editor (`src/state/editor-phase.ts`). A draft session is open only in `ready`:

```mermaid
stateDiagram-v2
  [*] --> closed
  closed --> opening: open
  opening --> ready: opened
  opening --> failed: failed
  failed --> opening: open
  ready --> opening: open
  state ready {
    [*] --> idle
    idle --> working: start (undo, redo, preview, commit, store, command)
    working --> idle: done of the same work
  }
```

### Edit a projection

- [Level 1] Open **Projection editor** with a writable engine. Select a projection or **New projection**. Select the module, output graph and inputs.
- [Level 1] Use **Program** for the inputs, parameters and rules. Select **Add operation** to add a node. The editor connects the selected operation if the new node accepts it.
- [Level 2] Drag a handle to another node. With the keyboard, press Enter on the handle and then on the destination. Use **Operation** to change an input, expression, drawing or table. **Rename** also changes the wires.
- [Level 2] Press Delete to remove a selection. Use Ctrl+Z and Ctrl+Shift+Z to undo and redo. Alt+arrow moves a card without changing the program.
- [Level 2] **GKQL** shows the same program as text. An invalid edit keeps the last valid graph. Use text for comments or if the browser cannot keep numbers exact.
- [Level 1] Select **Check & store**. In **Bindings**, select the output graph. Connect the inputs and set parameter values. Select **Check & store bindings**.
- [Level 1] Use **Versions and preview** to compare the output with the published graphs. Ctrl+S opens **Commit**. A commit activates the draft.
- [Level 1] If the draft expires, review each local change. In **Module GKQL**, use **Definition file** for a new projection or a separate space module. Store the projection before its binding.

### Step through a draft

- [Level 1] **Debug** runs a preview of the stored draft. Select the graph instance if a projection has more than one output graph. Change **Sample rows** or **Evidence cut**, then select **Run preview**.
- [Level 1] Select an operator in **Replay step**. Select **Breakpoint**, **Restart**, then **Continue**. Use **Previous** and **Next** to examine the input and output rows. A breakpoint stops the replay display. Live processing continues.
- [Level 2] One verb can use more than one operator. A row source can have no separate step. For an output that writes a graph, inspect the input rows. A sample can have fewer rows than the operator result.
- [Level 1] To check the [research graph](../knowledge-graph/README.md#run-the-example), use a local copy. Omit `--read-only` when starting its engine. Select `research: support` and cut 93. Stop at `answer`. The `Threshold` row shows one positive reading, one negative reading and `Conflict`.

### Change the editor language

- [Level 3] Put a version 1 plugin in [`src/editor/gkql-plugins`](src/editor/gkql-plugins). Vite loads the JSON files at build time. Refer to [the built-in declarations](src/editor/gkql-plugins/core.json) and [the field types](src/editor/gkql-language.ts).
- [Level 3] Each entry in `nodes` declares a unique `verb`, a `description`, a `group`, `ports` and `fields`. The group sets the menu section. An `output` node has no row output.
- [Level 3] Each port accepts one wire by default. Set `min` to zero for an optional port. Use `many` for multiple wires. An `input` field selects a graph or a row source. The optional `policy` declaration identifies the source port and the columns to edit.
- [Level 3] Use `record`, `map` and `list` to join fields. Each field needs a `kind` and a `label`. Use `initial` for a default. The `program` section declares fields for the whole projection.
- [Level 3] In `functions`, `aggregates` and `observations`, give each function its argument count or `"many"`. For a separate editor, pass the result of `composeGkql` as its `language`. Include `coreGkql` for the built-in verbs. Duplicate definitions fail registration.
- [Level 2] A plugin can add controls and connection rules without changes to the editor. The engine must support each verb that it runs. Refer to the [plugin tests](tests/gkql-editor.test.tsx).

### Check the editor

- [Level 2] Run `npm --prefix canvas test` from the repository root. The [engine test](tests/engine/gkql-engine.test.ts) checks creation, intermediate rows, commit, restart and restore.
  - `replica.test.ts`: Theorem 12.1 of the paper end to end. A replica that follows the feed of the engine for each graph of the estate is equal to the state that the engine serves for that revision, after each patch.
  - `tests/engine/global-setup.ts` serves the estate fixture from the Release build on a free port and stops it afterwards. It first brings the build up to date, so `dotnet` is necessary. `ENGINE=http://127.0.0.1:5080` uses an engine that already runs instead.
  - That build is a Release build of the engine, so `npm test` counts as an engine build where engine builds run one at a time.
  - The files share the one engine and commit to it, so they run one after the other.

## Documents (engine 3.4)

A graph whose entry in `/space` has `"document": true` shows in the data view as a page with the tabs Document and Graph (Document first). The page is the Markdown of `GET /graphs/{g}/document?revision=N` for the revision that the timeline shows, so scrubbing changes the document. At the head, the page follows the event stream (the version of the graph changes, the view asks again). A revision is immutable and fetched once. The head asks with `If-None-Match` and keeps its copy on `304`. The engine writes a fixed subset (headings, lists, tables, escaped data text). `src/core/markdown.ts` reads it and Fluent `Title`, `Text` and `Table` draw it. `npm run a11y` checks it in the three themes on an engine that serves a document graph (`readinessReport` in the public estate). It says so when there is none.

## Accessibility

- Tests:
  - `tests/ui/a11y.test.tsx` is the one file that runs axe. It runs on each view, the three themes, both dialogs and the states that the other UI tests reach, in jsdom (structure, names, roles). The states are the document view, the tree with rows, the element list with the inspector, the identity effect table, and the edge kinds legend and filter.
  - `tests/ui/keyboard.test.tsx` covers the element list, the connections tree and the shortcut dialog by keyboard.
  - `scripts/a11y-cdp.mjs` runs in Chrome what jsdom cannot do: color contrast on each view in light, dark and high contrast, tab order, arrow keys in the toolbar and tab list, dialog focus in and back to the opener, visible focus. It also tests the editor: the GKQL graph in each theme, the GKQL text, the Definitions tab, and `Ctrl+S` that opens the commit dialog with focus inside.
- Last recorded run: last full pass before the gkql-only engine (#132): 0 axe violations in 32 page and dialog checks, 12 of 12 keyboard and highlight checks pass, each role color of the legend found in the three themes. Findings fixed on the way: the Rejected button name did not contain its visible text; the editor card names did not contain their visible text (SVG text elements join without spaces); tooltips inside ports counted as visible text; the Fluent portal inherited layout styles from the provider (a full-screen cover) and the dialog did not return focus. The tabster focus guards (`i[data-tabster-dummy]`, `aria-hidden` with `tabindex`) are Fluent internals and are excluded from the axe run.
- Remains: no screen reader pass (NVDA, VoiceOver). The WebGL canvas itself is a single focusable group. Its content is available through the Elements list and the inspector, not through the canvas. The verb cards of the GKQL graph and their handles are buttons. The steps are a list box.

## Telemetry

Telemetry readings are indexed by time. A health projection can turn a change in a measured state into a graph revision. In the kiln example, select an instrument in `rating` to see `changedIn`, the window when the current state began. The timeline shows the inputs and catalog revision for the displayed patch. A late reading can change the evidence window while the state still reads `Ready`. [Kiln policy and replay](../engine/standard/README.md)

- Seam: `TelemetryBatch` (columnar: graph, tick, target `node` or `edge`, property, optional ids, `Float32Array` values). Dense batches (ids omitted) hold one value for each element of the initial snapshot in snapshot order. This is how 300k edge values for each tick travel. Sparse batches have element ids and update on top of the previous tick (also for elements added after the snapshot).
- Sources declare `Meter`s (property id, target, label, unit, range, optional warning level, `sqrt` scale for heavy-tailed rates) and default channel mappings. The engine declares no warning level since PROTOCOL 3.67. The viewer sets it in Filters. A source offers either a pull `TelemetryFeed` (static file, synthetic generator, simulated stream) or pushes `telemetry` stream events (a live engine source). Telemetry files are NDJSON, one sparse batch on each line, validated line by line. Bad lines are rejected visibly like each other record.
- Synthetic estate: request rate, error rate and latency on each edge, CPU and memory on each node, with a deterministic incident (first cluster and its callers: errors, latency and CPU rise from tick 10, recover by tick 50). A Web Worker generates the values as a pure function of (element, tick), so any tick can be generated again.
- Time: one axis for the whole graph space, in seconds. Telemetry frames are at their window start. Revisions are at their commit time when the source gives one (`Patch.time`; from the engine, the `time` of a patch stream event and `GET /graphs/{g}/revisions` for the history, protocol 3.54). Otherwise the view places them by order on the telemetry windows, and the timeline says so ("revisions placed by order", "some revisions placed by order" when history has none and live patches have). Play goes only to the points where a visible graph changes. It stays one second at each revision. The step buttons and the slider reach each point. When you move the slider, each graph moves to the revision and the telemetry window that are valid at that instant. The synthetic and demo sources have no commit times and place revision k at window k. The simulated stream delivers window k together with patch k and can keep producing windows after the last patch. Telemetry windows are keyed by time, so a revised (late) window updates its frame in place.
- [2] The store keeps the received numbers in the last 61 windows, or 241 for small graphs. Canvas uses the numbers for warnings. It converts the sizes and rates to bytes for display. A sparse batch changes only the specified window. A missing measurement leaves a gap in the line. A measured zero is a value.
- Rendering: three byte channels for each target are GPU attributes. They are updated without layout work or instance rebuilds. Edges: width, flow pulse speed, state. Nodes: ring gauge, size, state. Each channel has a metric that you can select. Thresholds are editable.
- Non-color cues: width and pulse speed carry the rate. At or above the threshold, an edge turns red and dashed. A node gets a thicker segmented ring, a larger size and a `!` mark. At overview zoom the ring is too small to draw, so only the size cue and tint remain.
- Level of detail: pulses animate only when edges are long enough on screen and fewer than about 40k are visible (otherwise the view stays idle between ticks). While the view moves or animates, edge density adapts to the frame time.
- Inspector: a sparkline for each metric of the selected element over the stored window, with the threshold line and the current tick marked. Tooltips show current values.
- Derived graphs carry their own telemetry. The synthetic estate produces it for the ownership tree and the dependency graph with the same incident. The engine produces it for its derived graphs.
- Limits: dense batches reach only elements that are still in their snapshot slot. The synthetic generator does not produce telemetry for pods that patches added. Scrubbing before the stored window shows the oldest stored frame.

## Engine source (protocol version 3)

`EngineSource` (`src/source/engine.ts`, wire details in `engine-protocol.ts`) implements `GraphSource` over `engine/PROTOCOL.md` version 3. The editor side is `src/editor/service.ts`.

- History over HTTP from immutable URLs, then one WebSocket subscription `{op: "subscribe", graphs, run, after: seq}` for all graphs. Each record is validated against the contract schemas. Invalid records and protocol errors appear in the Rejected list.
The link of the stream (`Link` in `src/source/engine-stream.ts`, a pure `transition(state, event)`):

```mermaid
stateDiagram-v2
  [*] --> none
  none --> connecting: a graph's history is in
  connecting --> open: socketOpened
  connecting --> waiting: socketClosed
  open --> waiting: socketClosed, SlowConsumer
  waiting --> connecting: reconnectDue, after 0.5, 1, 2, 5 s
  open --> ended: wsEnd
  ended --> closed: dispose
  closed --> [*]
  note right of closed: dispose closes from any state, socketUnavailable leads to unavailable (history only)
```

- On reconnect the stream resumes after the last sequence number. A skipped revision is filled over HTTP. `gap` and `AheadOfHead` trigger a resync (reload from a snapshot). `SlowConsumer` reconnects. `activation` resets stored telemetry and reads it again.
- On activation Canvas refreshes graph bindings from `GET /space`. The Inspector follows the `inputPorts.rules` of the coverage graph to the graph that owns the rules, then reads its `projectionFile`. If a project binds a different rules graph under the same graph names, the next review opens the new file. [Binding test](tests/engine-source.test.ts)
- [Level 1] The [reconnect test](scripts/check-reconnect.mjs) uses one Chrome page and two runs on the same port. See the [browser checks](../EVIDENCE.md#phase-4-browser-checks).
- [Level 1] A late change can make a result `Unknown` until the calculation finishes. Select the earlier revision to see the original reading and rule. The inspector gives the capture time of a later withdrawal. **Gap in evidence** identifies each affected graph.
- Canvas reads `/evidence` for cuts, late rows and gaps. At a time with more than one cut, select **Cut** to inspect an intermediate result. Open **Source receipt** at a receipt cut to see the key, version and admission result. Requests for forward and reverse lineage include the run and the cut. Each page must agree with the selection and the result count. Failed requests have a warning. Select the element again to retry.
- The `catalog` graph is served like any other graph, with the kernel as its ontology. The editor reads it through `src/core/catalog.ts` (modules, types, identity domains, projections, operators, ports, wires, rules with direction class).

## Engine protocol notes

`engine/PROTOCOL.md` version 3 with the 3.1 corrections, against the engine built from the working tree on 2026-11-10. The workarounds for the version 3 mismatches are gone. The stream resumes after `seq` of `GET /space`. Restore uses the patch in its answer. A module version bump commits and rewrites the import pins of its dependents (the text-to-graph diff includes the modules that `/check` reports as affected). `catalog/meters` is no longer asked for.

Found while verifying (not worked around silently):

- Extract of a lens rule (`tree` of `capabilityView`) answers a patch. The draft then has two problems (`source of Under is emitted by no create emit of this projection`, and the same for the target). The reason is that the new projection emits the relationship but not its endpoint entities. Extract of `capabilities` and `tree` together answers `UpdateWithoutCreate` (`counts` updates what moves). Inline and move rule apply cleanly. Undo of all three restores the module.
- An identity component that was built without its `component` relationship made the module unprintable with `Value cannot be null. (Parameter 'key')`. This is a raw exception with no element id (the canvas now builds the relationship).
- A patch that removes and creates the same element id answered HTTP 500 with an empty body (the canvas now merges such edits into one change).
- Dangling relationships (`dangling` for each graph in `/space`) are drawn to reference stubs (see Views). Only those beyond the stub cap are counted in the status bar as not drawn.
- A Match with no pattern node and similar incomplete operators now answer `Unprintable` with an element id. The id is the projection (`Projection deploymentHealth is incomplete: a required slot, reference or value is missing`), not the Match, so the canvas cannot flag the card.
- A constraint with a name that is not the default of the engine (`kind-Type[.property]`) prints as a named constraint and breaks the module text. The canvas names constraints by that default (a key has no property in its name).
- The `activation` of the graph space that names a new graph makes the canvas reload the source (see below).
- The canvas has no in-place edit of a data graph, so it does not use `POST /graphs/{g}/edits` and the editability endpoint.
- Stacked projections: the breadcrumb of each projection of `acme.workload` runs from the source graph through `master` (`ingest`). The breadcrumb of `workloadStructure` ends in the projection that it feeds, `workloadHealth`. The breadcrumb follows each input by level: a graph stands after each graph from which it is computed, and graphs of one level stand side by side. The breadcrumb of `workloadHealth` runs from the source graph through `master` (`ingest`) to `workloadStructure`.

## Visual language

- Renderer colors (`src/render/theme.ts`) follow `DESIGN.md`: drafting blue for the selection, its identity in other graphs and the live flow. Ink for the changes of a revision. The status colors of Fluent for errors and warnings. Muted tints, none blue, for types, roles and edge kinds. Chrome colors are Fluent tokens.
- Color is never the only signal. Node shape and label give the type. Added is a solid ring and `+`, changed a double ring and `Δ`, removed a dashed ghost and `−` (all three in ink). The same entity elsewhere is a solid blue ring. A source element is a dashed blue ring. Editor problems are `✖` and `⚠` with text.
- Direction class (`forward ⇢`, `readonly ⇥`, `bijective ⇄`, `lens ⇋`, `sync ↻`, `mixed ⇅`) is a first-class attribute: glyph and word on the projection, on rule cards and in the graph headers.
- The WebGL view has light and dark palettes; high contrast uses the dark palette.
- The layout is responsive: below 1000 px the panels stack.


## Graph sources

A graph source (the `GraphSource` seam) describes a graph space and yields, for each graph, a snapshot and then ordered patches.

- `telemetry` (optional) is the telemetry feed described above.
- `open()` returns the space: for each graph its id, role (master or projection), `GraphDescriptor`, `OntologyDefinition`, the producing `ProjectionDefinition`, and the graphs that feed it (`inputs`, `inputPorts`).
- `snapshot(graph)` returns the initial state (flat model: entities, relationships, version).
- `subscribe(graph, sink)` delivers `{type:"patch"}`, `{type:"rejected"}` and `{type:"end"}` events in order and returns an unsubscribe function. A live source continues to call the sink.
- `correspondences(graph)` (optional) returns records of derived element to source elements.
- `evaluate(definition)` returns `unavailable` or an output snapshot.
- `onRejected(cb)` reports each record that failed validation. The UI shows a counter and a list. Nothing is dropped silently. Patches that do not apply (wrong revision, stale before-state) are reported in the same way.
- `controls` (optional) gives play, pause, step, reset and speed for replaying sources. `review(graph)` (optional) gives two versions of a definition and their outputs.
- Wire shapes are the shapes in `brainstorm/contracts/schemas/`: `GraphPatch`, `GraphDescriptor`, `OntologyDefinition`, `ProjectionDefinition`, `GraphSpaceDefinition`, plus `EntityState` and `RelationshipState` in snapshots. Validation uses those schema files directly (`src/core/validate.ts`).
- An engine WebSocket or NDJSON source implements the same interface: `open` and `snapshot` come from the first messages (a `GraphExtent` page plus descriptor, as in `SnapshotPage` and `SnapshotSeal`). `subscribe` forwards `GraphPatch` messages after it validates them.

Implementations:

- `StaticSource` (`static.ts`): a manifest JSON points at a `GraphSpaceDefinition` file and, for each graph, an ontology, a snapshot file `{descriptor, extent}`, optional patches (JSON array, single patch, or `.ndjson`) and optional correspondences `[{target, sources:[{graph,key}]}]` with keys `n:<entity id>` or `e:<relationship id>`. Examples: `public/demo/operations/space.json` and `public/demo/repo/space.json`.
- `SimulatedStream` (`simulated.ts`): wraps any source and delivers its patches under play, pause, step, reset and a patches-per-second control. Each tick delivers the next patch of each graph.
- `SyntheticSource` (`synthetic.ts`): the estate generator with an ownership tree and a workload dependency graph derived from the master, their definitions, ontologies and correspondences. Generated data is trusted and is not schema validated for each record.

## Dependencies

- Runtime: `react`, `react-dom` (React 19), `@fluentui/react-components` and `@fluentui/react-icons` (Fluent UI v9), `zustand` (store), `ajv` (schema validation, `validateFormats: false`).
- Build and test: `vite`, `@vitejs/plugin-react`, `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/user-event`, `axe-core`, `typescript` (7).
- Vetting: all are the registry packages that their projects' repositories publish (`facebook/react`, `microsoft/fluentui`, `pmndrs/zustand`, `ajv-validator/ajv`, `vitejs/vite`, `vitejs/vite-plugin-react`, `vitest-dev/vitest`, `jsdom/jsdom`, `testing-library/*`, `dequelabs/axe-core`, `microsoft/TypeScript`). They have established maintainers and release history. `npm audit` reports 0 vulnerabilities. Rendering, layouts, spatial index and the node editor are in this directory. The scripts use the system Chrome and the built-in WebSocket of Node.

## Layout of the code

- `src/core`: pure model, patch application, diff, schema validation, synthetic estate, catalog reader, telemetry store, time axis.
- `src/layout`, `src/render`: layouts in a worker, WebGL2 renderer, spatial grid, view.
- `src/source`: the seam and its implementations.
- `src/app`: workspace (history, panes, selection, cross-graph highlight), data pane, telemetry hub, perf harness.
- `src/state`: store, reducer, effects, runtime, editor effects.
- `src/editor`: GKQL programs (`gkql.ts`), declarations (`structures`), palette types, session (draft, undo), engine service.
- `src/ui`: Fluent components; `src/ui/editor`: the editor of each projection language (`languages.tsx`), the GKQL editor, Definitions and the new projection dialog.
- Calculations are pure and tested. Actions (DOM, GL, workers, network) are at the edges.

## Not done or not verified

- On the `deploy-health` fixture (engine built from the working tree, graph `deploymentHealth`): nodes and `Talks` edges colored by `acme.deployhealth.state` with no user action. The legend lists `✓ Healthy (2)` and, at the unhealthy revisions, `✖ Unhealthy`. The timeline (10 points) goes Healthy, both Unhealthy, one Healthy and one Unhealthy, Unhealthy again, back to Healthy. This needed a fix: with one telemetry window, all revisions were placed on that window and the axis had two points. Revisions now go by order when there are fewer windows than revisions.
- Coloring is for each graph in the browser. The engine does not store the override.
- The document of the default source is the head only (a revision other than the head is refused). Its telemetry is delivered all at once after the history (by window, not time-aligned with the patches), also in the simulated stream.
- Abstraction: where the lineage of the engine is partial, the highlight is partial, and the Inspector says so. Lineage lookups are one request for each element (400 at most for each selection), so a selection high up in a large live space shows its highlight in steps.
- `gap`, `AheadOfHead`, `SlowConsumer` and `activation` are tested against a fake socket only. Resume was exercised live.
- Chrome only. No screen reader pass.
