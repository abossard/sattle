# Research

This folder has the reports and the tests that led to the present product. The folders `phase-0` to `phase-3` are the steps of the research. The folder `release` has the results of the work after Phase 3.

Start with the [evidence index](../EVIDENCE.md) to find the present claims.

Most reports describe an earlier commit. The first lines name the commit and show what is corrected.

| Folder | Question | Answer |
| --- | --- | --- |
| [phase-0](phase-0/observations.md) | What do the records of a real platform show? | One network event can have two different reports. It gives no evidence that an application operated correctly. |
| [phase-1](phase-1/README.md) | What can a static rule discover without knowledge of the workload? | It can give useful facts. Ten pairs of worlds have the same records and different correct answers. |
| [phase-2](phase-2/README.md) | Can the graph, its explanation and its history be incorrect? | Yes. The tests found faults in the calculation, the lineage and the restart. Most of them are corrected. |
| [phase-3](phase-3/README.md) | Can a person follow one Azure record to a health state? | Yes, with the recording and the rules. The engine and an independent calculation agreed at 16 cuts. |
| [release](release/evaluation/README.md) | Does the present product keep these results? | The checks use the same measurement at 35 cuts, a synthetic graph with 1.9 million nodes (one million requested) and one order in a small shop. |

No test used an unfamiliar workload in Azure. The [protocol](phase-1/protocol.md) for that test is ready, but the test did not run.

## Files that present checks use

Do not change these files without a new check:

* [Selected network reports](phase-0/observations.md#one-network-event-has-several-observers) and their [count script](phase-0/evidence/flow-counts.py).
* The [original scale logs](phase-0/evidence/scale/) and the [later scale logs](release/scale/). [One report](phase-0/runtime.md#scale-evidence) explains the original logs.
* The [list of sample images](phase-1/sample-images.json). The [client check](release/evaluation/client/README.md) compares its digest.
* The [inputs and results of Phase 3](phase-3/evidence/). The [present measurement check](release/measurement.py) reads them. The knowledge graph uses the [expected results](phase-3/expected.md).
* The [rules of the measurement](release/definitions/). An engine test also reads them.
* The [record of the paused queue](release/evaluation/queue/README.md). The [paused order experiment](release/evaluation/paused-order/README.md) and the [knowledge graph](../knowledge-graph/README.md) use it.
