# Ch. 13 Performance

[Level 2] For the release result, see [six graphs over 101 minutes](#six-graphs-over-101-minutes). One synthetic replay at `a3de1c4` met four limits. The first populated window took 22.642 seconds.

[Level 3] Sections 13.1 to 13.7 describe the earlier engine. Section 13.1 gives the limits for one million requested nodes. The earlier hypotheses H1 to H14 use a different workload and machine. Section 13.3 gives four cost arguments under specified conditions.

- A join costs in proportion to what it produces.
- Grouping commits lowers the cost for each commit.
- A chain of stages runs at most at the rate of its slowest stage.
- Latency budgets of stacked steps add up by a union bound.

This chapter uses the log of versions (Ch. 3), the size of patches (Ch. 4), the evaluation step by step (Ch. 6), closed windows and thresholds (Ch. 7), and the stores, the estimate of a large estate and the hot graph of Ch. 11.

**Running example.** The master graph of the shop receives the records of its cluster. How many records each second can it accept? How long after a record arrives is the new version there? How long does the service graph take to follow? How much memory does it need to hold everything?

## 13.1 The target of gate 1c, and what the hypotheses are

**The target.** Gate 1c of the research plan is 1 million master nodes on one machine of 8 cores and 16 GB. The persistence must not depend on one store, and it must scale.

**The limits.** The first statement of the target, in the study of compute and memory efficiency, gave budgets for each unit. They came from the machine: 2.2 KB of memory for each master node (2.2 GB steady, 14 percent of the machine), 2 µs of work for each input record (which assumed binary or pre-aggregated input) and 1 KB allocated for each input record (a stand-in for the pressure on the collector). After the first run at one million master nodes, the limits that the machine and the user actually set replaced them. The budgets for each structure in that study (bytes for each hot element, for each interned text, for each telemetry window) stay as guidance for where to look. They are not limits.

| Limit | Value at 10⁶ master nodes | Why |
|---|---|---|
| live memory after a compacting collection | at most 8 GB, about 8 KB per master node | half the machine; the rest is page cache for the journal and room for a peak |
| peak resident set | at most 12 GB | three quarters of the machine |
| throughput | the input of the reference estate (about 13,600 records per second) on at most half of one core, that is at most 37 µs per record, parsing included | room for bursts and for the other stages; the chain runs at the rate of its slowest stage (Theorem 13.3) |
| collection pauses | at most 5 percent of wall time, and allocation proportional to the changes of a step | the stand-in replaced by what it stood for |
| structural change to committed health state | p99 at most 1 s | what a user sees as live |
| close of a telemetry window to committed health state | p99 at most 5 s | as above |
| commit to an open view | p99 at most 500 ms | as above |
| restart to live | at most 30 s | as above |

[Level 2] The [first two reports](../research/phase-0/runtime.md#scale-evidence) describe ten minutes of synthetic input on a laptop with ten cores and 64 gigabytes of memory. The generator counted 1,000,006 items. The count excludes some entities in the master graph. The original logs for these two builds were missing. The table gives 72 microseconds per record. The two process totals for the first build give 91 and 87 microseconds per record. Keep these historical figures separate from the [five later reports](#six-graphs-over-101-minutes).

| Limit | First run | Second run | Against the limit |
|---|---|---|---|
| live memory | 19.95 KB per master node | 9.04 KB per master node, 9.0 GB | about 13 percent over |
| peak resident set | 16.1 GB | 9.7 GB | met |
| throughput | 72 µs per record | 65 to 67 µs per record of process time | about 1.8 times over |
| collection pauses | 4 percent | 1 percent; allocation 8.3 KB per record | met |
| close of a telemetry window | 12 advances in 170 to 219 s | 12 advances in 177 to 190 s | not met; measured as a whole, not as a p99 |

In the second run, the largest shares of the bytes for each master node are the telemetry store (1.0 KB), the state of joins (0.9 KB), the interned strings (0.8 KB), traversals (0.6 KB) and groups (0.5 KB). Between the runs, every structure became smaller in the same way. A stored value takes the width that it needs. A text is a code of the interner. The system stores an input that it reads twice only once. An operator keeps only what a change needs.

**What H1 to H14 are.** The authors wrote them before the gate. They are for a reference estate of about 750,000 entities (Ch. 11, 11.4), a machine of 8 cores and 32 GB, and Cosmos DB as the store. They and their measurements stay as the record against that estate. None of them is a budget for each element.

| Hypothesis | Carries over to gate 1c | Why |
|---|---|---|
| H1 structural ingest, H2 ingest of measurements | yes, to be measured again at 1 million master nodes | rates of the engine, independent of the store |
| H3 time to commit | not as stated | it names Cosmos DB; under the gate it becomes a time per store, and no store is the target |
| H4 time per step of projection, H12 from measurement to property | yes | figures of the engine; already above target at 240,000 pairs (13.6) |
| H5 from source to graph | the engine's part yes, the store's part per store | supported on memory and SQLite at the scale of the recordings only |
| H6 reads of the hot graph, H8 view of an element | yes | figures of the engine; the sizes they name are those of the old estate |
| H7 durable reads | not as stated | it names the Cosmos store; it becomes a read time per store |
| H9 memory | replaced | it bounds the hot graph only (about 100 bytes per element, met in one run), not the whole engine, which holds 5.4 GB on the estate run; the limits of 13.1 replace it |
| H10 restart | yes | measured on SQLite, with nothing specific to a store |
| H11 time of a definition edit, H14 cost of a join | yes | figures of the engine, not measured |
| H13 delay before version rows are written | no | it measures a step that no store of the prototype has |

A hypothesis is not a claim and not a result. 13.6 reports what the prototype measured against each.

## 13.2 Definitions

**Definition 13.1 (load).** This chapter calls it the *load*, to keep it apart from the workload of Ch. 7. `W = (E, ρ, Σ, f, d)` with
- `E`: the size of the estate (entities, relationships, projections);
- `ρ`: the rate of events for each source (pages and changes of the Azure resource list, the Kubernetes watch, flows of the network observer, network logs, measurements);
- `Σ`: the number of series of measurements, and their resolution;
- `f`: the share of inputs that change graph data;
- `d`: the depth of the stack, the longest path from the master in the graph space.
The reference load is the estimate of Ch. 11 (11.4). Every input in it is an assumption.

**Definition 13.2 (metrics).**

| Id | Metric | Unit |
|---|---|---|
| M1 | rate of structural input accepted before the engine pushes back | records/s per graph space |
| M2 | rate of appending samples of measurements | samples/s per machine |
| M3 | time to commit: from an evaluated commit record to a stored one | ms, percentiles |
| M4 | time per step of projection: from a commit of the master to the derived commit | s, percentiles |
| M5 | from source to graph: from receipt by the engine to the version of the master | s, percentiles |
| M6 | from measurement to property: from the input that closes a window to the derived commit | s, percentiles |
| M7 | time of a read: one element, one step of adjacency, three steps, durable element, durable scan | µs, ms |
| M8 | time of the view of an element (Def. 7.9) | ms |
| M9 | memory per entity, relationship and point of a series; stored bytes per version | bytes |
| M10 | restart: load a seal and process the rest of the log | s |
| M11 | time of a definition edit | s |
| M12 | delay before version rows are written (Ch. 11) | s |

[Level 3] The [release test](../engine/src/Sattle.Cli/Bench.Phases.cs#L115-L122) gives the 99th percentile as `p99`. Sort the times from lowest to highest. Multiply the count by 0.99 and round up to get the position. Count from one.

**Definition 13.3 (tier).** A tier is `(scale factor over the reference load, reference machine, table of targets)`. Tier 1 is the reference load. Only tier 1 has targets.

**Definition 13.4 (reference machine).** One machine of 8 cores and 32 GB for each graph space (assumption), and a Cosmos DB account with throughput that the user buys in advance for the log of the master (Ch. 11, 11.5). The authors must fix the exact machine types, regions, throughput and consistency at the first run and write them into every result. **No result is valid for this reference without them.** No run so far was on it.

**Definition 13.5 (hypothesis).** `Hn = (target, benchmark Bn, rule of refutation)`. Its status is one of `hypothesis`, `supported`, `refuted`, `inconclusive` (13.5).

**Definition 13.6 (cost of one input).** For one accepted structural input:

`cost(input) = parse + identity lookup + Σ_ops cost_op(Δ) + commit / groupSize`

`cost_op` comes from Fact 11.1. An identity lookup takes constant time in the binding set. `commit` is one batch of the store for each group of commits (Ch. 11).

## 13.3 Cost theorems

**Theorem 13.1 (a join costs in proportion to what it produces).** Let `a` and `b` have indexes by the join key. Let `d_a` and `d_b` be the largest numbers of rows of their integrals that share a key. One step of an incremental join on changes `Δa, Δb` costs `|Δa| + |Δb|` lookups in the indexes plus the number of rows that it produces. The number of rows that it produces is at most `|Δa|·d_b + |Δb|·d_a + |Δa|·|Δb|`.

The proof is relative to the rule of [budiu2023] for bilinear operators, cited in Theorem 6.1: `(a ⋈ b)^Δ = Δa ⋈ Δb + z⁻¹(I(a)) ⋈ Δb + Δa ⋈ z⁻¹(I(b))`, where `z⁻¹` delays a stream by one position.

*Proof.* Each of the three terms is a join between a change and an indexed set. An index finds the matching rows of the other side with one lookup for each row of the change. The list of the matches costs their number. For a row `y` of a change with key `κ`, the number of matches in `I(a)` is `deg_a(κ) ≤ d_a`. The sum gives the stated bounds. ∎

*Example:* a new call from a pod of `web` to `api` is one row of `Δa`. If `api` has 3 pods, the join with the `Backs` facts produces at most 3 rows. A change that touches a *hub*, an element with `d` edges, costs `Θ(d)` produced rows (Fact 11.2).

**Proposition 13.2 (grouping commits lowers the cost per commit).** Let a batch of the store with `n` versions cost `C(n) = α + β·n`. `α` is the cost for each batch and `β` is the cost for each version, for `n ≤ n_max = min(100, ⌊2 MB / size of a version⌋)` (S1, Ch. 11). Then the cost for each version `β + α/n` decreases strictly in `n` and is smallest at `n_max`. The first version of a group waits until the group is full or a deadline passes. The size of a group therefore trades time against cost.

*Proof.* With `α > 0`, `β + α/n` decreases strictly in `n`. ∎ This is proved arithmetic on a model of cost. No one measured `α` and `β`, so it is open if the model fits a store.

**Theorem 13.3 (a chain of stages).** Consider stages `1 … m` (acceptance, evaluation, commit, each step of projection) with service rates `μ_i` records each second. With bounded queues that make their producers wait, the sustained rate is at most `min_i μ_i`. With unbounded queues, a stage with an arrival rate `λ_i` that is more than `μ_i` builds a backlog at a rate of at least `λ_i − μ_i`. A projection that processes its inputs one after another has `μ ≤ 1 / s̄`. `s̄` is its mean service time for each record or group.

*Proof.* What arrives either leaves or waits. The backlog of stage `i` changes at `λ_i` minus the rate of departure, which is at least `λ_i − μ_i`. With queues that make producers wait, a producer cannot go faster than its consumer leaves. So every stage runs at most at the slowest rate. One-at-a-time processing serves one record or group at a time. Its rate of departure is therefore at most the reciprocal of the mean service time. ∎

*Consequence for H1.* 5,000 records each second through one evaluator that works one record at a time needs a mean service time of at most 200 µs for each record, with the share of commits included. More speed comes from many graphs (one for each customer and cluster, Ch. 11). It does not come from inside one projection.

**Theorem 13.4 (budgets of stacked steps add up).** Let `L = X₁ + … + X_d` with `P(X_j > q_j) ≤ ε_j`. Then `P(L > q₁ + … + q_d) ≤ ε₁ + … + ε_d`. Hence, for a stack of `d` steps: if every step meets its budget `q` at the quantile `1 − 0.01/d`, then `d·q` is a budget for the whole stack at p99. If every step meets `q` only at p99, then `d·q` is guaranteed only at the quantile `1 − 0.01·d`.

*Proof.* If `L > Σ q_j`, then at least one `X_j > q_j`. If not, the sum is at most `Σ q_j`. The union bound gives the claim. ∎

[Level 3] For four steps, suppose each step takes at most one second with probability at least 0.99. The bound guarantees that the total is at most four seconds with probability at least 0.96. The actual probability can be higher. A probability of at least 0.9975 for each step is sufficient to guarantee 0.99 for the total.

**Claim 13.5 (cost of a read of the hot graph).** Take the layout of the hot graph in the design of Ch. 11 (11.5). It has small integer handles from a table of interned ids. It has one column for each property, in fixed segments. Adjacency is a sorted base plus, for each vertex, a log of changes that only grows. Each entry has an interval of versions.
- (a) A read of one property of an element by its handle at the published base costs two array accesses, a segment and an offset. From an id, it first costs one lookup in the table: a hash of the id, and an expected constant number of probes in a table with a bounded load.
- (b) A read at a pinned version also inspects the entries of the log of that element that the system did not yet merge into the base: `O(1 + ℓ_k)` for `ℓ_k` such entries.
- (c) A scan of the neighbours of a vertex `v` at a pinned version visits `deg_base(v) + L_v` entries. It tests each one against the pinned version in constant time. `deg_base(v)` is the length of the slice of `v` in the base and `L_v` is the length of its log. If the log stays below a merge threshold `θ`, the cost is `O(deg(v) + θ)`.

These are counts on a design, and the proof is below. It is a hypothesis of gate 1c that the hot graph of the engine has this layout, and what the constants are. Measurement settles it, not proof. A read is not constant time without a condition. An element has `ℓ` edits since the last merge. A read at a version before those edits costs `ℓ` tests of entries. No constant bounds this, unless a merge threshold applies for each element.

*Proof.* (a) A handle is a dense integer. A column lives in fixed segments of 2¹⁶ elements. The value of handle `i` is at segment `⌊i / 2¹⁶⌋`, offset `i mod 2¹⁶`: two accesses. The table maps an id to its handle by hashing. With a bounded load, the expected number of probes is constant, and the hash reads the id once. (b) The base arrays never change after publication. A reader at version `r` filters the entries of the log by `from ≤ r < to`. It inspects each entry of the element once. (c) The base is sorted by `(vertex, direction, type)`. The edges of `v` are therefore one contiguous slice, which two offsets find. The system tests each entry once. It scans the log of `v` once. ∎

## 13.4 Hypotheses

All values are hypotheses. "Refuted if" follows the rule of 13.5. 13.6 has the results.

| Id | Target (tier 1) | Benchmark | Refuted if |
|---|---|---|---|
| H1 structural ingest | at least 5,000 accepted records/s per graph space; 50 versions/s steady; a burst of 2,000 versions/s for 10 minutes is worked off within 10 minutes after it ends | B1: process recorded inputs at 1, 10 and 100 times their speed; rate of acceptance, versions/s, time to work off the backlog | the sustained rate is below 5,000 records/s, or working off takes longer than 10 minutes |
| H2 ingest of measurements | at least 200,000 samples/s per machine into the ring in memory; at least 4,000 summed flow records/s into the database for time series | B2: a generator of series with the shapes seen in the recordings | either rate below target |
| H3 time to commit | p99 at most 20 ms from evaluated to stored commit record | B3: a sweep of group sizes on a real Cosmos account | p99 above 20 ms at any group size that sustains H1 |
| H4 time per step of projection | p99 at most 1 s from a commit of the master to the derived commit for linear projections; at most 5 s for joins whose touched degrees are at most 1,000 | B4: a chain of 3 stacked projections over the input of B1; per-step histograms and the end-to-end percentile (Theorem 13.4) | p99 per step above target |
| H5 from source to graph | p99 at most 2 s from receipt by the engine to the version of the master; the delays of the sources are excluded (Fact 0.1) | B5: times at receipt by the adapter and at commit | p99 above 2 s |
| H6 reads of the hot graph | one element at most 1 µs; a scan of neighbours at most 0.5 µs + 5 ns per neighbour; three steps around 10,000 elements at most 20 ms | B6: micro-benchmarks on the hot graph at the size of Ch. 11 | any median above target |
| H7 durable reads | p99 at most 10 ms for one element from the Cosmos store; a scan of 100 neighbours at most 20 ms | B7: a load test of reads | p99 above target |
| H8 view of an element | the structure at `r` joined with 1 hour of 4 series for 10,000 elements in at most 100 ms, from memory | B8: queries of Def. 7.9 inside the hour kept in memory | above 100 ms |
| H9 memory | hot graph at most 400 MB for 750,000 entities and 2.5 million relationships, without the ring of measurements and the look-back of `Series` | B9: memory after loading, at scale factors 1, 4 and 16 | above 400 MB at tier 1 |
| H10 restart | load a seal and process 1 hour of log in at most 60 s | B10: stop and start the engine during B1 | above 60 s |
| H11 time of a definition edit | grows linearly in the number of retained inputs of the affected projection, with a measured slope | B11: definition edits at 1, 4 and 16 times the retained inputs | growth faster than linear |
| H12 from measurement to property | p99 at most 1 s from the input that closes a window to the derived commit, for a threshold; the same as a linear step of H4, because a threshold reads closed records once each, as a step of H4 does (as an operator it keeps state per key, Ch. 6) | B12: a threshold projection over series of latency, with and without hysteresis | p99 above 1 s |
| H13 delay before version rows | p99 at most 5 s at steady load | B13 | p99 above 5 s |
| H14 cost of a join against the degree of a hub | time per change grows linearly in the matched degree (Theorem 13.1), with a slope within a factor of 2 over degrees 10 to 100,000 | B14: synthetic hubs and the first ten real projections | slope outside the factor, or faster than linear |

Two comparisons have no target. One would run standard queries of streaming systems ([nexmark]) on this engine and on two incremental view engines, for the operators that all three have. The other would run a standard stream of updates of a social network ([erling2015]) against the hot graph and two graph databases. No one has run either of them. The authors make no claim of superiority before results exist on fair hardware and settings.

## 13.5 Method

- **The harness is deterministic.** Generators have fixed seeds. Inputs come from the recordings where possible. The project keeps the harness and the results.
- **Runs.** A warm-up, then at least 10 independent runs for each configuration. The report has: the median, p50, p99, the 95 percent confidence interval of the median across runs, and the variance.
- **Rule of decision.** A target of time or size is *supported* iff the reported statistic is at or below the target in every run. It is *refuted* iff the median run is above the target. Otherwise it is *inconclusive*. A target of rate is supported iff the lower bound of the 95 percent interval is at or above the target. It is refuted iff the upper bound is below the target. Otherwise it is inconclusive.
- [Level 3] Apply each result only to the measured store, machine and load. A test on the local Cosmos emulator gives no result for a cloud account. The logs do not separate the effect of other work on the machine.
- **What is recorded.** The machine, the build of the engine and the load that the test used.
- **Separate causes.** Benchmarks of the hot plane run without a store, so that the store is not part of H4, H6 and H8. B3 must run against a real Cosmos account, because the emulator does not count costs.

## 13.6 Results

[Level 2] The earlier tests used an Apple M1 Max with ten cores and 64 gigabytes of memory. Other work ran at the same time. The tests used memory, SQLite or the local Cosmos emulator. H5, H7, H8 and H10 include repeated measurements. The [original reports](evidence/) give the sample size for each configuration.

| Id | Status under the rule of 13.5 | Measured |
|---|---|---|
| H1 | met in one run, not supported | about 67,000 records/s on the real recording (243,457 records in 3.6 s, with an early engine that read fewer kinds of record), in memory; 3.6 million flow rows/s at the size of the estate, generation of the rows included. Burst and working off not measured. The transport of the test environment delivers about 125 events/s (Ch. 10, 10.6) |
| H2 | met in one run, not supported | 7.84 million samples/s into the ring in memory. The part for the database of time series is not built |
| H3 | not tested on Cosmos; met locally | p99 0.079 ms in memory, 4.31 ms on SQLite |
| H4 | met in one run for two graphs at 5,000 pairs; not met in one run at 240,000 pairs; no stack of 3 steps | p99 62.3 ms; at 240,000 pairs the first window closes in 9.0 s and windows 1 to 3 in 1.5 to 1.7 s each (4 windows), above 1 s |
| H5 | [Level 2] The engine met the limit on the laptop with both stores. This measurement excludes window closes. | For records that changed the master graph, the median of the 99th percentiles was [1.111 milliseconds in memory](evidence/perf-h5-memory-head6-paper.txt) and [23.5 milliseconds on SQLite](evidence/perf-h5-sqlite-head6-paper.txt). The highest values for the 99th percentile were 2.813 and 25.9 milliseconds respectively. |
| H6 | met in one run for one element and for one step | 250 to 410 ns for one element and 230 to 270 ns for 6 neighbours with the second layout (two runs); 20 ns and 109 ns with the reference structure. Three steps and the size of 2.25 million relationships not measured |
| H7 | [Level 2] No result for a real account. The emulator exceeded the 10 millisecond target in the first set. The second set was inconclusive. | The median of the 99th percentiles was [22.5 milliseconds](evidence/perf-h7-orch.txt#L46) in the first set. The [later summary](ch14-evaluation.md#L140) gives 6.55 milliseconds with a maximum of 31 milliseconds. The cause of the difference is unknown. |
| H8 | [Level 2] All ten [view tests](evidence/perf-h8-head6-paper.txt) met the limit of 100 milliseconds in memory. | For 10,000 elements with four series and 60 windows, the median was 29.5 milliseconds. The times were between 16.7 and 41.1 milliseconds. |
| H9 | met in one run for the hot graph, not supported | 337 MB against 400 MB, with the second layout; the reference structure took 2,395 MB. The memory of the whole engine at the size of the estate is 2.5 GB after the structure and 5.4 GB at the end, outside the scope of H9 |
| H10 | [Level 2] After a clean stop, the SQLite tests with a seal met the limit in ten runs per duration. Without a seal, only three runs per duration are available in `head6`. | For 1.2 and 4.1 hours of repeated input, the median times with a seal were [7.348](evidence/perf-h10-1h-seal-head6-paper.txt) and [7.416 seconds](evidence/perf-h10-4h-seal-head6-paper.txt). Without a seal they were [7.107](evidence/perf-h10-1h-noseal-head6-paper.txt) and [17.4 seconds](evidence/perf-h10-4h-noseal-head6-paper.txt). |
| H12 | as H4 | p99 62.3 ms at 5,000 series; 1.5 to 1.7 s per close at 240,000 pairs |
| H11, H13, H14 | not measured, or not applicable | `Join` is built and its cost not measured; H13 does not apply, because the stores of the prototype write version rows inside the commit |

**Speed of evaluation.** The program that evaluates expressions on many rows at once handles 17.0 million rows each second. A loop that a person wrote for the same computation handles 47.5 million (the loop is 2.8 times faster). The program uses 1.8 bytes for each row. The close of one window takes 29.2 ms at p50 and 62.3 ms at p99.

[Level 2] The [ten-run rule](#135-method) excludes the two H10 sets with three runs each. The tests with a seal used matching builds and repeated one recording. The later [process restart tests](../EVIDENCE.md#engine-tests) checked recovery after an interruption. They do not give a restart time at one million nodes.

## 13.7 What the prototype does differently

- [Level 2] The benchmarks use the program clock and memory counters. The number of runs varies. For example, H10 used ten restarts per duration with a seal and three per duration without a seal.
- **Load.** The synthetic load has 1,000 pods, 5,000 pairs of pods and 100 services. The run at the size of the estate has 150,000 pods, 30,000 services, 300,000 Azure resources, 240,000 active pairs of pods, 1 million flow rows for each window of 60 s, and 4 windows. It is one run and not a distribution, so it has no p99.
- **H4 and H12** were measured with one advance of logical time. It closes windows of the master graph and commits the derived graph. It is not a stack of three steps. At the size of the estate, a close takes 1.5 to 1.7 s. This is above the target of 1 s. The plan still keeps up with a window of 60 s on one thread. The health model of Ch. 7 (7.4) was, in its earlier form, a stack of four projections. No one measured its time for each step.
- **The earlier health model in the last sets of H5 and H10.** The benchmarks load the definitions that the project keeps. They do not load the local names of the real cluster that the processing of a recording adds. In the last sets, those definitions bind the health model to invented names. On the real recording, the health graphs are therefore almost empty there (3 signals, not 12). The earlier sets ran the whole model and are also inside the targets. The statuses do not depend on it.
- **Hot graph.** It is different from the design of Ch. 11 (11.5). Adjacency is a linked list for each entity, so a removal costs time in proportion to the degree. The interface takes and returns strings, so a read assembles the element from columns (250 to 410 ns).

## Six graphs over 101 minutes

[Level 2] The [five full reports from 19 November 2026](../research/phase-0/runtime.md#scale-evidence) used 13 graphs and 8,159,533 synthetic records each.
The master graph had 1,814,696 entities.
Live memory was 7.670 to 7.691 gigabytes.
At 43.72 to 47.79 microseconds per record, every run exceeded the processor limit.
Only nine closes followed the first populated window in each run.
The [original logs](../research/phase-0/evidence/scale/) do not identify the exact binaries.

[Level 2] On 13 December 2026 the [first test](../EVIDENCE.md#first-phase-4-scale-test) and [repeat](../EVIDENCE.md#phase-4-scale-result) used six graphs.
The generator requested one million nodes and 101 minutes of synthetic data.
Both tests admitted 74,320,054 records from seven files. No record was late, skipped, rejected or unbound.
The master graph had 1,914,879 entities and 2,191,573 relationships.
The counts, revisions, window counts and state digest agreed across both runs.

| Measurement | First build | Repeat at `a3de1c4` | Release limit |
| --- | ---: | ---: | ---: |
| Live memory after compaction, bytes | 8,070,614,200 | 5,915,009,408 | 8,000,000,000 |
| Peak resident memory through process exit, bytes | 10,911,924,224 | 7,821,705,216 | 12,000,000,000 |
| Processor time per record during replay, microseconds | 13.76 | 12.50 | 37 |
| 99th percentile of all 103 closes, seconds | 7.433 | 4.369 | 5 |
| First populated window, seconds | 37.528 | 22.642 | No separate limit |
| 99th percentile of the next 100 closes, seconds | 6.199 | 4.194 | No separate limit |

[Level 2] Use the [commands and expected digests](../EVIDENCE.md#repeat-the-scale-test) at `a3de1c4`.
Compare the [admission and replay logs](../research/release/scale/).
Divide the process time for replay by the admitted record count. Use the operating system log for peak resident memory.
The 103 closes include two before the first populated window. Sort the times from shortest to longest. The 102nd value gives the 99th percentile.

[Level 2] The [repeat](../EVIDENCE.md#repeated-values) stored consecutive equal values once.
Both tests limited graph preparation to four workers.
The starting load averages for one minute were 86.80 and 9.63.
These two runs cannot separate the effect of the software change from the effect of other work.
One run per build gives no reliable estimate for future window closes.
The test measured local replay without Canvas. It gives no user latency or live Azure performance result.
