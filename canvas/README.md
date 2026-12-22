# Canvas

Canvas shows the graphs of a Sattle graph space in the browser. You can follow a result to its records, move through time and change a rule. The [glossary](../GLOSSARY.md) defines the terms.

Three groups use Canvas:

- An operator opens a graph to see if a workload is ready, and which part is the cause.
- A reviewer examines a graph, its history and the records that support a result.
- An author of rules changes a projection and compares the result with the published graph.

Accessibility target: WCAG 2.2 AA in all parts, and AAA where the density of the graph permits it.

You can open the [saved example](https://abossard.github.io/sattle/canvas/) without an installation.

## Start

Use Node.js 24 or a later version. In this folder, run:

```sh
npm install
npm run dev
```

Open the address that the command shows. Canvas opens the saved example with one question. **Show me** goes to the revision with the answer and selects the element. **Open all tools** shows the filters, the element list and the ids.

To use a running engine, do the steps in [Start Sattle on your computer](../README.md#run-the-playground). Then open [Canvas with the engine source](http://localhost:5173/#source=engine).

- `ENGINE_PORT=5091 npm run dev` uses an engine on a different port. The default is 5080.
- `?engine=URL` in the address uses a different engine address.

The browser must support WebGL2 for the drawn graph. Without it, Canvas shows the lists.

## Learn with the developer guide

Select **Developer guide** in the header. Each lesson needs a local engine. Start it from the root folder of the repository.

| Lessons | Command | Subject |
| --- | --- | --- |
| [Azure and Kubernetes](http://localhost:5173/#guide=start) | `./scripts/tutorial.sh prepare`, then `./scripts/tutorial.sh serve` | An adapter, the ontology, a tree, a report and a health rule |
| [Submission review](http://localhost:5173/#guide=trace-submission) | `python3 scripts/review-flow.py serve` | The calls of one request, the coverage and a correction of the receiver |
| [Kiln health policy](http://localhost:5173/#guide=kiln-policy) | `python3 scripts/kiln-guide.py serve` | An expired reading, two consumers of one probe and a completed batch |

The public example for the first group is synthetic and small. Four lessons need Pods, calls or private links, so they need your own capture:

- Explore the master graph
- Map Kubernetes workloads
- Connect Deployments to Azure scale sets
- Derive another connection

The [lab](../lab/README.md) makes a capture. To use it, run `./scripts/tutorial.sh prepare CAPTURE-DIRECTORY`.

The [games](../engine/examples/rattle/README.md) also use Canvas. They have their own commands.

## Views

| View | Contents |
| --- | --- |
| Data graph | One graph with filters, a timeline, telemetry and the Inspector |
| Graph space | All graphs on one time axis |
| Projection editor | The rules as a graph and as text |
| Ontology | The types and relationships of a module |

The saved example has the six graphs of the space [`operations`](../engine/definitions/acme.space.module.gkql.json). `master` has the observations and `authored` has human input. `serviceTree` and `capabilities` show dependencies. `readiness` and `readinessReport` show the result of the policy. Readiness does not show that a user request succeeds.

### Data graph

- The **Elements** tab lists the nodes or the edges of the same graph. It shows at most 300 rows. Use it with a keyboard or a screen reader.
- The Inspector shows the properties, the connections and the records that support an element.
- When you select an element, Canvas marks its parts in the other graphs. A dashed ring is on the elements below it. A solid ring is on the elements above it. One selection makes at most 400 requests, and the Inspector shows if the result is not complete.
- An edge can refer to an element that the graph does not have. Canvas draws a hollow node for it, and the Inspector gives the reason. A graph has at most 5,000 of these nodes.
- **Filters** contains the types, the edge kinds and the color by property. Edges that give only support are hidden at the start.
- The color of a state always has a glyph and a word: `✓`, `⚠`, `✖` or `?`. The ontology gives each value its role.
- A label uses the property that the ontology names. If there is none, it uses a name property, and then the type with a number. A label never shows an internal id.

### Tree

A graph opens as a tree if its ontology marks a hierarchy.

- If a state is wrong, the tree opens on the path to the origin. An origin has the glyph `⚑`.
- Each row shows the state, the number of descendants for each state, and `Δ` if the row changed.
- An element with more than one parent shows its children one time only. The other rows have the text "shown above".
- The Inspector shows **Why this state**: the state of the element, the children that cause it and the supporting records.

### Document

Some graphs are documents, for example `readinessReport`. They have the tabs **Document** and **Graph**. With a running engine, the document changes when you move the timeline.

### Time and telemetry

- All graphs use one time axis. When you move the slider, each graph shows the revision and the telemetry of that time.
- **Play** stops for one second at each revision of a visible graph.
- If a source gives no time for a revision, Canvas uses the order of the revisions. The timeline shows this.
- If one time has more than one cut, select **Cut** to see each result.
- **Gap in evidence** names the graphs that a gap can change. A late record can make a result `Unknown` until the calculation finishes.
- A measured zero is a value. A missing measurement leaves a gap in the line.
- Width and pulse speed show a rate. An edge above its limit is red and dashed. A node above its limit is larger and has the mark `!`.

### Links

The graph sources are `engine`, `demo`, `demo-stream`, `repo`, `synth-small`, `synth-medium`, `synth-100k` and `synth-100k-stream`.

The address holds the source, the view, the graph, the time and the selected element:

`#source=demo&view=data&graph=readiness&time=180&node=readiness/ID`

- `edge` replaces `node` for an edge. `cut` selects one cut at that time.
- A cut number belongs to one run of the engine. If the cut and the time do not agree, Canvas uses the time.
- A link without a time shows the newest data.
- **Back** and **Forward** go through the views, the graphs and the elements that you selected.

## Change a rule

The editor needs an engine that permits changes. Your changes are in a draft on the engine until you commit them.

### Edit a projection

1. Open **Projection editor**. Select a projection or **New projection**. Select the module, the output graph and the inputs.
2. Use **Program** for the inputs, the parameters and the rules. Select **Add operation** to add a node.
3. To connect two nodes, drag the handle to the other node. With the keyboard, press Enter on the handle and then on the other node.
4. Use **Operation** to change an input, an expression or a table. **Rename** also changes the wires.
5. Select **Check & store**.
6. In **Bindings**, select the output graph, connect the inputs and set the parameters. Select **Check & store bindings**.
7. Use **Versions and preview** to compare the output with the published graph.
8. Press Ctrl+S to open **Commit**. A commit activates the draft.

More information:

- **GKQL** shows the same program as text. If the text is not valid, the editor keeps the last valid graph. Use the text for comments and for numbers that the browser cannot keep exact.
- Delete removes a selection. Ctrl+Z and Ctrl+Shift+Z undo and redo. Alt and an arrow key move a card without a change to the program.
- If the draft expires, examine each local change again. In **Module GKQL**, use **Definition file** for a new projection. Store the projection before its binding.

### Step through a draft

1. Select **Debug** to run a preview of the stored draft. If a projection has more than one output graph, select one.
2. Change **Sample rows** or **Evidence cut** if necessary. Select **Run preview**.
3. Select an operator in **Replay step**. Select **Breakpoint**, **Restart** and then **Continue**.
4. Use **Previous** and **Next** to examine the input rows and the output rows.

More information:

- A breakpoint stops the display only. The engine continues to calculate.
- One verb can use more than one operator. A row source can have no step.
- A sample can have fewer rows than the result of the operator.
- To try this on the [research graph](../knowledge-graph/README.md#run-the-example), use a local copy and start its engine without `--read-only`. Select `research: support` and cut 93. Stop at `answer`. The `Threshold` row shows one positive reading, one negative reading and `Conflict`.

### Review a coverage finding

1. Open a finding in the newest revision of the coverage graph or the conflicts graph.
2. From a conflict, follow **Derived from** to the finding. Expand **BasedOn** to read each receipt.
3. Select **Review rule** and change the target.
4. Select **Preview change** to see which findings change.
5. Select **Publish rule** or **Discard draft**.

The [submission example](../engine/standard/README.md) has all steps.

### Add an operation to the editor

The editor reads its operations from JSON files in [`src/editor/gkql-plugins`](src/editor/gkql-plugins). Vite loads them when it builds Canvas. A plugin adds controls and connection rules. The engine must support each verb that it runs.

- An entry in `nodes` has a unique `verb`, a `description`, a `group`, `ports` and `fields`. The group sets the section of the menu.
- A port accepts one wire. Set `min` to zero for an optional port, and use `many` for more than one wire.
- Use `record`, `map` and `list` to join fields. Each field has a `kind` and a `label`. `initial` gives the default.
- `functions`, `aggregates` and `observations` give the number of arguments of each function, or `"many"`.
- For a separate editor, give the result of `composeGkql` as its `language`, and include `coreGkql`. A duplicate definition is an error.

See the [built-in operations](src/editor/gkql-plugins/core.json), the [field types](src/editor/gkql-language.ts) and the [plugin tests](tests/gkql-editor.test.tsx).

## Test and build

Run these commands in this folder.

| Command | Result |
| --- | --- |
| `npm run build` | Checks the types and writes the site to `dist/` |
| `npm test` | Runs all tests. The project `engine` builds the engine and needs `dotnet` |
| `npm test -- --project pure` | Runs the unit tests and the component tests without an engine |
| `npm run a11y` | Checks accessibility in Chrome |
| `npm run document-live` | Compares a live document with the engine |
| `npm run perf` | Measures the speed. See the [measurements](PERF.md) |
| `npm run demo` | Writes the saved example again from the engine |

- `ENGINE=http://127.0.0.1:5080 npm test` uses an engine that already runs.
- For `npm run document-live`, first run `./scripts/demo-replay.sh --speed 10` from the root folder of the repository. Exit code 2 means that the check saw no change. If this occurs, use a lower speed.
- `npm run demo` uses the Release build of the engine. It stops if the build is missing or is older than its sources. `npm run demo -- --build` builds the engine first. Commit the result. Edit only `question` in `public/demo/estate/manifest.json` by hand.
- `node scripts/question-cdp.mjs BASE-URL SCREENSHOT-DIR` checks the first visit in Chrome, on a desktop and on a phone, in light and dark.
- `npm run a11y` needs Canvas on port 5173 and the engine on port 5080. Exit code 1 means that a check failed. Exit code 2 means that a check did not run.

To start the engine for `npm run a11y`, run this command from the root folder of the repository:

```sh
dotnet engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll serve \
  engine/tests/Sattle.Tests/fixtures/deploy-health \
  --defs engine/definitions --space operations --port 5080
```

## How Canvas works

| Folder | Contents |
| --- | --- |
| `src/core` | The graph model, patches, differences, the time axis and the validation |
| `src/layout`, `src/render` | The layouts in a worker and the WebGL2 view |
| `src/source` | The sources of graphs |
| `src/app` | The history, the panes and the telemetry |
| `src/state` | The store, the reducer and the effects |
| `src/editor` | GKQL programs, drafts and the engine service |
| `src/ui` | The components. The [design](DESIGN.md) gives their look |
| `examples` | The developer guide, the games and the synthetic estate |

### State

- One Zustand store holds plain data. A pure reducer changes it. Effects do the work outside the store.
- The graphs, the histories and the draft session are not in the store. They are in `src/state/runtime.ts`.
- Patches and telemetry go to the runtime in the order of their arrival. The store receives short summaries, so a frame does not render a component.

### Sources

A source gives the space, a snapshot of each graph and then the patches in order. The interface is `GraphSource` in [`src/source/types.ts`](src/source/types.ts).

- `StaticSource` reads saved files. `npm run demo` makes them. For each graph there is an ontology, a snapshot, the patches, the lineage, the references (`NAME.references.ndjson`) and the telemetry (`NAME.meters.json` and `NAME.windows.ndjson`).
- `SimulatedStream` gives the patches of a different source with play, pause and step.
- `SyntheticSource` makes an estate from a seed. Canvas trusts this data and does not validate each record.
- `EngineSource` reads a running engine with [protocol version 3](../engine/PROTOCOL.md).

Canvas validates the records of an engine or a saved file with the [schemas](src/core/schemas). **Rejected** in the header lists each record that is not valid.

### Connection to the engine

Canvas reads the history with HTTP. Then it opens one WebSocket for all graphs.

```mermaid
stateDiagram-v2
  [*] --> none
  none --> connecting: a graph has its history
  connecting --> open: socketOpened
  connecting --> waiting: socketClosed
  open --> waiting: socketClosed, SlowConsumer
  waiting --> connecting: reconnectDue, after 0.5, 1, 2, 5 s
  open --> ended: wsEnd
  ended --> closed: dispose
  closed --> [*]
```

- After a new connection, the stream continues after the last sequence number. Canvas reads a missing revision with HTTP.
- `gap`, `AheadOfHead` or a different run of the engine makes Canvas read a new snapshot.
- A revision number is unique in one run of the engine only. So the browser asks the engine if its copy is still valid. Canvas does not keep its own copy.

## Limits

- The checks use Chrome only. No person tested Canvas with a screen reader.
- The drawn graph is one item for a screen reader. Its contents are in **Elements** and in the Inspector.
- The tests of `gap`, `AheadOfHead`, `SlowConsumer` and `activation` use a simulated connection. The [reconnect check](scripts/check-reconnect.mjs) uses Chrome and two runs of the engine.
- The saved example has the newest document only.
- The browser keeps the choice of a color for a graph. The engine does not store it.
- Canvas does not change a data graph directly. It changes rules only.
