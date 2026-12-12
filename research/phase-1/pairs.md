# Worlds with the same observations

**Follow-up.** [Offline fixes and current checks](follow-up.md) supersede the original converter, tutorial and scoring observations below. Use b48a6af to reproduce the historical result.

1.3 · 2026-12-12 · [Claim test](claims.md) · [Instrument boundaries](sources.md)

**Result.** Universal exact recovery of the charter's conjunction fails even for an observer with the complete Azure-side execution. Hold every server, broker, clock, collector and packet in Azure fixed. After the last response reaches the same external client, with no further requests or client telemetry, change only a local render stall from 0 to 5 seconds. A click-to-visible result of 10 ms becomes 5,010 ms. The same one-second objective changes truth. No additional server instrument separates these worlds. Similarly an unchanged answer can agree or disagree with an external authoritative ledger the application never reads. Fix the correctness policy and vary only the withheld ledger. This is a logical possibility, with explicit boundaries on side channels. It leaves deployment-specific accuracy and discovery of real dependencies open.

## Reproduce

Run `python3 -B research/phase-1/evidence/pairs.py` from the b48a6af export. Add `--dump` for both hidden worlds, complete ordered observations, retained outputs, truth, extra evidence and comparisons. The [source](evidence/pairs.py) is the compact fixture. No cloud, private captures or generated data needed. Python 3.15.3 produced **10 equal at both boundaries, eight distinguished before conversion only, two distinguished at both**. Each has unequal target values. A mismatch stops the check.

N means all permitted fields in the stated observation, including the supplied envelope when present. R means only the ordered records written to a single fixed output stream by [capture.py](https://github.com/abossard/sattle/blob/b48a6af9349a45ef8b2230cb11e7df0b88015cea/lab/collector/capture.py#L529), or the output of [collect.poll](https://github.com/abossard/sattle/blob/b48a6af9349a45ef8b2230cb11e7df0b88015cea/lab/collector/collect.py#L99) including its next cursor from the same fresh state. In particular [convert](https://github.com/abossard/sattle/blob/b48a6af9349a45ef8b2230cb11e7df0b88015cea/lab/collector/capture.py#L484) yields (native envelope, rows). The test concatenates the rows as the writer does. The iterator itself retains the original envelope and distinguishes all six capture-path conversion losses. No input grouping, separate raw archive, file-name side channel or collector logs reach this R. The queue, RTT and fallback examples have an explicit abstract native schema and identity retention, since these channels have no corresponding configured converter. They are mathematical witnesses, never claimed live schemas. All times, identifiers, markers and assignments in the reduced envelopes are synthetic except the public scrubbed response, schema and original poll start used in the log tests. Excluded sources, common prior state, schedule and scope are fixed. No comparison hides a differing permitted field. Treat UUIDs as observation IDs assignable identically in alternate histories, without equating two different events in one history. The first comparison uses parsed data. A second check writes both native streams of each of the 15 capture cases through capture.main in scratch directories. All parsed records match and all 15 byte comparisons agree with R (13 equal, two distinct).

## Equal at N and R

Unless specified, use W = [00:00,00:01) UTC on 12 December, observations through its end, no clock skew. Each row gives a possible execution for each hidden truth. Projecting the world onto the named instrument removes the distinction. The script checks a separating observation in the model, **not its availability** in a new deployment. One Boolean test on that observation suffices for the binary pair. Distinguishing every admissible world requires the stronger conditions in [1.1](claims.md#claim-table).

| Case and complete channel | Hidden alternatives and target | Small distinguishing test and limitation |
| --- | --- | --- |
| grant · one supplied authorization row, effective database permission stipulated independently | P remains idle or reads db at second 7. Grants need not change on use. | Count matching data requests > 0. [Cosmos diagnostics](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/cdbdataplanerequests) can supply AadPrincipalId, AadAppliedRoleAssignmentId, database, operation and time when populated. Different role system from the synthetic ARM row. Requires diagnostics and coverage for zero. |
| forward · one source-side Hubble SYN | Same initial forward. The eventual matched HTTP status received by k is 200 or 503. No return or subsequent packets in this channel. | Client status is 2xx for k. A matched L7 server status could separate these executions if delivered unchanged. Alone it still leaves client receipt uncertain. |
| queue · Q, sent set {m,n}, one delivery each to C,D, two acks and zero ready | C commits m, D commits n or assignments swap. Even allowing exactly one effect per delivery leaves the matching unknown. | Commit receipt for m names C. Broker linkage alone would suffice under the stronger guaranteed-effect premise. No such guarantee in the sample. With two consumers and both active this swap needs only two messages. |
| ready · one true Pod condition | Identical successful probe independent of business route. Fixed expected 1, response 1 or 0. | Compare the matched response with 1. Oracle supplied by evaluator, withhold from inference. |
| silence · empty transport stream without loss reports | Zero events or one event lost before export. Also compatible with a dead observer. | Trustworthy independent pre-loss scoped counter > 0. A live heartbeat alone cannot separate the pair. No such exhaustive source assumed. |
| rtt · one 8 ms connection RTT | In a single-exchange model with 2 ms processing and no overlap, render immediately or stall locally. | Paired client ticks bracket click and display. RTT alone need not even bound a different user's operation or a reused connection. |
| incarnation-gap · snapshot UID u, observation gap | Pod survives or is replaced by same-name v after the snapshot. | Fresh list at query cut returns v vs u. Cannot reconstruct arbitrary intervening generations. |
| opposed-verdicts · egress forward and ingress drop with the same ordered TCP tuple and recorded time | First SYN dropped vs a retry dropped. Unobserved transmissions allowed, order within timestamp error unresolved. The drop might belong to either. | Independent unique packet linkage, absent here. These point-local reports can coexist. They do not by themselves constitute a contradiction. |
| conflict · two observers disagree about Ready at one UID and version | Either report may be corrupted. Assuming exactly one is wrong permits either truth. Assuming both are faithful permits no world. | An independently authenticated same-version snapshot identifies the corrupt report under the first assumption. Unavailable here. Emit conflict, never use arrival order. |
| fallback · identical call, successful response and user result with B up | A needs B vs A can serve a cached result on failure. | Under isolation and fixed inputs, fail B and compare response. No passive distinction on this trace. [Distributional version](claims.md#causality-and-policy). |

The restricted pairs do **not** prove each target unknowable from every union of signals. For example the forward pair can break when client receipts become available. Conversely the external stall construction survives adding readiness, full L7 server observations, queue settlement, data-plane audit, inventory and even application source. These are separate quantifiers.

## Distinct at N

| Check | What survives conversion and how to falsify a stronger claim |
| --- | --- |
| port, point, reply-known | Change TCP destination 80 → 81, EGRESS → INGRESS, or explicit false → omitted is_reply, one at a time. Identical FlowRows including keys. Retain the native field and its presence bit to recover each distinction. An absent flag gives no positive evidence of direction. |
| role | R → S in roleDefinitionId. Same principal, scope and assignment path. ResourceRow loses which role. These are alternate assignments in distinct worlds. The baseline poller would not request this table at all. |
| overflow | Empty input vs one forwarder queue-full marker. Both yield zero rows. Preserve marker, count, time bounds and affected stream. The report cannot identify every lost event. |
| empty-log, nonempty-log | Same tables with or without [PartialError](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/api/response-format). Identical heartbeat in the empty case, identical nine records for the first public response with an injected warning. Preserve query status even when rows exist. A clean response alone does not certify upstream completeness. |
| relist | After u and watch expiry, complete empty list vs failed relist. Same u upsert only. Completion, scope and counts can distinguish membership evidence. The [forwarder](https://github.com/abossard/sattle/blob/b48a6af9349a45ef8b2230cb11e7df0b88015cea/lab/capture/lib/watch.mjs#L35) emits markers that conversion ignores. With replacement v the test gets both upserts and no withdrawal for u. |
| observed-uid, loss-report · controls | Direct UID u vs v survives. Direct Hubble lost_events count 1 vs 2 survives. A rule can distinguish these if fields reach the projection. Avoid claiming that all identity or all loss information is erased. |

A counterexample to an assumption about information is distinct from a counterexample to a running rule. The examples run actual conversion where available. They make no claim that the default engine admits the resulting schema, that the competing worlds occur with equal frequency, or that a cloud capture reproduced the synthetic executions.

## When a replacement loses its UID in the graph

A separate engine check follows the replacement to the tutorial master. Two receipts keep their distinct UIDs through conversion. Both describe the same cluster, namespace and pod name. Without reconciliation of the complete relist there is no withdrawal of u. At master revision 1 the Pod carries u. At revision 2 the same entity loses uid while keeping ready=true. The CLI reports **one property conflict, zero rejected records**. As a control give the converter an explicit watch deletion between versions. The master then removes the Pod and recreates the same graph ID at revision 3 with uid v, zero conflicts. This is an observed difference under these two histories. It demonstrates neither a live watch failure nor conformance of other spaces.

From the repository root, use a disposable copy and SDK 11.0.101. The reduced test omits the Namespace object, leaving an absent namespace reference in both histories. The contested property is written by [podNodes](https://github.com/abossard/sattle/blob/b48a6af9349a45ef8b2230cb11e7df0b88015cea/engine/tutorial/tutorial.ingest.gkql.json#L595).

```sh
d=$(mktemp -d)
git archive b48a6af engine lab/collector research/phase-1 | tar -x -C "$d"
cd -P "$d"
python3 -B research/phase-1/evidence/pairs.py --dump > pairs.json
dotnet build engine/src/Sattle.Cli -c Release
for k in replacement with_delete
do
  mkdir "$k"
  jq -c --arg k "$k" '.[$k][]' pairs.json > "$k/rows.ndjson"
  dotnet engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll replay "$k" \
    --defs engine/tutorial --space azureTutorial --chunk 1 --out "out-$k"
  jq -c '.edits[] | select(.kind=="entity") | [.id,.after.properties]' "out-$k/master.patches.ndjson"
  jq '.extent.entities' "out-$k/master.final.snapshot.json"
done
```

Both histories use entity `e:yvbw4mjjtsj3rlltnyhrp656tg`. The reported state digests were `e3fce07b6e0fdd2d0a6bc00ccfb4bd284d1113ae97282f2c4d92ddc016963930` and `77a59d6510eca9ebaef0c420838b18a92662257b652f17c4bafa5f4cc83f710c` respectively.

[Pod properties](https://github.com/abossard/sattle/blob/b48a6af9349a45ef8b2230cb11e7df0b88015cea/engine/tutorial/tutorial.module.gkql.json#L122) declare uid without the optional flag. Repeat with `--chunk 50` in clean output directories. The conflict counts and respective digests match the first runs but both histories now have one initial master patch. A consumer of these patches alone cannot recover the intermediate removal and reappearance. The graph ID describes the name slot. The UID identifies its occupant.
