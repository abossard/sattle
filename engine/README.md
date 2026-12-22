# Sattle engine

The engine reads records and calculates graphs from them. When a record changes, the engine calculates only the items that the change can reach. Each item keeps a connection to its records and its rules.

The engine is a C# program for .NET 11. Use it from the command line, as a server or as a library. The rules are [gkql](#gkql) documents.

- [Walkthrough](standard/README.md): follow one submission, correct a rule and replay a health policy.
- [Games](examples/rattle/README.md): write rules in 17 cases.
- [Protocol](PROTOCOL.md): the routes and the events of the server.
- [Performance](PERF.md): the measurements and their commands.
- [Core paper](../paper/core/README.md): the definitions and the proofs.
- [Glossary](../GLOSSARY.md): the terms.

## First run

Install the .NET 11 SDK. Run the commands from the root of the repository.

```bash
dotnet build engine/src/Sattle.Cli -c Release
alias sattle="dotnet $PWD/engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll"
sattle check --defs engine/definitions
sattle replay engine/tests/Sattle.Tests/fixtures/estate --defs engine/definitions
sattle serve engine/tests/Sattle.Tests/fixtures/estate --defs engine/definitions
```

The input is a synthetic estate with 2,831 records over 25 minutes. All names are invented. The [definitions](definitions/) calculate six graphs from it:

| Graph | Content |
| --- | --- |
| `master` | The observed items: instances, services, hosts, resources, calls and events |
| `authored` | What people wrote: capabilities and the services that supply them |
| `serviceTree` | The services and the calls between them |
| `capabilities` | The capabilities and the calls between them |
| `readiness` | A state for each unit, from the number of its ready instances |
| `readinessReport` | The same result as a document |

`replay` prints the number of items in each graph and the state digest. `serve` prints its address. [Canvas](../canvas/README.md) can show the graphs.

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

The engine keeps the copy between the steps. A step then needs two times its own work, but no copy of the full state. One change needs about 0.05 ms at 16,000 packages, and the space needs about 1.4 times the memory. See the [measurement](PERF.md#one-change-in-a-growing-graph). After a failed step, the next step makes the copy again. The time for that step increases with the state.

**The journal.** The journal of a stored space does not get the input of a failed step. A live envelope is an exception, because the journal gets it before the engine gets its rows. The journal then also gets an entry that identifies the refused rows. A restart and a new definition do not use these rows. The record adapter still has the refused record as the latest one. If a later record changes that key two times, the row can be absent from the graph.

**A step that stops the engine.** The copy does not prevent each possible failure. A join of two large changes can need more than 2^30 rows in one step. A disk can be full. Such a step can fail after a part of the state in memory changed. The engine then refuses each later step and each new definition until you start the space again:

- A space in memory needs its input again.
- A stored space starts from its journal. If the step had too many rows, the store has no part of it, and the restart does not use its input. After a full disk, the restart does the step again.

## The three commands

### Check

```bash
sattle check [--defs DIR] [--update-pins] [--plan]
```

- The command reads the visible files directly in the definitions folder. A file that is not a gkql document is an error.
- An error gives the file, the line, the column and the code. The exit code is then 1.
- An import names the digest of the other module. `--update-pins` calculates these digests and writes them into the files.
- `--plan` shows how the engine calculates each graph, and gives warnings.
- Without `--defs`, the command looks for definitions beside the input. Then it looks in the current directory and its parents.

### Replay

```bash
sattle replay CAPTURE [--defs DIR] [--space NAME] [--speed N] [--advance-every 60s] [--lateness 60s] [--chunk N]
              [--store memory|sqlite=PATH] [--until RFC3339] [--out DIR]
```

- `CAPTURE` is a folder with [recorded envelopes](../lab/CAPTURE-FORMAT.md). The engine reads them in the order of their capture time.
- The logical time comes from the capture time and not from the clock of the computer. The engine rounds it down to a multiple of `--advance-every` and subtracts `--lateness`. Thus the same input always gives the same graphs.
- `--speed N` plays N seconds of the capture in one second. The default 0 has no pause.
- `--chunk` sets the number of rows in one batch. It can change the number of revisions. It does not change the result.
- `--store sqlite=PATH` keeps the full history. The default keeps only the present graphs.
- `--out DIR` writes the graphs, the patches and the lineage as [files](PROTOCOL.md#files-of-replay---out).

### Serve

```bash
sattle serve CAPTURE [replay options] [--port 5080] [--read-only] [--write-definitions]
sattle serve --store sqlite=PATH
sattle serve --live --follow FILE [--seconds N] [--live-out DIR] [--store sqlite=PATH]
```

- The first form replays a capture and answers the [protocol](PROTOCOL.md). The second form starts a stored space again from its journal.
- The third form reads a file from its start and then each new line as it arrives. With `--store`, a restart continues after the last position.
- A live run writes each envelope to `DIR/live/stream.ndjson`. At the end it prints the state digest and the `replay` command that gives the same digest. If the run set `--advance-every` or `--lateness`, use the same values in the replay.
- Ctrl-C, SIGTERM or `--seconds` stop a live run. The server first finishes the envelope that it has.
- `--write-definitions` writes published rules into the definitions folder. A projection that a change removes is deleted. The command refuses this option if `--overlay FILE` replaces a module.
- [Input modes](PROTOCOL.md#input-modes) explains the journal, the restart and the seals.
- The program [`sattle-lab`](../lab/README.md) has the same commands. It adds the Cosmos DB store and the Event Hubs input, for which `--from` selects the start.

## gkql

gkql is the one language for definitions. Each document is JSON.

- `MODULE.module.gkql.json` is a module: `module`, `version`, `imports`, `entities`, `relationships`, `identities`, `equivalences`, `rows` and `constraints`. A space module also has `space` with its sources and graphs.
- `MODULE.PROJECTION.gkql.json` is a projection. It makes one graph: `graph`, `ontology`, `description`, `history`, `inputs`, `parameters`, `verbs`, `wires` and `rules`.
- A **verb** is one operation. A **wire** carries rows from one verb to the port `in` of another verb. A join has the ports `left` and `right`. The verbs and wires have no loop.
- An **input** is a graph with its ontology or a source with its row type. A source input can name its `time` column and its `lateness`. It must name both or neither. A source that a `window` reads must name both.
- An **identity** domain gives the key fields that name an item. A row type gives the fields of a source.
- A **parameter** has `name`, `kind` and `default`. A space gives a different value with `{"lit": value}` in the `inputs` of the graph.
- The [kiln example](examples/kiln) is one complete space with 30 records.

### Expressions

| Form | Meaning |
| --- | --- |
| `{"ref": "name"}` | A column. `d.name` is a property of the element in the column `d`. |
| `{"lit": 5}` | A constant |
| `{"param": "name"}` | A parameter |
| `{"fn": "+", "args": [...]}` | A function |
| `{"identity": "domain", "args": [...]}` | The element that an identity domain gives for these key values |

The functions are:

- Compare: `==`, `!=`, `<`, `<=`, `>`, `>=`, `startswith`, `endswith`, `contains`.
- Decide: `and`, `or`, `not`, `iff`, `coalesce`, `isnotnull`.
- Calculate: `+`, `-`, `*`, `/`, `negate`, `round`, `rate`.
- Convert: `todecimal`, `toint`, `concat`, `lower`, `trim`, `id` (the ID of an element), `shift` (moves an instant by a duration such as `"90s"`).

### Verbs that read

- `rows`: the rows of a source input.
- `values`: constant rows. It declares the type of each column. An empty `rows` array gives an empty relation. An optional `key` names a Text column whose values must be present and unique. The [rules table](standard/coverage/sattle.coverage.rules.gkql.json) is an example.
- `graph-match`: the matches of a pattern of nodes and edges in an input graph. Each match is one row with one column for each variable. A property in a pattern node is a value that the node must have.

### Verbs that change rows

- `where`: the rows for which `condition` is true.
- `project`: only the named `columns`. `extend`: the input columns and the named ones.
- `union`: the rows of two or more inputs with the same columns. `distinct`: each row one time.
- `join`: the pairs of rows that agree on the columns in `on`. The two sides have no column name in common. A row without a partner gives nothing.
- `summarize`: one row for each `by` key. The aggregates are `count`, `countif`, `count_distinct`, `sum`, `min`, `max`, `avg`, `arg_max`, `arg_min` and `percentile`. `arg_max(order, value)` gives the value of the row with the largest order. `percentile(value, p)` gives the value of the nearest rank. Over windows, keep `windowStart` as a key. Only `count`, `sum`, `min`, `max` and `avg` are then possible.
- `retain`: a row leaves when the clock passes its `time` plus `age`.

### Verbs that follow edges

- `traverse`: each element that the element in the column `from` can reach over edges of the type `edge` and its subtypes. The new column `to` gives the element. `direction` is `out`, `in` or `either`.
  - `min` and `max` are limits for the **shortest distance**. If a direct edge exists, the distance is 1, also when a longer path exists. With `min` 2, the verb then does not return that element. `max` is 64 at most.
  - The start has the distance 0. Thus a circle does not add the start, unless `min` is 0.
  - The path continues through an item that is absent from the graph. The verb does not return that item.
- `fixpoint`: the largest value of each node and of the nodes on which it depends. An example is the worst state along a chain of dependencies.
  - The port `in` gives the `key` and the own `value` of each node. The port `edges` gives the dependencies (`from`, `to`).
  - `order` lists the possible values, smallest first. A value that is not in the list is no value.
  - `through` can change a value on its way, for each kind of edge.
  - Circles are permitted, and there is no limit for the depth. In a circle, the result is the smallest value that agrees with all its nodes.

### Verbs for time

- `window`: puts a row into the time windows of its `time`. A window has the length `period`, and one starts each `hop`. The default for `hop` is the period. It adds `windowStart` and `windowEnd`.
- `series`: the windows of one element, from an input graph, over the time `lookback`. `property` names one event property and `properties` names several.
  - `freshness` is the time after which an element without a record has no data.
  - `fill` is the value of a window in which the source reported and the element did not. It needs a `freshness` and a property with the temporality `delta`. A window with lost records gets no fill.
- `fold`: a state for each `by` key over its windows in order, also over windows without rows. The port `in` gets the windows and the port `policy` gets the limits.
  - `observe` names a `count`, `min` or `max` of a window. Each `state` field has a `start` and a `next`. `show` names the field that the output shows.
  - A window closes at its end plus the lateness. The lateness comes from the source of the `window` or from the `series`. A fold without a lateness is an error.
  - The output has one row for each transition: the keys, `windowStart`, `windowEnd`, `from`, `to`, the observed values, the policy and `since`. For the present state, use `summarize` with `arg_max(windowStart, to)`.
  - If a row for a closed window arrives or leaves, the engine calculates the transitions of that key again from that window. The `lookback` must therefore cover the history that the state needs.

### Late rows

A row is late if it arrives when the clock is after its time plus its `lateness`. The engine applies a late row like any other row and counts it in `lateRows`. A late row corrects the result of its window.

The engine keeps a window for 48 hours of logical time after the end of the window. A row for an older window does not change the result. The engine marks that window with `historyUnavailable`. The engine has no cutoff and no drain ([Definition 6.7](../paper/core/ch06-time.md)). It cannot get an older window back.

### Verbs that write

- `nodes`: one node for each row. `id` is an element column or an `identity`. `props` gives the properties.
- `edges`: one edge for each row, between two nodes that it names by ID. `key` becomes a part of the ID of the edge. If two verbs write an edge of one type between the same two nodes, only the edge with the smaller ID is present.
- With `extend`, `nodes` and `edges` add properties to an element that another verb makes.
- `link`: the two identities of a row are the same item. A `policy` of the ontology must permit it. With the mode `assert` the items become one. With the mode `review` they wait for a decision.

A `rule` on a writing verb says how a person can edit the result. `accept` permits `create` and `delete`, and `update` lists the properties that can change. `create` gives the key and the first values. `delete` gives the values to set instead of a removal. A rule without these is read-only.

### Properties of a module

- A property can have `optional`, `unit`, `label` (it names the element), `roles` (the [display role](PROTOCOL.md#ontology) of each value) and `events` (`temporality`, `combine`, `period`).
- A relationship can have `kind`, `hierarchy`, `rollup` and `super` (its supertype).

## Keyed input records

A space binds a row type to the `record` adapter. Send an envelope with these fields:

- `source`: `records:<row type>`.
- `payload.key`: a stable key.
- `payload.values`: the fields of the row.

A later record with the same source and key replaces the row. To withdraw the row, set `payload.deleted` to `true`. The row type can declare a Text field with the name `$recordKey` to read the key. The [capture format](../lab/CAPTURE-FORMAT.md) gives the full envelope.

For coverage, give each receipt its own key. Two receipts can refer to one task and role. The graph keeps both receipts and counts the task one time for that role. See the [coverage module](standard/coverage/sattle.coverage.module.gkql.json).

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

## Edge lifting

A graph can be a summary of the graph below it. Each node below has an image in the summary. An example is an instance and its service. For each edge `a -> b` below, the summary has the edge `image(a) -> image(b)`. The projections [serviceDeps](definitions/acme.svc.serviceDeps.gkql.json) and [capabilityView](definitions/acme.biz.capabilityView.gkql.json) show this pattern:

1. Match the edges below.
2. Join each end with the relation from a node to its image.
3. Keep only the pairs with two different images.
4. Write one edge for each pair.
5. Add the windows of the edges below for each pair.

These rules apply:

- An edge inside one image gives no edge in the summary.
- Several edges with the same two images give one edge. Its counts are the sums. Calculate a ratio again from the sums. Do not add ratios.
- An edge with an end that has no image gives nothing.
- If a node has two images, decide what to do. `capabilityView` leaves the node out, so no call counts two times. `serviceDeps` counts it for each image.

The [tests](tests/Sattle.Tests/ProjectionEdgesTests.cs) check these rules. They also check that two summaries in sequence give the same edges as one direct summary.

## Limits

- The engine reads one envelope: keyed records. A [collector](../lab/collector) outside the engine changes the data of a system into records.
- A decimal has up to 28 digits. A time is between the years 1678 and 2262.
- Two edges of the same type between the same two nodes are one edge. To keep them apart, make a node for each.
- `join` does not keep a row without a partner. `graph-match` has no patterns of variable length. Use `traverse` for a path.
- Read a property before `summarize` or `fold`. These verbs keep only their keys and results.
- The ID of an item is a digest of its identity key. If a `link` makes two items one, the item keeps the smallest ID of the two. If the link is withdrawn, the items separate again.
- The rule class `sync` and the operator `Delta` are not built.
- The engine keeps the state in memory. The stores are memory, SQLite and, in `sattle-lab`, Cosmos DB.
- One thread calculates the graphs. Large graph matches can use [more workers](PERF.md#parallel-preparation-of-graph-matches).

## Tests

```bash
cd engine
dotnet test -c Release
dotnet test -c Release --settings tests/slow.runsettings
dotnet test -c Release --settings tests/all.runsettings
```

- The first command runs all tests except the category `Slow`. On 22 December 2026, `Sattle.Tests` had 979 passed, 2 skipped and 0 failed. `Sattle.Differential` had 866 passed.
- The two skipped tests need the Cosmos DB emulator. Start it and set `SATTLE_COSMOS_EMULATOR=http://localhost:8081`:

  ```bash
  docker run -d --name sattle-cosmos-emulator -p 8081:8081 mcr.microsoft.com/cosmosdb/linux/azure-cosmos-emulator:vnext-preview --protocol http
  ```

- `Slow` tests replay an input through several hosts or many generated edits.
- `Sattle.Differential` compares the engine with an independent evaluator (`Sattle.Reference`) on 72 small systems. It also cuts each input into batches in different ways. The two programs use the same parser and the same checker.
- From the repository root, `node engine/tests/outside/sqlite.mjs 1` compares six rules with SQLite. For the histories 1, 2 and 3, it gave 5,742 of 5,742 equal results. SQLite uses no code of Sattle.
- The tests use synthetic data from this repository only. A warning of the compiler is an error.

## Where the code is

| Project | Content |
| --- | --- |
| `src/Sattle.Core` | Values, graphs, patches, digests and the kernel (the types of all definitions) |
| `src/Sattle.Language` | The checks of definitions and the catalog |
| `src/Sattle.Gkql` | The reader for gkql documents |
| `src/Sattle.Runtime` | The operators, the engine, the identities, the stores, the host, the drafts and `GraphSpace` |
| `src/Sattle.Cli` | The commands, the server, the live input and the benchmarks |
| `tests/Sattle.Tests`, `tests/Sattle.Differential`, `tests/Sattle.Reference` | The tests and the independent evaluator |
| `definitions`, `standard`, `examples`, `tutorial` | The rules of the synthetic estate, the standard projections, the examples and the rules of the tutorial |

- The runtime needs one package: `Microsoft.Data.Sqlite` (MIT). The server uses ASP.NET Core from the .NET SDK. The tests use `xunit`.
- A number such as `#173` in a comment is a closed issue in the [issue archive](../archive/github/README.md).
- Comments in the code can cite texts that are not here now, for example Law 7.5, `research 03`, `ADR-084` or `PROTOCOL 3.67`. They are in the earlier [paper](https://github.com/abossard/sattle/tree/e202100/paper), its research notes, the early [decisions](https://github.com/abossard/sattle/blob/e202100/brainstorm/dist/adrs.json) and the earlier [protocol](https://github.com/abossard/sattle/blob/e202100/engine/PROTOCOL.md).
