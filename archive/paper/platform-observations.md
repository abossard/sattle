# What can Sattle establish from platform observations?

[Level 3] Static rules can show that a measurement exceeded a threshold.
They cannot always show that a user got the correct result on time.
Two workloads can give the same platform observations and different [user outcomes](../../research/phase-1/pairs.md).

[Level 3] The Sattle model connects a claim to a graph revision, its supporting rules and records, and gaps in the evidence.
We check the calculation, the changes a reader receives and the claim about the workload separately.
The [evidence index](../../EVIDENCE.md) gives the results and their limits.

## One recorded minute

[Level 2] Use the [first Azure Monitor record](../../lab/collector/recordings/app-metrics.ndjson#L1) in `eventhub:metrics/0/3338`.
The minute started at 09:39 on 25 November 2026, Coordinated Universal Time.
The [test oracle](../../research/phase-3/expected.md#source-and-scope) uses the recorded total and count.
The arithmetic mean was 2,401,268 ÷ 2 = **1,200,634 nanocores**.

[Level 3] The [first projection](../../research/release/definitions/minute.ingest.gkql.json) connects the resource to the reading in the master graph.
The [second projection](../../research/release/definitions/minute.policy.gkql.json) compares the mean with 1,200,000 nanocores.
The investigator chose this threshold after reading the record.
The result is `Unhealthy` for this measurement. The record identifies no service call or user outcome.

[Level 1] The [release replay](../../research/release/measurement.py) checked 35 cuts across 17 inputs.
The test applied the patches to each previous graph and compared the results with the snapshots and expected elements.
The correction, withdrawal and loss were test inputs.
In [Canvas](../../EVIDENCE.md#phase-4-browser-checks), the result changed from `Unhealthy` to `Unknown` while a late correction was pending.
After recalculation it was `Healthy`. A later withdrawal removed the result.
A separate gap left the supported result visible with a warning.

[Level 2] To repeat the check, use the [build and browser commands](../../EVIDENCE.md#phase-4-browser-checks) on a clean copy of `a3de1c4`.
Compare the [earlier engine](../../research/phase-3/README.md#changes-at-each-cut) separately.
It could keep the previous result after a late withdrawal.
A correction outside the [poll overlap](../../EVIDENCE.md#collector) can still stop at the collector.

## What is established

[Level 3] Fix a subject, an interval and a cut in the history.
Let O give the permitted observations and q give the correct answer for each possible history.
An exact answer from O exists if and only if

`O(a) = O(b) ⇒ q(a) = q(b)` for all permitted histories a and b.

A deterministic rule gives one answer for equal inputs.
Conversely, if all histories with the same observations agree, assign that answer to those observations.
This [proof](../../research/phase-1/claims.md#information-test) gives no cost or success rate.
For example, a client can delay display by five seconds after the last response.
Without a further signal, Azure sees the same events. The user sees a different delay.

### When incremental calculation agrees with recalculation

[Level 3] In the [model](../../research/phase-2/model.md), a cut specifies the available evidence and logical time.
An observation identifies its source, subject and event interval. A replacement can reuse a name but has a different identity.
Keep the source version, receipt, conflicts and coverage.
Compare calculations at common cuts with the same rules and policies.
Distinguish the records that the engine admitted from all applicable evidence.
If you change the batch size, compare only the cuts that both runs reach. Check each publication separately.
Reorder changes only if they have the same combined effect in both orders.

[Level 3] A projection makes a graph that can supply the next projection.
A traversal follows relationships. An aggregate combines values in a group.
For finite collections A and B with integer row weights, let Δ give the new weights minus the old weights.
For a join on fixed keys, multiplication distributes over addition.

`Δ(A ⋈ B) = (ΔA ⋈ B) + (A ⋈ ΔB) + (ΔA ⋈ ΔB)`

The last term accounts for simultaneous changes.
If each operator gives the exact change, apply this condition in dependency order to get the exact output change.
This [argument](../../paper/core/ch07-requirements-on-a-projection-language.md#74-what-follows) requires a calculation without cycles, complete input changes and arithmetic without overflow.
For a window, include changes from every input that can affect it.

[Level 2] At `69ddfcd`, an [independent calculation](../../research/phase-2/runtime.md#a-positive-bounded-result) agreed at 2,550 batch boundaries for one entity.
In a [two-row join](../../research/phase-2/runtime.md#a-window-keyed-by-one-side-of-a-join), the engine and reference evaluator both kept a total after a withdrawal.
The remaining rows gave no pair. Agreement between the two programs missed this fault.

[Level 3] A [patch](../../paper/core/ch04-one-change-algebra.md) specifies edits from one graph revision to the next.
Check the base revision and each previous value. Apply the complete sequence in order.
Two sets of records can support the same result. Check [lineage and coverage](../../research/phase-2/publication.md) separately.
For recovery, compare the result after the same subsequent withdrawal in both runs.

## What was measured

| Evidence | Result and limit |
| --- | --- |
| [Level 2] [Synthetic graph replay](../../paper/ch13-performance.md#six-graphs-over-101-minutes) | One run at `a3de1c4` met four release limits. The 99th percentile for 103 window closes was 4.369 seconds. The first populated window took 22.642 seconds. |
| [Level 2] [Synthetic transport test](../../research/release/evaluation/projection/README.md#remove-one-source-at-a-time) | Kubernetes inventory and a Hubble record supported one transport edge. The application receiver was unknown. |
| [Level 2] [Synthetic receiver test](../../research/release/evaluation/projection/README.md#alternate-receivers) | With matching application records, the rules identified the receiver for all 100 delivered requests. They gave no answer for 100 requests without receipt. Without a common link, all 200 were unknown. |
| [Level 1] [Local order test](../../research/release/evaluation/queue/README.md#local-order-delivery-on-14-december-2026) | With the consumer paused, the order service returned status 201. The database had no order. After the consumer resumed, it held one order. |

## What is open

[Level 2] The local order test used four containers and a synthetic order.
A [separate synthetic control](../../research/release/evaluation/queue/test_calibrate.py#L49-L62) constructed [two histories](../../research/release/evaluation/queue/README.md#two-possible-insertion-histories) with identical broker records and final documents.
In that control, the failed acknowledgement follows a different insertion in each history.

[Level 2] The transport and receiver results describe graph content. In [nine test conditions](../../EVIDENCE.md#phase-5-decision), at least one publication missed its deadline.

[Level 3] The [registered Azure comparison](../../research/phase-1/protocol.md#before-field-measurement) requires independent evidence that links each delivery to its writer, committed document and acknowledgement.
[Calibration is blocked](../../EVIDENCE.md#phase-5-decision). There is no field score for discovery, health, quality or latency.
A result for the known sample would still leave performance on an unfamiliar workload open.

## Related work

- [Budiu and colleagues](https://arxiv.org/abs/2203.16684) give rules for incremental view maintenance. [Differential dataflow](https://www.microsoft.com/en-us/research/wp-content/uploads/2013/01/differentialdataflow.pdf) handles changes in iterative calculations. Sattle compares graph changes at common cuts.
- [Hidaka and colleagues](https://doi.org/10.1145/1863543.1863573) study graph transformations in both directions. The [Sattle calculation](../../paper/core/ch08-derived-results-limits-related-work.md#85-related-work) follows projections from inputs to outputs.
- [Green, Karvounarakis and Tannen](https://doi.org/10.1145/1265530.1265535) describe how records combine to support a result. [Akidau and colleagues](https://www.vldb.org/pvldb/vol14/p3135-begoli.pdf) distinguish guarantees about progress from estimates. The [model](../../research/phase-2/model.md#what-was-borrowed-and-what-was-checked) keeps support and time separate.
- [vPath](https://www.usenix.org/legacy/events/usenix09/tech/full_papers/tak/tak_html/index.html) uses information about execution and communication to identify dependencies. Sattle tests which [cloud observations](../../research/phase-1/sources.md) distinguish network forwarding from application receipt.

## How to read

[Level 3] Use the [core paper](../../paper/core/README.md) for definitions and proofs.
Use the [statement inventory](../../paper/inventory.md) to find an earlier statement by version, kind and number.
The [earlier evaluation](../../paper/ch14-evaluation.md) and [artifact appendix](../../paper/appendix-artifact.md) describe the prototype.
See the [Sattle glossary](../../GLOSSARY.md) for current terms and the [references](../../paper/references.md) for earlier sources.
