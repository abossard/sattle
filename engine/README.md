# Sattle engine

Sattle loads typed definitions. It replays recorded inputs or receives live rows. It maintains the graphs of an active space. The C# kernel runs on .NET 11. Every definition is a [gkql](#gkql) document. A module is `*.module.gkql.json`. A projection is `*.gkql.json`. [Glossary](../paper/glossary.md)

You can replay a small capture locally. In it, follow one submission from its parent span to its two children. Then the walkthrough uses the ingress receipt to correct a receiver rule in Canvas. The kiln example uses the same CLI to replay a health policy with entry, recovery and freshness thresholds. [Standard projections and walkthrough](standard/README.md)

## Build, test, run
```bash
cd engine && dotnet build
```
```bash
dotnet test
```
```bash
dotnet test --settings tests/all.runsettings
```
```bash
SATTLE_COSMOS_EMULATOR=http://localhost:8081 dotnet test --filter "FullyQualifiedName~StoreConformanceTests"
```
```bash
dotnet build -c Release src/Sattle.Cli
```
- Tests by category, every test project of the solution (`Sattle.Tests`, `Sattle.Differential`), from `engine/`: `dotnet test` is the default (everything except `Slow` and `Capture`; the tests on `lab/fixtures` run in it when the data is there); `dotnet test --settings tests/slow.runsettings` and `tests/capture.runsettings` run one category; `dotnet test --settings tests/all.runsettings` runs everything. `Sattle.Reference` is the batch reference evaluator (it references `Sattle.Core` and `Sattle.Language` only); `Sattle.Differential` compares the engine with it on generated logs, per operator kind and for every way of cutting a log into batches, and holds one regression test per defect of the code review. The tests take the gkql reader from the registration of the CLI (`Repo.Projections`, `EngineRun.Projections`).
- A fresh clone has neither `lab/captures` nor the data files of `lab/fixtures` (both are derived from real captures and stay local; `lab/fixtures/build.sh` generates the fixtures from a capture). Every category passes without them: the tests of `Capture` and the tests on `lab/fixtures` are then reported as skipped with the reason, and what the tests on `lab/fixtures` prove that does not need real data (replay into a master graph and a service tree, determinism, batch invariance, retention, the live recording, serve equals replay, lift equivalence, the snapshot round trip) has a twin on the synthetic estate (`tests/Sattle.Tests/fixtures/estate`, invented names, record envelopes) that runs in the default or `Slow` category. The environment variable `SATTLE_LAB` names another folder than `lab` for the local data; an empty folder runs the tests as on a fresh clone.
- The first command is the default run (`tests/Sattle.Tests/fast.runsettings`, filter `Category!=Capture` and `Category!=Slow`; `PERF.md` "Tests" has its time). The second is the full run, which adds `[Trait("Category","Slow")]` (tests that replay a fixture through several hosts or loop over generated edits: restart, seal, live resume, history retention, snapshots, lenses, drafts, forwarder markers) and `[Trait("Category","Capture")]` (they replay every `lab/captures/*` present, gitignored, skipped when absent, and share one replay per capture and chunk size). The third adds the Cosmos store to the storage contract tests (parametrized over memory, SQLite and Cosmos); it needs the emulator: `docker run -d --name sattle-cosmos-emulator -p 8081:8081 mcr.microsoft.com/cosmosdb/linux/azure-cosmos-emulator:vnext-preview --protocol http`.
- The CLI is `dotnet src/Sattle.Cli/bin/Release/net11.0/sattle.dll` (shown as `sattle` below).
- Warnings are errors. Test times are in the turn 6 section of [PERF.md](PERF.md). One checked catalog is loaded per run and shared by the hosts of the tests, staged lens evaluation activates only the graphs it needs. The determinism and batch-invariance tests on the newest `lab/captures/*` belong to the full run.
- Dependencies: `Microsoft.Data.Sqlite` 10.0.14 (Microsoft, MIT, `dotnet/dotnet` repository; native SQLite through SQLitePCLRaw), `Azure.Messaging.EventHubs` 5.12.2 and `Azure.Identity` 1.21.0 (Microsoft, MIT, `Azure/azure-sdk-for-net`; the live input, CLI project only), and for tests `xunit` 2.9.3, `xunit.runner.visualstudio` 3.1.5, `Microsoft.NET.Test.Sdk` 18.11.0. The web server is the ASP.NET Core shared framework, no package. (`dotnet list src/Sattle.Cli package` and `dotnet list tests/Sattle.Tests package` print the versions.)

## The engine in your own program

The class [GraphSpace](src/Sattle.Runtime/GraphSpace.cs) is the interface for a program that uses the engine as a library. Your program needs a reference to `Sattle.Runtime` and `Sattle.Gkql`.

```csharp
using var space = GraphSpace.Load(Catalog.ReadDirectory("definitions"), new GkqlSource());
using var calls = space.Subscribe("view", changes => Console.WriteLine($"{changes.Count} changes"));
space.Apply("packages", new RowChange(new Dictionary<string, object?> { ["name"] = "web" }));
space.Advance(DateTimeOffset.UtcNow);
foreach (var element in space.Read("view")) Console.WriteLine(space.Explain("view", element.Id));
```

| Call | Function |
| --- | --- |
| `Load` | Reads and checks the definitions of one graph space. |
| `Apply` | Adds rows (weight 1) and withdraws rows (weight -1) of one source in one step. |
| `Advance` | Moves the time of the space. Windows close and old rows leave only then. |
| `Read` | Gives the nodes and edges of a graph. |
| `Subscribe` | Calls your function after each step that changes a graph. |
| `Explain` | Gives the rules and the elements that an element comes from. |

- A step changes every graph that depends on it before the call returns.
- `GraphSpace` keeps the state in memory only. `SpaceHost` adds a journal, a restart, drafts and the answers of the protocol.
- `Read` does not give the values of event properties. These values are in windows.
- The [tests of the class](tests/Sattle.Tests/GraphSpaceTests.cs) use no other class of the runtime.
- The other public classes can change in each version. No package is published.

### A step that fails

A step can fail when a count of rows does not fit in 64 bits. The step then changes no graph, no window and no lineage. The engine does the next step as if the failed step did not occur. For this, the engine keeps a second copy of the state and does each step on that copy first. It keeps the copy only for a space in which such a count is possible:

- A graph joins rows that are already repeated. A join of the rows of three sources is an example. `sattle check --plan` gives a warning for each such graph.
- The weights of the input are large. A row with the weight 5 or -5 counts as 4 more rows. The copy starts when the sum of these rows for all input is 2^31 or more. Rows with the weight 1 or -1 add nothing to this sum.

After a failed step, the next step makes the copy again. The time for that step increases with the state.

**The journal.** The journal of a stored space does not get the input of a failed step. A live envelope is an exception, because the journal gets it before the engine gets its rows. The journal then also gets an entry that identifies the refused rows. A restart and a new definition do not use these rows. The record adapter still has the refused record as the latest one. If a later record changes that key two times, the row can be absent from the graph.

**A step that stops the engine.** The copy does not prevent each possible failure. A join of two large changes can need more than 2^30 rows in one step. A disk can be full. Such a step can fail after a part of the state in memory changed. The engine then refuses each later step and each new definition until you start the space again:

- A space in memory needs its input again.
- A stored space starts from its journal. If the step had too many rows, the store has no part of it, and the restart does not use its input. After a full disk, the restart does the step again.

## The three commands
```bash
sattle check [--defs DIR] [--update-pins] [--plan]
```
- Checks the non-hidden files directly in the selected definition directory. The CLI registers only the gkql reader (`Program.Projections`). Any other file in that directory is a load error (`UnreadFile`). The checks cover the JSON of each document, K1 to K11, the typing judgments, release digests and import pins. A JSON error names the line and column. A projection error names the verb. Errors print as `file:line:col: error Code: message`. Exit 1 on errors.
- A GKQL `values` verb can hold the rules of a project. It declares column types and a `rows` array. An empty array gives an empty relation with those columns. The optional `key` names a Text column. Its value must be nonblank and unique in the table. A space binds a graph or source by name. It binds a scalar parameter with `{"lit": value}`. [Coverage rules table](standard/coverage/sattle.coverage.rules.gkql.json)
- `--update-pins` rewrites import digests in place (the engine computes digests, you never type them). `--plan` shows the compiled plan: the strategy for each operator, fused chains and the adapter contract check.
```bash
sattle replay CAPTURE [--space NAME] [--speed N] [--advance-every 60s] [--lateness 60s] [--chunk N] [--store memory|sqlite=PATH] [--until RFC3339] [--out DIR]
```
- [Level 1] Use `--defs DIR` to select the definitions. Otherwise, Sattle looks for a `definitions` directory beside the input directory. It also checks the parent for module and projection files. If neither supplies the project, Sattle uses its usual search from the current directory and the executable. See the [replay checks](../knowledge-graph/GENERALITY.md#results-after-the-corrections).
- `CAPTURE` is a capture directory, `lab/fixtures`, or `latest` (the newest under `lab/captures`). The engine merges records in capture-time order. The adapter of each source turns them into rows. The engine inserts explicit `Advance(λ)` controls when the capture clock crosses a step boundary: `λ = floor(capturedAt / step) * step - lateness`, so logical time is a recorded input and never the wall clock.
- `--speed N` plays N capture seconds for each wall second (0, the default, is as fast as possible). `--chunk` sets the rows for each batch. It changes the patch granularity, never the result (T6).
- `--store memory` (the default) keeps the head number of each graph and nothing else: the graphs are the engine's own, and nothing reads history from this store. `sqlite=` (and the lab's `cosmos=`, below) keeps the whole history, and only such a store can be restarted from (`serve --store`).
- Prints these items: records and rows for each source, rejections, each graph revision, element counts for each type and window counts, identity statistics, runtime faults, lost events and a state digest. `--out DIR` writes the canvas files.
```bash
sattle serve CAPTURE [replay options] [--port 5080] [--write-definitions] [--store sqlite=PATH]
```
```bash
sattle serve --store sqlite=PATH [--port 5080]
```
```bash
sattle serve --live --follow NDJSON [--from latest|earliest] [--seconds N] [--live-out DIR] [--store sqlite=PATH]
```
- `serve` runs the space as a service. The wire contract is [PROTOCOL.md](PROTOCOL.md). It has these parts: definitions served as a graph (`catalog`) with the kernel as its ontology, `POST /check`, `POST /definitions/{module}` (re-activation), edits to editable graphs, subscriptions over one WebSocket, window range reads, meters and lineage. Replay input runs in the background at `--speed`.
- `--live` reads a live source instead of a capture. `--follow FILE` follows envelopes that are added to a file. The host `sattle-lab` of the lab adds an Event Hub (`--eh-namespace NS | --eh-resource-group GROUP [--hub sattle-ingest] [--group '$Default']`). It uses Entra authentication through the Azure CLI credential, with no keys. The envelope is the envelope of `lab/CAPTURE-FORMAT.md`. The record adapter is the same as in replay. Logical time comes from the recorded `capturedAt`.
- With `--store` the run resumes after a kill:
  - Every envelope is journaled in the store with the position of the source after it (a byte offset, or an Event Hubs partition and sequence number) before it is processed.
  - Flushes are journaled also, so the chunks, and with them the revisions, are cut where the live run cut them.
  - A restart reads the position back and continues after it.
  - An envelope that is delivered again is dropped by its delivery key. The last 20,000 keys survive the restart.
- Without `--store` there is no resume.
- Every consumed envelope is also recorded to `<live-out>/live/stream.ndjson`. The command prints the state digest when it stops.
- `sattle replay <live-out> --no-flush` reproduces the digest. If the live run set `--advance-every`, use the same value for replay. If the live run set `--lateness`, use the same value for replay.
- The recording is one file in arrival order. It is read in that order, and it does not flush at the end.
- Tests check the guarantee on the fixtures and the captures, with shuffled arrival order and random flush points (`LiveReproducibilityTests`).
- For each envelope the order is:
  - receive
  - journal (with the source position)
  - record
  - process
- The journal is the truth and is written first. A kill leaves at most one envelope that is journaled and not processed. The next start processes it from the journal exactly once.
- The recording is written after the journal, so it never holds an envelope that the journal lacks. A start that finds the recording shorter than the journal appends the missing envelopes before it reads the source.
- After a kill and a restart the recording, the journal and the digest agree. `LiveCrashTests` kills the run at each step and compares with an uninterrupted run.
- Without `--store` there is no journal, so a kill loses the envelope in flight and the recording is the only record.
- Run against the hub of the lab (#70): the body is the envelope as a JSON string and is unwrapped.
- Ctrl-C, SIGTERM or `--seconds` stop the input through the lifetime of the server. The server finishes the envelope in hand and writes out its pending rows. It prints why it stopped, the counts of this run, the position and the state digest. The process ends after that line.
- An input that ends on its own (a source it cannot read, for example) stops the server too.
- `--from` is where a run starts when its store has no saved position. When the store has one, the run continues after it. Any value other than `latest` or `earliest` is refused.
- Start the engine at `--from latest` before the forwarder (or restart the forwarder), so the relist of the forwarder gives it the whole cluster. `--from earliest` reads the 24 hours of the hub at the egress of the one throughput unit (about 1.6 MB/s). It does not catch up.
- `lab/DEMO-LIVE.md` has the commands.
- `--write-definitions` writes committed definition edits back to the gkql documents. A projection that the commit removes is deleted. It is refused when a definition is not the text of its file: a module replaced by an overlay (`--overlay`, or the local overlay of the captures). A commit writes every definition back, so the overlay would end up in the definitions folder.
- `serve --store X` takes a seal every `--seal-every` journal entries (default 5000). A seal is a snapshot of the whole state of the space, stored next to the journal. The state has operator state, element layers, identity bindings, windows, hot graphs, served history and adapter state.
- A restart loads the latest seal. It checks the state digest and the catalog digest of the seal. It replays only the journal entries after the seal.
- A seal written by another build is refused. A seal whose digest does not match is refused too. Then the whole journal is replayed (slower, the same result).
- The restart prints what came from where:
  - how many revisions, and which graphs, were loaded from the seal (not recomputed, digest checked against the seal)
  - how many journal entries were replayed and revisions recomputed
- `--verify-journal` ignores seals. The whole journal is replayed, and every recomputed commit is compared with the stored log. The state at the seal position is compared with the digest of the seal.
- `PERF.md` has the numbers (H10). `--no-seal` takes no seal and uses none at the start: the whole journal is replayed.
- `serve --store X` keeps a journal in the store (SQLite file or Cosmos database) next to the commit log. A store that has a journal is restarted from it alone. `sattle serve --store sqlite=PATH` with no capture and no definitions directory replays the journal, recomputes every commit and compares it with the stored commit. It serves the same sequence numbers, revisions, state digest and `/space` as before the stop ([PROTOCOL.md](PROTOCOL.md), "Version 3.5").
- The cost of a restart is a replay of the journal. `PERF.md` (H10) has the measurement.
- Not stored: drafts. A capture is not resumed.
- `sattle bench phases|b5|b7|b8|b10-graphs|b10` runs the benchmarks of `PERF.md` on captures; `bench phases --census` gives memory per master entity, or per entity of the types `--unit-types A,B` names. The benchmarks on the synthetic estate (`bench q14`, `bench estate`, `bench gen-estate`) are in the lab's host: `dotnet lab/sattle-lab/bin/Release/net11.0/sattle-lab.dll bench estate`.

## gkql
gkql is the one definition language. It uses JSON documents. The reader (`src/Sattle.Gkql`) lowers them to definition graphs. [Definitions](definitions/)
- **File kinds.** `MODULE.module.gkql.json` is a module document: `module`, `version`, `imports` (module, alias, version, pinned `digest`), `entities`, `relationships`, `identities` (identity domains: the key components that name an element), `equivalences`, `rows` (the row types of a source), `constraints`, and in a space module `space` (its sources and graphs). `MODULE.PROJECTION.gkql.json` is a projection document, one program: `graph`, `ontology` (the output module), `description`, `history`, `inputs` (a graph with its ontology, or a source with its row type and, both or neither, its `time` column and `lateness`), `parameters`, `verbs`, `wires`, `rules`.
- **Late rows.** A row is late if the clock at its arrival is after its time plus its `lateness`. The engine applies a late row like any other row and counts it in `lateRows`. A late row corrects the result of its window. The engine keeps a window for 48 hours of logical time after the end of the window. A row for an older window does not change the result, and the engine marks that window with `historyUnavailable`. The engine has no cutoff and no drain ([Definition 6.7](../paper/core/ch06-time.md)). It cannot get an older window back.
- **Wires.** A wire carries rows from a verb's output to a port of another verb (`in`, or `left` and `right` of a join). The verbs and wires of a program have no loop; recursion is a `fixpoint` (or a bounded `traverse`).
- **Placeholders** (expressions over the rows): `ref` (a column, or `d.name`: a property of the element in column `d`), `lit` (a constant), `param` (a parameter), `fn` with `args` (a function), `identity` with `args` (the element an identity domain names with these key components).
- **Functions** of `fn`: `==`, `!=`, `<`, `<=`, `>`, `>=`, `and`, `or`, `not`, `iff`, `coalesce`, `startswith`, `endswith`, `contains`, `concat`, `lower`, `trim`, `+`, `-`, `*`, `/`, `negate`, `todecimal`, `isnotnull`, `rate`, `shift` (moves an instant by a duration such as `"90s"`), `id` (the id of an element).
- **Verbs** that read:
  - `rows`: the rows of a source input.
  - `values`: constant rows with declared column types; an optional `key` names a Text column that is nonblank and unique.
  - `graph-match`: the matches of a pattern of nodes and edges in an input graph, one row each, one column per pattern variable. A property drawn on a pattern node is a value the node must have.
- **Verbs** that transform:
  - `where`: the rows whose `condition` holds.
  - `project`: only the named `columns`. `extend`: the input columns plus the named ones.
  - `union`: the rows of two or more inputs with the same columns.
  - `distinct`: each row once (set semantics over signed rows).
  - `join`: inner equi-join of `left` and `right` on the column pairs of `on`; the two sides share no column name.
  - `summarize`: one row per `by` key with `aggregates`: `count`, `countif`, `count_distinct`, `sum`, `min`, `max`, `avg`, `arg_max`, `arg_min` and `percentile` (`arg_max(order, value)`: the value of the row with the greatest order; `percentile(value, p)`, p a literal from 0 to 100: the value of nearest rank, no interpolation, a decimal without trailing zeros). Over windows `windowStart` stays a key and only `count`, `sum`, `min`, `max` and `avg` combine.
  - `window`: puts a row in the windows of its `time`: `period` long, one every `hop` (default: the period), so a row is in `period / hop` windows; adds `windowStart` and `windowEnd`. A late row revises its window.
  - `series`: the windows of the element in column `element`, read from an input graph over `lookback`: `property` (one metric) or `properties` (a list of metrics of the same element). `freshness`: after that long without a record the element is in no data. `fill`: the value of a window in which the source reported and the element did not.
  - `fold`: per `by` key a state over its windows in order, silent ones too (paper Ch. 6, Def. 6.5). Two wires in: window rows on `in`, policy rows on `policy`. `observe` names `count`, `min` or `max` of a value over the distinct values of a window; `policy` names the policy columns; each `state` field has a `start` (over the policy) and a `next` (over the policy, the state and the observed names); `show` names the state a transition shows. Windows (Def. 6.4) are those of the nearest `window` upstream (start on the grid of its hop, end at start + width) or the period of a `series`; window `ws` closes at `ws + width + λ`, λ the window's lateness or the `lateness` of the `series` (a fold without one is refused). A transition is selected when the clock reaches its window's close, with the policy row of greatest `since` below that close (`since`: the clock at which the row entered, kept while the row is present at the end of each clock). Out: one row per transition (keys, `windowStart`, `windowEnd`, `from` (at the first window the shown start state), `to`, the observed values, the policy, `since`); `summarize` with `arg_max(windowStart, to)` gives the current state. The fold is a function of its present rows (#151 D6): a row added or withdrawn at a closed window, a policy row withdrawn, or a window that leaves a series' look-back changes the key's transitions from that window on, so a series' look-back must cover the history a state needs.
  - `retain`: a row leaves when the logical frontier passes its `time` plus `age`.
  - `traverse`: from the element in column `from`, every element reached over `min` to `max` edges of type `edge` (and its sub-types) in `direction` (`out`, `in`, `either`), one row each, in the new column `to`.
  - `fixpoint`: per node of its `in` rows (`key`, `value`) the least value of its equation, over the rows on its port `edges` (`from`, `to`): the greatest in `order` (a list of literals of the type of `value`, least first) of the node's own values and of the values of the nodes it depends on, each through the image list that `through` names for the edge's `by` value (one value of the order per value of the order, never going down). Cycles are allowed; no depth. One row per node with an `in` row and a value; a value outside the order is no value.
- **Verbs** that write (sinks):
  - `nodes`: one node per row; its `id` is an element column or an `identity`, its `props` are placeholders. With `extend` it adds properties to a node another sink makes.
  - `edges`: one edge per row between two end nodes given by id. `extend` adds properties to an edge another sink makes; `key` names the edge in its id when two sinks of one type join the same ends.
  - `link`: the two identities of a row name the same element, as an equivalence `policy` of the ontology allows (`assert` merges, `review` waits for a decision), with a `confidence` between 0 and 1.
- **Rules** (edit hooks): a sink names its `rule`; the program's `rules` list says what may be edited through it. `accept` (`create`, `delete`), `update` (the properties an update may change), `create` (`key`: the identity domain of a new element, `set`: its values), `delete` (`set`: what a delete sets instead of removing the element). A rule with none of them is `readonly`; an editable rule over the rows of a source is `bijective` (written back one for one), over graphs a `lens`.
- **Module properties**: `type`, `optional`, `label` (the property that names the element), `roles` (value to presentation role), `events` (`temporality`, `combine`, `period`), `unit` (the unit of measure, for example `1/s`). Relationships also take `kind`, `hierarchy`, `rollup` and `super` (the relationship type this one is a sub-type of).
- **Parameters**: `name`, `kind`, `default`. A space binds another value in the graph's `inputs` with `{"lit": value}`.

## Keyed input records

A space can bind a row type to the `record` adapter. Send a capture envelope with `source` set to `records:<row type>`, a stable `payload.key` and the fields of the row in `payload.values`. At a later `capturedAt`, new values replace the previous row for that source and key. To withdraw the row, set `payload.deleted` to `true`. The row type can declare a Text field named `$recordKey` to read `payload.key` directly.

For coverage, give each distinct receipt its own key. Two receipts can refer to one task and role, also when they cite the same source reference. The graph keeps both receipts. It counts the task one time for that role. [Coverage input contract](standard/coverage/sattle.coverage.module.gkql.json)

### Rows without an envelope

`replay` and `serve` also read files of plain rows. A CSV file has the field names in its first line. A JSON lines file (`.jsonl` or `.ndjson`) has one object on each line.

```bash
sattle replay --defs DIR --rows packages:name=packages.csv --rows depends:src,dst=depends.jsonl
```

- `--rows SOURCE:KEY=FILE` names the source of the space, the key field and the file. Put a comma between two key fields.
- A later line with the same key corrects the row.
- To withdraw a row, give its key and set `deleted` to `true`. If the row type has a field with the name `deleted`, you cannot withdraw a row in this way.
- An empty CSV cell is an empty text in a required Text field. In all other fields, it is no value.
- The engine reads the files in the sequence of the options. The clock follows the latest event time in the rows. Rows without an event time do not move it.
- If a line does not fit its row type, the command stops. The message gives the file, the line and the reason. The command checks all files before the first step, so the store has no rows from them.
- `serve` does not read the files into a store that already has input. Give a new store for new files.

## Canvas files and the seam
`replay --out DIR` and `serve --out DIR` still write static files in the layout of the canvas `StaticSource` (`manifest.json`, `space.json`, and for each graph the ontology, snapshot, patches and windows). The records validate against `brainstorm/contracts/schemas` with the ajv setup of the canvas. The validation script of the canvas repository is the command.

What the protocol changes against the first slice (details in PROTOCOL.md):
- Definition graphs are a served graph (`catalog`); `space.json` still carries stub projections for the static path, the protocol path does not need them.
- Windows have a range read, `windowStart` on every batch and live push. Ticks are still window ordinals, not revisions.
- `evaluate` is `POST /check` plus `POST /definitions/{module}`.
- The kernel ontology exports its `Any` value kind as `text` (the old `OntologyDefinition` has no `any`).
- Remaining mismatches: revisions are decimal strings in `{value}`; meter min and max come from replayed data; no correspondences file (lineage is its own endpoint); type and property ids are names, qualified when two modules share a name.
- Served history: the host keeps the last 2,000 patches per graph and the last 20,000 events (`--retain-patches`, `--retain-events`); an older request answers `410 Gap`, a subscriber resuming before them gets `gap`.

The Canvas coverage-review integration test previews and publishes a correction against a running engine. It reads the earlier graph revision. It compares the published graph with an independent CLI replay. [Live coverage-review test](../canvas/tests/engine/coverage-review.test.ts)

## The host
`SpaceHost` (`Host.cs`, `Edits.cs`) holds the catalog and the engine under one lock and implements the protocol: served history per graph, re-activation, subscriptions, window and lineage queries, edits.
- **Re-activation** (`POST /definitions/{module}`): the candidate catalog is built from the module texts with the edit (dependent pins re-sealed), checked, and compared with the current one. Then a fresh engine replays the retained input log once in order, and only the final difference per graph is emitted as one patch. Revision numbers continue after the old head. A no-op edit creates no revision. The input log keeps every row batch up to `HostOptions.InputRowCap` (40 M rows); beyond it re-activation answers `InputsNotRetained`.
- **Lineage** is recorded per emitted element at the sinks: the element variables of the last contributing row (pattern variables of the `Match`), the sink, the rule, the operator chain. Elements from an aggregation carry only the element variables in the group key.
- **Edits**: `lens` and `bijective` rules (the `accept`, `update`, `create` and `delete` of a gkql rule are read, lowered and checked, P5). An edit of a derived graph becomes a proposal on the graph that ingests the edited type (`authored` for capabilities) by the owning rule, then authored rows by the bijective inverse of the ingestion rule, is evaluated forward on a staged engine, and is accepted only if the staged graph equals the edited graph on the elements the lens rules own (PutGet). Accepted rows are recorded input. Rejections are typed (`NotEditable`, `ReadOnlyByRule`, `EventsNotEditable`, `NotAccepted`, `StaleBase`, `PutGetViolation`, `AmbiguousKey` (an update or delete of an element with two keys in its emit's domain), `ConstraintViolation`, `KeyMismatch`, `BadEdit`) and leave everything unchanged.
- The inverse of the ingestion rule is derived from its shape: one entity sink and one relationship sink over one authored rows port. Other shapes are `NotEditable`.

## Hot graph layout
`Graph` (`Graph.cs`) is the second layout of the hot graph, see `PERF.md`: `sattle-lab bench q14` prints the memory line (managed heap of the hot graph for 750,000 entities and 2.5 M relationships; the numbers and the method are in `PERF.md`). `ReferenceGraph` in the tests is the first layout; `HotGraphTests` compares them on random edit sequences.

Graph matches run serially by default (`SATTLE_PREPARATION_WORKERS=1`). With a higher limit, workers scan separate ranges of a large graph patch. The writer joins their rows in patch order before the next operator runs. [Read the design and replay measurements](PERF.md#parallel-preparation-of-graph-matches).

## Module map
| Project | Module | What it hides |
|---|---|---|
| `Sattle.Core` | `Graph.cs` | The hot graph layout: id pool, columns, props bytes, adjacency lists, uniqueness index |
| | `Values.cs` | Value union, normal forms, RFC 8785 serialization, digests, base32 |
| | `Model.cs` | Property maps, element keys and states, edits, frontier, the mutable `Graph` with the uniqueness index and guard checks |
| | `Algebra.cs` | Patches (`then`, `inverse`, net), signed deltas, conversions and squash, the per-graph revision log and commit rule |
| | `Kernel.cs`, `Ontology.cs` | The kernel table, graph `K`, definition builder, ontology views, `conforms(G, O)`, kernel checks K1 to K3, K6, K9 to K11 |
| `Sattle.Language` | `Syntax.cs` | The syntax tree of a module (AST), which the gkql reader fills |
| | `Lowering.cs` | Syntax tree to definition graph with deterministic ids |
| | `Typing.cs`, `Checker.cs` | Types, roles, temporality algebra, expression and operator judgments, wires, projection and direction rules, space checks, the typed model |
| | `Catalog.cs` | The catalog graph: loading in dependency order, K4, K5, pins, release digests, one commit per module |
| `Sattle.Gkql` | `GkqlSource.cs`, `Module.cs` | Reads gkql module documents (with the space's graph bindings) and projection documents, and lowers a projection's verbs to operators |
| `Sattle.Runtime` | `Host.cs`, `Edits.cs` | The space as a service: catalog and engine under one lock, re-activation, ordered event stream with resume, queries, backward edits |
| | `Drafts.cs`, `Support.cs` | Definition drafts (structural patches, inverse-patch undo, check, commit), releases (list, diff, restore), bounded preview; what the engine supports and the kernel-derived palette |
| | `Columnar.cs`, `Exprs.cs` | Interned ids, columnar signed batches, vectorized expressions |
| | `Operators.cs`, `Match.cs`, `Output.cs` | Physical operators and their incremental strategy, delta pattern matching, support-counted element layers, window puts |
| | `Identity.cs` | Canonicalizers, key to identity bindings, id minting, relationship ids |
| | `Engine.cs` | Plan compilation, activation, deterministic ordered evaluation, per-graph atomic commit, the second copy of the state that gets a step first when the step can fail |
| | `Stores.cs` | The six-operation storage port, in-memory and SQLite implementations, the three-operation window port and its ring |
| | `GraphSpace.cs` | The interface for a program that uses the engine as a library: values, names, steps, subscriptions |
| | `RowFile.cs` | CSV and JSON lines: reads plain rows and gives each row a capture envelope |
| | `Adapters.cs`, `RecordAdapter.cs`, `Replay.cs` | Capture envelope, the record adapter and row contracts, replay driver with logical time and pacing |
| | `Export.cs` | Canvas wire shapes |
| `Sattle.Cli` | `Program.cs`, `Server.cs`, `Live.cs`, `Bench.cs`, `Extensions.cs` | The commands, the HTTP and WebSocket skin over the host, the live input, the benchmarks on captures, what a host outside the engine adds (store kinds, a live source) |
| `lab/sattle-lab` | `Program.cs`, `CosmosGraphStore.cs`, `EventHubsSource.cs`, `Bench.cs`, `GenEstate.cs`, `Synthetic.cs` | Not an engine project: `sattle-lab`, the engine's commands with the Cosmos store, the Event Hubs input, the synthetic estate and its benchmarks |

## What exists
- Definitions: 19 gkql documents in `definitions/`. A change to a definition needs no rebuild.
  - 13 module documents:
    - the ontology modules `sattle.infra`, `sattle.cloud`, `sattle.doc`
    - the row types `sattle.source.{platform,flowlog,cloud,metrics}`
    - `acme.ops` (Example 1: instances and their placement, services, units, endpoints, hosts, flows, warning events, cloud resources, activity and audit events, flow logs, host and resource metrics, authored capabilities)
    - `acme.svc` (Example 2: services, service groups, dependencies with flow windows and a status folded over them)
    - `acme.biz` (Example 3, the lens)
    - `acme.readiness` (Example 5, below)
    - `acme.report` (the readiness report)
    - the space `acme.space` (6 graphs)
  - 6 projection documents, one for each file `MODULE.PROJECTION.gkql.json`: `acme.ops.ingest`, `acme.ops.authored`, `acme.svc.serviceDeps`, `acme.biz.capabilityView`, `acme.readiness.readiness`, `acme.report.readinessReport`.
- Version 3 of the protocol (see [PROTOCOL.md](PROTOCOL.md)) has these parts:
  - one ordered event stream with `seq` and resume
  - revision-addressed resources, revalidated by a strong content ETag (only `/releases/{digest}` is immutable)
  - the palette
  - drafts with 99-step undo by inverse patches
  - releases
  - preview
- Rule classes: `readonly`, `bijective`, `lens` (checked for direction). The `accept`, `update`, `create` and `delete` of a gkql rule decide the class ([gkql](#gkql)). `sync` is not built.
- Operators, each with the gkql verb that writes it:
  - `Match` (`graph-match`: node and edge patterns, no quantified paths)
  - `Filter` (`where`)
  - `Map` (`project`, `extend`; the function `shift` moves an instant by a fixed duration)
  - `Window` (`window`: windows `period` long, one every `hop`, a row in each of the `period/hop` that hold it)
  - `Group` (`summarize` over rows: `count`, `countif`, `count_distinct`, `sum`, `min`, `max`, `avg`, `arg_max`, `arg_min`; it closes windows by logical frontier, and a late row revises its window)
  - `Series` (`series`)
  - `Rollup` (`summarize` over windows: `count`, `sum`, `min`, `max`, `avg`)
  - `Fold` (`fold`)
  - `Union` (`union`: signed rows of the inputs, same columns)
  - `Distinct` (`distinct`: set semantics over signed rows)
  - `Retain` (`retain`: a row is withdrawn when the logical frontier reaches its time plus the age, so evidence ages out of the master; a row that is already that old on arrival never passes)
  - `Values` (`values`: constant rows, emitted once when the graph first evaluates)
  - `Join` (`join`, kind inner: equi-join of two data inputs, bilinear delta over per-side hash indexes)
  - `Fixpoint` (`fixpoint`: the least solution for each node; a change evaluates only the nodes that reach a changed node, from no value up)
  - `Traverse` (`traverse`: a bounded path from a start element, and for each start element the depth at which each element was first reached; an added edge lowers depths from its far end, a lost edge walks its starts again)
  - `EmitEntity` (`nodes`)
  - `EmitRelationship` (`edges`)
  - `Link` (`link`)
- Incremental strategy for each operator (`check --plan` prints it):
  - linear, with selection vectors and shared columns
  - per-key accumulators with signed weights
  - bilinear delta for `Match` and `Series`
  - a per-key state over ordered windows for `Fold`
- Silence (Def. 7.14 to 7.16, [PROTOCOL.md](PROTOCOL.md) "Version 3.18"):
  - A `series` with `fill` holds that value for every window in which the source of the property reported and the element existed. So a covered silence is a record and ends a state.
  - With `freshness`, an element without a record for longer than that is in no data. A `fold` reads this as silent windows (#151 D3).
  - The replay and the live input record how far each source has reported (every envelope of an adapter counts for its sources).
  - A window with a loss mark is not covered and holds no fill.
  - Example: [`fill-and-no-data`](tests/Sattle.Differential/worlds/fill-and-no-data/w.view.v.gkql.json).
- Batch invariance: the state digest does not depend on the chunk size (`dotnet test --filter FullyQualifiedName~BatchInvarianceTests` on the fixtures; the full run adds every capture present at chunk sizes 1, 50 and 100000).
  - The windows that differed at chunk size 50 had two causes. Each cause has a unit test (`BatchInvarianceTests`: two spellings of one resource id in one batch and in two batches in both orders, and a row beyond the lateness of its input).
  - (1) The Activity Log writes one resource under two spellings of its id (`resourcegroups` and `resourceGroups`). The Group keyed by the raw text made two aggregates for one element and window, and the window store keeps the last one written. So the value depended on emission order. The definitions now group by `lowerInvariant(resourceId)`. The input violated this premise of the batch-invariance theorem: each element and window is written by exactly one group row.
  - (2) A row for a window whose state was already dropped (beyond its lateness) created a new window that replaced the value emitted earlier. Such a row does not change the value now, and the engine marks the window with `historyUnavailable`. The lateness is the lateness of the program (PROTOCOL 3.68).
- Stores: in-memory, SQLite and Cosmos DB for NoSQL behind the six-operation port. One conformance suite is parametrized over all three. An in-memory window ring is behind the window port.
- Cosmos store (`lab/sattle-lab/CosmosGraphStore.cs`): `sattle-lab replay CAPTURE --store cosmos=ENDPOINT[,db=NAME][,drop]`.
  - Containers: `log`, `state`, `identity`, `leases`. Hierarchical partition keys are led by tenant and graph.
  - The commit point is the creation of the commit record in one transactional batch (a create answers 409 when the revision exists: the conditional write).
  - A commit above the 2 MB limit first writes its edits as chunk items `p:{r20}:{i}`. The commit record that names them is created last, so it stays the single commit point. Chunks without a commit record are not a commit. The retry overwrites them.
  - Materialization into `state` is idempotent.
  - One writer for each graph: a lease item in `leases` (30 s, renewed at half, released on dispose) refuses a second writer, also with the right head.
  - Authentication: Entra (`DefaultAzureCredential`) for a real account. The well-known local key of the emulator is used only when the endpoint is a loopback address. No key is read from any file.
  - Limits of the emulator (vNext preview, http, gateway mode): it supports hierarchical partition keys and transactional batch. It reports a request charge of 1 per request, so request counts are exact and RU figures are not (`PERF.md`).
  - Materialization writes one transactional batch for each logical partition that a commit touches. The version rows and adjacency rows of an entity share a partition. The mirror knows where each version began, so there is no read before the write, and a closed interval is replaced by id. A retry after a crash falls back to the idempotent per-edit path.
  - Identity bindings go in one batch for each domain partition, and the watermark every 64 commits.
  - The `lens` container of the schema is not created: nothing uses it.
  - Not built: a snapshot above 2 MB per element (an element state is one item).
- Identity merge (Theorem 1.7): the identity of an entity is the smallest id minted for any key that denotes it, whether or not that key was resolved before.
  - When a `Link` binds a key to an entity, the key's own id is a candidate. If it is smaller, or the key was already bound to another identity, the loser gets an additive forwarding record. `Rep` follows the chain, and bindings stay immutable.
  - The engine remaps what it emitted under the loser. The master graph gets a patch that moves the relationships of the loser to the survivor. The windows of re-keyed relationships move with them. Derived graphs follow through their deltas.
  - So the final ids do not depend on the order in which keys are bound (`BatchInvarianceTests`, `IdentityMergeTests`).
  - `sattle replay CAPTURE` prints the `identities:` line (minted, aliased, merged, conflicts). A capture that had `Link` conflicts before the merge has 0 of them now. The merges are mostly pods whose name key mints a smaller id than their uid.
- Evidence retention (turn 7): evidence elements (`ActivityEvent`, `WarningEvent`, `AuditEvent` and what derives from them) grew without bound. On a capture they are almost all of the master. (`sattle replay CAPTURE` prints the master's entity counts by type on the line after `graph master`: add `ActivityEvent`, `WarningEvent` and `AuditEvent` and compare with the entity count.)
  - Each evidence rule of `acme.ops.ingest.gkql.json` now reads its rows through a `retain` verb with `age` 24h. An element stays while the logical frontier is less than its event time plus 24 hours.
  - The rule is text in the definitions, the operator is generic, and the retained state is a function of the frontier (tested at chunk sizes 1 to 100000 on the fixtures and on every capture present, `RetentionTests`).
  - To see the effect on a capture, replay it with another age:
    1. Copy `definitions`.
    2. Change each `"age": "24h"` to `"10m"` in `acme.ops.ingest.gkql.json`.
    3. Run `sattle check --defs COPY --update-pins`.
    4. Run `sattle replay CAPTURE --defs COPY`.
    5. Read the master line again.
  - Not retained: the identity binding table (append-only by Theorem 1.5), the interner, the journal, and the retained input rows of a host.
  - A design alternative that was not taken: a `retain` on the entity type of the ontology. It would have made the engine remove elements by a second mechanism next to the support counts. An operator reuses the retraction that every derived element already follows.
- Serving a capture is a replay: `serve CAPTURE` and `replay CAPTURE` end in the same state digest (`ServeReplayTests`: estate, `lab/fixtures`, the newest capture). Neither has a late horizon of its own: a window stays revisable for the lateness that its program declares, live or recorded.
- References: a relationship whose endpoint is not in the graph is served with the endpoint explained (`extent.references` of the snapshot, `danglingBy` of `GET /space`; [PROTOCOL.md](PROTOCOL.md) "Version 3.11"). There are two cases: `inOtherGraph` with the graph named, or `absent` with the key from which the id was minted.
- Lineage: `GET /graphs/{g}/lineage` is complete for lifted elements (every row that supports an element, and every row of a `Group` that an element is emitted from, paged). `GET /graphs/{g}/lineage/reverse` answers which higher elements an element is part of. `replay --out` writes both and the rendered documents ([PROTOCOL.md](PROTOCOL.md) "Version 3.11", `LineageTests`).
- Document projections: a document is a derived graph of `sattle.doc` `Block` entities. One generic renderer gives deterministic Markdown with a digest for each revision. `GET /graphs/{g}/document` serves it ([PROTOCOL.md](PROTOCOL.md), "Version 3.4"). Worked example: `definitions/acme.report.readinessReport.gkql.json`, graph `readinessReport` (counts and one line for each Unit of `readiness`).

## Edge lifting: a graph that abstracts the graph below it, edges included
- **Definition.** A level maps the nodes of the graph below to nodes of its own, the image `f(n)`: an instance to its service, a service to the capability that realizes it. The edges of the level are the quotient of the edges below: for every edge `a -> b` below with images on both ends, the level has the edge `f(a) -> f(b)`. Nodes and edges are lifted together, so a level never has nodes that the edges below cannot reach.
- **Self-loops** (`f(a) == f(b)`): not lifted. Traffic inside one image is not a dependency between images.
- **Parallel edges** (several edges below with the same pair of images): one edge, key `f(a) -> f(b)`. Its counters are summed (`sum` over the windows of all edges below). A ratio is recomputed from the sums and is never summed or averaged. A state is derived again from the aggregate by the same threshold. So the state of the lifted edge is the state of the traffic it carries, not the worst of its parts.
- **A node with several images** (a service that realizes two capabilities): `Realizes` is declared 0 .. 1 per source, so the ontology flags it. The projection states a policy: the node is not lifted (nothing is counted for two images). This policy was chosen over splitting (fractional counts) and a first-by-order pick (order is not defined on handles). An instance that backs two services is the one exception: it counts for each (`Backs` is not a function). Tests: `A_service_with_two_images_is_not_lifted_the_declared_cardinality_reports_it_and_no_call_is_counted_twice`.
- **Composition.** Two lifts equal the one-step lift from the bottom (`The_composition_of_two_lifts_gives_the_same_edges_and_sums_as_the_one_step_lift_from_the_instances`). The ratio and state of a lifted edge are those of the summed counts (`The_ratio_of_a_lifted_edge_is_recomputed_from_the_summed_counts_and_its_state_follows_the_aggregate`).
- **Ends without an image** (a service that realizes no capability, a retired capability): the edge is not lifted. The inner join drops it. Nothing is invented, and there is no catch-all node.
- **How it is written.** It uses joins, in the gkql projections `acme.svc.serviceDeps.gkql.json` and `acme.biz.capabilityView.gkql.json`:
  - `graph-match` the edges below
  - `join` each end with the mapping from a node to its image
  - drop the pairs whose two images are equal (`where`)
  - write one relationship for each pair of images (`edges`)
  - roll the windows of the edges below up for each pair and window (`series`, then `summarize`)

  A node with several images is left out by a join with the number of images for each node (`capabilityView`). Without that join, it counts for each image (`serviceDeps`). Until Version 3.39 (PROTOCOL.md) the own notation of the engine had a statement `lift` for this pattern. It was lowered to these steps and is gone.
- **Example (estate).**
  - Instances and their `Calls` are in the master.
  - `serviceTree`: services with `DependsOn` web to api and api to db (flows, drops, ratio, state).
  - `capabilities`: Storefront, Ordering, Data platform with `DependsOn` Storefront to Ordering and Ordering to Data platform, `callFlows` equal to the service-level `flows`, under the `Under` hierarchy (Commerce above Storefront and Ordering).
- **Authored capabilities in a capture.** [Keyed input records](#keyed-input-records) of the row types `acme.ops.CapabilityRow` (`capId`, `name`, `owner`, `status`, optional `parentId`; status `retired` retires it) and `acme.ops.RealizesRow` (`capId`, `site`, `namespace`, `service`). The sources are `records:CapabilityRow` and `records:RealizesRow` in the estate.
- **Tests.** `ProjectionEdgesTests` (the properties):
  - every graph of the space whose output ontology declares relationship types has relationships on the estate (the exemption, with its reason: the document `readinessReport`)
  - the lifted flows equal the service flows
  - the policies (self-loop, parallel edges, no image, retired capability) on variants of the estate
  - the static space written by `replay --out` has the edges in the final snapshot and the patches

## Synthetic estate (a fixture with data for every operator)
- `tests/Sattle.Tests/fixtures/estate` is a synthetic capture with invented names only (site `synth`, namespace `shop`, services `web`, `api` and `database`, hosts `node-a`, `node-b`, and the resources that the workload uses). It is kept as keyed records (`records:<RowType>`): 2,831 records over 25 minutes. Most of them are flows (2,002). The others are metrics, resource metrics, endpoints, instances, hosts, units, services, accounts, events, capabilities, resources and activity.
- Serve it: `sattle serve tests/Sattle.Tests/fixtures/estate`. No overlay is needed. `--overlay FILE[,FILE]` replaces the module document of the same name in the definitions. For an input under `lab/captures`, Sattle can load local module files from `lab/captures`. Use `--defs` to prevent automatic replacement. An explicit `--overlay` still applies.
- What it gives: a service tree with `web -> api`, capabilities with one lifted `DependsOn`, readiness for each Unit, and host and resource events. `sattle replay tests/Sattle.Tests/fixtures/estate` prints the graph lines from which these counts are read.
- `EstateTests` check these items:
  - every graph is non-empty
  - closures, unions, Series, Window, Fold, Rollup and Values projections of the shapes that the canvas walkthroughs build produce output
  - the closure is larger than its base

## Example 5: readiness, presentation roles
- `acme.readiness` is the ontology module (`Workload` with `replicas`, `readyInstances` and `state`, `Talks` between workloads with `state`). `acme.readiness.readiness.gkql.json` is the projection, bound in `acme.space` as the graph `readiness`.
- For each Unit it counts the ready instances of the master graph. Every Unit contributes a zero row, and every ready instance it controls contributes a one, so a Unit with no ready instance still has a state. It sets `state` to `Ready` when the count is equal to or greater than the parameter `minReady` (default 1; a space binds another value with `{"lit": n}`), and to `NotReady` in other cases.
- `Talks` joins two Units whose instances call each other. Its `state` is `NotReady` when either end is `NotReady`, by two joins.
- Presentation roles are ontology data. The `roles` of a property (`Ready` is `ok`, `NotReady` is `danger`) store `ValueRole` nodes under the property type. `GET /graphs/{g}/ontology` serves them as `presentation` ([PROTOCOL.md](PROTOCOL.md), "Version 3.2").
- `ReadinessTests` (parametrized over `minReady`) test this on the synthetic fixture `tests/Sattle.Tests/fixtures/deploy-health`. The state of a Unit follows its ready instances by patches in both directions. The edge follows its ends.

## Deviations from the research documents
- **Revisions and wire**: as accepted in research 01. Integers on the wire are strings. Instants are nanoseconds in a signed 64-bit integer (1678 to 2262). Decimals are .NET `decimal` (28 digits), not unbounded.
- **Kernel**: `Correspondence.source` and `.target` are named `sourceRefs` and `targetRefs`, because section 2.3 gives them kind `L<T>`, while `Assign.target` is `T`, and one property name keeps one kind for each module. Canonicalizers `LowerInvariant` and `Trim` are separate function nodes (`canon.LowerInvariant`) from the scalar functions of the same name. A `NoType` relationship type and `NoType` entity type exist in `K`. Single-child slots use the segment `slot:#0`.
- **Release digest**: formula of section 2.9. Adapters declare a row-contract shape, not a digest, so a definition change needs no rebuild. Activation compares shapes.
- **Identity**: no `Key`, `Identity` or `Evidence` graph nodes. Bindings are an append-only table in the identity catalog, written with the commit of the master graph (SQLite `identity_binding`). Two identities are merged by an additive forwarding record (see "What exists"). A `Link` conflict is now only a key that is already bound to an identity of a different type. Entity ids are `e:` plus 26 base32 characters of SHA-256 over the JCS of `[tenant, domain, component encodings]`. Relationship ids hash `[tenant, output ontology module, key rule, source id, target id]`.
- **Windows**: windows are closed inside the projection by `Group` over `Window` and by the explicit frontier. Closed-window records are not recorded as separate inputs (Def. 7.7). Replay recomputes them from the raw rows, which is deterministic. The port gains `MarkPartial` and a `Deleted` flag on samples (window retraction), both on the ingest side.
- **Storage port** is synchronous. Identity bindings and the frontier travel in the commit batch as specified. `Follow` returns a list, not a stream.
- **Property tests**: seeded generators in xunit theories, 4,000 generated cases for each property of Theorems 4.1 to 4.8 and the Ch. 3 invariants, not FsCheck (one dependency fewer, same reproducibility by seed).
- **Benchmark**: Stopwatch and GC counters, not BenchmarkDotNet. There is no IL or delegate compiler: only the vectorized interpreter exists.
- **Fusion** is by selection vectors and shared column arrays, not generated code.
- **Late data**: a closed window stays revisable until its end plus the lateness that its program declares (the rows inputs of its `window`, or the `lateness` of the `series` that a `fold` reads; paper Ch. 6, Cor. 6.5). Then its state is dropped. A program that windows events without a lateness is refused.
- **Columns after aggregation**: `v.p` read columns are not carried past `Group`, `Rollup` or `Fold`. A read of one there is a type error. Property reads must happen before grouping.

## Not done, or not verified
- Sources: the engine reads one envelope, keyed records (`records:<RowType>`, [lab/CAPTURE-FORMAT.md](../lab/CAPTURE-FORMAT.md)). Collectors outside the engine turn a source system into records (#147).
- Not built: `sync` rules, `Delta`. `--live` reads one hub (`sattle-ingest`) of one partition. The `eventhub/` capture files mirror the direct sources and are skipped by `replay`.
- Operators missing: `Delta` and rule class `sync`.
  - `Delta`: no property in the definitions or captures is cumulative, so it would ship without data to test against.
  - `sync`: triple graph grammar rules need the stored correspondence graph and the FWD and BWD translators of [Ch. 8](../paper/ch08-sync-direction-and-bidirectional-consistency.md). None of these exist.
  - Both stay `supported: false` in `/palette` with the reason. They parse or check to a typed error with a position.
- Q5 (pod name reuse) was not evaluated. A flow that names a pod before the pod row arrives mints a provisional identity, and the pod row then merges it.
- Whole-engine memory at the 240,000-pair estate is far over the memory of the hot graph (`sattle-lab bench estate` prints both: heap after structure and at the end, against the `sattle-lab bench q14` memory line of the hot graph). H5, H7, H8, H10 are measured in `PERF.md` with what each still needs on real hardware.
- Event time of Hubble flows is not monotone (the capture starts with history). Late rows revise their windows, covered by a test, and the real capture produced no dropped rows.
