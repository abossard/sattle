# Which pod did the operator see?

2.1 · 12 December 2026 · [Reproduce](#reproduction) · [Raw fixture and assertions](evidence/pods.py)

**The corrected graph distinguishes the two pods. Its empty middle revision does not establish downtime.** One completed list generates two record changes. The first removes the old pod. A reader between that removal and the insertion sees an empty graph even though there was no independent observation of an empty list. With a larger batch the reader may see only the new pod.

## Five identical inputs to two releases

The historical [b48a6af fixture](https://github.com/abossard/sattle/blob/b48a6af9349a45ef8b2230cb11e7df0b88015cea/research/phase-1/evidence/pairs.py#L140) and [69ddfcd fixture](../phase-1/evidence/pairs.py#L147) differ. We constructed both independently, ran the **file writer** of each release on each input and checked the historical outputs against each release's own dump. The [earlier follow-up](../phase-1/follow-up.md) compares the same replacement scenario. Treat its wording about an unchanged trace with care.

All histories start at second 0 with Ready true, cluster c, namespace n, name p and UID u. All replacements also report Ready true. The historical path has expiry at 1, list start at 2, unframed v at 3 and end with count one at 4. The full path adds scope, reason, framing and list version 4. The interrupted path stops **after the framed item**, before end. Empty is a complete zero-item list. Delete instead has a watch deletion at 2 and an independent observation of v at 3.

Read each cell as **written rows → master states after each patch at chunk 1 / chunk 50**. Letters denote UIDs, − denotes a withdrawal on the left and an empty extent on the right. ! is a loss marker of unknown count. ? is a Pod missing UID, still Ready true. ∅ means no patch from the empty base.

| Input | b48a6af | 69ddfcd |
| --- | --- | --- |
| Original | uv → u? / ? | u!−v → u−v / v |
| Explicit delete | u−v → u−v / v | u−v → u−v / v |
| Full scoped relist | uv → u? / ? | u!−v → u−v / v |
| Interrupted scoped relist | uv → u? / ? | u! → u / u |
| Empty scoped relist | u → u / u | u!− → u− / ∅ |

All 20 replays had zero rejected records. Each ? case had one property conflict. The other runs had zero. A separate dictionary reader checked master edit before-images and versions, IDs, selected Pod properties, containment targets and final structural snapshots. It checked references and lineage only at nonempty final heads. The corrected chunk 1 full path also asserts each structural patch cause. No Namespace was supplied. Its reference stays absent whenever containment exists. The two old [published digests](../phase-1/pairs.md#when-a-replacement-loses-its-uid-in-the-graph) matched exactly. On the corrected original, full and delete runs the digest was `aee73a9db2f68495ac802c9d62839b45fe5eb8542ce1fe3a7db88b03fe259dfb`. Both ! paths ending in v report one partial master window, deletion zero. [StateDigests](../../engine/src/Sattle.Runtime/Engine.cs#L671) hashes written pairs and window values with selected auxiliary data. Partial markers, revisions and supporting receipts are outside this comparison.

## The trace and its meaning

1. **Native evidence.** A [Kubernetes UID](https://kubernetes.io/docs/concepts/overview/working-with-objects/names/#uids) distinguishes historical objects. Treat cluster incarnation and kind as part of the domain. The tutor receives a cluster string. Its uniqueness across replacements of the cluster itself is an assumption. A [410 and new list](https://kubernetes.io/docs/reference/using-api/api-concepts/#efficient-detection-of-changes) allow restoring membership as of the list version under the specified scope. A complete list at v cannot distinguish u → v from u → w → v. It cannot time the change or reconstruct calls in the gap.
2. **Retained evidence.** [Producer](../../lab/capture/lib/watch.mjs#L56) includes the *list* version, distinct from each object's version. [Inventory](../../lab/collector/capture.py#L644) buffers framed items until validated completion. In the full case both changes have position 4. The unframed historical v instead supersedes u at position 3 through a slot match, without a valid completed sweep. Its unscoped gap is written on KubernetesLinkRow, the framed one on PodRow. [Written values](../../lab/collector/capture.py#L193) omit the list certificate and object version. The interrupted graph retains last-known u. A current assertion of u would be unjustified.
3. **Admission and identity.** The [adapter](../../engine/src/Sattle.Runtime/RecordAdapter.cs#L41) accepts keyless loss independently and versions keyed rows by capture time. [Earlier podNodes](https://github.com/abossard/sattle/blob/b48a6af9349a45ef8b2230cb11e7df0b88015cea/engine/tutorial/tutorial.ingest.gkql.json#L595) maps both keys to name slot `e:yvbw4mjjtsj3rlltnyhrp656tg`. Concurrent contributions agree on readiness and disagree on required UID. [Current podNodes](../../engine/tutorial/tutorial.ingest.gkql.json#L595) maps u to `e:z22yxocq5cakrcop5eev2ivmsr` and v to `e:mqjofmlltzlql4fd2asqalcwah`. The converter retires stale contributions. Changing identity alone could still leave two live occupants.
4. **Publication.** In the full corrected chunk 1 export master revisions 1, 2, 3 add u and containment, remove both, add v and new containment. Their causes name pods#2, pods#3 and pods#4 at configuration 3. Only revisions 1 and 3 end the corresponding groups of keyed updates. The intervening marker changes coverage without a structural edit. With explicit deletion, revision 2 instead follows a distinct native receipt. Even there, withdrawal alone proves no outage duration or loss of service. The common endpoint comparison excludes row prefixes inside a receipt.
5. **Explanation.** For the final Pod, master lineage says ingest, podNodes_1, kubernetes, inputs PodRow, complete true, zero sources and zero contributions. The operator can read a reported Ready value. Neither the individual list item nor completeness of the watch can be recovered from that explanation. A defensible explanation with the retained **native** trace would say “Pod v was reported Ready in list 4. It replaces u in this slot. Watch history is missing. Availability in that interval is unknown.” This wording is a proposed interpretation, not a claim about the UI.

## Counterexamples beyond replacement

[Collector checks](evidence/collection.py) use the public fixtures. The twelve graph inputs ran at both chunks with no rejections or conflicts. The first two comparisons below stop at conversion.

| Variation | First distinction and implication |
| --- | --- |
| List client and old Pod, expire watch, relist unchanged, include or omit end | Five identical written records. Append the identical second-7 flow. It binds to client and pod-1 only after completion. [Changes](../../lab/collector/capture.py#L535) emits no unchanged values while [private gap state](../../lab/collector/capture.py#L635) changes. Equal written prefixes are insufficient checkpoints for resuming **conversion**. Preserve scoped completion plus binding state or replay native evidence. |
| Broker sequences 0,1,2 vs 0,1,3 | Same two Pods and stats marker, same following flow. A hole [interrupts inventory](../../lab/collector/capture.py#L755) and blocks binding without emitting a loss row. Separately [mocked producer](evidence/producer.mjs) rejects the middle of three bodies even in an empty batch. [Second tryAdd](../../lab/capture/lib/sink.mjs#L24) is unchecked. Flush returns sent 2, queued 0, dropped 0. Control sends 3. A contiguous downstream sequence cannot certify pre-export delivery. No real broker behavior measured. |
| Same UID, MODIFIED version 43, opposite Ready fields | Reverse content order. [Deduplication](../../lab/collector/capture.py#L723) keeps the first, so both true and false can win without a conflict. An adversarial inconsistent feed, outside faithful Kubernetes. Require content equality for redelivery and dispute unequal copies. |
| ReplicaSet rs-1 replaced by same-name rs-2, vary the Pod owner UID | Identical written records and PodOwnedBy in both. [Owner conversion](../../lab/collector/capture.py#L126) retains name only and [the target](../../engine/tutorial/tutorial.ingest.gkql.json#L773) is a name slot. Carry generation through every join or weaken the edge to a name reference. |
| Tie a flow and replacement at second 2, rename only the flow file from a.ndjson to z.ndjson around k.ndjson | [Path tie break](../../lab/collector/capture.py#L803) and [inclusive binding](../../lab/collector/capture.py#L567) change dstUid from pod-1 to new. [Live UID joins](../../engine/tutorial/tutorial.ingest.gkql.json#L958) give zero vs one PodCalls at the head. This is deterministic per file layout. Use a justified ordering or withhold attribution if feasible orders disagree. The graph tests forwarding and explicit non-reply, without requiring initiation flags or a particular observation point. |

Two additional controls sharpen the boundary. Both use synthetic envelopes, without measuring source clock precision.

* Put watch-expired between two known Pods and a flow, with no relist. With scope, both UID bindings are suppressed and PodCalls is absent. Without path and cluster, [the marker](../../lab/collector/capture.py#L491) still produces a loss on KubernetesLinkRow, but the previously observed pair binds and PodCalls remains. An unscoped historical or malformed marker cannot be assumed to invalidate the right inventory.
* Offset the replacement capture, flow event and flow capture by 1, 2 and 3 ns respectively after second 2. Filename alone still changes attribution and the final edge as in the tied case. With 1, 2 and 3 **microseconds** both filenames select the new pod and the edge. [Capture sorting](../../lab/collector/capture.py#L803) uses an [instant truncated to microseconds](../../lab/collector/sources.py#L54), although [the interval check](../../lab/collector/capture.py#L67) retains nanoseconds. Require consistent resolution throughout. A more precise timestamp still needs a clock error bound.

## Batch threshold and receipt groups

A larger batch can also put a withdrawal and a new row in different patches. The [collector](../../lab/collector/capture.py#L603) writes the two changes in different record envelopes. The envelopes have no common receipt group ID. The [engine](../../engine/src/Sattle.Runtime/Replay.cs#L319) examines the number of rows after each envelope. The loss marker adds no row. The [CLI default](../../engine/src/Sattle.Cli/Program.cs#L267) is 2,000 rows.

The [20 control tests](evidence/batch.py) use the full relist. The table shows the UID for name slot `c/n/p` after each master patch. A dash shows an empty slot. Other pods can be in the graph.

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

In the first case the relist removes all 49 other pods and u. The next batch adds v. In the second case only u leaves. The withdrawal and v are in the same batch. In the fourth case 49 rows from d come after u. The withdrawal is row 50 of the second batch. Thus one withdrawal is sufficient for an empty intermediate slot.

A threshold cannot keep a receipt group together for all inputs. A source claim needs an identified group and evidence that all its changes are available. Keep intermediate publications in the history. Do not use them as evidence of an interruption of service.

## Reproduction

Use Python 3.15.3 without optimization, Node 26.15.0 and SDK 11.0.101 with package restore available. From a full Git checkout run the following. The first command exports both releases and builds their CLIs. Use physical paths to avoid an observed project-reference failure under the macOS /tmp symlink.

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
