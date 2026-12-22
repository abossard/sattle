# Engine wire protocol

This page is the contract between `sattle serve` and its clients. Canvas is one client. The protocol uses JSON over HTTP and one WebSocket. The version is `3`. If the engine and this page do not agree, the engine is wrong.

- Use the engine, the definitions and Canvas of the same commit.
- The change list of the earlier versions is in the [protocol at e202100](https://github.com/abossard/sattle/blob/e202100/engine/PROTOCOL.md).
- The [glossary](../GLOSSARY.md) explains the terms.

| Route | Result |
| --- | --- |
| `GET /space`, `GET /health`, `GET /evidence` | The [graphs and the input](#space-and-graphs), the state of the process, the [cuts](#evidence-and-cuts) |
| `GET /graphs/{g}/snapshot`, `/patches`, `/revisions`, `/descriptor`, `/meters` | The content of a graph and its history: [Reads](#reads) |
| `GET /graphs/{g}/ontology` | The types of a graph: [Ontology](#ontology) |
| `GET /graphs/{g}/references` | The missing ends of relationships: [References](#references) |
| `GET /graphs/{g}/document` | A graph as Markdown: [Document graphs](#document-graphs) |
| `GET /graphs/{g}/windows` | The values for each window: [Windows](#windows) |
| `GET /graphs/{g}/lineage`, `/lineage/reverse` | The origin and the use of an element: [Lineage](#lineage) |
| `GET /graphs/{g}/editability`, `POST /graphs/{g}/edits` | A change to the data of a graph: [Edits](#edits-to-data-graphs) |
| `GET /definitions`, `GET /definitions/{name}`, `POST /check`, `POST /definitions/{name}` | A change to the rules in one call: [Definitions](#checking-and-editing-definitions) |
| `/drafts` and its parts | A change to the rules in steps: [Drafts](#drafts), [Preview](#preview) |
| `GET /releases` and its parts | The earlier versions of a module: [Releases](#releases) |
| `GET /palette` | The operations that an editor can offer: [Palette](#palette) |
| `/ws` | The changes as they occur: [WebSocket](#websocket) |

## Conventions

- The base URL is `http://127.0.0.1:5080`. `--port` selects a different port. With `--port 0` the system selects a free port, and the server prints its address.
- All bodies are UTF-8 JSON. An error is `{ "error": { "code", "message", ... } }` with an HTTP status.
- A **revision** is a position in the log of one graph. On the wire it is a decimal string (`"17"`) and not a JSON number. `"0"` is the empty first state.
- An **instant** is an RFC 3339 UTC string with 0 to 9 fractional digits (`"2026-11-10T10:41:00Z"`).
- Counts and durations are decimal strings, because they can be more than 2^53.
- A **value** gives its kind: `{"kind": "text", "value": "web"}`. The kinds are `text`, `integer`, `decimal`, `boolean`, `instant`, `entity` and `list`. An integer and a decimal are strings. A list gives `items`.
- The graph ID `catalog` is for the definitions. The other graph IDs are the graphs of the active space. Each server has one tenant.
- The ID of an entity starts with `e:` and the ID of a relationship starts with `r:`. Clients must not read a meaning from the other characters. The ID of a definition is a path (`d:m.items/projection:links/op:links#0`).
- Type IDs and property IDs are names (`Item`, `count`). If two modules use the same name, the ID includes the module (`module.name`).
- The [schemas](../canvas/src/core/schemas/) give the shapes of `GraphPatch`, `GraphDescriptor`, `OntologyDefinition`, `ProjectionDefinition` and `GraphSpaceDefinition`. An ontology also has [display keys](#ontology) that its schema does not permit. Remove them before a strict check.
- The engine holds one lock for each request. Thus each answer is consistent. Writes occur one after the other.

## Local access

- The server listens on 127.0.0.1 only.
- A request with an `Origin` header gets an answer if the origin is this machine (`localhost`, `127.0.0.1` or `[::1]`, any port). To permit more origins, use `--allow-origin ORIGIN[,ORIGIN]`. Other origins get 403 `ForbiddenOrigin` on each route and on the WebSocket. A request without the header gets an answer.
- For inspection only, use `serve --read-only`. The server then refuses POST, PUT and DELETE with 403.
- To require authentication, set the environment variable `SATTLE_SERVER_TOKEN`. The client sends the token in the `Authorization` header with the Bearer scheme. This applies to HTTP and to the WebSocket upgrade. A browser needs a trusted proxy that adds the header to the WebSocket request. Keep the token out of URLs and logs.
- A decoded request body and a complete WebSocket message can have up to 1 MiB. The HTTP transport limit is 2 MiB, because the framing needs space. A larger body gives 413.
- Invalid UTF-8 ends the socket connection. The client can get close code 1007 or a connection reset. See the [server tests](tests/Sattle.Tests/ServerTests.cs).

## Space and graphs

`GET /space`

```json
{ "run": "f8b7...", "space": "example", "protocol": "3", "seq": "21",
  "catalogRevision": "10", "kernelDigest": "sha256:...",
  "graphs": [
    { "id": "catalog", "role": "catalog", "head": "10", "ontology": "sattle.kernel", "inputs": [], "direction": "readonly", "editable": false },
    { "id": "tree", "role": "projection", "head": "44", "ontology": "m.items", "projection": "links", "projectionFile": "m.items.links.gkql.json",
      "inputs": ["master"], "inputPorts": { "master": "master" }, "direction": "forward", "editable": false,
      "document": false, "description": "...", "dangling": "0", "danglingBy": [], "descriptor": {} }
  ],
  "input": { "mode": "replay", "logicalTime": "2026-11-10T10:41:00Z", "rows": "243457", "dropped": [] } }
```

- `run` identifies the host. A host that starts again has a different `run`.
- `seq` is the number of the last event that the answer includes. Subscribe with `after` equal to this number.
- `role` is `catalog`, `master`, `input` or `projection`. An `input` graph reads sources but is not the master. It writes no windows and links no identities.
- `inputPorts` gives the graph for each graph port of the projection. `inputs` lists each of these graphs one time.
- `projectionFile` is the file name for `PUT /drafts/{id}/text/{file}`.
- To edit the policy of a coverage projection, read the graph in `inputPorts.rules`. Then use the `projectionFile` of that graph.
- `direction` is `forward` (no rules), `readonly`, `lens` or `mixed`. `editable` is true if a rule accepts edits.
- `description` is the description of the projection. `document` is true for a [document graph](#document-graphs).
- `dangling` counts the relationships with a missing end. `danglingBy` gives them for each relationship type, end, entity type and state.
- `input.dropped` counts the rows that no source of the space binds, for each adapter and row type. The engine does not use these rows.
- For `input` in the live mode, see [Input modes](#input-modes).

`GET /health` gives the state of the process: `mode`, `done`, `seq`, the state digest, the lag, and the head and the digest of each graph. `counters` has these parts:

- `identity`: `minted`, `aliased`, `merged` and `conflicts`.
- `lateRows`: the rows that came late. The engine applies them.
- `faults`: `divisionByZero`, `overflow` and `invalidParameter`.

### Ontology

`GET /graphs/{g}/ontology` gives the types of a graph. It also gives these keys for the display. The engine only stores them.

| Key | On | Meaning |
| --- | --- | --- |
| `presentation` | property | The role of a value: `ok`, `warning`, `danger`, `unknown` or `neutral`. The client selects the color. A value without a role is neutral. |
| `label` | entity type | The property that names an element. The type uses the label of its nearest supertype if it has none. |
| `treeState` | entity type | The properties that a tree view shows. `counts` connects a state label with the property that counts it (`treeCount` in GKQL). |
| `hierarchy` | relationship type | True if an element has at most one parent through this type. |
| `rollup` | relationship type | True if the edges repeat edges of other types. |
| `kind` | relationship type | `communication`, `composition`, `dependency` or `support`, or null. A relationship type does not get a kind from its supertype. |

The `role` of a property is `graphData` or `events`. The values of an event property are in [windows](#windows).

### Definitions are graphs

`catalog` is a graph like the others. Its ontology is the kernel. Each definition is an entity (`Module`, `EntityType`, `Projection`, `Match`). Each connection between definitions is a relationship (`contains`, `ofType`, `wire`). Its ID is `<source id>|<edge type>|<target id>`. The catalog gets one patch for each catalog revision. Thus a client can show and compare definitions with the code that it uses for data.

## Reads

- `GET /graphs/{g}/snapshot[?revision=r]` returns `{ "descriptor", "extent": { "entities", "relationships", "references" } }`. The default revision is the head. `references=false` leaves the references out.
- `GET /graphs/{g}/patches?after=a[&to=b][&limit=n]` returns NDJSON with one `GraphPatch` for each revision after `a`. `cause.configurationVersion` gives the catalog revision.
- `GET /graphs/{g}/revisions?after=a[&to=b][&limit=n]` returns NDJSON with one line for each revision: `{ "revision": "7", "time": "2026-11-09T20:01:00Z" }`. `time` is the logical time of the commit. It is null before the first clock advance and for the catalog.
- `GET /graphs/{g}/descriptor` returns the `GraphDescriptor` at the head.
- `GET /graphs/{g}/meters` returns the event properties of the graph:

```json
{ "meters": [ { "id": "count", "target": "edge", "label": "count", "unit": "", "temporality": "delta",
                "combine": "sum", "periodSeconds": 60, "min": 0, "max": 812.0, "scale": "sqrt" } ],
  "defaults": {} }
```

`min` and `max` are the smallest and the largest value in the retained windows. Without a value, they are 0 and 1.

**Retained history.** The host keeps the last 2,000 patches of each graph (`--retain-patches N`) and the last 20,000 events (`--retain-events N`). The value 0 keeps all. The host removes the oldest items when there are 10 percent too many. It keeps the complete history of the catalog. A read before the retained patches gets `410`:

```json
{ "error": { "code": "Gap", "graph": "tree", "lastAvailable": "5", "message": "..." } }
```

Take the snapshot at the head and continue from there. A revision after the head gives 404 `UnknownRevision`.

### References

A relationship can name an entity that is not in the graph. This occurs when the entity is in a different graph, when its record did not arrive, or when its row was withdrawn. The relationship becomes complete when the entity arrives. The engine then needs no correction.

- `GET /graphs/{g}/references[?revision=r][&limit=n][&after=id]` lists these ends in pages of 1,000. The same entries are in `extent.references` of a snapshot.
- `state` is `inOtherGraph` or `absent`. For `inOtherGraph`, `graph` names the graph that holds the entity now.
- `identity` gives the identity domain and the key of the missing entity. A client can use it as a label.
- `uses` gives the number of relationships for each type and end.

### Document graphs

A graph with the ontology `sattle.doc` is a document. Its entities are blocks. `GET /graphs/{g}/document[?revision=r][&format=markdown|json]` returns the text.

- The kinds of a block are `heading`, `paragraph`, `item`, `stat`, `header` and `row`. Each other kind becomes a paragraph. The engine sorts the blocks by `order` and then by ID.
- Text from the data cannot make a heading, a list or a link, because the engine puts a backslash before each such character. A line break becomes a space.
- `X-Document-Digest` is the SHA-256 digest of the Markdown bytes. Equal graphs give equal documents.
- A graph with a different ontology gives 404 `NotADocument`.

### Caching

The `ETag` of an answer is a digest of its media type and its bytes. It contains no revision and no run. Equal bytes give an equal tag, also after a restart. `If-None-Match` gives 304 if the bytes are the same.

| Resource | `Cache-Control` |
| --- | --- |
| `/releases/{digest}`, `/releases/{digest}/text`, `/releases/diff` | `public, max-age=31536000, immutable` |
| The other reads with a tag | `no-cache` |
| `/health`, and each tagged read with an `Authorization` header | `no-store` |

A revision number is unique only in one run. A snapshot of the head has the headers `Content-Location`, `X-Revision` and `X-Seq`. Subscribe with `after` equal to `X-Seq`.

<a id="evidence-in-engine-02"></a>

## Evidence and cuts

A cut is a point in the input. `GET /evidence` lists the retained cuts. Each cut has its number, the logical time and the revision of each graph. It also has the catalog revision, the input rows, the late rows and the partial windows.

- A clock advance, a coverage report or a change of a source can make a cut without a new revision.
- If `complete` is false, the first cuts are not available.
- To get cuts as they occur, give `run` in the [subscription](#websocket). Cut messages do not change `seq`. Read `/evidence` again after you connect again.
- Send `run` and `cut` with each request for lineage, and use the same values for the next page. For references, send `run` and the revision. If a page fails, discard the set.
- 409 shows that the run or the selection changed. 410 shows that the history is not available.

### What a source can report

- A record envelope has a declared row type, a key and values. The adapter checks the row type and the fields before the clock advances. The [capture format](../lab/CAPTURE-FORMAT.md) gives the envelope.
- `{"coverage": {"from": "2026-01-01T10:00:00Z", "until": "2026-01-01T10:01:00Z"}}` reports a complete interval. It includes the start and not the end. The end cannot be after the capture time.
- An empty heartbeat reports only that the source continues. It does not permit a `fill`.
- `{"lost": n}` reports lost records. The count 0 can mean that the number is not known. For a failed poll (`pollFailed`), `meta.until` gives the end of the gap.
- `$recordKey` (Text) and `$recordVersion` (Instant) in a row type give the key and the capture time of the record.

### What the engine reports

| Reason of a partial window | Meaning |
| --- | --- |
| `sourceLoss`, `pollFailed` or a name that the source gives | The source lost records. |
| `historyUnavailable` | A row came for a window that the engine does not keep. The row does not change the result. |
| `recordRejected` | The adapter refused a record. |
| `incompleteReceipt` | A member of a receipt group is absent or not correct. |
| `unlocatedInput` | An observation has no usable event time. The cut has `timeKnown: false`. |

- The engine counts a late row at each port that reads it. It applies the row while the necessary history is available.
- A receipt in a cut gives `accepted`. With `lateChange: true`, the record is a late correction or a late withdrawal. Show `Unknown` for the affected result until the engine processes the change.
- After `unlocatedInput`, the engine withholds `fill` for the affected sources until a replay with complete evidence. A positive observation stays usable.
- A policy that is absent or in conflict cannot support a new health claim.

### Receipt groups

A source can send several changes as one receipt. The members have the same `meta.receiptGroup` and the same capture time. Their `index` values are consecutive from 0 to `size - 1`.

- The engine checks all members before it uses one. A group that is not complete changes nothing and does not advance the clock.
- If a member is in conflict with a stored value or with a different member, the engine withdraws only the disputed values.
- A member with an older version cannot replace a newer value.
- The journal keeps the rows of one step and its clock change in one entry. Thus a replacement and an expiry at the same instant do not give an empty graph between them.

## Windows

An event property has one value for each element and window. The key of a value is the graph, the element, the property and the start of the window. A window value makes no revision.

`GET /graphs/{g}/windows?from=<instant>&to=<instant>[&property=<id>][&element=<id>][&format=series|batches]`

`from` is included and `to` is not. Both apply to the start of a window. The default is all retained windows.

```json
{ "graph": "master", "from": "...", "to": "...", "retainedFrom": "...", "notRetained": false,
  "series": [ { "element": "r:ab12", "target": "edge", "property": "count", "periodSeconds": 60,
                "coverageScope": "graphInterval", "completeness": "Complete",
                "points": [ { "windowStart": "2026-11-10T10:41:00Z", "completeness": "Complete", "value": 7, "valueText": "7" } ] } ],
  "partialWindows": [ { "windowStart": "...", "until": null, "reason": "sourceLoss", "count": "3" } ] }
```

- `value` is a JSON number for the display. `valueText` is the exact decimal.
- `completeness` is `Complete` or `Partial(<reasons>)`. For a series, it applies to the complete interval of the request. A gap can affect a minute that has no point, so read `partialWindows` too.
- The engine keeps a window for 48 hours of logical time after its end. `notRetained` is true if the full range is before `retainedFrom`. The result is then not an empty series.
- `format=batches` returns NDJSON with one line for each window and property: `{ "graph", "tick", "t", "windowStart", "target", "property", "ids", "values" }`. `tick` is the ordinal of the window and not a revision. The first line also has `partialWindows` if there is a gap.
- A late row can change or remove a window. The [event](#websocket) then has the new values or the element in `removed`.

## Lineage

`GET /graphs/{g}/lineage?element=<id>[&limit=n][&after=cursor][&run=<run>&cut=<cut>]`

```json
{ "graph": "tree", "element": "r:cd34", "kind": "relationship",
  "projection": "links", "sink": "emit", "rule": null, "direction": "forward",
  "operators": ["links_1", "emit_1"], "projectionDigest": "sha256:...", "rules": ["emit_1"],
  "sources": [ { "graph": "master", "element": "r:ef56", "kind": "relationship", "role": "c" } ],
  "sourceCount": "2", "contributions": "2", "complete": true, "next": null,
  "propertySources": [], "records": [], "inputs": [], "groupKey": null }
```

- `sources` lists the elements of the input graphs that support the element. `role` is the variable of the pattern. `contributions` counts the rows.
- The list has pages of 100. Send the value of `next` as `after`. A cursor of a different selection gives 409 `StaleCursor`.
- `complete` is false if the engine knows only a part of the sources, for example the elements in the key of a group. A complete list of elements does not show that the list of records is complete.
- `inputs` names the row types that the graph reads from sources.
- `records` gives the source, the key, the version and the `sink` of each known record. The engine knows a record only if the row type has `$recordKey`. Without `$recordVersion`, the version is `unknown`.
- `propertySources` gives the rule and the operators for each property value. A property that is absent or in conflict has no entry. `windowRule: true` names the rule of an event property. It does not identify one window value.
- An element that is not in the graph gives 404 `UnknownElement`. The catalog has no lineage.

`GET /graphs/{g}/lineage/reverse?element=<id>` lists the elements of the other graphs that use the element, in `partOf`. `incompleteIn` names the graphs for which the engine knows only a part.

## Checking and editing definitions

A definition is a gkql document. Each call takes one module (`m.items`) or one projection file (`m.items.links.gkql.json`).

- `GET /definitions` lists the modules with their version, digest, revision and projection files.
- `GET /definitions/{name}` returns the text of a module or a projection file.

`POST /check` with `{ "module": "<name>", "text": "..." }` changes nothing. It returns:

```json
{ "ok": false, "baseRevision": "10",
  "diagnostics": [ { "code": "UnknownField", "severity": "error", "message": "...", "line": 31, "column": 14,
                     "element": "d:m.items/projection:links/op:links", "module": "m.items", "file": "m.items" } ],
  "patch": null, "affected": { "modules": ["m.items", "m.space"], "graphs": ["tree"] }, "schemas": {} }
```

- `line` and `column` start at 1. They are 0 if the diagnostic has no place in the text. The codes are those of `sattle check`.
- `patch` is the change of the catalog. It includes the modules that import the changed module, because their digests change.
- `schemas` gives the columns after each operator of each projection.

`POST /definitions/{name}` with `{ "text": "...", "expectedRevision": "10" }` publishes the change. The host builds a new plan and replays the retained input one time. It then gives **one patch for each graph that changed**. The answer is `{ "catalogRevision", "activation": { "graphs": [ { "id", "from", "to", "edits" } ], "replayedRows", "milliseconds" } }`. If the new version of a module has a different version number, the host changes the imports of the other modules in the same revision.

| Error | Reason |
| --- | --- |
| `409 StaleRevision` | `expectedRevision` is not the head of the catalog. |
| `409 SpaceStopped` | An earlier step failed after a part of the state changed. Start the server again. See [A step that fails](README.md#a-step-that-fails). |
| `422 Invalid` | The definitions have errors. The answer has the diagnostics. |
| `422 ActivationRejected` | The new definitions cannot start, for example because a source has no adapter. |
| `422 InputsNotRetained` | The input is not available. The space continues to take input. |

No error changes the state. The host keeps up to 40,000,000 input rows in memory. If there are more, it reads them from the journal. A space without a journal refuses the change with `InputsNotRetained`. The same limit applies to a preview.

<a id="version-3-editor-drafts-push-and-caching"></a>

## Drafts

A draft is a private copy of the definitions at a catalog revision. The server holds it until you discard or commit it, or until the server stops.

| Call | Function |
| --- | --- |
| `POST /drafts { "base": "12" }` | Makes a draft. The default base is the head. The answer has `draft`, `baseRevision` and `revision`. |
| `GET /drafts`, `GET /drafts/{id}`, `DELETE /drafts/{id}` | List, read and discard. |
| `PUT /drafts/{id}/text/{file} { "text", "expectedRevision" }` | Sets the text of a module or a projection file. |
| `POST /drafts/{id}/check` | Checks the draft again and changes nothing. |
| `GET /drafts/{id}/snapshot`, `GET /drafts/{id}/patches?after=r` | The draft as a graph, in the shapes of `catalog`. It has its own revisions from `"0"`. |
| `POST /drafts/{id}/commit { "expectedCatalogRevision" }` | Publishes all changed documents in one step. |
| `POST /drafts/{id}/restore { "digest" }` | Puts the documents of a [release](#releases) into the draft. The answer also has the `patch`. |

- `PUT` and `check` return `{ "revision", "ok", "diagnostics", "modules", "schemas" }`. `modules[file]` has the `text` and `changed`.
- The server keeps a text that has errors. The diagnostics show them.
- `"text": null` removes a projection file. The check passes only when no graph of the space uses the projection. You cannot remove a module.
- `POST /drafts/{id}/patches` refuses each edit, because a definition changes only by its text. The codes are `ProjectionText`, with the file, and `ModuleText`.
- A commit works like `POST /definitions/{name}` and also returns `modules`. It gives `409 StaleRevision` with `file` if somebody else changed the same document. With no change, it makes no revision.

## Releases

Each catalog revision that changes a module makes a release. The digest of the module identifies it.

- `GET /releases[?module=m.items]` lists the releases: `module`, `version`, `digest`, `catalogRevision` and `supersedes`.
- `GET /releases/{digest}` returns the facts of the module as a snapshot. `GET /releases/{digest}/text` returns its document.
- `GET /releases/diff?from={digest}&to={digest}` returns the difference as a `GraphPatch` on the catalog.

<a id="v3-preview"></a>

## Preview

`POST /drafts/{id}/preview` calculates the output of a draft. A new engine with its own memory replays the retained input. The live engine and its history do not change.

```json
{ "scope": { "maxRows": "500000", "run": "f8b7...", "cut": "55" }, "graphs": ["tree"],
  "include": ["counts", "diff", "snapshots", "windows", "rows"], "limit": "5000", "rowLimit": "20" }
```

- All fields are optional. `maxRows` is 500,000 by default and 5,000,000 at most. `include` is `counts` and `diff` by default. `limit` is 5,000 by default.
- With `scope.run` and `scope.cut`, the preview stops at that cut.
- The answer gives the scope: `run`, `cut`, `rows`, `totalRows`, `complete` and `logicalTime`. **Check `scope.complete`.** If it is false, the preview did not read all rows.
- Each graph has `id`, `digest`, `counts` and `truncated`, and the parts that you requested. A graph that the draft removes has `removed: true`.
- `identity` compares the identity counters of the preview and the live space. `difference` is null if the preview is not complete.

| `include` | Adds to each graph |
| --- | --- |
| `diff` | The patch from the live output to the output of the draft. It is null for an incomplete preview or an earlier cut. |
| `snapshots` | The snapshot, up to `limit` elements. |
| `windows` | The window batches, up to `limit`. |
| `rows` | `operators`: for each operator the columns, the number of different rows, their weight and a sample of `rowLimit` rows (1,000 at most). |
| `writes` | `writes`: the rows that support each element, with `element`, `sink`, `weight` and `cells`. `lineage`: the lineage of each element. Both are absent if `truncated` is true. |
| `history` | See below. |

`history` gives the snapshots at several cuts of one replay. Set `scope.run`, and give 1 to 256 cuts in `scope.cuts`. The cuts are strings in ascending order, and none can be after `scope.cut`. The answer has a list `history` with `cut`, `rows`, `logicalTime` and `graphs`. The elements of all these snapshots together must not exceed `limit`. If they do, the answer is `422 ScopeTooLarge`. An incomplete replay has no `history`.

A draft with errors gives `422 Invalid`, and the engine calculates nothing.

## Palette

`GET /palette` describes what an editor can offer. The server makes it from the kernel and from the list of the operators that the engine can run. An editor needs no table of its own.

- `operators`: the ports, the parameters, the slots, the references and the strategy of each operator. An entry with `supported: false` gives `unsupportedReason`. The operator `Delta` and the rule class `sync` are not supported.
- `aggregates`: the operators that can use each aggregate, with its input and output.
- `functions`, `valueKinds`, `valueRoles`, `ruleClasses`, `rules` and `projectionPorts`.
- `declarations` and `rowTypes`: the parts of a module.
- `references`: for each node type, the definitions that it must name, how many, and where to find them (`scope`).
- A numeric parameter gives its `quantity` (`duration`, `count`, `value` or `ratio`) and its `unit`. A duration is in nanoseconds on the wire. In a document it is a text such as `24h`.

## Edits to data graphs

An edit changes authored rows. It does not reach a system that a collector observes.

`POST /graphs/{g}/edits`

```json
{ "baseRevisions": { "categories": "4", "master": "9" },
  "edits": [
    { "kind": "entity", "id": "e:aa", "before": {}, "after": {} },
    { "kind": "entity", "id": null, "before": null, "after": { "id": { "value": "e:bb" }, "type": { "value": "Category" }, "properties": [] },
      "key": { "domain": "category", "components": { "id": "c1" } } } ] }
```

- `before` and `after` are the states of the element in the shape of a `GraphPatch`.
- `baseRevisions` names the edited graph and the graph that holds the authored rows.
- A new entity gives its key. The server calculates the ID from the key and refuses a different ID.
- The server changes the edit into authored rows and calculates the graph on a separate copy. It accepts the edit only if the result is equal to the edited graph. The rows then become recorded input.
- The answer is `{ "accepted": true, "revisions": { "master": "10", "categories": "5" } }`. A refused edit changes nothing.

| Code | Reason |
| --- | --- |
| `NotEditable` | A projection without an editable rule makes the graph, or two graphs could hold the edit. |
| `ReadOnlyByRule` | A `readonly` rule owns the element or the property. |
| `EventsNotEditable` | The property is an event property. |
| `NotAccepted` | The rule does not accept this kind of edit. |
| `StaleBase` (409) | A base revision is not the head. `actual` gives the head. |
| `PutGetViolation` | The calculated graph is different from the edited graph. |
| `AmbiguousKey` | The element has two keys in its identity domain. |
| `ConstraintViolation`, `KeyMismatch`, `BadEdit` | The result breaks a constraint, the key is absent or wrong, or the edit is not correct. |

`GET /graphs/{g}/editability` lists the rules with their class, the edits that they accept and the types and properties that they own.

<a id="v3-one-ordered-event-stream"></a>

## WebSocket

The server sends `{ "type": "hello", "protocol": "3", "space": { ... } }` when a client connects to `/ws`. A client can then send these messages:

```json
{ "op": "subscribe", "graphs": ["master", "catalog"], "drafts": true, "after": "1204", "run": "f8b7..." }
{ "op": "unsubscribe" }
{ "op": "ping" }
```

- A connection has one subscription. A new `subscribe` replaces it. The default for `graphs` is all graphs. `drafts` is false by default.
- Without `after`, the server sends one `snapshot` for each graph and then each later event.
- With `after`, the server sends the events with a larger `seq`. If it does not have them, it sends `gap` with `firstSeq` and then the snapshots. If `after` is larger than the last number, it sends the error `AheadOfHead`.
- With `run`, the subscription also gets the cuts. If `run` is not the run of the server, the server sends new snapshots.

| Event | Content |
| --- | --- |
| `snapshot` | `graph`, `snapshot` |
| `patch` | `graph`, `patch`, and `time` for a graph of the space. The revisions of a graph are consecutive. |
| `windows` | `graph` and a `batch` with one window of one property. It has only the elements that changed. `removed` lists the elements that lost their value. |
| `conflicts` | `graph` and `conflicts`: `kind`, `element`, `property`, `windowStart` and `values`. The kinds are `property`, `element`, `uniqueness`, `window` and `resolved`. |
| `activation` | `catalogRevision` and the changed `graphs`, after their patches. Read `/space`, the ontology and the windows again. |
| `draft` | `draft`, `revision`, `ok`, `diagnostics` and `file` |
| `time` | `logicalTime` and `rows`, at most one time each second |
| `evidence` | `run` and `evidence`: one [cut](#evidence-and-cuts) |
| `end` | The recorded input is complete. |
| `error`, `gap`, `pong` | See above. |

- Each event has `seq`, a number for the full server that increases by one. A `snapshot` has the number of the last event that it includes. `time`, `evidence`, `error`, `gap` and `pong` have no `seq`.
- Apply a patch when `patch.from` is the revision that you have. If it is not, subscribe again with the last `seq`.
- A conflict shows that rows disagree. For the kinds `property` and `window` there is then no value.
- The server closes a subscription that has 10,000 messages which the client did not read. It sends the error `SlowConsumer`.

## Input modes

- `serve CAPTURE` replays recorded envelopes at `--speed`. `input.mode` is `replay`. A replay of the same records with `sattle replay` gives the same state digest.
- `serve --live` reads a live source. The engine can follow a file (`--follow FILE`). A host outside the engine can add a different source. `input` then also has `source`, `position`, `record`, `events`, `retrying` and `lag`. The logical time comes from `capturedAt` of the envelopes.

### Journal and restart

With `--store`, the host writes each input to a journal in the store before the engine gets it. A live envelope goes into the journal together with the position of the source.

- The order for a live envelope is: receive it, write it to the journal, write it to the recording (`record`), process it. After a kill, the next start processes the last envelope from the journal one time.
- To start again, run `serve --store sqlite=PATH`. No capture and no definitions folder are necessary. The host calculates each commit again and compares it with the stored commit. It then has the same revisions, `seq` and state digest as before.
- A live run continues after the saved position. The last 20,000 delivery keys prevent a second use of an envelope.
- A capture cannot continue. If it stopped before its end, `/evidence` gives `incompleteCapture: true`, and the host refuses more input with `IncompleteCapture`. Replay the original capture into a new store.
- The store does not keep drafts.
- If the engine refuses an input after the journal has it, the journal gets an entry that identifies it. A restart does not use this input.

### Seals

A seal is a copy of the state at a position in the journal. The host takes one after each 5,000 entries (`--seal-every`). A restart loads the last seal and replays only the entries after it.

- The host refuses a seal of a different build or format, or with a wrong digest. It then replays the full journal and prints the reason. The result is the same.
- `--no-seal` takes and uses no seal. `--verify-journal` replays all entries and compares the state with the seal.
- The digests can detect a mismatch. They do not authenticate the store.
- The record adapter keeps the versions of its keys. It moves them to a temporary SQLite database at more than 4,096 keys or 8,388,608 characters. If the database is larger than 64 MiB, the host takes no new seal, and `input.sealSkippedAt` gives the position. This database is not a source for recovery.
- The adapter keeps deleted keys as versions. Thus an older version cannot come back.

## Files of `replay --out`

`sattle replay CAPTURE --out DIR` writes what the server gives. `manifest.json` names the files, and `space.json` describes the space. Each graph has these files:

| File | Content |
| --- | --- |
| `NAME.ontology.json`, `NAME.meters.json` | The answers of `/ontology` and `/meters` |
| `NAME.snapshot.json`, `NAME.final.snapshot.json` | The first state and the last state |
| `NAME.patches.json`, `NAME.patches.ndjson` | All patches |
| `NAME.windows.ndjson` | The window batches |
| `NAME.references.ndjson` | The [references](#references) |
| `NAME.lineage.ndjson`, `NAME.lineage.reverse.ndjson` | One lineage answer for each element |
| `NAME.document.md`, `NAME.document.json` | Only for a document graph |

`space.json` has only a short form of each projection. To edit a projection, use its definition file.

## Not in the protocol

- A history that is longer than the retained patches.
- User accounts with different rights. One token applies to all clients.
- More than one tenant for each server.
