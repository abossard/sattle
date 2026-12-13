# What can a platform observation establish?

[3] A graph can show a supported relationship between two resources. It can also show a measurement that exceeds an operator's threshold. To show that a user received a correct result on time, the system needs evidence of the result at the user boundary. The [paired workloads](../research/phase-1/pairs.md) separate these claims.

## One test with a known answer

[1] In [the first recorded event](../lab/collector/recordings/app-metrics.ndjson#L1), use partition 0, sequence 3338, record 0. Azure Monitor supplied a processor total of 2,401,268 for two samples of one resource. The 60 s interval started at 09:39 UTC on 25 November 2026. The arithmetic mean was 1,200,634 nanocores.

[3] Follow the [conversion, two projections and inspector](../research/phase-3/README.md#from-the-source-to-the-signal). The first graph relates a Resource to its Reading. The next graph compares the mean with a test threshold of 1,200,000. The result is Unhealthy for that test. The investigator supplied the threshold. No field identifies a caller or a receiver. Keep the service dependency and user outcome unknown. The changed totals and withdrawals in the [controls](../research/phase-3/controls.md) are test inputs.

[1] The [independent local comparison](../research/release/evaluation/projection/README.md) used synthetic inputs.
A virtual network tuple did not identify the receiving controller.
The inventory and connection evidence together supported one transport link.
In separate Application Insights and OpenTelemetry runs, a matching server span supported one receiver.
After withdrawal, the deadline answer was unknown. Changing only the independent receiver label produced an incorrect answer.
The [queue control](../research/release/evaluation/queue/README.md#two-possible-insertion-histories) gives a second limit.
Two histories have identical final documents and broker events. The document associated with the failed acknowledgement differs.

[1] The [recorded request test](../lab/discovery/azure/README.md#recorded-requests) retained 11 distinct server observations from 18 rows.
No item supplied the identifiers to match a calling span. All 11 reported success.
In a separate [test with the actual store front end](../research/release/evaluation/client/README.md),
a simulated HTTP 200 still displayed a success message. The specified checkout objective requires 201.
A server result, a user interface message and a validated purchase are three different observations.

[1] In a [second assisted test](../research/release/evaluation/projection/README.md#alternate-receivers), the rules matched all 100 positive receipts after 50 receiver changes.
The other 100 operations had no independent receiver evidence available to the rules.
The rules gave no negative answers. Coverage was 50%.
Without the span link, all 200 answers were unknown.

## What is established

[3] Let O map a possible workload history to the permitted observations at a cut. Let q give the true answer for a specified subject and time interval. A deterministic calculation f can give the correct answer for every history only if

`O(a) = O(b) ⇒ q(a) = q(b)`.

For equal inputs, f gives equal outputs. Thus different required answers for one input refute the claim. Conversely, if all answers in each set of histories with the same observations agree, assign that answer to the observed value. This defines a function on possible inputs. It gives no construction cost, language guarantee or success rate.

[3] Consider two clients with the same Azure request and response history. One client shows the result immediately. The other stops before it shows the result. The two clients can have different user latency with the same platform observations. No correction to graph calculation can supply that missing client event. A receipt at the destination can establish receipt of one operation if the identities and time agree. It cannot by itself establish the effect of removing a service. See [the eleven claim contracts](../research/phase-1/claims.md#claim-table).

## Recalculation and inspection

[3] Use the [general model](../research/phase-2/model.md). At a cut, identify each item by its scope, key and incarnation. Apply the source version order. Keep conflicting maximal versions. For each observation, keep its event interval, arrival time, receipt and applicable coverage. For each rule, keep the version and all changing inputs. A graph revision selects the state after a patch. Different supports can give the same revision.

For finite signed collections A and B, write Δ for the new collection minus the old collection. For a join on fixed keys, distribute the product over the sum to get

`Δ(A ⋈ B) = (ΔA ⋈ B) + (A ⋈ ΔB) + (ΔA ⋈ ΔB)`.

The last term is necessary if both inputs can change together. For an aggregate, compare the old and new values for each affected group. Keep group presence separate from a zero sum. For a traversal, also examine paths that no longer exist. A change of identity can move a contribution from one group to another. If each operator gives its exact difference and the graph of operators has no cycle, induction in dependency order gives the exact result at each output. This argument requires representable arithmetic, complete input changes and equivalent clocks and policies. It does not prove that an implementation meets the conditions.

[2] A bound on one event time does not close every join. In [the two-row example](../research/phase-2/runtime.md#a-window-keyed-by-one-side-of-a-join), the window for A ends at 60 s. Adding 240 s gives 300 s. B can still change until 360 s. At the original revision, a withdrawal at 300 s removed the joined row and left the total. Both evaluators agreed. The independent answer was an empty group.

[3] Apply the [release rules](../research/release/rules.md) at every common cut. Compare a graph derived from all valid evidence, a graph derived from admitted rows, each actual delivery and an independent workload result separately. An update to support can require a new explanation without a new graph edit. A graph digest alone cannot identify all future answers.

## Relation to earlier work

* [DBSP](https://arxiv.org/abs/2203.16684) gives a method for incremental calculation on streams. [Differential dataflow](https://www.microsoft.com/en-us/research/publication/differential-dataflow/) supports changes in iterative calculations. Sattle must check the corresponding difference at each typed graph boundary.
* [Lack and Sobociński](https://www.numdam.org/item/ITA_2005__39_3_511_0/) give structural conditions for graph rewriting. Sattle uses explicit previous values and additional relationship constraints. Check each intermediate graph before combining patches.
* [The Dataflow Model](https://research.google/pubs/the-dataflow-model-a-practical-approach-to-balancing-correctness-latency-and-cost-in-massive-scale-unbounded-out-of-order-data-processing/) separates event time from processing and publication choices. In Sattle the arrival limit of a port and the validity of a claim need separate evidence.
* [Dapper](https://static.googleusercontent.com/media/research.google.com/en//archive/papers/dapper-2010-1.pdf) uses trace instrumentation. [Chen and colleagues](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/orion.pdf) compare dependency discovery with independent evidence. The generic Sattle test excludes application changes and scores transport and receipt separately.
* [Buneman, Khanna and Tan](https://www.pure.ed.ac.uk/ws/portalfiles/portal/16509989/Why_and_Where_A_Characterization_of_Data_Provenance.pdf) distinguish the reason for a result from the location of the source data. In Sattle a creation rule can explain an entity while a different rule supplies one property.

[3] The contribution under test is a common inspection procedure for versioned graph changes, corrections, property sources and the limits of cloud observations. The [counterexamples](../research/phase-2/README.md#discrepancies-and-proposed-decisions) identify where a correct calculation or a matching graph is insufficient. These results do not establish priority for the underlying algorithms.

## Proofs and measurements

[2] The [statement locations](../research/phase-0/evidence/claims.csv) distinguish three sets. Of 114 entries in the [original table](inventory.md#the-table), 80 have matching headings at 5ea2db8. For 34, use `1f1970e^`. Twelve more results in the earlier language chapter are outside that table. The [core](core/) has 42 numbered results and 42 proof blocks. Check the generation, kind and number together. Reused numbers do not imply the same statement. The [premises](../research/phase-0/science.md#premises-that-survive-a-change-of-implementation) limit each application. Counting proofs cannot establish that they are valid.

[2] The [five full reports](../research/phase-0/runtime.md#scale-evidence) each used 8,159,533 records. The generator counted 1,000,006 items. The master had 1,814,696 entities. The reports used 13 graphs. Live managed memory was 7.670 to 7.691 GB. Processor time was 43.72 to 47.79 μs per record, above the 37 μs target in every run. The first populated close took 62.071 to 106.060 s. Each run then had nine closes. Their maxima ranged from 4.531 to 10.073 s. These runs do not establish a population percentile or performance for the six current graphs.

[2] The [new historical replays](../research/release/scale/report.md) used the first archived version with the timing option. They reproduced the digest and the results of all 13 graphs with one and four workers. Both exceeded the processor and peak memory limits. Differences in load prevent attribution to the number of workers.

[2] At [bd4fbc5f](../research/release/scale/bd4fbc5f/README.md), the six-graph replay kept the correction records through the final memory measurement.
The two ten-minute inputs had the same 8,966,501 records.
Live managed memory was 7.46 GB. Processor time was 20.27 and 19.64 μs per record.
The first populated window took 33.394 and 26.901 s. The maxima for the next nine were 6.407 and 5.787 s.
The 5 s limit gave warnings. The earlier [101-minute input](../research/release/scale/1381a4b3/README.md#101-minutes) exhausted the managed heap during admission.
The sample gives no bound for continuous operation.

## What is open

[2] Start at the [implementation baseline](../research/release/baseline.md). Follow the [historical commands](../research/phase-2/README.md#reproduce-by-question) on the specified versions. The historical tests can pass when a fault occurs. Use the [current evidence index](../EVIDENCE.md#implementation) for candidate results and missing checks.

[3] The [independent study](../research/phase-1/protocol.md) requires a separate witness for each operation and each effect. Match receivers before selection of the test trials. Keep failed trials and missing results in the count. The known sample can test utility for that sample. A claim about an unfamiliar workload needs a separate workload selected after the rules are fixed. No field result is available.


## How to repeat the measurement

[2] Use a full checkout at the revision under test. The [offline checks](../research/release/README.md) build the actual engine, check each definition and compare each original input digest. The [test oracle](../research/phase-3/evidence/oracle.py) calculates the first 16 results without calling the engine or the reference evaluator. The [additional inputs](../research/release/measurement.py) check corrections, different grain, multiple readings and conflicting evidence.

[3] Read the [core arguments](core/README.md) with the [original inventory](inventory.md), [historical evaluation](ch14-evaluation.md) and [references](references.md). The [previous paper entry point](https://github.com/abossard/sattle/blob/28833115d5eb27fa849842e956d37daa88b34127/paper/README.md) gives the earlier interpretation. The [charter](../CHARTER.md) specifies the remaining empirical questions.
