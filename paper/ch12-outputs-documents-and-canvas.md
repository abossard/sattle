# Ch. 12 What a person sees: the viewer and documents

**Question.** How can a picture or a report of a graph stay exactly equal to what the engine holds, version by version? How can a person edit definitions through a picture and through text?

**What you can state at the end.** A graph has no outputs of its own. A *subscriber* makes everything that a person sees. A subscriber is a program that takes the graph at one version and then applies each later patch in order. A subscriber applies a patch only on the version that it expects. It then holds the state of the engine at some version. It never skips or repeats a version. A document is a derived graph whose elements are blocks of text. One fixed function renders it. Equal graph states give equal documents and equal digests. Definitions are graphs too, so the same mechanism shows them and edits them. The viewer that the project built uses all of this. Each claim states what the authors tested.

The numbers of the definitions and statements of this chapter come from an earlier version. They are not all in reading order.

This chapter uses identity (Ch. 1), graphs, versions and snapshots (Ch. 3), patches (Ch. 4), Theorem 6.4, series and the view of an element (Ch. 7), provenance (Ch. 9), and how to follow a log (Ch. 11).

**Running example.** A person opens the workload graph of the shop (Ch. 7, 7.4) in the viewer. The database server goes down. The server, the database service, `api`, `web`, the gateway and the workload turn `Unhealthy`. The colors of their nodes change without a reload. The same person reads a one-page report of the deployments of the shop, at the current version and at an earlier version.

## 12.1 Subscribers of a graph

**Definition 12.1 (feed of a graph).** The *feed* of graph `g` is a snapshot `Snap(r_s)` with its seal. The commit records `r_s + 1, r_s + 2, …` from `Follow` (Def. 11.3) come after it. The feed of its measurements (closed windows and reads of series, Def. 11.4) is separate. A feed has no gaps (Theorem 11.5), or it says `Gap`.

**Definition 12.2 (replica).** A *replica* of graph `g` is a copy `R` that a subscriber holds. It starts from a snapshot at `r_s`. It applies each patch that it receives with the guard of Def. 3.7. The replica **rejects and reports** a patch if its version is not the successor of the version of the replica, or if its before-states do not match. The replica never applies such a patch silently. It never drops it without a count.

**Definition 12.3 (the seam of the viewer).** The viewer reads graphs through one interface. With it, the viewer can do these things:

- open the space (each graph with its role, ontology, producing definition and inputs),
- take a snapshot of a graph,
- subscribe to a graph (patches, rejections and an end, in order),
- optionally, read its measurements, follow lineage, and evaluate a definition.

Any program that offers this interface can feed the viewer. The engine can do it. A set of files that the engine wrote can do it.

**Theorem 12.1 (a replica is correct).** A replica that follows Def. 12.2 over a feed holds `G_r` after it applies the patch of version `r`, for every `r` up to the first rejected patch. It then holds a state equal to the state of the engine at that version. A replica of a scoped graph (Def. 3.12) holds the scoped state.

*Proof.* The replica starts at `G_{r_s}`: the snapshot is the state at its version (Theorem 6.4). Each accepted patch passes the guard of Def. 3.7, so its application gives the next state by Def. 3.8. By Theorem 11.5 the patches that the replica receives are the log in order, so no version is skipped. A rejected patch stops the replica and is visible. A replica is therefore never ahead of the log or behind it without a signal. ∎

A person read the proof. No program checked it. The authors tested that the viewer implements Def. 12.2. On the side of the viewer, they tested the rules to apply and to reject, against a fake connection. On the side of the engine, they tested order, resuming, gaps and a reader ahead of the head. They checked the statement end to end on one input. A replica of the viewer follows a running engine that serves the synthetic estate. After every patch of every graph, the test compares the state of the replica with the state that the engine serves for that version. The two are equal up to the head. The test does not compare digests, because the replica computes none. The feed of that check is the history of a finished replay. The test does not check end to end the patches that arrive while the replica follows. It does not check a real recording.

**Proposition 12.2 (joining late).** A reader that joins late reads the past through snapshots and patches. It follows the present through a stream. The two parts agree if the reader starts to follow at the version after the last patch that it read.

*Proof.* Theorem 6.4. ∎

**Theorem 12.3 (the same entity across graphs).** Two elements in different graphs of a space with the same entity id denote the same entity, if one identity domain produced both ids from equal canonical components. An aggregate is meant to have a new identity. It is not meant to reuse the id of a member. The highlight of "the same entity id in every graph" is therefore sound for entities. It says nothing about aggregates.

The first sentence is proved. One key gives one id (Theorem 1.4). Only an alias or a merge can bind a key to the id of another key, and both have recorded evidence (Def. 1.10, Theorem 1.7). So the same id means the same entity. The converse, that one entity has one id, is true only through `Rep`. After a merge, a graph that the engine did not evaluate again can still hold the element under the id that did not survive. The highlight then misses it, but it is not wrong. The second sentence is a rule for authors (Def. 5.9). Typing does not make it true. No rule of Ch. 5 (5.2) refuses an emit with an identity that is the id of a member carried through an aggregate.

## 12.2 Measurements on one time axis

A version of a graph and a window of measurements have different indexes. The log indexes versions. Observed time `(g, k, p, τ)` indexes measurements, with no versions (Ch. 7). One slider that moves "version and measurements together" needs a defined map between them.

**Definition 12.4 (time alignment).** `rev_of(τ)` is the largest version of graph `g` with a logical time of at most `τ`. The *logical time of a version* is the largest advance `λ` among the inputs up to the cause of its commit. The aligned view of an element at slider position `τ` is `view(k, rev_of(τ), [τ − w, τ))` (Def. 7.9).

**Theorem 12.4 (alignment is well defined).** `rev_of` never decreases. It is defined for every `τ` at or after the first commit. The aligned view is a function of `(G, M, τ)`, where `G` is the log of the graph and `M` is its measurements.

*Proof.* The commit record of Def. 3.8 does not hold the logical time of a version. The system reads it from the input log, or from a field that a store would have to add to the record. It does not decrease along the versions. Causes follow the recorded order (F1 of Theorem 3.5), and `λ` only increases in a projection (Ch. 3, 3.4). So the largest version with `λ ≤ τ` exists, and a larger `τ` gives a version that is at least as large. The view is a function of its arguments (Theorem 7.6). ∎

The engine gives logical commit times in the revision history of the graph and in live patch events. Canvas places measurements at their window starts. It shows the latest revision at or before the selected time. The timeline names the inputs and the catalog revision that caused the patch on display. For a health transition, the `changedIn` property of the instrument identifies the window when that state began (Ch. 7). If two revisions have the same commit time, the slider selects the later one. A reader can request either retained snapshot by revision. If the source gives no commit time, Canvas labels the revisions that it places by order. [Time-axis calculation](../canvas/src/core/time-axis.ts) · [Engine protocol](../engine/PROTOCOL.md)

## 12.3 Definitions in the viewer

**Proposition 12.5 (definitions need no new mechanism).** Definitions are graphs of the catalog (Def. 2.1). A subscriber can therefore follow the catalog graph and its modules in the same way as a data graph, and Theorem 12.1 applies. A change of a definition is a definition edit (Ch. 9). A user proposes it as a patch on the catalog, on a draft (Ch. 4, 4.6).

*Proof.* Def. 2.1 and Theorem 12.1. ∎

The engine serves the catalog like any data graph. The kernel is its ontology. Path ids are the element ids (Def. 2.3). The relationship ids are `<source id>|<edge type>|<target id>`. The viewer reads modules, types, identity domains, projections, operators, ports, wires and rules with their class. It edits them through drafts.

**Worked example. Reviewing a receiver.** In the submission example, the project names `worker` as the receiver. The receipt names `web`. The engine emits a conflict between the declaration and the observation. Canvas follows the named rules input of the coverage graph to find the GKQL file to edit. Each activation refreshes that binding, so the project can move its rules to another file.

The owner previews a change to the receiver rule. While the preview is open, the owner can follow the finding to its receipts and look at the source of the disagreement. Publication commits the rule against the catalog revision that the draft used. The corrected graph maps the receiver. The downstream call still has no evidence. A reader can still look at the earlier conflict while the engine keeps its original graph revision. [Receiver example in Chapter 9](ch09-evolution-evidence-provenance.md#worked-example--reviewing-a-receiver) · [Canvas and CLI replay test](../canvas/tests/engine/coverage-review.test.ts)

**The editor of a projection.** A projection is text (Ch. 5). The editor edits that text in a draft. The engine checks the text while the user types. It places each finding on the part of the text that it concerns. It offers completions and descriptions from the ontologies that the projection reads. Beside the text, the editor shows three pictures of it. All three come from the outline of the text that the engine makes.

- *Steps*: each statement is a card with one row for each operator and the number of rows that it gives.
- *Outline*: a tree of the inputs, parameters and statements, with the operators of each and their parts.
- *Wires*: the statements as cards, wired by what each reads.

Each picture is a pure view. An edit in a picture, such as the addition of a statement or an operator, becomes a list of changes of the text. Typing and editing in a picture therefore share one undo history. A user can also add a statement by example. The user picks an element in a graph that the projection reads. The element becomes a statement that finds elements like it. Ch. 4 (4.6) describes how to store the text in the draft and how to commit the draft. The rules of a projection are in its statements. A user edits the bindings of its graph in the space as the text of the module of the space. A user edits other declarations (row types, constraints, equivalence policies, value roles) as definition data, through patches on the draft.

**What the viewer is told about types.** Ch. 2 has three declarations for people and viewers:

- value roles (Def. 2.13),
- the kind of a relationship type, and if it is a hierarchy or a roll-up (Def. 2.14),
- the label of an entity type (Def. 2.15).

The engine serves them with the ontology of every graph. It serves the description of each projection (Def. 5.1) with each graph. Evaluation does not read them. A viewer can name an element by its label. It can lay out a hierarchy as a tree. It can choose by kind which edges to show. It can hide a roll-up type, whose edges restate others. If a type declares nothing, the viewer does what it did before. The definitions of the shop declare labels and kinds for the types that a person sees. For example, `name` is the label of a pod and `reason` is the label of a warning. Calls are communication. `Backs` and `RunsOn` are composition. `DependsOn` of the health model is dependency. `About` and `Concerns` are support.

**Value roles give colors.** If the ontology of a graph has roles for a property, that property colors the elements by default. The roles map to the status colors of the theme of the viewer. A value without a role is neutral. Color is never the only sign. The legend lists value, count, role, a glyph and a word. Labels have the value and the glyph. Edges of the role danger are dashed. The list of elements has a column with the value and the role. A patch that changes the property gives the element a new color. When the user moves the slider, the viewer shows the state at that version, counts included. If an element has roles for several properties (the health graph has three), it takes the worst of them. Its text names the property.

*Example:* the database server turns `Unhealthy`. The patch reaches the viewer. Its node becomes red with the glyph ✖ and the word. The nodes of what depends on it do the same. The count of `Unhealthy` in the legend goes up by six.

**Levels in the viewer.** A level is useful only to a reader who can see what it abstracts (Ch. 5, 5.8). Four behaviors do this. All read from what the engine serves. None reads from names.
- *Highlight across levels.* When a user selects an element, the viewer highlights in every graph what it stands for below and what it is part of above. It follows lineage (Ch. 9, 9.5) level by level down to the master and back up. The authors checked this on the synthetic estate. When a user selects a lifted capability edge, the viewer highlights 3 elements in the service level and 9 in the master. The highlight is as complete as the lineage.
- *Stubs for references.* If the graph does not hold an end of a relationship (Def. 3.14), the viewer draws the relationship to a hollow, dashed stub. The label comes from the identity key that the engine reports. The viewer says why the end is missing: absent, or held in which other graph. The authors checked the newest recording that the engine served, in a browser, at the state of this revision. The master graph shows 589 stubs (563 Azure resources, 26 pods). Each has a label from its identity key and a mark "absent". No edge is left undrawn. The viewer reads the stubs from the list of references of the engine. It fetches this list on its own and not with the patches. The viewer draws at most 5,000 stubs for each graph.
- *Supporting elements fold away.* In a graph with value roles, the viewer folds the elements that only support others onto the node that they support, as a count that opens. The ontology alone decides which elements these are: the elements at one end of a relationship type, where that end has no property with roles and the other end has one. In the same check, the graph of the workload model (Ch. 7, 7.4) shows 18 nodes and 24 edges. Its two evidence elements are folded as counts onto the nodes that they support. Every state in it is `Unknown` in each of its 28 revisions, because no one typed in a signal rule (Ch. 14, 14.4). No failure goes through it. In earlier runs that the authors did not repeat, the health graph of the earlier health model showed 11 components and 12 signals, 143 evidence elements as counts, and a failure that went through it.
- *A graph without edges says so*, if its ontology declares relationship types. A reader then does not take missing lines for a fault of the drawing.

**The tree by cause.** The Tree tab draws a graph whose ontology declares a hierarchy as a tree. In a graph with states, the tree follows the cause of each state: the relation that the roll-up came from.

```mermaid
flowchart TB
  Q{"does the graph hold edges of a<br/>roll-up type of kind composition<br/>or dependency?"}
  Q -->|yes| R["links: those edges,<br/>from the element whose state<br/>takes in the other's"]
  Q -->|no| H["links: the hierarchy and every other<br/>composition and dependency,<br/>roll-up types left out"]
  R --> O["origins: wrong state, own severity<br/>equal to the rolled-up one"]
  H --> O
  O --> P["path: every wrong element above<br/>an origin along the links"]
```

Communication and support do not take part. The tree opens on the path from the top to the origins (Ch. 7, 7.4). Each origin has a mark. Every row above it says through which part it is affected. In a graph that holds no own severity, an element with a wrong state that takes in no wrong one stands for an origin. The viewer reads all of this from the declarations of the ontology. Before the roll-up marker existed, the viewer guessed which types restate others. It used the edges that were present at a version (a type is such a type if each of its edges ran beside an edge of another type between the same two elements). The declaration moves that knowledge into the ontology, where the rest of the meaning of a type is.

**The default content is engine output.** The viewer opens on the files that the engine writes for the synthetic estate. No one writes anything in them by hand. They show the master graph with 47 nodes and 48 edges beside each projection: the service level 4 and 5, capabilities 4 and 4, deployment health 3 and 2, health 40 and 45. The authors generated them again with the engine. They found them equal byte for byte to the files in the project. These counts are of the earlier health model. The default content and the walkthroughs now use the workload model. The authors have not run them since.

**A projection built in the editor equals the written one.** The authors built three projections of the definitions (deployment health, the health of the workload, and a series with a threshold). They started from an empty projection that names only its output graph. They built each one in each of the three pictures, against the engine. Each gives the state digest of the original. If a user stores a text, commits it and reads it back, the result is exactly the text. These tests pass in runs of the project that the authors did not repeat.

An earlier editor drew the operators of a projection as a network. It had a palette of operators, placeholders in new operators, other notations of the same draft, and a dialog for refactoring (Ch. 5, 5.7). The authors checked it with walkthroughs. A walkthrough is a list of editor commands that rebuilt one projection for each operator kind and printed the text of the original. The authors removed all of it when projections became text. The engine refuses a change of the graph of a projection if the change is not an edit of its text, so the network could only show.

**Access without a mouse or without color.** A list of elements, with filters, shows the same graph as a table. The inspector lists connections as a tree that a user can reach with the keyboard. This is the alternative to the drawn graph. It is the only view when the browser cannot draw the graph. The authors ran the checking script in Chrome on the synthetic estate. A standard checker of accessibility did 32 checks of pages and dialogs and found no violation. The graph passed all 12 checks of keyboard and highlight. The script found every role color of the legend in the three themes (light, dark, high contrast). **Not done:** a pass with a screen reader, and browsers other than Chrome. The drawn graph is one group that can take focus. A user reaches its content through the list and the inspector. A later run, which the developers of the viewer reported, found no violation on the text editor, Steps, Outline and Wires in the three themes.

## 12.4 One ordered stream of events

**Definition 12.7 (ordered stream of events).** The engine holds the committed state and emits one stream of events. Each event has a sequence number `seq` for the whole server that increases by one. The events are snapshots, patches, measurements, activations, changes of drafts, ends and errors. A subscription names graphs and can give `after = seq`. Without `after`, it receives one snapshot for each graph, current as of its `seq`, and then every later event. With `after`, it receives the later events. If `after` is older than the events that the engine still keeps (the last 20,000 by default, Ch. 11, 11.6), it receives `gap` and then snapshots. The engine tells a reader that is ahead of the server. The engine closes a subscription with more than 10,000 messages that wait.

**Proposition 12.9 (the rule of a client).** A client applies a patch of graph `g` iff the patch starts at its own head of `g`. Otherwise it subscribes again with `after` equal to the last `seq` that it applied. This client holds for every graph a state equal to the state of the engine at some version. It never skips or repeats a version, except across a reported gap. After a gap, it holds the version of the snapshot that it receives.

*Proof.* A client that applies a patch only at its own head is a replica in the sense of Def. 12.2 for each graph (Theorem 12.1). A new subscription with `after` starts the feed at the next event. By Theorem 11.5 the feed has no gaps, or the engine reports `gap`. ∎

A person read the proof. No program checked it. The authors tested these things:

- On the engine: order, resuming, gaps and a reader ahead of the head.
- On the viewer, against a fake connection: reconnecting, resuming after the last sequence number, and dropping duplicates by version (patches) and by window time (measurements).
- One live run in which the engine was killed and started again. The developers of the viewer reported it.

The tests of the messages for a gap, a reader ahead, a slow reader and an activation use a fake connection only. In the viewer, patches and measurements never redraw the page themselves. They produce summaries at most every 100 ms (data) or 250 ms (time). A stream of patches therefore does not overload the page.

**Proposition 12.10 (resources, tags and caching).** (a) Within one run of one store, an answer that a version addresses is a function of its address. Examples are a graph at version `r`, the patches between two versions not above the head, and a document at version `r`. An answer that a digest addresses (a release, its text, its difference) is a function of the digest.

(b) A version number, a catalog version and a sequence number are unique only within one run of one store. Two runs with different definitions reach the same catalog version. Two runs can have the same graph version with different content. Therefore the engine marks as never changing only the answers with a content digest in their address. A client must check again every other answer that it can cache. **Every** *tag* of an answer is the first 32 hexadecimal digits of SHA-256 over the media type, a newline and the bytes of the body, and nothing else. A tag is the short name that a browser uses to ask "has this changed?". These rules apply:

- Equal bytes have equal tags in any run and after a restart from a store.
- Different bytes never share a tag, unless `H` has a collision.
- The server answers a tag that it does not know with the body and the current tag.
- The server answers a matching tag with "not modified".

*Proof of (a).* The past does not change (Theorem 3.2), and the name of a release comes from its content (Theorem 2.4). ∎ Part (b) defines the behavior of the engine. The authors tested its consequences. Two engines with definitions that differ in one value role give different tags for the ontology at the same catalog version. The same content has the same tag after a restart and in another engine. The engine answers a stale tag with the body. It answers a matching tag with "not modified" and does not build the body. This rule replaced an earlier rule, which the authors found in runs of the project. Under the earlier rule, tags came from a graph name and a version. After definitions changed, a browser asked again with its old tag. The engine answered "not modified". The browser kept an ontology without value roles.

## 12.5 Documents as projections

A *document projection* turns graph facts into an ordered list of blocks of text. The engine has it **without a change of the kernel**. A document is a derived graph whose output ontology is the module of documents. Any projection can produce one.

**Definition 12.5 (document, block, patch of a document).** A document is `D = (order, blocks)`. `order` is a list of block ids without repetition. `blocks` is a map from block id to content (a heading, a paragraph, a table with keyed rows, a list, code). A document has its own version, the versions of the graphs that made it, the version of its projection, and a flag `Complete` or `ExplicitlyTruncated`. A patch of a document is `P = (E, order_before, order_after, sources_before, sources_after)`. `E` is a set of edits of blocks `(id, before, after)` with distinct ids. Orders and edits are independent.

The id of a block comes from the rule and the identity or group key of what it shows. It never comes from its position or its text: `bid = base32(H(enc([rule, group key])))`. In the engine, the identity domain `block(rule, key)` (Def. 12.8) allocates the id. It gives the same function of rule and key. A row of a table has a key from the fields that identify it. The order of rows must be total, so a template adds a stable identity as the last key.

**Definition 12.8 (document graph, as built).** The ontology of documents has one entity type `Block { kind, order, text?, level?, a?, b?, c?, d?, n? }` and the identity domain `block(rule, key)`. The id of a block therefore comes from the rule and the key. `kind` is `heading` (with `level` 1 to 6), `paragraph`, `item`, `stat` (`text` is the label, `n` is the value), `header` or `row` (cells `a` to `d`, or `n` instead of `d`). Consecutive `header` and `row` blocks form one table. `order` is a text to sort by. The blocks are in the order of `order` and then of id, so the order is total. The engine renders a document graph at the head or at a version, as Markdown or as JSON.

**How the built form differs from Def. 12.5.** The document is the graph. Its version is therefore the version of the graph. A patch of the document is a patch of the graph. Its inverse is Theorem 4.3, not the separate statement of Theorem 12.7. `order` is a property of each block. It is not a list beside the blocks. The versions of the source graphs are not part of the rendered document. The authors did not build the flag `ExplicitlyTruncated`. A document over a graph without a bound has no declared truncation and renders in full.

**Theorem 12.6 (stable block identity).** Block ids do not change when the output changes order, when a label changes or when a row moves. Two blocks have the same id iff the rule and the group key are equal, unless `H` has a collision.

*Proof.* `bid` is a function of the canonical bytes of `[rule, key]` and of nothing else (Theorem 1.1). ∎ The identity domain `block(rule, key)` of the engine has these components and no others.

**Theorem 12.7 (inverting a patch of a document).** If `apply(P, D)` is defined, then `apply(inverse(P), apply(P, D)) = D`. `inverse(P)` swaps before and after in every edit, in the orders and in the source versions, and swaps the versions. The system rejects a patch that it applies to a document at another version, order or content.

*Proof.* The keys of edits are distinct block ids, and orders are separate lists. So `apply` is the guarded edit of Def. 3.7 on the map `blocks`, together with a replacement of the list `order`. The guards of the replacement are the exact base. The inverse has the matching guards on the result, so the argument of Theorem 4.3 applies to each of the two parts. A different base fails a guard. ∎ The theorem is about the model of Def. 12.5. In the engine it is Theorem 4.3 for graph patches.

**Theorem 12.8 (rendering is a function; escaping).** A renderer maps a document at one version to bytes. It is a function of that document and of the pinned version of the renderer. The renderer escapes text from graph data, so that the text cannot create structure in the document.

That rendering is a function is true by definition, and the authors tested it. They tested escaping on four examples. It is not a proved property. The renderer writes one kind of line end and one final newline. It puts a backslash before each character that has a meaning in Markdown. It turns a line break into a space. The tests are these:

- four cases (plain text, the separator of table cells, the syntax of a heading and of a link, a line break),
- blocks come out in the order of `order` and then id, for every order in which the graph was built,
- a document is the same bytes at every version in two runs over the same input.

The theorem counts as tested.

**Proposition 12.11 (one digest of a document per version).** The digest of a document at version `r` is the SHA-256 of its rendered Markdown. Equal graph states give equal documents and equal digests. The digest changes when a rendered block changes. The tag of the answer is the tag of Proposition 12.10. It is different for different formats and it is equal after a restart.

*Proof.* Theorem 12.8, first sentence. ∎ The authors tested it on examples and measured it.
- On the fixture of deployment health (an invented shop), the report has two rows at the head. Earlier versions show the deployment `db` unhealthy with 0 ready pods at version 5, `web` with 2 ready pods at version 3, and an empty table at version 1. The digests are different for each version.
- On the 95-minute recording, the report has 26 blocks (one heading, two numbers, one table header, 22 rows). It has the same digest when the input is cut into batches of 1, where the graph is at version 60, and into batches of 100,000, where it is at version 39. The document is a function of the graph state and not of the version numbers. The authors did not keep its text, because it names workloads of the real cluster.

**Worked example.** The report of deployments of the shop reads the deployment health graph. It writes these parts:

- a heading,
- two numbers, the deployments and the unhealthy ones, by `Group`,
- a table header,
- one row for each deployment, with the key cluster, namespace and name.

It is ordinary definition text: `Values` for the title and the header, `Group` for the totals, `EmitEntity` of `Block` with identity `block(rule, key)`. The engine does not know the report. The engine knows the ontology of documents and one renderer. A renderer for another kind of block or another format is a new release of the program.

**The document in the viewer.** A graph that is a document shows as a page, with a second tab for the graph. The page is the Markdown of the version that the timeline shows. When the user moves the slider, the document changes. At the head, the page follows the stream and asks again with its tag. The tests show these results:

- The example report parses to blocks.
- The viewer fetches a version once and then keeps it.
- The viewer checks the head again and keeps it when the answer is "not modified".
- The view follows the timeline and a patch.
- A failing engine gives a message.
- The authors found no accessibility violation in three themes.

*Following the live stream:* the engine played the fixtures at twice their speed. The page was opened once and never reloaded. The report passes through versions 2 and 3 and ends at version 3 with the digest that the engine gives. *Not tested:* if the digest that the page shows at a version equals the digest that the engine reports.

## 12.6 What the prototype does differently

- **Time alignment depends on the source.** The timeline uses commit time when it is available. It marks the revisions that it places by order (12.2).
- **No edits of data in the viewer.** The engine accepts edits of views (Ch. 8). The viewer cannot make them.
- **A replica is compared with the engine on one input only.** On the synthetic estate, its state equals the state of the engine after every patch (Theorem 12.1). The test does not compare digests. It does not check a real recording or a feed that is still arriving.
- **Documents** have no truncation. A document over a large graph renders in full.
- **What the viewer reads of newer engine features** (references served alone, named stubs, measurements in the default content). The authors checked it in a browser at the state of this revision. No script asserts it. In the default content, a document is the head only. Measurements arrive all at once after the history, not with the patches.
- **The color that a user chooses for a graph** stays in the browser. It does not stay on the engine.
- **Tests.** The authors ran 643 tests of the viewer, a clean type check, the walkthroughs (8 of 8) and the accessibility script. They ran them against two states of the engine, with the same results. Runs of the project that the authors did not repeat report 672 tests and 10 of 10 walkthroughs at a later state of the viewer. For the viewer with the text editor, they report 1,094 tests passed and 15 skipped. The engine-gated tests of the text editor passed.
