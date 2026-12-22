# What can a static rule discover?

Phase 1 · 12 December 2026 · [Research index](../README.md)

**Static rules can give useful facts with clear limits.** They cannot always show how an unfamiliar workload operates or how well it serves its users. Records from Azure are not always sufficient.

For example, keep all the records in Azure the same. After the last response, a browser can show the result immediately or five seconds later. No rule can find this difference in the records.

## Present result

We compared 20 pairs of possible worlds. The two worlds of a pair have different correct answers.

| Pairs | At b48a6af | On main |
| ---: | --- | --- |
| 10 | The records are the same before and after conversion. | The records are still the same. No rule can separate the two worlds. |
| 8 | The conversion lost the difference. | Six pairs give different records. In the other two pairs, one query result is incomplete. The collector rejects that poll. |
| 2 | The records are different before and after conversion. | The records are still different. |

At b48a6af, a pod that replaced a pod with the same name lost its UID in the graph. It kept `ready=true`. On main, the graph shows [the new pod with its own identity](pairs.md#when-a-replacement-loses-its-uid-in-the-graph).

There are three reasons to give no answer. Each reason needs a different correction.

| Reason | Example | What helps |
| --- | --- | --- |
| No instrument recorded the difference. | A broker reports two deliveries. The counts stay the same if the two consumers exchange their orders. | A record that connects each order to its consumer. |
| The collector lost the difference. | A query result with a warning about missing rows gave the same records as a full result. | Keep the status, the coverage and the source of each result. The collector now rejects an incomplete result. |
| A rule changed the meaning. | Two pods with the same name have different UIDs. The rule used only the name. | Check the identity, the conflict and the withdrawal at each cut. The rule now uses the UID. |

**Open question.** We do not know how frequently an unfamiliar deployment has sufficient records for a useful answer. We also do not know the delay and the cost. The test in Azure did not run.

## Reports

1. [Claims](claims.md) gives eleven questions. It shows if records can answer them, and which evidence is necessary.
2. [Sources](sources.md) follows each field from the source to the record.
3. [Pairs](pairs.md) gives the 20 comparisons and the test of the pod replacement.
4. [Time](time.md) gives the correct answers at 18 cuts, with duplicates, corrections, withdrawals and losses.
5. [Sample](sample.md) examines the AKS Store sample. Its admin page shows `Completed` for a status that the worker writes for `Processing`. Thus this status does not show a delivery.
6. [Experiment](experiment.md) and [protocol](protocol.md) specify a field test with withheld answers. We wrote them before a measurement. Do not change them.

## Public reproduction

From the repository root, run these commands with Python 3.15.3. They use only files in Git and the standard library.

```sh
set -e
for check in blinding cuts pairs scoring
do
  python3 -B "research/phase-1/evidence/$check.py"
done
```

To get the original results, use a copy of b48a6af. The check `observations.py` operates only in this copy. The present collector adds one gap record to the same recordings.

```sh
d=$(mktemp -d)
git archive b48a6af lab/collector research/phase-1 | tar -x -C "$d"
(cd -P "$d" && python3 -B research/phase-1/evidence/pairs.py)
(cd -P "$d" && python3 -B research/phase-1/evidence/observations.py)
```

The [collector guide](../../lab/collector/README.md#native-kubernetes-and-network-replay) gives the commands for the replay with the engine.

## Remaining limits

* An old recording needs a new conversion and a new replay before its graph can use the UID.
* A flow record without a UID, an explicit direction or a valid address cannot establish a call.
* The collector reads an ordered recording that has an end. It cannot recover an event that no source recorded.
* The collector cannot give a sequence to unrelated resource versions.
* If a producer stops without an error message, the collector cannot guarantee full coverage.
* A loss marker shows a possible gap. It does not identify each event that is missing.
* All the pairs are small synthetic examples. They do not give an error rate for a real deployment.
