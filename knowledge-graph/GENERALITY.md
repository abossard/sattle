# Can Sattle make a graph about a different subject?

Yes, for a graph that has items with types and links with directions. The same rules made the same graph for a [museum](generality/definitions/museum.module.gkql.json), a trading network and an infrastructure graph. Only the names were different.

- Each graph kept three items, two opposite links and one link from an item to itself. The count was three, and it kept its three sources.
- The graphs did not need a time window, a state or an Azure type.
- An audit on 14 December 2026 found parts of Sattle that assumed an infrastructure graph. These parts are [corrected](#results-after-the-corrections).
- Some [limits](#limits-common-to-different-subjects) apply to each subject. The most important limit: two links of the same type between the same two items become one link.

The levels are defined in the [evidence index](../EVIDENCE.md).

## Repeat the main checks

Run these commands from the root of the repository. The check starts local servers on free ports and stops them.
It writes the records, the definitions and the outputs to `.work/knowledge-graph/generality-*`.

```sh
dotnet build engine/src/Sattle.Cli -c Release
python3 -B knowledge-graph/generality/check.py
```

The [check](generality/check.py) compares the results with the [six source records](generality/capture/works.ndjson).
It also shows three limits. It adds a second citation, a direct link and a graph name with a different capital letter.
Read the output. The exit code 0 does not show that a model obeys your requirements.

To see the example in Canvas:

1. Copy the three [definitions](generality/definitions) to `.work/knowledge-graph/mixed/definitions`.
2. Add a module that no graph uses. Give it the name `acme.ops.module.gkql.json`.

   ```json
   {"module":"acme.ops","version":"1.0.0","entities":[{"name":"Service"}]}
   ```

3. From the root of the repository, start each of these commands in its own terminal.

   ```sh
   dotnet engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll serve knowledge-graph/generality/capture --defs .work/knowledge-graph/mixed/definitions --port 5262
   ENGINE_PORT=5262 VITE_CANVAS_EXAMPLES=off npm --prefix canvas run dev -- --host 127.0.0.1 --port 5261 --strictPort
   ```

4. Open `http://127.0.0.1:5261/` in Chrome.
5. Select `collection`, then **Elements**, then **Ontology**. The selected module must be `museum`.
6. In **Projection editor**, select **New projection**. Enter `overview` and select `museum` for each ontology.
7. Do not change the input. Select **Create projection**. The new draft must use `collection`.

## Limits common to different subjects

The audit found these limits in the revision `4bf788a`. On 22 December 2026, we compared them with the present code, and they still apply.
Most of the links show the code of the audit. The [earlier version of this page](https://github.com/abossard/sattle/blob/e202100/knowledge-graph/GENERALITY.md) also has the faults that we corrected and the [steps of the tests](https://github.com/abossard/sattle/blob/e202100/knowledge-graph/GENERALITY.md#repeat-the-boundary-checks).

### Input, time and replacement

| Topic | Limit and action | Level |
| --- | --- | --- |
| [Envelope](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Runtime/Replay.cs#L138-L155) | Each record needs a source, a capture time and a payload, also if the data never change. The engine refuses a record without a time and reads the next record. The exit code stays 0. Read the number of rejected records. | 2 |
| [Fields](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Runtime/RecordAdapter.cs#L257-L275) | The engine ignores a field that the row type does not have. If a field occurs two times, the last value applies. A deletion removes the record, also if it has values. Keep the originals, because a graph does not keep each byte. | 2 |
| [Values](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Runtime/RecordAdapter.cs#L479-L490) | A field is text, a Boolean, a signed integer with 64 bits, a decimal or an instant. A list, an entity reference, `Any` and the integer 2^63 failed. | 2 |
| [Decimals](../engine/README.md#limits) | A decimal has up to 28 digits. With the same key and time, `1e-30` and then `0` gave a duplicate. Then `1` gave a conflict. Check if the engine rounds a value. | 2 |
| [Range of time](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Core/Values.cs#L114-L149) | A time is between the years 1678 and 2262. The year 1400 failed. Put an earlier date in a different field. | 2 |
| [Incorrect times](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Core/Values.cs#L114-L149) | A record with the year 0000 stops the command. The engine accepts the offset `+99:99`. Check the times first. | 2 |
| [Logical time](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Runtime/Host.cs#L832-L843) | Up to the start of 1970, `/space` gives no logical time. The evidence gives the correct time. | 2 |
| [Replacement](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Runtime/RecordAdapter.cs#L364-L423) | A later record replaces the row with the same key. An earlier record does not. Two different records with the same key and time remove the row, and a later record puts it back. Use different keys for independent facts. | 2 |
| [Sequence](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Runtime/Replay.cs#L40-L61) | A replay does not sort the records in a file. For equal capture times, it uses the sequence of the files. The records of one [receipt group](../engine/PROTOCOL.md#receipt-groups) must be together. | 3 |
| [Progress](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Runtime/Replay.cs#L10-L17) | The capture times move one logical clock. The default step and the default lateness are one minute. The engine keeps a window for 48 hours. Check a source that stops, a jump of the clock and a late correction. | 3 |
| [Loss](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Runtime/RecordAdapter.cs#L313-L350) | Only the loss reason `pollFailed` can have an end time, in `meta.until`. Each other reason applies to one instant. A source can also send a coverage interval. | 3 |

### Identity, graph shape and schema

| Topic | Limit and action | Level |
| --- | --- | --- |
| [Parallel links](../docs/gkql-conformance.md#elements-r4-r2) | A second citation between the same two works gave a second source on one link. A second role on one link of the [kiln](../engine/examples/kiln) removed the link, because the two values were a conflict. Make a node for each citation. Then each citation has its own properties and history. | 1 |
| [Key of a link](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Gkql/GkqlSource.cs#L704) | The key of a link is a constant in the rule. It cannot come from a field. Links in the opposite direction, links from an item to itself and links of a different type stay separate. | 2 |
| [Parts of a key](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Runtime/Identity.cs#L69-L92) | An identity key has at most four parts. A fifth part stops the replay. If necessary, put two parts into one text that you can separate again. | 2 |
| [Types that agree](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Runtime/Identity.cs#L113-L147) | The engine does not merge a Person with an Organization. Two links to an alias without a type merged them, and a withdrawal split them. This test used `IdentityCatalog.Link` and not GKQL. | 2 |
| [Property types](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Language/Checker.cs#L714) | The checker accepts an unknown type such as `Txet`. It refuses an undeclared property. Compare each type with the types of the kernel. | 2 |
| [Property names](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Language/Lowering.cs#L130-L164) | In one module, a property name has the same type, unit and event settings on all entity types. The first declaration gives the label. | 2 |
| [Entity types](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Gkql/Module.cs#L93-L117) | An entity type has no supertype, but a relationship type can have one. A relationship has two ends, and each end has one type. The checker accepts a list as a type, but a list as a value failed. | 2 |
| [Names](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Gkql/GkqlSource.cs#L751) | A dot in a name, such as `Work.Version`, starts a search for an alias. `windowStart` cannot be the name of a column. The name of a graph can have a space. | 2 |
| [Imports](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Language/Checker.cs#L1327) | Two imported modules with the type `Item` gave an error, and `gallery.Item` in a pattern also failed. A graph input refuses a different module, also if that module has the same types. | 2 |
| [Files](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Language/Catalog.cs#L94-L152) | The files of a project are in one directory and have known names. One version of a module can load at a time. Imports cannot make a circle, but the data can. | 3 |

### Projections

| Topic | Limit and action | Level |
| --- | --- | --- |
| [One source, two graphs](../engine/PROTOCOL.md#space-and-graphs) | Two graphs cannot read one source, but two inputs of one graph can. A second row type with its own records worked. | 1 |
| [Master graph](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Language/Checker.cs#L1357-L1380) | A space has one master graph. Only this graph can write windows from the input and link identities. It can have a different name. | 2 |
| [Bindings](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Language/Lowering.cs#L319-L324) | Give a source and a graph different names. With the same name, the checker reported a cycle. | 2 |
| [Patterns](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Language/Checker.cs#L691) | Each node in a pattern needs a type, and links must connect all its parts. A pattern can have one node. A link from an item to itself can need two variables and a filter that makes them equal. | 2 |
| [Join](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Gkql/GkqlSource.cs#L656) | `join` keeps only the rows that have a partner. It needs equal keys, and a constant key gives all pairs. To count an item without a partner, add a row with zero. Check the withdrawal of the last row. | 2 |
| [Optional values](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Language/Checker.cs#L1156) | Most functions refuse an optional value. A default value can replace a missing field, but not a missing row. | 3 |
| [Paths](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Runtime/Operators.cs#L2508) | `traverse` uses the shortest path. A result at exactly two steps disappeared after we added a direct link. The maximum is 64 steps. | 1 |
| [Recursion](../docs/gkql-conformance.md#recursion-r7) | A recursion can only add values in a finite order. The language refuses other cycles between rules. A cycle in the data is permitted. | 3 |
| [Counts](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Core/Kernel.cs#L205) | A count needs a group key. A constant key counts all items. An empty input gives no group. To show zero, add a row. | 2 |

### History and publication

| Topic | Limit and action | Level |
| --- | --- | --- |
| [Links to the records](../engine/PROTOCOL.md#lineage) | Without `$recordKey` and `$recordVersion` in the row type, the lineage gave `complete=true` and no records. Add the two fields. Then check that each expected key is there. | 2 |
| [Digest](../engine/src/Sattle.Runtime/Engine.cs) | Two equal graphs can have different records and the same digest. After the same withdrawal, one graph had no elements and the other had three. | 2 |
| [Storage](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Runtime/Host.cs#L28-L48) | By default, the engine keeps up to 40 million input rows and about 20,000 events. A new rule can need the journal. A large record history can prevent a [seal](../engine/PROTOCOL.md#seals). Test a replay of the journal with your quantity of data. | 3 |
| [The name `catalog`](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Runtime/Host.cs#L944-L966) | Do not give a graph the name `catalog`. The checker accepts it, but the snapshot then shows the definitions and not the graph. | 1 |
| [Addresses](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Cli/Server.cs#L168-L188) | For a graph with the name `碁`, the newest snapshot gives the status 500, but revision 1 works. For `a/b`, the status is 404. A space and `ratings:weekly` work. | 1 |
| [Capital letters](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Runtime/Export.cs#L321-L349) | On a file system that ignores capital letters, the graphs `Report` and `report` use the same file. Then only one final snapshot stays. The server keeps the two graphs. | 1 |
| [Numbers in files](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Runtime/Export.cs#L235-L241) | The files of the windows round a number. They showed `85.00000000000000000001` as 85. The series of the server keeps the exact `valueText`. | 1 |
| [Inputs in files](https://github.com/abossard/sattle/blob/4bf788a/canvas/src/source/static.ts#L59-L65) | If two graphs use one projection, the saved files do not show which graph is an input. Canvas selects the last graph. | 2 |
| [Rules in files](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Runtime/Export.cs#L267-L295) | The files of `replay --out` have only a part of each projection. Keep the definitions and the records. | 3 |
| [Measurements](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Runtime/Export.cs#L298-L314) | Do not use one property for a measurement on a node type and on a link type. The list of meters showed only the link, and Canvas did not show its value. | 1 |
| [Defaults of the command](https://github.com/abossard/sattle/blob/4bf788a/engine/src/Sattle.Cli/Program.cs#L147-L159) | The word `latest` is the newest directory in `lab/captures`. Give a path for your own data. The command ignores an option that it does not know, for example `--tenant`. All projects use the tenant `lab`. | 3 |

### Inspection and editing

| Topic | Limit and action | Level |
| --- | --- | --- |
| [Drawing](https://github.com/abossard/sattle/blob/4bf788a/canvas/src/render/renderer.ts#L175-L180) | Canvas can omit a link from an item to itself, and it can draw two opposite links on one line. Use **Elements** to see all links. | 3 |
| [Search](https://github.com/abossard/sattle/blob/4bf788a/canvas/src/ui/Elements.tsx#L39-L78) | **Elements** shows up to 300 rows. A search for a link does not read its properties. The focus includes items at a distance of up to three links. | 3 |
| [Inspector](https://github.com/abossard/sattle/blob/4bf788a/canvas/src/ui/Inspector.tsx#L116-L147) | The Inspector shows up to 50 links of each type, six identities for each graph and 20 sources. One selection starts up to 400 searches. For the full list, use the [lineage](../engine/PROTOCOL.md#lineage) of the server. | 3 |
| [Missing history](https://github.com/abossard/sattle/blob/4bf788a/canvas/src/app/workspace.ts#L214-L220) | If the history of one graph is missing at a cut, Canvas does not show the other graphs at that cut. The newest data can still be available. | 3 |
| [Labels of times](https://github.com/abossard/sattle/blob/4bf788a/canvas/src/core/time-axis.ts#L52-L59) | Canvas shows a time before the year 2000 as seconds from a start and not as a date. | 2 |
| [Links to a view](../canvas/src/state/url.ts) | A link to Canvas keeps the graph, the time and the item. It does not keep the layout and the filters. | 3 |
| [Partial input](https://github.com/abossard/sattle/blob/4bf788a/canvas/src/source/snapshot-file.ts#L11-L23) | Canvas can load a part of a snapshot and then shows a notice. If the request for the meters fails, Canvas shows no measurements and no error. | 3 |

## Results after the corrections

These are the results of 14 December 2026.

| Result | Level |
| --- | --- |
| The museum opened in Chrome without the examples. Canvas selected `museum`. The draft used `collection`, and its input kept the name `master`. | 1 |
| The command found the definitions of the kiln and the museum without `--defs`. With `--defs`, the name of the directory did not change the graph `report`. With `--overlay`, the graph had the name `changed`. | 1 |
| An edit changed the correct value in a view with each tested name, also `master`. The other input graph kept its revision. | 1 |
| The book `East/West`, the author Rowan and their link stayed visible, with and without a state for the book. You can still group the items. Short dates keep the slashes. | 1 |
| After the withdrawal of the last record, Canvas showed an empty graph. With a gap or a late withdrawal, it showed Unknown. | 1 |
| Ten kiln runs kept the observed ranges and periods, for example −85 to −50, −25 to 10 and 0.5 seconds. The six graphs that we could compare had equal digests. | 1 |
| The benchmark of the phases read six records of the museum, 30 of the kiln and 2,831 of the operations example. No record failed. A project without a graph space gave a message and the exit code 2. | 1 |
| Canvas showed the control for a rollup, also when no link had a kind. The number of visible links changed from zero to one and back. | 2 |
| Two modules with different master graphs gave different default inputs. The dialog sent `gallery` for the second module. | 2 |
| Canvas can draw a constant series with an equal warning limit. The labels of the times show milliseconds for two points in one second. | 2 |
| An empty meter has the range 0 to 1. The scale in Canvas can become larger at each end. It does not become smaller after a withdrawal. | 3 |

## What remains open

- We did not test each definition, extension, upgrade or sequence of inputs. We also did not test two edits at the same time.
- The [performance study](https://github.com/abossard/sattle/blob/4bf788ac31b5d32c743f15dffd5dee176a0df18f/paper/ch13-performance.md#L210-L235) measured a synthetic replay without Canvas. It gives no limits for dense graphs, large joins, unequal groups, many splits or long histories.
- Test your own graph with its operations, history, evidence and display. A number of nodes does not prove these properties.
- Links with their own identity, paths of all lengths and general recursion need exact rules first. Such a change can change a present projection.
