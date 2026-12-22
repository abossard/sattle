# Which pod did the operator see?

12 December 2026 · [Test inputs and checks](evidence/pods.py) · [Reproduce](#reproduction)

This report describes tests of commit [69ddfcd](https://github.com/abossard/sattle/commit/69ddfcd3a942d6b71f576aaf36e5589b995f58e7). The source links use that commit. **Later work corrected all the faults in this report.** The first table gives the present tests.

**An empty graph between two pods does not show that the service stopped.** One complete list removes the old pod and adds the new pod. At 69ddfcd, these two changes could be in different revisions. A reader could see an empty graph between them. No source observed an empty list.

## Present state

| Finding | State | Present test |
| --- | --- | --- |
| [One list gives an empty intermediate graph](#batch-threshold-and-receipt-groups) | Corrected | `test_a_complete_relist_gives_one_identified_group` in the [replacement tests](../../lab/collector/test_replacement_replay.py) and `A_partial_receipt_cannot_remove_the_previous_item` in the [lineage tests](../../engine/tests/Sattle.Tests/LineageTests.cs) |
| [A complete list without a change leaves no record](#counterexamples-beyond-replacement) | Corrected | The same collector test |
| [A missing delivery gives no gap](#counterexamples-beyond-replacement) | Corrected | `test_missing_positions_give_a_gap` in the [replacement tests](../../lab/collector/test_replacement_replay.py) |
| [The producer drops an event without a report](#counterexamples-beyond-replacement) | Corrected | `a refusal in an empty batch keeps the unsent suffix for retry` in the [capture tests](../../lab/tests/capture.test.mjs) |
| [The first of two different values wins](#counterexamples-beyond-replacement) | Corrected | `test_disputed_versions_are_independent_of_delivery_order` in the [replacement tests](../../lab/collector/test_replacement_replay.py) |
| [The owner of a pod is only a name](#counterexamples-beyond-replacement) | Corrected | `test_controller_identity_and_selection` in the [mapping tests](../../lab/collector/test_capture.py) |
| [A file name changes the result](#counterexamples-beyond-replacement) | Corrected | `test_a_file_name_cannot_order_a_flow_and_a_replacement` in the [replacement tests](../../lab/collector/test_replacement_replay.py) |
| [A gap without a scope has no effect](#counterexamples-beyond-replacement) | Corrected | `test_unknown_scope_invalidates_bindings` in the same file |

## Five identical inputs to two releases

All the histories start with a Ready pod. It has the name p and the UID u in cluster c. The new pod has the same name and the UID v. It is also Ready. The complete list occurs after an interrupted watch.

In the table, the arrow separates two patches. "No UID" shows a pod that lost its UID and stayed Ready.

| Input | b48a6af, one record in each batch | b48a6af, threshold 50 | 69ddfcd, one record in each batch | 69ddfcd, threshold 50 |
| --- | --- | --- | --- | --- |
| Original test | u → no UID | no UID | u → empty → v | v |
| Explicit deletion | u → empty → v | v | u → empty → v | v |
| Complete list with a scope | u → no UID | no UID | u → empty → v | v |
| Interrupted list with a scope | u → no UID | no UID | u | u |
| Complete list without a pod | u | u | u → empty | no patch |

* The 20 replays had no rejected record. Each result without a UID had one property conflict.
* The [original test inputs of b48a6af](https://github.com/abossard/sattle/blob/b48a6af9349a45ef8b2230cb11e7df0b88015cea/research/phase-1/evidence/pairs.py#L140) and [69ddfcd](../phase-1/evidence/pairs.py#L147) are different. This test gave each input to both releases.
* The two old results had the [published digests](../phase-1/pairs.md#when-a-replacement-loses-its-uid-in-the-graph).
* At 69ddfcd, the three histories that end with v had the same digest. It was `aee73a9db2f68495ac802c9d62839b45fe5eb8542ce1fe3a7db88b03fe259dfb`. The digest does not include gaps, revisions or receipts.

## The trace and its meaning

1. **Source.** A [Kubernetes UID](https://kubernetes.io/docs/concepts/overview/working-with-objects/names/#uids) identifies one object. After an interrupted watch, a [new list](https://kubernetes.io/docs/reference/using-api/api-concepts/#efficient-detection-of-changes) gives the present pods. It does not show if another pod existed between u and v. It gives no time for the change.
2. **Collector.** The [collector](https://github.com/abossard/sattle/blob/69ddfcd/lab/collector/capture.py#L644) keeps the items of a list until the list is complete. An interrupted list does not remove u. The graph then shows the last known pod, and a loss marker shows the gap.
3. **Identity.** At b48a6af, the rule used the name, so both pods had one entity. At 69ddfcd, the [rule](https://github.com/abossard/sattle/blob/69ddfcd/engine/tutorial/tutorial.ingest.gkql.json#L595) used the UID, so the two pods had different entities.
4. **Publication.** With one record in each batch, revision 1 added u, revision 2 removed it and revision 3 added v. Even with an explicit deletion, the patches do not show how long the service was not available.
5. **Explanation.** A correct explanation is: "Pod v was reported Ready in list 4. It replaces u. The watch history is missing. We do not know the availability in that interval." The lineage at 69ddfcd named only the row type.

## Counterexamples beyond replacement

The [collector checks](evidence/collection.py) use public test data.

| Input | Result at 69ddfcd |
| --- | --- |
| A watch expires. Then a complete or an incomplete list has the same pods. | The written records were the same. But a later flow connected to its pods only after the complete list. The [state of the gap](https://github.com/abossard/sattle/blob/69ddfcd/lab/collector/capture.py#L635) was not in the records. |
| The broker positions are 0, 1, 3 in place of 0, 1, 2. | The [collector](https://github.com/abossard/sattle/blob/69ddfcd/lab/collector/capture.py#L755) stopped the list, but it wrote no gap. |
| The second of three events does not fit in an empty batch. | The [producer](https://github.com/abossard/sattle/blob/69ddfcd/lab/capture/lib/sink.mjs#L24) reported two sent events and no dropped event. The [test](evidence/producer.mjs) uses a simulated broker. |
| Two records of one UID and one version have different Ready values. | The [collector](https://github.com/abossard/sattle/blob/69ddfcd/lab/collector/capture.py#L723) kept the first value. The sequence of the two records changed the result. |
| A ReplicaSet with the same name and a different UID replaces the owner of a pod. | The relationship to the owner stayed the same, because the [collector](https://github.com/abossard/sattle/blob/69ddfcd/lab/collector/capture.py#L126) kept only the name. |
| A flow and a replacement have the same time. The name of the flow file changes. | The flow connected to a different pod. The [collector](https://github.com/abossard/sattle/blob/69ddfcd/lab/collector/capture.py#L803) used the path of the file to give a sequence to equal times. |
| The times are different by less than one microsecond. | The file name had the same effect, because the [time value](https://github.com/abossard/sattle/blob/69ddfcd/lab/collector/sources.py#L54) had a precision of one microsecond. |
| A marker for an expired watch has no path and no cluster. | The [marker](https://github.com/abossard/sattle/blob/69ddfcd/lab/collector/capture.py#L491) gave a gap, but the old connection between the flow and the pods stayed. |

## Batch threshold and receipt groups

At 69ddfcd, a larger batch could also put the two changes in different patches. The [collector](https://github.com/abossard/sattle/blob/69ddfcd/lab/collector/capture.py#L603) wrote the two changes in different envelopes without a common group ID. The [engine](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Runtime/Replay.cs#L319) counted the rows after each envelope. The [default threshold](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Cli/Program.cs#L267) is 2,000 rows.

The [20 control tests](evidence/batch.py) use the complete list. The last column shows the UID for the name p after each patch. A dash shows that no pod has the name.

| Cluster of the other pods | Before u | After u and before the relist | Threshold | Sequence |
| --- | ---: | ---: | ---: | --- |
| c | 49 | 0 | 50 | u−v |
| d | 49 | 0 | 50 | uv |
| d | 49 | 48 | 50 | uv |
| d | 49 | 49 | 50 | u−v |
| d | 49 | 50 | 50 | uuv |
| c | 1,999 | 0 | 2,000 | u−v |
| d | 1,999 | 0 | 2,000 | uv |
| d | 1,999 | 1,999 | 2,000 | u−v |

In the first case, the list removes all 49 other pods and u. The next batch adds v. In the fourth case, the withdrawal is row 50 of the second batch. Thus one withdrawal is sufficient for an empty intermediate graph.

A threshold cannot keep the changes of one list together for all inputs. The changes need a group ID and evidence that the group is complete. Main has both.

## Reproduction

Use Python 3.15.3, Node 26.15.0 and .NET SDK 11.0.101. The .NET packages must be available. Run these commands from the root of a full clone. The commands use the physical path of each folder, because a build through the macOS link `/tmp` failed.

```sh
set -e
python3 -B research/phase-2/evidence/pods.py
node research/phase-2/evidence/producer.mjs
d=$(mktemp -d)
git archive 69ddfcd engine lab/collector lab/gql | tar -x -C "$d"
(cd -P "$d" && dotnet build engine/src/Sattle.Cli -c Release)
python3 -B research/phase-2/evidence/collection.py "$d"
python3 -B research/phase-2/evidence/batch.py "$d"
```
