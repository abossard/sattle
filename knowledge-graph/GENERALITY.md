# Can Sattle project a graph about a different subject?

- [Level 1] Yes, for the [museum](generality/definitions/museum.module.gkql.json). The same engine also projected a trading graph and an infrastructure graph. Each gave the same titles, directions, count and source links after renaming.
- [Level 1] The product had domain bias. Canvas selected an unused operations module. The command line changed the definitions because of a directory name.
- [Level 1] The graph model also has limits that apply to all subjects. Two distinct citations with the same type and endpoints made one link. The link kept the two source keys.
- [Level 3] The first result is evidence for a typed graph with directed relationships. The citation result disproves support for every graph with independent parallel relationships.

[Level 1] The [corrections](#results-after-the-corrections) and [research graph](README.md) follow these baseline checks. The tables keep the original failures for comparison.

## Scope and method

[Level 4] Check general use before the [research example](REQUIREMENTS.md). Keep each problem, including problems that cannot change this example.

[Level 3] Use product revision `4bf788ac31b5d32c743f15dffd5dee176a0df18f` as the baseline. All line numbers below refer to that revision.
Change the subject and keep the graph structure and rules. Compare the contents after mapping the names.
Then keep the subject and change one property of the graph or the operating conditions.
Inspect the inputs, graph, projection, history, output and display separately.

- A subject or example that changes a result or hides an item without a request shows bias.
- A limit that persists across subjects restricts the model or the interface. Some limits form part of the contract.
- An optional feature for a subject is no evidence of bias in unrelated graphs.
- An incorrect result, a refusal and an untested case have different consequences. Keep them separate.

## Repeat the main checks

[Level 1] From the repository root, run these commands. The check starts local servers on free ports and closes them.
It keeps the records, definitions and outputs under `.work/knowledge-graph/generality-*`.

```sh
dotnet build engine/src/Sattle.Cli -c Release
python3 knowledge-graph/generality/check.py
```

The [check](generality/check.py) compares live results with the [six source records](generality/capture/works.ndjson).
It also reports the result after adding a citation, a shortcut and graph names that differ only by a capital letter.
Read the reported differences. An exit code of zero alone cannot show that a model meets a requirement.

[Level 1] For the browser check, copy the three [definitions](generality/definitions) to `.work/knowledge-graph/mixed/definitions`.
Add this unused module as `acme.ops.module.gkql.json` in the copy.

```json
{"module":"acme.ops","version":"1.0.0","entities":[{"name":"Service"}]}
```

Use the copy for `--defs`. Start these commands in separate terminals from the repository root.

```sh
dotnet engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll serve knowledge-graph/generality/capture --defs .work/knowledge-graph/mixed/definitions --port 5262
ENGINE_PORT=5262 VITE_CANVAS_EXAMPLES=off npm --prefix canvas run dev -- --host 127.0.0.1 --port 5261 --strictPort
```

Open `http://127.0.0.1:5261/` in Chrome. If startup fails, add `#source=engine&view=data`.
Select `collection`, then **Elements**, then **Ontology**. Check the selected module before you change it.

In **Projection editor**, select **New projection**. Enter `overview` and select `museum` for each ontology.
Keep the input unchanged. Select **Create projection**. Check that the new draft uses `collection`.

## Results that survived a change of subject

| Evidence | Control | Observation and boundary |
| --- | --- | --- |
| Level 1 | [Three subjects](generality/check.py) | Each graph kept East, West and 孤. East cited itself. East and West cited each other. The count was three, with three input entities. No time window, state or Azure type was necessary. |
| Level 2 | [Kiln](../engine/examples/kiln) renamed to a journal | The names included Article, Author and Cites. After mapping the names and identifiers, all 13 patches and seven windows matched. This check concerns the same rules on the same data. |
| Level 1 | Kiln with explicit definitions outside the repository | All 30 records loaded. In Chrome the impact graph had three nodes and two links. The editor opened a draft. No cloud connection was necessary. |
| Level 2 | Five records with a repeated citation | A node without a link remained in the count. Type names with spaces worked. A relationship kind named `citation` passed the checker. Canvas has a separate list of kinds. |
| Level 2 | [Input records](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/RecordAdapter.cs#L244-L275) | Two spellings of café, one with a combining accent, gave separate keys. An omitted optional field and a null optional field both indicated absence. |
| Level 2 | [Kiln](../engine/examples/kiln/capture/kiln.ndjson), second role then withdrawal | Removing the second record restored the link and the consumer. The final graph digest matched the original digest. |
| Level 2 | [Presentation checks](../canvas/tests/presentation-neutral.test.ts) | The 258 checks in seven Canvas test files passed. Renaming the kiln states preserved their display roles. |

## Domain and example preferences at the baseline

| Evidence | Preference and effect | Test for a correction |
| --- | --- | --- |
| Level 1 | [Startup](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/main.tsx#L9) requested `demo` when the only source was Engine. Chrome stayed at “Loading demo…”. An explicit engine link worked. | Open the bare address with and without examples. Use the registered default. Keep explicit links. |
| Level 1 | [Ontology](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/ui/OntologyView.tsx#L65) selected the unused `acme.ops` module for `collection`. | Select the active graph's module. Keep a selection that the user made. |
| Level 1 | [New projection](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/ui/editor/NewProjection.tsx#L20) sets the input graph to `master`. In the museum only `collection` and `report` exist. The selector showed `collection`. Create returned `unknown graph master`. | Create a draft without changing the input. Check the actual binding. |
| Level 1 | [Capture overlay](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Cli/Program.cs#L107-L144) applied a neighboring module under a directory named `captures`, even with `--defs`. The same inputs under `ordinary` gave `report` instead of `changed`. | Replay the same explicit definitions in both locations. Keep an explicit overlay available. |
| Level 1 | [Default definitions](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Cli/Program.cs#L90-L101) selected [operations](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/definitions/acme.space.module.gkql.json#L15) at the repository root. Replay rejected all 30 kiln records. | Repeat with a separate capture and definitions in one project. Keep the default example available. |
| Level 3 | [Latest](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Cli/Program.cs#L147-L159) means the newest dated directory in `lab/captures`. [Tenant](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Cli/Program.cs#L237) defaults to `lab`. An unrecognized `--tenant museum` passed with no effect. Neither feature requires Azure. | Use an explicit capture path. Verify the tenant before combining outputs from different projects. |
| Level 1 | [Grouping](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/app/graph-view-model.ts#L96-L114) can treat an ordinary relationship as support if only one endpoint type has a state role. [Canvas](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/app/data-pane.ts#L446) can then collapse the nodes. | Give only the book a state in an author and book graph. Both must remain visible by default. |
| Level 1 | [Labels](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/app/data-pane.ts#L38-L42) treat a slash as part of a resource path. `East/West` and `North/West` both show West. The inspector keeps the original. | Distinguish short titles with slashes. Keep useful labels for long paths. |
| Level 1 | [Meter limits](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/Export.cs#L298-L314) assume a minimum of zero and round the maximum. Seven readings from −85 to −50 gave 0 to −50. Small positive readings gave 0 to 0. | Check the live and saved range for all signs, zero and small fractions. Include all observations. |
| Level 1 | [Window period](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/Host.cs#L1230) and [meter period](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/Export.cs#L311) use whole seconds. Periods of 500 and 1,500 milliseconds became 0 and 1 second. The start times were distinct. | Check exact durations on the server and in the saved meters. Keep whole seconds for integral periods. |
| Level 1 | [Empty result](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/ui/Timeline.tsx#L90) can give Unknown for a graph with a nonzero revision and no known gap. | Withdraw the last item with and without loss. Distinguish a known empty graph from a missing result. |

## Optional conventions

[Level 3] These choices have an effect when the graph or the user selects the applicable feature.

| Feature | Scope and contrary evidence |
| --- | --- |
| [Kernel](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Core/Kernel.cs#L137-L155) | The vocabulary includes address normalization, telemetry modes and five status roles. A plain graph needs none. The declared delta mode has no full implementation. |
| [Tree and color](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/app/tree-model.ts#L33-L61) | State roles order problems by severity. Color favors the worst role. The tree takes a first parent and cuts cycles. The data graph can contain cycles and many parents. |
| [Kinds](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/ui/EdgeKinds.tsx#L5-L10) | Composition, dependency, communication and support determine labels and [layout](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/app/edge-kinds.ts#L37-L94). Dependency assumes that a failure can spread. The user can select another layout. |
| [Visibility](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/app/graph-view-model.ts#L13-L23) | A mixed graph can hide declared support. Tiles can also hide communication and isolated nodes. Check the element list before interpreting absence. |
| [Review](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/editor/coverage-review.ts#L6-L36) | A special correction uses `sattle.coverage`, its rules and known findings. Other graphs can use the standard inspector and editor. |
| [Documents](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/Documents.cs#L9-L16) | The Markdown renderer requires `sattle.doc` blocks. Other graph outputs do not. |
| [Examples](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/vite.config.ts#L8-L29) | The examples include Azure connections and synthetic data. A build can omit them. The engine registers the [record adapter](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/Adapters.cs#L63-L65) separately. |

## Limits common to different subjects

### Input, time and replacement

| Evidence | Condition | Result, check or alternative |
| --- | --- | --- |
| Level 2 | [Envelope](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/Replay.cs#L138-L155) | Even a static bibliography needs a source, capture time and payload. Omitting the time rejected one record. A valid neighbor let replay exit successfully. Check every rejection and skip. |
| Level 2 | [Fields](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/RecordAdapter.cs#L257-L275) | Extra fields and an envelope with `v:12` passed. The last duplicate field supplied the value. A deletion with values removed the record. The graph cannot reconstruct all input bytes. Keep originals. |
| Level 2 | [Values](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/RecordAdapter.cs#L479-L490) | The record reader accepts text, Boolean, signed 64-bit integers, decimal and instant. A list, entity reference, `Any` and an integer of 2^63 failed. The core has more [value types](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Core/Values.cs#L10-L24). |
| Level 2 | [Decimals](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/RecordAdapter.cs#L486) | The same key and capture time with `1e-30` then `0` gave a duplicate. Then `1` gave a conflict. The first value exceeds the [precision limit](../engine/README.md#deviations-from-the-research-documents). Check for rounding before accepting a value. |
| Level 2 | [Time range](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Core/Values.cs#L114-L149) | Year 1400 failed. The formatter produced `1677-09-21T00:12:43.145224193Z`, which the reader refused. The maximum in 2262 worked. Use a separate date field for earlier works. |
| Level 2 | [Invalid times](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Core/Values.cs#L114-L149) | Year zero raised an exception. Offset `+99:99` passed. Check that an invalid time gives one rejection and leaves valid rows available. |
| Level 2 | [Logical time](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/Host.cs#L832-L843) | With zero lag, the evidence cut had the correct minute before, at and after 1970. The space showed null for the first two. Check an empty clock separately. |
| Level 2 | [Replacement](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/RecordAdapter.cs#L364-L423) | A later version replaces the same key. An older version does not. Equal times with conflicting values withdrew the first version. A later value restored it. Use distinct keys for independent facts. |
| Level 3 | [Ordering](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/Replay.cs#L40-L61) | Replay merges ordered files with one pending item per file. It cannot sort an unordered file this way. Equal capture times use file order. A receipt group needs [contiguous members](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/Replay.cs#L408-L478). |
| Level 3 | [Progress](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/Replay.cs#L10-L17) | Capture time drives a common logical clock. The default step and lag are one minute. [Window retention](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/Engine.cs#L11-L19) defaults to 48 hours. Check an idle source, a clock jump and a later correction. |
| Level 3 | [Loss](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/RecordAdapter.cs#L313-L350) | Only the reason `pollFailed` reads the interval end from `meta.until`. Other loss reasons can give a single instant. A source can also supply a coverage interval. |

### Identity, graph shape and schema

| Evidence | Condition | Result, check or alternative |
| --- | --- | --- |
| Level 1 | [Parallel relationships](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/docs/gkql-conformance.md#L73-L77) | A second citation gave a second source on one link. A second required role on the same kiln link removed it through a conflict. A citation entity can have its own properties and history. |
| Level 2 | [Relationship key](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Gkql/GkqlSource.cs#L704) | A key expression from a row failed parsing. A constant sink key cannot give independent keys to an arbitrary number of citations. Opposite directions, self-loops and different types worked. |
| Level 2 | [Identity components](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/Identity.cs#L69-L92) | A fifth component for an archive item raised `NotSupportedException`. Preserve the fifth component in a single reversible key if necessary. |
| Level 2 | [Type agreement](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/Identity.cs#L113-L147) | A direct Person to Organization link failed. Linking each to an untyped alias joined them. Withdrawal split them. This check used `IdentityCatalog.Link`. Access through GKQL remains open. |
| Level 2 | [Property types](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Language/Checker.cs#L714) | The checker accepted `Txet`. The export declared `txet` and supplied three text values. An undeclared property failed. Check the declaration against the kernel types. |
| Level 2 | [Name reuse](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Language/Lowering.cs#L130-L164) | The same property name on two entity types in one module could not mean text on one and integer on the other. Unit and event settings must agree. The first declaration supplies shared display metadata. |
| Level 2 | [Types](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Gkql/Module.cs#L93-L117) | An entity supertype failed. Relationship supertypes are available. A list declaration passed but a list literal failed. Endpoints each take one declared type. No direct declaration of a relationship with three ends exists here. |
| Level 3 | [Constraints](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Gkql/Module.cs#L117) | The module format exposes kind, type, side and cardinality bounds. The kernel vocabulary alone does not show that the reader can supply each constraint. |
| Level 2 | [Names](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Gkql/GkqlSource.cs#L751) | A dot in `Work.Version` selected alias resolution. A graph name with spaces worked. `NoType` acquired a module prefix in the export. `windowStart` failed as a column even without windows. |
| Level 2 | [Imports](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Gkql/GkqlSource.cs#L751) | Two imported Item types gave an ambiguity. Qualifying one as `gallery.Item` failed in the pattern. A [graph port](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Language/Checker.cs#L1327) rejected a different module with the same shape. |
| Level 3 | [Benchmarks](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Cli/Bench.Latency.cs#L75-L90) | The latency tests load the built-in definitions. A result from that benchmark does not test a different catalog. The phase benchmark uses the selected project. |
| Level 3 | [Packaging](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Language/Catalog.cs#L94-L152) | The directory reader expects known file names in one directory. One version of a named module can load at a time. Imports must be acyclic. These rules permit cycles in the data. |

### Projections

| Evidence | Condition | Result, check or alternative |
| --- | --- | --- |
| Level 1 | [Input sharing](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/PROTOCOL.md#L505-L515) | Two graphs could not read one source. A second source with the same row type passed `check` but failed `check --plan` and replay. A second row type and three extra records worked. Two ports of one graph can share a source. |
| Level 2 | [Graph space](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Language/Checker.cs#L1357-L1380) | A view as master, a second master and ingestion without a rule failed. Only the master can emit input windows or link identities. A master named `collection` worked. |
| Level 2 | [Bindings](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Language/Lowering.cs#L319-L324) | One source and one graph with the same name led to a cycle diagnostic for an intended acyclic plan. Use different names. |
| Level 2 | [Match](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Language/Checker.cs#L691) | A single node matched, including an isolated work. A disconnected pattern, missing type and wildcard type failed. A [self-loop pattern](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Gkql/GkqlSource.cs#L506) can require two variables and an equality filter. |
| Level 2 | [Join](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Gkql/GkqlSource.cs#L656) | A left outer join failed. Inner joins need equality keys. A constant key permits all pairs. Seed a group with a zero row to count items without a match. Check the last removal. |
| Level 3 | [Optional values](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Language/Checker.cs#L1156) | Most scalar functions refuse optional arguments. A default value can fill a missing field. It cannot supply a missing row. |
| Level 1 | [Traversal](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/Operators.cs#L2508) | A chain gave one result at exactly two steps. Adding a direct link removed that result. The two-step path still existed. Bounds apply to the first distance. A maximum of 65 failed validation. |
| Level 3 | [Recursion](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Language/Checker.cs#L405-L448) | The fixed point supports monotone propagation over a finite order. A traversal cannot have several reached types. The language rejects general dependency cycles. Graph cycles alone are valid. |
| Level 2 | [Aggregation](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Core/Kernel.cs#L205) | A count with no group key failed. A constant group counted three works. No input gave no group. An empty result needs a seed to show zero. [Window aggregates](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Language/Checker.cs#L632-L639) have a fixed set of functions. |
| Level 3 | [Projection laws](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/paper/core/ch07-requirements-on-a-projection-language.md#L226-L258) | The laws have conditions. They do not establish support for arbitrary queries, arbitrary edits or arbitrary recursion. [Differential checks](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/tests/Sattle.Differential/Differential.cs#L17-L35) share the catalog and sample batch boundaries. |

### History and publication

| Evidence | Condition | Result, check or alternative |
| --- | --- | --- |
| Level 2 | [Source links](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/PROTOCOL.md#L100-L113) | A kiln record without key and version columns gave `complete=true` and no records. Adding `$recordKey` and `$recordVersion` retained separate sources after restart. Check the expected keys, including those behind an aggregate. |
| Level 2 | [Graph digest](../engine/src/Sattle.Runtime/Engine.cs) | Store one kiln dependency, then repeat in a new store with a second independent key and equal fields. Both graphs had revision 1 and equal digests after restart. Withdrawal of the first key left zero and three elements respectively. A graph digest alone cannot establish equal support or future behavior. |
| Level 3 | [Retention](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/Host.cs#L28-L48) | Defaults limit retained inputs to 40 million rows and evidence to about 20,000 events. [Reactivation](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/Host.cs#L661-L670) can need a journal. Large [record histories](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/RecordAdapter.cs#L49-L78) can prevent a seal. Check replay from the journal at the required scale. |
| Level 1 | [Catalog name](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/Host.cs#L944-L966) | Renaming `report` to `catalog` passed the checker. The space listed the name twice. The live snapshot returned 334 definitions and hid the projected entity. The file contained the entity. |
| Level 1 | [Graph addresses](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Cli/Server.cs#L168-L188) | Renaming `report` to `碁` passed the checker. The current snapshot gave status 500. The header contained an invalid character. Revision 1 worked. A graph named `a/b` gave 404. Spaces and `ratings:weekly` worked. |
| Level 1 | [File names](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/Export.cs#L321-L349) | The live graphs `Report` and `report` had distinct contents. A file system that ignores letter case kept one final snapshot. The manifest named two. Check each graph and its version in the files. |
| Level 1 | [Numeric export](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/Export.cs#L235-L241) | Readings of `85.00000000000000000001` and `85.00000000000000000002` gave different digests. All saved files were identical. Batches gave 85. The [series](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/PROTOCOL.md#L85-L96) retained each exact `valueText`. |
| Level 2 | [Ontology schema](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/brainstorm/contracts/schemas/OntologyDefinition.schema.json#L131) | The kiln ontology gave 15 validation errors. Removing the six display fields that [Canvas reads](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/source/presentation.ts#L36-L63) cleared them. The space, descriptor and three patches passed unchanged. A separate reader needs the extension rules. |
| Level 2 | [Static input](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/source/static.ts#L59-L65) | Two graphs used the same projection. The live space named `anotherReport` as the input. The saved space identified the projection only. Canvas selected `report`, the last graph. |
| Level 3 | [Graph space export](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/Export.cs#L267-L295) | The export supplies partial projection definitions. The full catalog and the original source files remain necessary for editing and rebuilding a projection. |
| Level 3 | [Range in Canvas](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/core/windows.ts#L59) | [Canvas](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/source/engine-protocol.ts#L92) replaces an upper bound of zero with one. The live scale can grow only at the upper end. The [protocol](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/PROTOCOL.md#L83) specifies the observed minimum and maximum. |
| Level 1 | [Meter target](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/Export.cs#L298-L314) | A Book and a Wrote link each had a rating of −2. The series kept each target. The meter listed only the link. Batches marked each as a node. Canvas lost the link reading. Use separate property names. |

### Inspection and editing

| Evidence | Condition | Result, check or alternative |
| --- | --- | --- |
| Level 3 | [Drawing](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/render/renderer.ts#L175-L180) | A zero-length line is absent. Reverse links share a line. The data can include the self-loop and the reverse link even when the drawing cannot distinguish them. Select relationships in Elements. |
| Level 3 | [Restated links](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/ui/Filters.tsx#L111-L126) | A rollup can be hidden even if no other link replaces it. The restore control is inside the list of kinds. With no kinds, check that the user can still show the link. |
| Level 3 | [Search](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/ui/Elements.tsx#L39-L78) | The list stops at 300 items. Edge search omits edge properties. The data view has one text condition on nodes. Focus follows links in either direction up to three steps. |
| Level 3 | [Inspector](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/ui/Inspector.tsx#L116-L147) | Limits include 50 connections per type, six identities per graph and 20 sources. The [workspace](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/app/workspace.ts#L462-L567) limits selection lookups to 400. Use the paged lineage interface to check completeness. |
| Level 3 | [Earlier data](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/app/workspace.ts#L335-L345) | An earlier data revision can use current labels or catalog metadata. Untimed changes can use another graph's window times. Check the rule version, cut and source version together. |
| Level 3 | [Unequal histories](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/app/workspace.ts#L214-L220) | One missing graph can prevent inspection of available graphs at the selected cut. The latest view can still work. |
| Level 1 | [Edit target](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/engine/src/Sattle.Runtime/Edits.cs#L85) | An editable view named `master` used the wrong ontology. The edit gave `unknown type V`. The same edit worked for `view` and `study`. |
| Level 1 | [Separate modules](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/editor/structures.ts#L185-L229) | A new projection in `acme.ops` failed because `acme.space` declares the space. The dialog requires a module with its own space. A single module worked after correction. |
| Level 3 | [Editor](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/state/editor-effects.ts#L90-L100) | Drafts require the engine catalog. The visual controls expose a subset of the language. The module selector does not give the effective ontology of each graph when the catalog is present. |
| Level 2 | [Time labels](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/core/time-axis.ts#L52-L59) | Two start times 500 milliseconds apart had the same label. The display also assumes times up to the year 2000 are relative. An absolute date in that range needs separate evidence about the time axis. |
| Level 3 | [Sharing](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/state/url.ts#L6-L24) | A link preserves the source, view and guide. It omits the graph, item, revision, layout and filters. Record these with a result. |
| Level 3 | [Partial input](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/source/snapshot-file.ts#L11-L23) | A snapshot can load partly with rejection notices. A failed optional [meter request](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/canvas/src/source/engine.ts#L192-L194) can look like an absence of measurements. |

## Repeat the boundary checks

[Level 2] Make each change on a fresh copy in the ignored work directory.
Use the same engine as the main check. Keep the log for each input.
Compare the two final snapshots, the patches, the source links, the meter descriptions and the windows.

- For the overlay, copy the museum records under `ordinary/example` and `captures/example`.
  Put the same module beside each `example` directory. In those two copies, change the graph name `report` to `changed`.
  Replay each directory with `--defs knowledge-graph/generality/definitions`.
- For the property type, add a property `extra` of type `Txet` to the work.
  Set `extra` to the title in the node rule. Compare the reported kind with the actual value.
- For the kiln, use `engine/examples/kiln` for definitions and its `capture` directory for inputs.
  Copy the first record. Change its payload key and its role to `display only`. Keep the endpoints.
  Withdraw the copy one minute later. For a control, use a different consumer.
- For the meter, negate each reading. For a second run, subtract 75 from each original value.
  For the precision check, set the first two readings to each stated decimal in separate runs.
  Keep the original decimal text in the file.
- For the period, change the temperature period in the module and the ingestion projection.
  Use `500ms`, then `1500ms`. Set the second sample time to `10:00:05.500Z` on the same date.
  Check `/graphs/master/meters` and `/graphs/master/windows` against the original times.

## Results after the corrections

- [Level 1] The museum opened directly in Chrome with examples off. Canvas selected `museum`. The draft used `collection` without a manual change. The port name stayed `master`.
- [Level 1] The command line found the kiln and the museum without `--defs`. With explicit definitions, the two directories gave `report`. With an explicit overlay, the graph name was `changed`.
- [Level 1] The edit changed the authored value for each view name, including `master`. The other input graph kept its revision.
- [Level 1] The book title `East/West`, the author Rowan and their link stayed visible with and without the edition role. Grouping remains available. Short dates keep the slashes.
- [Level 1] Withdrawal of the last record with no loss left an empty graph. The gap and late withdrawal checks kept Unknown for missing evidence and pending results.
- [Level 2] With a rollup flag added to the ontology response and no edge kind, Chrome showed the control. The visible count changed from zero to one and back to zero.
- [Level 1] Ten kiln runs kept the observed limits and periods. Examples include −85 to −50, −25 to 10 and 0.5 seconds. The six comparable graph digests stayed equal.
- [Level 3] An empty meter keeps the range 0 to 1. The live display scale can expand at either end. It does not shrink after withdrawal. The separate problem with mixed targets remains open.

- [Level 2] Two modules with different master graphs now give different default inputs after a switch. The dialog submitted `gallery` for the second module.
- [Level 2] A constant series and an equal warning limit now give a finite line position. Time labels show milliseconds for distinct half-second points.
- [Level 1] The phase benchmark read six museum records. The separate operations control read 2,831 records. The kiln read 30. No record failed. A project with no graph space gave a diagnostic and exit code 2.

## A problem during historical inspection

[Level 2] During a [study run](README.md#follow-a-change) at `74fd033`, Chrome waited 30 seconds for an earlier reading.
The report had the correct value. The inspector still showed “Loading lineage…”.
A controlled test reproduced a missed refresh when the user selected a source during a request.
The failed run had no request times. The test cannot prove the exact order of that run.

[Level 3] The [selection review](REVIEW.md#selection-while-a-request-is-pending) covers the correction.
The host now reuses one earlier graph for requests at the same cut.
This can keep one more graph in memory. The first request at another cut can still need a replay.

## What remains open

- [Level 3] The work does not test every definition, extension, upgrade, concurrent edit or input order.
- [Level 3] The [performance study](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/paper/ch13-performance.md#L210-L235) measured a synthetic replay without Canvas. It gives no bounds for dense graphs, large joins, unequal groups, many splits or long histories.
- [Level 3] Test an arbitrary graph against its necessary operations, change history, evidence and display. A node count alone cannot prove these properties.
- [Level 3] Independent relationships, arbitrary paths and general recursion need explicit semantics. A change to these rules could change an existing projection. Keep those choices separate from removing defaults.
