# Ch. 14 Evaluation

**Question.** What did the run of the prototype show about the claims of Chapters 1 to 13? On what data, and by whom? What does it not show?

**What you can state at the end.** The whole pipeline runs on two real recordings from a test cluster, from the records of every source to a health model. It gives one state digest for each recording, for all sizes of the batches. Every numbered statement of the paper has a status: proved, proved relative to a cited result or a named premise, or tested only. Tests support a proof and never replace it. Three performance hypotheses are supported, each for one named configuration on a laptop under load. Everything else is met in one run, not met, or not measured, and is listed as open. The evaluation is partial: one machine, two recordings from a cluster that no longer exists, and mostly one run for each figure.

This chapter uses all earlier chapters.

**Running example.** The shop of the earlier chapters is invented. The real test cluster ran a demo workload of the same shape: `frontend`, `api` and `db`, a generator of load, and an `intruder` that the network policy denies. The synthetic estate that the tests use copies the shop: cluster `synth`, namespace `shop`, services `web`, `api` and `db`.

## 14.0 Results by gate

| Gate | Where | What the results amount to |
|---|---|---|
| 1a theory | 14.5, 14.6 | Every statement has a status and a row of test evidence. Determinism of replay (Theorem 6.3) and batch invariance (Theorem 6.2) hold on both real recordings at five batch sizes, at the states of the software measured in 14.5 |
| 1b flexible and expressive | 14.3 | A list of what was built. No result of this chapter is stated or tested as a claim of expressiveness |
| 1c efficient | 14.7, 14.9 | Three hypotheses are supported for named configurations at the scale of the recordings. The memory of the whole engine and the time to close a window at the size of the estate are above target. Nothing ran at 1 million master nodes, and no budget per element exists to compare with |
| 2a health model from real Azure data | 14.2, 14.4 | The pipeline runs end to end on real data and computes a health model. Early evidence: one workload, a cluster that no longer exists, and live examples on a new test cluster in which a failed pod and a pod whose calls are dropped each reach the model and are found as its origin (Ch. 7, 7.4) |
| 2b understandable by people | 14.4, 14.6, Ch. 12 | Lineage and the views of the viewer exist and are checked by scripts. No person outside the project has read the model |
| 2c always live | 14.6, 14.7 | Restart and resume are tested against a fake source. One live run on Event Hubs, killed twice and resumed, ended in the digest that processing its recording gives (Ch. 10, 10.6). From a source to the master graph 4 s for a change of replicas, to the health model 77 to 90 s for a failing pod, each measured once |

## 14.1 Method and evidence

**Kinds of evidence.** A claim has one of these levels. A higher level does not replace a lower level.

| Kind | Meaning |
|---|---|
| A | a proof in the paper |
| B | a seeded random test: a generator of random cases from fixed seeds, 8 groups of 500 cases, 4,000 cases for each property |
| C | an example test, on small inputs |
| D | a benchmark |
| E | a run on a real recording, or another run by the authors |

**Three sets of runs.** Every figure comes from one of three sets of runs. It says which set, if it is not the first.
- *The authors' runs*: the authors made them on a clean copy of a recorded state of the software.
- *Set A*: the full runs of tests and checks that the project makes before it records a state of the software. They include the tests of the cloud database on its local emulator. The authors read their output. They did not repeat them.
- *Set B*: runs by the developers of the engine. They reported them with their code. The authors did not repeat them.
The authors' runs took place at nine successive states of the software. From the tenth state on, the authors read the code, and the figures are from set A. The log of the twelve evaluations, with the files of each, is in the appendix (A.9).

**Rule of decision** for hypotheses (Ch. 13, 13.5): a target of time or size is *supported* iff the statistic is at or below the target in every one of at least ten runs. It is *refuted* iff the median run is above it. Otherwise it is *inconclusive*. A status is true for one configuration. The report states a figure from fewer than ten runs as met in one run, not met in one run, or not measured.

## 14.2 The test environment and the recordings

- **Cluster.** A managed Kubernetes cluster in Azure (AKS, Kubernetes 1.34), with the network observer and a managed measurement system. It no longer exists. Someone other than this project deleted its group of resources on 2026-11-10, as set A reports. The authors took both recordings before that. No one can take a further recording.
- **Recording.** A script records, for each source, the envelopes of Def. 10.2: the Azure resource list, Kubernetes list and watch, flows of the network observer, a measurement system, Azure measurements, the log of management actions of Azure, the network logs of Azure, and the copies that go through Event Hubs. A forwarder sends the same envelopes to Event Hubs for the live input (Ch. 10, 10.6). The developers measured the time to set up and to remove the environment once: 3 min 14 s and 2 min 23 s. The authors cannot repeat it.
- **The two recordings.** The *95-minute recording* (5,679 s): 245,345 records. They include 235,858 flows of the network observer over 725 s and 522 records of network logs with 175,265 tuples. The *17-minute recording* (1,017 s): 160,300 records, from every source. Both hold real names and are outside the repository of the project. A local file next to the recordings gives the names of the real workload to the definitions. The shared definitions bind invented names.
- **Fixtures.** Samples of the recordings with every real name replaced. They are in the repository, and the tests process them. Also the **synthetic estate**: 548 records from every source that the engine reads. A program wrote it with invented names only, so that every operator has data. It is also the default content of the viewer (Ch. 12).
- **Size.** The test estate is small. After the 95-minute recording, the master graph has 15,154 entities. 14,622 of them are events that the system keeps as elements for 24 hours of logical time (4,135 of them are evidence elements with a subject, the rest are audit events) (Ch. 9, 9.6). The other 532 are the estate itself. The reference estate of Ch. 11 has 750,000 entities. The recordings show that the pipeline works end to end. They do not show that it scales.

## 14.3 What was tested

- **Engine.** The authors tested these parts:
  - Fifteen modules of definitions, loaded from text and checked with no error and no warning.
  - Adapters for every source of 14.2.
  - 17 of the 18 operator kinds (Ch. 5; `Delta` is missing).
  - Aggregates for each context, parameters, and levels written with joins.
  - Rules `lens` and `bijective` with backward edits (Ch. 8).
  - Identity merge with a survivor that does not depend on the order (Ch. 1).
  - References for missing ends (Ch. 3).
  - Stores in memory, on SQLite and on Cosmos DB (the last against the emulator only), the journal and state seals (Ch. 11).
  - A live input that resumes from the journal (Ch. 10). The authors tested its loop with a fake source, and ran it once on Event Hubs.
  - The examples: the workload model (Ch. 7), deployment health and its report (Ch. 2, 12), the service and capability levels (Ch. 5).
- **Viewer** (Ch. 12): views of data, space, ontology and documents, the editor of projections, colors from value roles, highlight across levels, stubs, and folding of supporting elements.
- **Test counts.** At the last state, from set A: 670 of 670 tests of the engine in every category passed. 149 of 149 cases of the comparison with the independent implementation (14.6) passed. All 21 tests of formerly known defects passed. At the ninth state, the authors ran 579 tests without the cloud emulator (463 by default, 96 slow, 20 on the recordings), with no failure. Set A reports 598 of 598 with the emulator at that state. Viewer: the authors ran 643 tests, with no failure. Set A reports 672 at a later state.

Ch. 15 (15.2) lists what is not built.

**Trace, coverage and kiln fixtures (kind C).** The submission fixture has a parent span with two children. The discovery check verifies both directed handoffs. Coverage checks use distinct receipts for the same item and role. This includes two receipts with different event times. A user can inspect each receipt, and the item counts once. A viewer test publishes a corrected receiver, reads the original revision and compares the published graph with a fresh command-line replay. In the kiln test, the clock reaches 10:10 before the readings for 10:08 and 10:09 arrive. Both delivery orders identify 10:08 as the return to `Ready`. These synthetic cases test semantics. To measure discovery accuracy on an unseen workload, you need independently labelled transitions. [Fixtures and reproduction commands](appendix-artifact.md#a5-commands)

## 14.4 End to end on the real recordings

The authors made one run of each recording, at the last state of the engine, with the defaults and the local names. The times are single runs on a shared laptop. They are not performance figures.

| Item | 95-minute recording | 17-minute recording |
|---|---|---|
| Records processed | 245,345 in 1,636 batches, 14 advances of logical time, 5.4 s | 160,300 in 4,029 batches, 16 advances, 7.3 s |
| Not consumed, rejected | 5, 0 | 5, 1 (a record of the network observer that is neither a flow nor a loss message) |
| Master graph | version 674, 15,154 entities, 4,650 relationships | version 1,907, 48,201 entities, 5,828 relationships |
| Entity types of the master | 4,132 activity events, 10,487 audit events, 361 Azure resources, 22 deployments, 76 meters, 2 machines, 56 pods, 15 services, 3 warnings | 5,181, 42,244, 385, 22, 112, 3, 66, 15, 173 |
| Measurements of the master | 9,047 samples over 7,834 windows of elements, no partial window | 9,090 over 7,942, none partial |
| Service level | version 44: 15 services in 4 groups, 14 lifted dependencies | version 27: the same |
| Report document (Ch. 12) | version 39, 26 blocks | version 23, the same 26 blocks |
| Health model of the earlier definitions, replaced by the workload model of Ch. 7, 7.4 | version 36: 9 components all healthy, 9 signals, 119 evidence elements | version 48: 11 components, 12 signals, 124 evidence elements; 3 services and the workload unhealthy, the other 7 healthy |
| Deployment health (Ch. 2) | 22 workloads, 38 `Talks`; 1 workload and 2 `Talks` unhealthy | 22, 36; 1 workload unhealthy, no `Talks` |
| Capability level | empty: capabilities are typed in by people, and no source recorded any | empty, for the same reason; on the synthetic estate 4 capabilities, 2 `Under`, 2 lifted `DependsOn` |
| References (Def. 3.14) | master 452, all absent (427 Azure resources, 24 pods, 1 machine); derived graphs none | master 590, all absent (563, 26, 1); derived graphs none |
| Identities | 17,109 created, 80 aliased, 35 merged, no conflict | 50,599 created, 81 aliased, 43 merged, no conflict |
| Runtime faults and conflicts | none of any kind; 169 rows skipped by emits because a key was absent | none; 125 skipped |

The authors took the health rows with the earlier health model. Its replacement, the workload model (Ch. 7, 7.4), builds the structure and the dependencies between services on both recordings with no dangling edge. No one typed in a signal rule for them, so every state there is `Unknown`. The authors did not run the workload model themselves.

The developers of the engine made an earlier check, on an earlier state. The `flows` and `drops` measurements that the master graph summed (199,379 and 512) equal an independent count of the recording. 199,379 of the 235,858 flows are between two named pods. No one made an independent count of the evidence elements.

**What this shows.** The pipeline of Ch. 10 and Ch. 5 runs end to end on real data from every source:

- Adapters produce rows.
- The ingestion projection resolves identity and emits facts and evidence elements.
- Flow counts are measurements on `Calls` relationships (Ch. 11, A1).
- Derived graphs roll them up with a status with hysteresis.
- A stack of four projections computed the earlier health model. It found failing services on the second recording.
- A separate ontology computes deployment health.
- None of it creates a version for each sample (674 versions of the master for 235,858 flows and 175,265 tuples).

**What it does not show.** Scale. The Cosmos store on a real recording or account. `sync` rules. The live input. A stack of lenses. A capability level on real data. That the unhealthy states match the real condition of the cluster.

## 14.5 Determinism and batch invariance

**Replay determinism (Theorem 6.3).** Two runs over the fixtures give the same state digest and, for every graph, equal patches. Two tests process every real recording at batch sizes 1, 50 and 100,000. They compare the state digest, the number of identity conflicts (0) and the digest of every graph. The authors ran them at five states of the software, and all passed.

**Batch invariance (Theorem 6.2).**
- A test with batch sizes 1, 2, 3, 7, 50, 100,000 and 2,000: equal state digests, and the integrated output equals the final graph.
- Targeted tests of premises B1 and B2 (Ch. 6, 6.3) pass. Each fails when you take out its fix. The authors repeated that check.
- Ch. 6 (6.6) tells how the authors found the premises. The survivor of a merge is now the smallest id of any key (Proposition 1.8). Since then, each recording has **one digest at five batch sizes** (the default, 1, 50, 777 and 100,000). It has the same number of merges at every size (35 and 43) and no conflict, at five states of the software. At the last state, the authors processed each recording once at the default size. Set B reports the same digest at 1, 50 and 100,000. Nobody repeated this. The cut into batches changes how many ids the system creates before the merge (16,722 at size 1 against 17,564 at 100,000 on the first recording). The merge makes the result the same. The report document has one digest at batch sizes 1 and 100,000, although the graph has 60 and 39 versions.
- **Reading.** Theorem 6.2 is true on the graphs, measurements and documents of both recordings under five batch sizes. Targeted tests and the digests of the recordings cover B1 and B2. B3 is true on these two inputs, on the merge examples of the tests, on one synthetic input in two orders of arrival at four batch sizes, and on generated inputs. The generated inputs are five seeds, each with 20 random orders of arrival of keys of two domains and three cuts of each order. B3 is a tested premise.

**What this does not cover.**
- Interleavings of independent sources, beyond the shuffled arrivals of the tests of live reproduction (up to 30 places, three seeds, on the fixtures; one more on the newest recording).
- Many repeats of the same run on a real recording.
- Other platforms.
- A Cosmos run on a real recording, beyond the emulator (Ch. 11, 11.6).
- Live runs processed again from their recordings on the real reader, beyond the one example of Ch. 10 (the test of Proposition 10.7 uses a stand-in).

The state digest of a repeated recording is the same with and without seals.

## 14.6 Statements against tests

Every numbered statement of the paper has a status: proved, proved relative to a cited theorem, proved under a named premise, or tested only. The inventory gives each status. Tests can support a proof. They never replace it. There are three kinds of test.

- **Seeded random tests.** A generator produces random cases from fixed seeds, 4,000 cases for each property, so that a person can repeat a run exactly. They cover the algebra of changes and the versions of a graph (Ch. 3, 4). There is one caveat: the generator keeps only the changes that the prototype itself accepts, so a wrong rejection is not visible.
- **Comparison with an independent implementation.** A second, simple program computes every result from scratch, from the definitions of this paper. The test compares the step-by-step result of the prototype with it on generated inputs, in 60 small worlds. It uses every way to cut the input into batches, and reordering inside a batch. This tests Theorems 6.1 and 6.2 for each kind of operator. A `Group` with a key that is an identity that merges has no case (Ch. 6, 6.6).
- **Example tests** on small inputs and on the two recordings.

The appendix (A.8) lists which test exercises which statement.

## 14.7 Performance against the hypotheses of Ch. 13

Ch. 13 (13.6) gives the status of each hypothesis. This section adds the detail of the ten-run sets, the transport and the viewer. The setup is the same as in Ch. 13: one laptop (Apple M1 Max, 10 cores, 64 GB), always with other work that runs on it.

- **H5, from source to graph.** 160,300 records in each run, 10,362 of them make a version of the master, ten runs. The authors' last set: p99 over all records is 0.60 ms in memory (range over runs 0.57 to 0.69) and 2.00 ms on SQLite (1.85 to 2.17). Over the records that make a version, it is 1.11 ms (0.93 to 2.81) and 23.5 ms (20.2 to 25.9). The largest single record is 148.5 ms. Set B at the same state: 0.62, 1.46, 2.00 and 22.4 ms, and one record of one run on SQLite at 1.75 s. Earlier sets are in the same ranges.
- **H7, durable reads.** Ten runs of 1,000 reads of one element and 200 scans of neighbours. Set A: SQLite p99 is 0.05 ms for one element and 0.18 ms for a scan of 100. On the emulator it is 22.5 ms (6.5 to 32.8 over runs), the median of reads is 4.66 ms, and scans are 25.3 ms. Set B, later: 6.55 ms (5.94 to 31.0) and 11.9 ms (10.5 to 32.6). The path of the read is the same in both sets, so the times of the emulator follow the load of the machine.
- **H8, view of an element.** 10,000 elements, 4 series, 60 windows, 2.4 million points, at the head. The authors' last set: median 29.5 ms (16.7 to 41.1). Set B, 30 runs: 17.5 ms (15.6 to 49.4). Earlier sets: 34.6 and 26.0 ms. No run had a collection of unused memory. Each view allocates 3 MB. In each set, the first runs are the slow ones. This suggests a warm-up inside the benchmark. The authors did not check this.
- **H10, restart.** From a SQLite journal of a repeated recording after a clean stop, with 5,435 entries at 1.2 hours and 9,602 at 4.1 hours. The authors' last set: with a seal every 2,000 entries, 7.35 s (7.17 to 7.49) and 7.42 s (7.27 to 7.64), ten restarts each. Without a seal, 7.11 s (6.71 to 10.8) and 17.4 s (16.0 to 19.9), three each. A seal is 36.0 and 34.8 MB. Set B: 7.52 and 8.33 s with a seal, 6.64 and 16.2 s without. An earlier set on another workload is also within the target. Its worst run is 39.8 s without a seal. The journals of the real recordings restart in 6.2 s (1,652 entries) and 7.2 to 8.2 s (4,047 entries).
- **Transport.** The forwarder delivers about 125 events each second on one throughput unit (Ch. 10, 10.6). The transport limits live input in the test environment. The engine does not.
- **The viewer.** Its developers measured it in Chrome on a synthetic estate of about 99,500 nodes and 288,000 edges. Moving the view ran at 44.7 to 60 frames each second in runs of 5 s. Picking an element took about 1.4 ms. Applying a patch took about 0.1 ms. With measurements on every element (1,062,871 values for each tick), the page kept up with 60 ticks each second, about 64 million values each second, at 53.4 to 60 frames each second while moving. These are figures of the viewer on synthetic data. They say nothing about the engine.

## 14.8 Where the prototype differs from the design

Each chapter ends with what the prototype does differently. The differences that matter most for the claims are these:

- `Delta`, `sync` rules and the page seal are not built.
- The language has no recursion over rows.
- The history of an element and the carry policy of a definition edit are not built.
- The age of retention of measurements is a setting of the running engine. It is not a declaration (Def. 7.13).
- A document has no truncation.
- The Cosmos store has never run against a real account.

Ch. 15 (15.2) lists every limit in one table.

## 14.9 Threats to validity

**Construct.**
- The hypotheses name Azure hardware and Cosmos DB. The measurements are on a laptop with stores in memory and on SQLite and, for Cosmos, the emulator. The emulator charges 1 for each request. It is not a model of the times of a real account. A pass here is not a pass there. H3, H7 and H13 cannot be confirmed without a real account.
- H4 and H12 were measured with one advance of logical time over two graphs. They were not measured over a stack of at least three projections.
- The synthetic workload has 5,000 pairs. The reference estate has about 240,000.

**Internal.**
- Mostly one run for each figure. The ten-run sets report median, minimum, maximum and an interval. **No set of runs had a machine without other load.** The load average was between 14 and 115, and 239 during one set of three restarts. A status is therefore limited to that load (Ch. 13, 13.5). For an upper bound on time, load can only raise times. A pass under load is therefore true all the more. A failure under load is weak evidence. The one failure, H7 on the emulator, is also on a store that is not the target.
- The same authors wrote the random tests and the proofs. Their generators are seeded and test the own types of the engine. The independent implementation is a check that does not share the step-by-step strategy.
- The authors checked several statements on fixtures and on real recordings. They did not check them on randomly generated projections.
- The authors found premise B3 by comparison of exported graphs. They did not instrument the engine. Proposition 1.8 states that the survivor rule removes the dependence on order in general. Its tests are one synthetic input, generated orders of arrival on five seeds and two recordings. Set B found the causes behind B1 and B2. For some time, the suite had no targeted tests of B1 and B2. Only the tests on the recordings guarded them.
- From the tenth state of the software on, the figures at the current state are from set A. The people who direct the work also verify it. The check of the authors is a reading of code and tests.
- The authors evaluated the viewer and the engine at different times. They saw what the viewer shows on the newest recording that the engine served in a browser, at the state of this revision (589 stubs, the workload model with two folded evidence elements and every state `Unknown`). Earlier, they saw it in set A with the earlier health model (143 folded evidence elements, the propagated failure). No script asserts it.
- The runs on real recordings depend on a local file of names that only one machine has. The authors used a copy that matches the shared definitions. The state digests confirm it.

**External.**
- The two recordings are from one cluster with a demo workload and a generator of load. They are not a representative estate (a few hundred entities besides evidence). They have no loss messages, no markers of the forwarder in their direct sources, and no reuse of pod names. The network logs cover 2 hours of one cluster.
- The real recordings stay local, and the cluster no longer exists. A third party can repeat the runs on the fixtures and on the synthetic estate, and the synthetic benchmarks. A third party cannot repeat the figures of the real recordings, the ten-run figures of H5 and H10 (their workload is the newest recording), or anything that needs Azure.
- No one ran a comparison with other incremental engines or graph databases. The paper therefore makes no claim of relative performance.

**Conclusions.**
- Statuses use the rule of Ch. 13 as written, with its scope. A single run stays a single run, if it is far from its target (H9) or far inside it (H2, H6). The three supported statuses are inside their targets by these factors, all under load, and each is for one configuration:
  - about 77 for H5 on SQLite (records that make a version),
  - about 2 for H8 on its worst run,
  - about 5.7 for H10 with a seal on its worst run, and 1.5 without.

  H8 is the closest to its target. H7 has two labels on the emulator from two sets. This shows that the figure of the emulator is not a property of the design.
- The listed tests are the only evidence that the engine matches the paper. Where there is no test (`sync` rules, a stack of lenses, provenance semirings, `Delta`, recursion), the claims have proofs only. Several statements rest on proofs with example tests or with no tests: Proposition 1.8, Proposition 5.7, Proposition 5.9, Propositions 7.7 and 7.8, Proposition 9.11, Propositions 10.7 and 10.8, Propositions 11.9 and 11.10, Proposition 12.10, and the premises B1 to B3 of Theorem 6.2. The health states on the second recording show that the roll-up works. They do not show that the cluster was unhealthy.

## 14.10 What is open

The table is in the order of the gates. Ch. 15 (15.2) has the two items that define gates 1b and 1c: a stated claim of expressiveness and budgets at 1 million master nodes.

| Gate | Open item | Bears on |
|---|---|---|
| 1a | identity merge across projections that run at the same time; Def. 7.6 stated on logical time | Theorems 1.7, 6.2, 7.3; Proposition 1.8 |
| 1a | the history of an element, the carry policy, rebuild, provenance semirings, the cost of a definition edit (H11) | Ch. 9 |
| 1a | a stack of lenses; a lens over `Join` | Theorem 8.3 |
| 1a | refactoring: any test, and a check of its premises | Proposition 5.7 |
| 1a | levels: the image checked to be a function when data arrive; lifting on generated graphs and over more than two levels; capabilities in a real recording | Ch. 5, 5.8 |
| 1a | an independent check of the canonical encoder; digests on other platforms; reuse of pod names; merge across projections | Ch. 1, 2, 10 |
| 1b | aggregates of `Rollup` over a gauge and over a running total evaluated on data; `last` over a gauge built or removed from Def. 5.6 | Ch. 5 |
| 1b | `sync` rules; `Delta`; a measured cost of `Join` | Ch. 6, 8; H14 |
| 1c | the Cosmos store on a real account: times, cost of the 32 requests per version, the path for large commits, the lease | Ch. 11; H3, H5, H7 |
| 1c | the ten-run figures on a machine without other load and on the reference machine; ten runs for the other hypotheses; H5 and H10 with the whole health model; H10 with a kill during input, with new data, and on Cosmos | every status of Ch. 13 |
| 1c, 2c | the length of history at which a seal starts to pay (between 1.2 and 4.1 hours here); a journal cut inside an entry; damage to a seal that keeps its digests; a seal another build can read; live resume and live reproduction on a real stream, as tests and not as one run | H10; Propositions 10.7, 10.8, 11.9, 11.10 |
| 1c | time at the size of the estate: closing a window takes 1.5 to 1.7 s against 1 s; the whole engine holds 5.4 GB | H4, H12; Ch. 11 |
| 1c | retention of evidence: the memory saved in bytes, the choice of age, delivery twice and withdrawal by a source tested for evidence elements | Ch. 9, 9.6 |
| 2a | health model: edges between Azure resources, `Unknown` with a reason, a message for chains beyond the bound of depth | Ch. 7, 7.4 |
| 2b | truncation of documents; escaping as a property; the digest the viewer shows compared with the engine's at every version; a replica compared end to end on a real recording and on a feed that is still arriving; `rev_of`; editing data views in the viewer; a screen reader; other browsers; a person outside the project reading the model | Ch. 12 |
| 2b | lineage through windowed aggregates, thresholds and series | Ch. 9, 9.5 |
| 2c | live runs on a real stream processed again from their recordings with the same horizon, beyond one example; the markers of loss of the forwarder on a real stream; H5 on the live path; more than one partition and more than one throughput unit; the delay from a source to the view as a distribution, not single examples | Ch. 10 |
