# Ch. 10 Sources and adapters

**Question.** How do records from Azure, Kubernetes and the network observer become inputs of the engine? What can you conclude from what a source says, and from what it does not say?

**What you can state at the end.**
- An adapter turns the records of one source into typed rows and does nothing else. The rules make names and graph facts later.
- A record that is delivered twice changes nothing.
- A source withdraws only its own contribution. An element stays while another source supports it.
- Absence from a scan means deletion only where the scan declares that it saw everything in its scope.
- Loss of data is declared. It is never read as deletion.
- Under the documented contract of Kubernetes, a list followed by a watch gives the true state of a collection.
- A recording of the inputs gives the same versions each time it is processed.
- A live run is reproduced when its recording is processed again.
- A live run that is killed and restarted ends in the state of a run that was never killed.

The last two statements hold under named premises.

This chapter uses the facts about sources (Ch. 0, 0.4), identity (Ch. 1), the four clocks (Ch. 3, 3.4), rows, ingestion projections and `IdOf` (Ch. 5), measurements and closed windows (Ch. 7), and support and withdrawal (Ch. 9).

**Running example.** The shop runs in one cluster. Kubernetes lists its pods and then reports each change. The network observer reports the calls between the pods. Under load, it says that it has lost some. The resource list of Azure is read in pages. Pod `api-7c9` is deleted while the network observer still has a call from it in its buffer.

## 10.1 Definitions

**Definition 10.1 (adapter).** An *adapter* is a part of the program that reads the native records of one source and produces **rows** of a declared shape (a `RowType`, Ch. 2, Def. 2.2), together with declarations of coverage (Def. 10.4). It hides the formats and versions of the source. It does not resolve identity and it makes no graph facts. Each adapter declares the digest of the release of the row shape that it makes. It is registered under a name that a `Source` of a space refers to (Def. 5.8). A new adapter needs a new release of the program.

**Definition 10.2 (envelope, delivery key).** A record that is captured or sent on is put in an *envelope* `{v, source, capturedAt, seq, key, meta, payload}`.
- `payload` is the native record, unchanged.
- `meta` is the context of the capture: the query, the page, the token for resuming.
- `capturedAt` is the time on the clock of the capturing program when it received the record. It is *not* the time of the event: that is inside the payload and becomes the observed time `τ` (Def. 7.2).
- `seq` puts the records of one file in order. It does not order records of different files.
- The **delivery key** `key = <source>/<natural id>` is stable: the same record that is delivered twice has the same key. If the source gives no natural id, the key is a hash of the payload with a secret added (a *salt*).

**Definition 10.3 (observation, contribution, withdrawal).** An *observation* is a row of an adapter with its source, delivery key and position. A *contribution* is the set of fragments (Def. 9.7) that one record of a source causes, named by a stable **contribution key**. A source can replace or withdraw its contribution. This does not delete other support for the same graph fact.

**Definition 10.4 (coverage, authoritative absence).** A *coverage declaration* `Coverage(scope, level, scan)` is made by an adapter: the scan `scan` claims to have listed every record of `scope` at the level of consistency `level`. **Authoritative absence** of an element in the scope is the conclusion, from such a declaration, that what the scan did not list does not exist. Without a declaration, absence from a result means *unknown*, not deletion. A *reconciliation policy* is a rule `reconcile(source, scope)` that withdraws the contribution of every element of `scope` that a scan did not return, provided the scan's declared level is at least the level `ℓ` that the policy requires.

*Example:* a Kubernetes list of the pods of namespace `store` declares that it holds every pod of that namespace as of one version. A pod that the engine knows and the list does not hold is deleted. A page of the Azure resource list that was cut short declares nothing, so a resource missing from it stays.

**Definition 10.5 (ingestion pipeline).** There is one pipeline. Its steps are in this order:
1. The adapter turns native records into rows.
2. The **ingestion projection** (purpose `ingestion`, Def. 5.1) resolves identity (`IdOf` over fields of the row, Def. 5.9; *allocate* or a lookup, Def. 1.9 and 1.10).
3. The ingestion projection emits the facts of the master graph.

The ingestion projection is required.

**Definition 10.6 (structure rows and telemetry rows).** A field of a row shape is graph data or telemetry, as the property that it feeds decides. Observations about topology and state (resources, objects, events) feed the structural plane. Counters, sums of flows and other measurements feed the telemetry plane as samples `(τ, w, x, i)` (Def. 7.2). Each network flow gives a sample to its workload relationship (Ch. 11, assumption A1). A trace span that identifies its parent can also set up a structural handoff between two operation occurrences (Ch. 9, §9.6).

### Reporting intervals in the coverage graph

In the standard coverage module, the keyed-record adapter exposes `payload.key` to row types that declare the Text field `$recordKey`. The ingestion projection uses that key and the reported source to identify a receipt. A later correction or withdrawal with the same key revises that contribution. Two keys can describe the same request and cite the same source reference. Both receipts survive when the coverage projection groups them into one item for the selected role. [Receiver example](ch09-evolution-evidence-provenance.md#worked-example--reviewing-a-receiver)

A `SourceScope` record reports availability for one source and role over a half-open event-time interval, in Unix milliseconds. For a query over `[0,20)`, complete reports for `[0,10)` and `[10,20)` together cover the interval. With zero eligible items, that result is known empty. Moving the second start to 11 leaves a gap and yields `partial`. Empty or reversed report intervals contribute nothing. Within the query, an unavailable report yields `unknown`, filtering takes precedence over sampling, and either limit takes precedence over complete reports. A named source and role with no report also yields `unknown`. Reporting an outage changes availability while preserving the source’s receipts. [Coverage projection](../engine/standard/coverage/sattle.coverage.coverage.gkql.json)

## 10.2 Sources

The table shows how each source delivers, orders and loses records. The capture format and the notes on the adapters give this information. "Key" is the natural delivery key.

| Source | Native record | Key | Order and loss | Feeds |
|---|---|---|---|---|
| Azure resource list (Resource Graph) | one row of a paged query (`id`, `type`, `properties`, ...); the ends of pages as records of their own (`resultTruncated`, `$skipToken`) | `<query>/<id>` | in pages, eventually consistent, may be cut short (Fact 0.1) | structure |
| Kubernetes list | one object of a list call, with the version of the list | `<list kind>/<uid>/<resourceVersion>` | a consistent picture of one list | structure |
| Kubernetes watch | an event `ADDED`, `MODIFIED`, `DELETED` or `BOOKMARK` | `<type>/<kind>/<uid>/<resourceVersion>` | resumes from the version of the list; expires with the answer 410 Gone and then needs a new list | structure |
| Kubernetes events | notes that Kubernetes attaches to objects | as above | kept one hour by default (Fact 0.2) | evidence about structure |
| Network observer (Hubble) | one answer of its flow interface (`flow`, `node_name`, `time`) or a message `lost_events` | `flow.uuid`, `lost:<node>:<time>` | merged across machines, not strictly by time; a buffer of fixed size; loss is stated | telemetry on relationships |
| Prometheus, a measurement system | one answer of a query over a time range (a table of series) | hash of payload and name | gaps where a series did not report | telemetry |
| Azure Monitor metrics | one answer for up to 20 measurements; from the forwarder of the live path, one value of one series at one minute | hash; for one value `<resource>/<metric>/<series>/<time>` | interval and time span in the record | telemetry |
| Azure log of management actions (Activity Log) | one event, read from Azure's interface for past actions or from its stream of diagnostic records | `eventDataId` | newest first, a bounded look into the past, delivered minutes late (Fact 0.1) | evidence of changes of structure, counts as telemetry |
| Kubernetes audit log of the managed cluster (AKS) | one diagnostic record of the requests that change something, carrying the Kubernetes audit event | `eventhub:<hub>/<partition>/<sequenceNumber>` | minutes behind the cluster | evidence about structure |
| Network logs of Azure (VNet flow logs) | one element of the records of an hourly file, with tuples of 13 fields (time, addresses, ports, protocol, direction, state, encryption, packets and bytes each way) | hash | files are appended for the whole hour; a record is written a median of 4 s after its newest tuple, and a later record can hold older tuples, so a later capture repeats records | telemetry |
| Event Hubs, Azure's service for streams of events | the envelope of one of the above, sent on | `eventhub:<hub>/<partition>/<sequenceNumber>` | ordered per partition (a separately ordered part of a stream), delivered at least once, duplicates dropped by `key` | as the source |
| Markers of the forwarder | `{at, event, ...}` from the program that forwards records to Event Hubs | the key of the envelope | one total order with the records of the stream it shares (one partition) | coverage and loss (10.6) |

Rules per source:
- **Network observer.** When only names are given, the identity of an endpoint is scoped by cluster and namespace. Reuse of an address is not evidence of identity. A `lost_events` message states incompleteness (`Partial(sourceLoss)` on the windows it touches, Def. 7.7) and is never read as a deletion.
- **Azure resource list.** A resource that a query returns is an observation. If you read all pages, you do not get a consistent picture of one moment. Deletion by absence needs a declared reconciliation policy. Filters in the query, partial scopes and late indexing rule out an unconditional rule.
- **Kubernetes.** Warning events are observations about objects, not changes of state. The `resourceVersion` of Kubernetes is data of the source, used for equality and for resuming a watch. The engine does not rely on its order. The current documentation of the Kubernetes interface promises versions that can be ordered as integers only from release 1.35 on ([k8s-api-concepts]). The cluster of the recordings ran 1.34. A pod is identified by its uid within its cluster; a deployment uses another identity domain (Ch. 5). `DELETED` withdraws the source's contribution while another source may still support the entity. An expired watch needs a new list.
- **Network logs of Azure.** The layout of a tuple is read by its format version, never by one parser of fixed positions. The older log format is read only if a space binds it explicitly, and it retires on 30 September 2027 (Fact 0.4).
- **OpenTelemetry.** A set of attributes gives context for identity, not an identity that all sources share (Fact 0.5). The id of a running instance is kept apart from the name of the service. Measurements are read by their time behavior: amounts per period and running totals map to the time behavior and combine rule of the property they feed (Def. 2.11).

## 10.3 Theorems

**Theorem 10.1 (delivering twice changes nothing).** Delivering a record again with the same delivery key changes neither the graph nor the support of any element. An observation with a new delivery key is processed: it replaces the contribution with the same contribution key, and adds one otherwise.

*Proof.* Contributions are keyed: replacing the contribution of key `c` by the same fragments leaves the support `σ` of Def. 9.7 unchanged, because `σ` is the sum over keyed contributions, one term per key. A batch of delivery is not a unit of success or failure and carries no meaning (Theorem 6.2(a)). Samples of telemetry are kept once per `(k, p, τ, i)` (Def. 7.2). ∎

**Theorem 10.2 (withdrawal removes one source's support).** A withdrawal by source `s` removes exactly the contribution of `s` for the withdrawn record. The element remains iff its support from the other contributions is positive.

*Proof.* Def. 9.7 and Theorem 9.5. ∎

*Example:* Kubernetes reports `DELETED` for pod `api-7c9`. Its contribution is withdrawn. If the network observer's call still names the pod and a rule creates the pod from flows too, the pod stays with that support; otherwise it goes.

**Theorem 10.3 (soundness of reconciliation).** Let a scan `scan` satisfy its coverage declaration `Coverage(scope, level, scan)`: it did list every record of `scope` at that level. Let the engine have processed nothing from that source about the scope that is newer than the scan's snapshot, neither a contribution nor a deletion. Then the withdrawals of `reconcile` are exactly the elements the engine holds from that source that were deleted at the source, at the scan's level of consistency. No reconcile rule may fire without a coverage declaration with `level ≥ ℓ`.

The proof is relative to the declaration. Whether the scan of a given source meets its declaration is a fact about that source. Each adapter must be checked against it. The recordings show what the sources give for it. Pages of the Azure resource list report `$skipToken` and `resultTruncated`. A Kubernetes list gives a consistent picture at one version.

*Why the second hypothesis is needed.* A list at one version returns `{a}`. The same source reports the creation of `b` at a later version, and the engine processes that record before it applies the list. Then `b` is not in the list and would be withdrawn although it exists. With the order of Theorem 10.5, list first and watch after, the hypothesis holds, because the watch starts after the list.

*Proof.* By Def. 10.4 an element of `scope` that is absent from a complete scan is absent from the source at that level, and by the second hypothesis the engine has processed nothing newer about it. Withdrawing its contribution is the definition of deletion for a source that has no explicit record of deletion. Elements outside `scope`, and elements of a scan without a declaration, are not touched. ∎

**Theorem 10.4 (loss is not deletion).** No `lost_events`, page cut short, query refused for load, expired watch or failed read causes a withdrawal. It marks coverage as incomplete (a `Partial` closed window for telemetry, an outcome `Unavailable` or `MoreAvailable` for reads, Def. 11.7) or causes a new list.

*Proof.* A withdrawal is produced only by an explicit record of deletion (Theorem 10.2), by a reconcile rule (Theorem 10.3), and by the expiry of a `Retain` (Def. 5.15), which depends on logical time only. None of them fires on loss. ∎

*Example:* the network observer says it lost events on one machine at 10:58. The window of calls that contains 10:58 is marked `Partial(sourceLoss)`. The call from `api-7c9` that was lost is not a deletion of anything.

**Theorem 10.5 (list then watch, resumption).** Assume the premises KW1 to KW3 on the Kubernetes interface. Let a list of a collection return the set of objects `O₀` and the version `v₀`, and let a watch started at `v₀` have delivered the events `ε₁ … ε_n` without a 410 answer. Let `O_j` be `O_{j−1}` with `ε_j` applied: `ADDED` and `MODIFIED` put the object under its uid, `DELETED` removes it, `BOOKMARK` changes nothing. Then `O_n` is the state of the collection after the operation that `ε_n` reports. If the watch ends with 410 Gone, a new list gives the state at its own version, and the statement applies again from there.

**Premises (the contract of list and watch, [k8s-api-concepts], section "Efficient detection of changes", read on 2026-11-11).**
- **KW1.** A list returns the objects of the collection as of one `resourceVersion`, and returns that version.
- **KW2.** A watch started at a version delivers one event for every create, update and delete on the collection after that version, with the outcome of the operation, in the order of the operations. The documentation says that the stream lists the outcome of the operations after the given version, so that a client can follow changes "without missing any events". That the events arrive in the order of the operations is this paper's reading of "stream of changes", and the theorem needs it.
- **KW3.** A server keeps the history of changes for a limited time. A watch that asks for an older version fails with 410 Gone, and the client must list again and watch from the version the list returns.

The premises are properties of an outside system. They come from its documentation. You cannot test them from the project, and the theorem is only as strong as that documentation. The recordings follow this protocol.

*Proof.* By induction on `n`. `O₀` is the state at `v₀` (KW1). Let `O_{j−1}` be the state after the operation of `ε_{j−1}`, or at `v₀` for `j = 1`. By KW2 the next operation on the collection is the one that `ε_j` reports, and the event carries its outcome: after a create or an update the object is as the event gives it, after a delete it is gone. Applying `ε_j` to `O_{j−1}` therefore gives the state after that operation. A `BOOKMARK` reports no operation. After a 410, KW3 and KW1 give a new base. ∎

*In the engine.* An `ADDED` or `MODIFIED` event replaces the contribution of the object under its contribution key (kind and uid), and a `DELETED` event withdraws it (Theorems 10.1 and 10.2). The delivery key, which includes the version, only drops repeats. A new list is a coverage declaration for its kind (Theorem 10.3): what the engine knows of the kind and the list does not mention is withdrawn (10.6, markers of the forwarder).

**Theorem 10.6 (processing a recording again gives the same versions).** Order the records of a capture (10.5) by `(capturedAt, file path, seq)`, and give each record the ingestion sequence number of its position; the recording of a live run (Def. 10.7) is one file and is processed in its line order. Then, with pinned definitions and the same settings (batch size, step of logical time, late horizon), processing gives the same log of versions on every run.

*Proof.* The sort key is a total order on the records of a recording: files written by several programs carry separate sequences, so `capturedAt` and the file path break ties between files, and `seq` orders within a file. The resulting sequence is a recorded input sequence, and Theorem 6.3 applies. ∎

The order of a recording is the order in which the capturing programs received the records. It is not the order in which the sources sent them. The engine does not promise equal results for different interleavings of independent sources. A benchmark of Ch. 13 processes recordings at 1, 10 and 100 times their speed by shrinking the gaps in `capturedAt`, never by reordering.

## 10.4 Identity of observed endpoints

- A flow names its endpoints by namespace and pod name, plus identities that the network observer assigns. The key `podName(cluster, namespace, name)` is linked to the pod's uid and bound for good (Ch. 1, Def. 1.10). When a pod with a stable name is created again under a new uid, the link from its Kubernetes row therefore merges the new pod with the old one, the smaller id surviving (Theorem 1.7), and flows that name it go to that one entity. This is a limit: to keep the two pods apart, a name would have to be resolved through graph data that change with the log, not used as an identity key, or the name key would have to carry the incarnation of the pod.
- An endpoint known only by its address is **scoped to the observation**: it is keyed by cluster, address and a lease bounded in time, or marked as scoped to the observation, because an address is reused and is not an identity that lasts.
- Rows from several adapters denote one entity iff they use the same identity domain and equal canonical components (Theorem 1.4), or through an accepted equivalence (`Link`, Ch. 5). The Kubernetes row of a pod uses the uid, and links uid and pod name with confidence 1 (Ch. 5, Def. 5.9). What a reused name does to that link has not been measured: no recording holds a pod with a stable name that was created again.

## 10.5 Recordings

- A *recording* (a capture) is a set of files, one per source, with one envelope per line. Recordings are not kept in the repository of the project, because they hold real names. A *fixture* is a sample of a recording with the same envelopes, in which every real name is replaced. A program that builds the fixtures checks that no real name is left. The replacement is a function of the value and a secret. The same real value thus gets the same replacement in every source, and references still join.
- The recordings were taken from a test environment, a small demo workload in a real cluster with the forwarding set up by the project. It is not the estate of Ch. 11.
- **The cluster of the recordings no longer exists.** Its group of resources was deleted on 2026-11-10, not by this project, as runs of the project that the authors did not repeat report (Ch. 14, 14.1). The newest recording has records from every source. A new test environment, a cluster with a demo namespace and the same forwarding, was set up afterwards; the live runs of 10.6 and of Ch. 7 (7.4) read it, and its recordings are not among the two that Chapters 13 and 14 measure.
- Limits of the recordings: the network logs of Azure could not be read from outside the cluster under the owner's security policy, and were read through a short-lived pod inside it. The history of the network observer is bounded by its buffer (the capture takes the last 3,000 flows per machine and then follows). Event Hubs at the size used delivers about 125 events per second (10.6), so only the demo namespaces are forwarded. No `lost_events` occurred in the recordings.

## 10.6 Network logs, events and the live stream

**Network logs of Azure as a source.** The tuples of one record become rows of the shape `FlowLogRow`, one row per tuple. One `readonly` rule of the ingestion projection of the shop does these steps:
- It keeps the tuples with state `D` (denied) or `B` (begun).
- It puts them into windows of 60 s by the time of the tuple, with the late policy `revise`.
- It updates the virtual network resource with the telemetry properties `deniedFlows` and `newFlows`.

The health signal "denied flows" of Ch. 7 (7.4) reads the first property. The rule makes no endpoint entities. No rule uses the addresses and the states `C` (continuing) and `E` (ended), which are fields. Tuples are not joined into connections. The time of a tuple is the time of the event (observed time `τ`, Def. 7.2). The time of a record is when the platform wrote it. Observed time therefore does not increase along the stream. Tuples inside a record are not sorted, and a later record can carry older tuples, so rows arrive late for their windows. If a file is read again, it returns the same records. A record is thus applied once only, through its delivery key (Theorem 10.1). The capture keys a record by the path of the file and the time of the record.

*Measured* on the 95-minute recording: 522 records with 175,265 tuples, of which 85,491 `B`, 85,476 `E`, 4,170 `C` and 128 `D`, from 10:19:47 to 12:30:48 (UTC), and 175,265 rows consumed with none rejected. The authors counted the states from the recording. Identity of endpoints known only by address (10.4) is therefore **not exercised**: no rule uses the addresses.

**Events as evidence elements.** Two adapters read the diagnostic records that Azure sends to Event Hubs. One turns records of the log of management actions into rows `ActivityRow`. The other turns completed requests of the Kubernetes audit log into rows `AuditRow`. Each event is one element and not only a count (Ch. 9, 9.6). The counts also stay as telemetry. Tests: a started and a succeeded record give two events with one `Concerns` target whatever the case of the resource id; only completed audit requests are kept, and no renewals of leases; of two Kubernetes events only the warning becomes an element.

*Measured,* one run by the authors on each recording:

| Quantity | 95-minute recording | 17-minute recording |
|---|---|---|
| envelopes and rows of the stream of management actions | 617, 1,119 | 1,637, 3,044 |
| envelopes and rows of the audit stream | 749, 29,710 | 3,016, 121,772 |
| rows from Azure's interface for past actions | 5,000 | 5,000 |
| Kubernetes events consumed | 868 | 1,349 |
| `ActivityEvent` elements, `Concerns` edges (after retention, Ch. 9, 9.6) | 4,132, 4,132 | 5,181, 5,181 |
| `AuditEvent` elements | 10,487 | 42,244 |
| `WarningEvent` elements, `About` edges | 3, 3 | 173, 173 |
| `Evidence` elements in the health graph of the earlier health model, which the workload model of Ch. 7 replaced | 119 | 124 |

The master graph has 15,154 entities on the first recording and 48,201 on the second. The three event types are 14,622 and 47,598 of them (the sum of three rows above); activity events and warnings are evidence elements in the sense of Def. 9.12, and audit events, which have no subject, are not. The other 532 and 603 are the resources, pods, services, machines and deployments (456 and 491) and the meters (76 and 112). Evidence elements therefore make up most of the master graph on both recordings.

**One event, one identity.** An event can arrive through both Azure routes, the interface for past actions and the diagnostic records. It is one element, because both adapters name it by the same key (correlation, operation, resource, status, event time). Two limits remain. The developers of the engine reported them. The authors did not check them. 231 events of the newest recording still get two elements, because the two routes give times that differ by 1 to 100 ms and an identity key cannot express a tolerance. And 55 events between a raw count of the recording and the engine's count are not explained.

**Definition 10.7 (live input).** A *live input* reads a stream of Event Hubs whose events are envelopes (Def. 10.2). It uses the same adapters as the processing of a recording. Its logical time advances from the recorded `capturedAt` of the events, never from the clock on the wall. It is thus an input of the same kind as an advance `Advance(λ)` of a recording. The reader remembers its position by delivery key and sequence number. It drops duplicates by key. It writes each consumed envelope to a file, the *recording of the run*. If that file is processed again, it is meant to give the digest of the state of the run.

**Proposition 10.7 (a live run is reproduced by its recording).** Let a live run consume the envelopes `e_1 … e_N`. Under the premises LV1 to LV4, processing its recording with the same definitions ends in the state digest of the live run.
- **LV1 (the recording is the consumed sequence).** The recording holds exactly `e_1 … e_N`, each once, in the order of consumption.
- **LV2 (an envelope gives the same inputs in both runs).** The rows and the advances of logical time that an envelope causes are a function of the envelope, the envelopes before it and the settings of the run (how often time advances, how late a row may be): an adapter is a function of the record (Def. 10.1), and logical time advances from the recorded `capturedAt` (Def. 10.7), never from the clock on the wall.
- **LV3 (same settings).** The second processing uses the late horizon and the step of logical time of the live run.
- **LV4.** The premises B1 to B4 of Theorem 6.2 hold for the definitions and the input.

*Proof.* By LV1 and LV2 the live run and the second processing evaluate the same sequence of inputs: the same rows and advances, in the same order, with the same ingestion sequence numbers. They differ only in where the sequence is cut into steps: the live run writes out its pending rows at moments that depend on timing, and the second processing cuts by batch size. By LV3 the test whether a row is late is, in both runs, the same function of the row and of the frontier at its position (premise B2). By Theorem 6.2(b), which needs LV4, the state after the last input is the same for every cut. The state digest is a function of the state (Theorem 3.3). ∎

The two logs of commits can differ, because a step loses the boundaries of versions inside it (Theorem 6.2(b)). The proposition is about the state digest.

A person has read the proof. A program has not checked it. LV1 and LV2 are properties of the reader and of the adapters. LV3 is a property of how the second processing is started. They are tested on examples against a stand-in or a fake source, never on Event Hubs. The reproduction test runs a loop of its own with the same steps. It does not use the reader of the stream of the prototype.
- *Reproduction.* A test writes the envelopes of the fixtures in a shuffled order of arrival (every line moved up to 0, 6 or 40 places from its position by capture time, three seeds), processes them one by one with the late horizon of a live run (3 windows), writes out the pending rows at random moments, and then processes the recording in file order with the same horizon. The state digests are equal in the three cases. A second test checks that the recording is read in file order and not in order of capture time. A third does the same on the newest real recording (distance 25, one seed).
- *Order and kills.* For each envelope the reader goes through four steps in this order: receive, write to the *journal* (with the position in the source), write to the recording, process. The journal is the truth and is written first; the recording never holds an envelope the journal lacks; a start that finds the recording shorter than the journal appends the missing envelopes before it reads the source. A test stops a run at each of the four steps of the envelopes with index 2, 25 and 60 of 80 shuffled envelopes of the synthetic estate (by an exception raised from inside the program, on the store in memory) and starts it again. The digest equals that of the run without a stop, the recording holds every envelope once and in order, and a second restart changes nothing. Another test removes the last five lines of a recording and finds them restored from the journal.
- *The horizon.* The live input keeps three window widths, and the processing of a recording keeps every window revisable (no horizon) unless it is told one. A live run is reproduced only if the second processing is told the horizon of three; the live input prints, when it stops, the command that processes its recording with that horizon. Without it, a row that the live run dropped as late would be kept; whether the digests then differ was not tested.
- *On Event Hubs.* One live run on the stream of the test environment (10.5), one partition, read by the engine's own reader: stopped, its recording of 26,380 envelopes processed again with the horizon of three gave the state digest of the live run. One run is an example, not a test.

**Definition 10.8 (live resume).** With a store that survives a restart, the live input writes to the journal each envelope together with the position of its source (for Event Hubs the partition and the sequence number, after the envelope) before it processes it. It writes a record that is a duplicate or not an envelope as a position alone, and it writes each moment at which it wrote out its pending rows, so that a restart cuts the steps where the live run cut them. A restarted run reads the last position back, and the source continues after it. An envelope delivered again is dropped by its delivery key; the last 20,000 keys survive a restart. A source can fail during a run (a network error, an expired credential). This needs no store. The input reads the source again from the position that the space holds after the last envelope that it saw. It does this after a wait that doubles from 1 s up to 30 s. In the meantime, the state of the space says that the input is retrying. Only a killed process needs the store. Without a store, a killed run does not resume.

**Proposition 10.8 (a killed live run resumes to the state of a run that was never killed).** Let a source deliver envelopes `e_1 … e_N` in a fixed order. Under the premises LR1 to LR4, a run that is killed after it has written `e_k` to its journal and is restarted from its store consumes exactly `e_{k+1} … e_N`, each once, ends in the state digest and the count of input rows of the run that was never killed, and a second restart gives the same state again.
- **LR1 (journal first, whole entries).** The live input writes an envelope to the journal, with the position of its source, before it processes it, and writes every cut of its pending rows to the journal. After a kill, a journal entry is either wholly there or absent. This is premise J1 of Proposition 11.9 for the live path.
- **LR2 (the source resumes).** After a restart the source continues after the journaled position of `e_k`, or delivers again a final part of the envelopes whose delivery keys are among the last 20,000 journaled.
- **LR3.** The premises J2 and J3 of Proposition 11.9.
- **LR4.** The premises B1 to B4 of Theorem 6.2.
- **LR5.** Premise LV2 of Proposition 10.7: an envelope gives the same inputs in every run.

*Proof.* By LR1 the journal at the kill holds `e_1 … e_k` with their positions and the cuts between them, and of `e_{k+1}` nothing (if it holds `e_{k+1}` whole, rename `k`). By Proposition 11.9, whose premises are LR1 and LR3, the restart reproduces the state after the journal: the state of the killed run after `e_k`, with its cuts, the last position in the source and the last 20,000 delivery keys, which are functions of the journal. By LR2 the source then delivers `e_{k+1} … e_N`, possibly after envelopes that are already in the journal; those are dropped by their delivery key (Theorem 10.1). So the resumed run has consumed `e_1 … e_N` in order, each once, cut into steps as the killed run cut them up to `e_k` and in some way after it. By Theorem 6.2(b) and LR4 the state after `e_N` does not depend on the cut, so it is the state of the run that was never killed; the count of rows is a function of the consumed envelopes (LR5). A second restart is Proposition 11.9 again. ∎

A person has read the proof. A program has not checked it. LR1 is tested with a simulated kill: an exception raised from inside the program, not a kill of the process, and not during the writing of one journal entry. The retry is tested the same way, by an exception raised from a fake source; it ends in the state digest and the count of rows of a run whose source never failed. A failure of the network on Event Hubs was not tested. LR2 is a property of the source, tested against a fake source that is a list of envelopes with positions; on Event Hubs the reader asks for the events after the journaled sequence number of its partition, so the hub itself delivers nothing again, and duplicates come only from the forwarder (a retried send, a reconnect of the network observer).

*Tested on examples against a fake source.* The envelopes of the synthetic estate arrive in a shuffled order (up to 12 places). The run is killed after 60 percent of them plus 7, at a moment when the rows of several envelopes are pending, and is restarted from the store, in memory and on a file database, with a state seal every 30 entries and with none. The digest and the count of rows equal those of the run that was never killed; exactly the remaining events are consumed, with no duplicate; and a second restart gives the same digest and the position of the last event. A source that delivers the last 9 events again has them dropped as 9 duplicates. A record that is not an envelope is rejected, counted, and its position kept. A run stopped inside a batch of a source that receives in batches returns the counts of the envelopes it processed, reports how far it is behind the stream only for batches it processed whole, and resumes to the state of a run that was never stopped. **Not tested:** a real Event Hub in a test (the live run above is one example); more than one partition (the source reads one and warns); a source that delivers more than 20,000 envelopes again; a kill of the process in a test (the live run was killed twice); a kill during the writing of one journal entry.

**A failing source.** A retry after a failure of the source is Proposition 10.8 without the kill: the position comes from the memory of the space instead of from the journal, the pending rows stay pending until the next cut is journaled (LR1), and the source read again continues after the position (LR2). So the input keeps its position or ends visibly. It ends only by a cancellation (an interrupt, a signal to stop, the end of a set duration), after which it finishes the envelope in hand, writes out its pending rows and prints the counts of what it consumed and the state digest, or by a kill, after which a store resumes it. It never stops silently while the server continues to serve a state that no longer moves. An input that ends for any reason stops the server. How a run stops is one state machine with the states running, stopping and stopped and the events signal, end of the duration and end of the input; the first event names the reason, and the tests run every order of the three.

```mermaid
stateDiagram-v2
  [*] --> Opening: read after the position of the space
  Opening --> Reading: first read from the stream, ready
  Reading --> Reading: envelope journaled, recorded, processed
  Opening --> Waiting: the source fails
  Reading --> Waiting: the source fails
  Waiting --> Opening: after 1, 2, 4 ... 30 s
  Opening --> Stopped: cancellation
  Reading --> Stopped: cancellation
  Waiting --> Stopped: cancellation
  Stopped --> [*]: write out pending rows, print the state digest
```

**The start of a live run.** A live input that finds no position in its store starts at the newest event of the stream, not at its oldest. The stream keeps 24 hours. To read them through one throughput unit is about twelve times slower than to process the same envelopes from a recording. What it knows of the cluster then comes from the forwarder's next new lists (10.6), which are complete sets of each kind of object, and the signal rules come from the authoring records that the forwarder sends at its start. Both are sent once per start of the forwarder. A restart sends the rules again; the later record of a rule revises the earlier one, so it replaces an edit of that rule made since, once the engine no longer holds the delivery key of the first record. The measurements of Azure Monitor that a restart polls again keep the delivery keys they had, so they are dropped as delivered (Theorem 10.1) within the same window of 20,000 keys. So the live input is *ready* before the forwarder starts, or the forwarder is restarted after it is ready. Ready means that the input has read from the stream once, which fixes what the newest event is; it prints a line that says so. A process that is up but has not yet read misses what is sent in the meantime. This is a premise about the operation of the system, not about the engine. If you start the parts in the other order, the recording still reproduces the run (Proposition 10.7). But the recording does not have the lists and the rules until the forwarder starts again.

```mermaid
sequenceDiagram
  participant F as forwarder
  participant H as stream<br/>(one partition)
  participant L as live input
  participant J as journal<br/>(store)
  participant E as engine
  Note over L: 1. ready first: no position,<br/>has read once from the newest event
  Note over F: 2. started second
  F->>H: start marker, authoring records (signal rules)
  F->>H: relist-start, every object of a kind, relist-end
  loop each envelope
    H-->>L: envelope with partition and sequence number
    L->>J: envelope and position, or position alone (duplicate)
    L->>L: append to the recording of the run
    L->>E: adapters turn the envelope into rows
  end
  L->>J: cut of the pending rows (idle or every 2 s)
  L->>E: process the cut: one step
  Note over L,J: after a kill: read the last position from the journal,<br/>ask the stream for the events after it
```

*On Event Hubs,* checked by the authors on the run above: the process was killed twice without warning and restarted from the file database; each time it continued after the journaled sequence number and caught up within seconds. The only late rows were history that the forwarder sends at its start (the buffer of the network observer, recent warnings, the first poll of measurements, which looks 300 s back): 63 rows older than three windows, dropped and counted. Measurements polled later arrive 30 to 47 s after their minute and are kept.

**The capacity of the forwarder** was measured by the developers of the test environment, one run per row, and not repeated by the authors. Setup: one Event Hubs namespace of the Standard tier with one throughput unit (a purchased unit of capacity, nominally 1 MB/s in), one partition on the stream that the engine reads, and one sender per stream that sends one message at a time.

| Run | Rate | Duration | Result |
|---|---|---|---|
| flows, sent once | 86 flows/s | 14 min, with one restart of the network observer's relay | clean; memory of the forwarder at most 101 MB, queue near 0 |
| flows, also copied to a second stream | 62 flows/s | 8 min | clean |
| flows, copied | 107 flows/s | 1 h | saturated; 36,000 events dropped, about 9 % sent twice by retries |
| flows, copied | 286 flows/s | 5 min | saturated; 16,000 dropped events reported, memory 244 MB, queue held at 64 MB |

An envelope of a flow is about 4.4 KB. In saturation the delivered rate stays near 125 events/s, about 0.55 MB/s, below the nominal 1 MB/s. The plan for the test environment is therefore 125 events/s in total across streams: about 125 flows/s sent once, or 60 flows/s copied. Above that rate the forwarder queues up to 64 MB per stream. It then drops the oldest events with a marker `dropped`. While the stream is overloaded, the count of that marker is a lower bound.
- *What this means for the targets.* The engine, processing the real recording again, handled about 67,000 records per second in memory (Ch. 13). The transport with one throughput unit and one partition, one send at a time to keep the order, is about 40 times below the target of 5,000 records per second per graph space (Ch. 13). In the test environment the transport, not the engine, limits live ingestion. The network observer itself produces about 325 flows per second (235,858 flows in 725 s), more than the 125 events per second delivered, which is why the forwarder filters at the source, by default to the demo namespaces. The delay from a source to the graph is measured for the live path only on examples: a change of the number of replicas of a deployment reached the engine within 4 s, and a pod that failed reached the health model within 90 s (Ch. 7, 7.4).
- *Loss is not deletion.* The forwarder reports its own losses and restarts as markers: `start`, `stop`, `relist-start`, `relist-end`, `dropped`, `hubble-reconnect`, `watch-expired`, `watch-error`, `poll-failed`. They are the coverage declarations of Def. 10.4 for the live path, and the engine consumes five of them. A pair `relist-start` to `relist-end` is the complete set of one kind of Kubernetes object (pods, services, machines, deployments, endpoint slices): what the engine knows of that kind and the list did not mention is deleted. A new list that never ends, because of a crash, deletes nothing. `dropped`, `hubble-reconnect` and `poll-failed` mark the window of telemetry that contains them `Partial(forwarderDropped | hubbleReconnect | pollFailed)` with the count dropped; several kinds in one window are joined with `+`. This is Theorem 10.3 for the five kinds of object, provided the forwarder stops its watch of that kind between `relist-start` and `relist-end` (otherwise a newer change could be undone by the list); that is not stated or checked. It is Theorem 10.4 for the windows. The tests use fixtures only: a new list replaces the known set (for four of the five kinds; endpoint slices are not tested); a list without an end and a list of another kind leave a kind alone; the three markers of loss mark their window; two kinds in one window are both named. No recording exercises the markers: the forwarder's records sit in a file that the processing of a recording does not read. The live run of this section consumed the new lists of a start of the forwarder, from which it knew the cluster; the markers of loss were not observed on it.
- *Markers that have no effect.* `start`, `stop`, `watch-expired` and `watch-error` change nothing in the engine. `watch-expired` is followed by a new list, which repairs the loss. After `dropped` the state is out of date until the next new list; the engine marks the window and does not mark the graph as out of date. A crash without `stop` is not treated as out of date either, except that its unfinished list deletes nothing.

**Definition 10.9 (source progress, heartbeat).** The *progress* of a source is the greatest capture time among the envelopes it has delivered. It is recorded as an input once per source just before each advance of logical time, with a recorded position like any other input. An envelope that carries no row counts as well: a marker of the forwarder, or a *heartbeat*, an envelope that a source sends only to say that it is alive and has nothing to report. The coverage of Def. 7.14 is computed from these records, so it is a recorded fact, and processing a recording again sees the coverage of the live run.
- A source that reports only when something happens (Kubernetes events, the log of management actions) is silent when nothing happens and cannot be told from a source that is down. It needs heartbeats from the forwarder to be covered. The forwarder of the test environment sends none, and the two real recordings hold none, so on them such a source is covered only up to its last record.
- Progress is not a promise that nothing older will come: late rows are still judged by the late horizon (Ch. 7, Def. 7.6). It says how far the source has reported.

## 10.7 What the prototype does differently

- **Streams read.** The diagnostic records of the log of management actions and of the Kubernetes audit log are read from recordings as evidence elements (10.6). The recorded copies of the streams that duplicate the direct sources are skipped. The live input reads one stream of one partition; the other streams are read from recordings only.
- **Markers.** The engine consumes the markers of new lists, `dropped`, `hubble-reconnect` and `poll-failed`; the other four have no effect. Processing a recording is not affected, since the direct sources of the recordings carry no markers. Tested on fixtures only.
- **Horizon of a served recording.** A recording that is served as if it were live uses the horizon of a recording, not the three windows of a live source (Ch. 7, 7.6).
- **Order of a recording.** Records are merged in order of capture time. Each adapter then turns them into rows, and an advance `Advance(λ)` is inserted when the capture clock crosses a step boundary, `λ = floor(capturedAt / step) × step − lateness`. This realizes Theorem 10.6 with the input order by capture time.
- **A flow before its pod.** A flow that names a pod before the pod's row arrives gives the pod an id of its own. When the pod's row arrives, the two identities merge, and the final id does not depend on the order (Proposition 1.8). A conflict is counted only between identities of different entity types; both recordings had none.
- **Event time.** The event time of the network observer does not increase along the stream (the capture starts with history). Late rows revise their windows. The first recording produced no dropped or rejected rows; the newest has one rejected record of the network observer (neither a flow nor a loss message) and no dropped rows.
- **Counts.** On the two real recordings the engine read 245,345 records (none rejected, 5 not consumed) and 160,300 records (1 rejected, 5 not consumed).
