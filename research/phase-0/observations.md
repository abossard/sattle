# What the platform records show

The lab has recordings of a real system, synthetic examples and a reconstruction of a supplied health model. They answer different questions.
This report describes commit [5ea2db8](https://github.com/abossard/sattle/commit/5ea2db8). The source links use that commit.

## One network event has several observers

The [demo](https://github.com/abossard/sattle/blob/5ea2db8/lab/demo/sattle-demo.yaml#L113) permits only selected callers to two nginx services. One test client tries calls that a network rule blocks.
We read all direct Hubble records of two recordings. We selected the TCP traffic from the pods of that client to `api` or `db` on port 8080. We excluded each record that is marked as a reply.
This selection uses knowledge of the demo file. It is not the result of a discovery.

| Recording | Envelopes | Forwarded egress | Dropped ingress | Forwarded reports with a near drop |
| --- | ---: | ---: | ---: | ---: |
| Earlier | 235,858 | 129 | 512 | 129 |
| Later | 146,759 | 80 | 322 | 80 |

* A near drop has the same ordered addresses and ports, in the same recording, less than one second apart.
* All 209 forwarded reports also had a drop within 10 milliseconds. The recorded times have a precision of one microsecond.
* Each forwarded report had more than one drop within one second. All selected records had the SYN flag.

One point in the network can forward a packet, and a different point can drop it. The records agree with this explanation.

**Limits**

* The client tries again. Thus two reports can describe different packets, and 209 is not a count of requests.
* All 834 selected drops had [no value for the reply flag](../phase-1/sources.md#rechecking-the-earlier-packet-claim).
* Neither recording had records of the application protocol. The result gives no evidence that an application operated correctly. It gives no waiting time of a user.
* Of the 382,617 envelopes, one had text in place of a flow.

The recordings contain private data and are not in Git. If you have the two recordings, run this command from the repository root. The [script](evidence/flow-counts.py) prints only totals.

```sh
python3 -B research/phase-0/evidence/flow-counts.py
```

Without the recordings, use the [count histogram](../phase-1/evidence/flow-counts.json) to calculate the totals again.

At 5ea2db8, the [conversion of a flow](https://github.com/abossard/sattle/blob/5ea2db8/lab/collector/capture.py#L394) lost the ports and the direction of the observation. This is corrected: the present conversion keeps the difference in all [comparisons of these fields](../phase-1/pairs.md#different-before-conversion).

## Three different health experiments

| Scope | Result | Limits |
| --- | --- | --- |
| [Private mirror](https://github.com/abossard/sattle/blob/e202100/lab/health-mirror/verify.py#L232) | Five exports of the model had 30 entities and 28 relationships. The model had 48 bindings: 26 metrics, 21 log queries and one Resource Health signal. The 499 structural checks passed. The 283 checks at each checkpoint passed for two evaluation cycles. The check found all six intentional errors. | The model configuration and the reported evaluation times are an input. Of 96 observations, 82 had a value and 14 had no data. No checkpoint had a degraded or unhealthy state. |
| [Public checkpoints](../../lab/health-model/README.md) | The model has 29 entities, 27 edges and 47 signals. The two recorded checkpoints agreed with the stored results. A removed binding, a reversed edge and changed thresholds gave 2, 2 and 6 differences. | The check excludes Resource Health. The cases for an empty average, a ratio and server errors are handmade. |
| [Historical analysis](https://github.com/abossard/sattle/blob/e202100/lab/health-mirror/ANALYSIS.md#results-24-h-to-2026-11-24-1310-utc) | The report gives 1,701 of 1,706 metric values, 3,113 of 3,120 log values and 81 of 81 transitions. | The transition test uses the signal states from Azure. Some scripts and outputs were missing. We did not repeat this analysis. |

Do not add the results of these experiments. They use different inputs.

To repeat the public checkpoints, build the engine and run these commands from the repository root. The six cases have 103 cuts.

```sh
for c in p95 ratio empty-average server-errors cp1 cp4
do
  p="lab/health-model/checkpoints/$c"
  bash lab/health-model/replay-cuts.sh "$p" && python3 -B lab/health-model/checkpoint.py compare "$p"
done
```

## Why four out of five is misleading

A [comparison](https://github.com/abossard/sattle/blob/e202100/lab/health-mirror/compare-discovery.py#L105) scored how well a replay finds the flows of two applications. It matched four of five pairs of a flow and an application, with no incorrect pair. This score does not show discovery.

* Without the authored flow declarations, the replay finds the two applications and **no named flow**.
* A rule that always answers "web" also scores four.
* One change to a declaration gives a score of five. The recorded evidence for that flow still shows only the web application as the receiver.

Thus the score measures agreement with the authored declarations. The observed receiver can stay the same.

* The [declarations](https://github.com/abossard/sattle/blob/e202100/lab/health-mirror/projects/ahm-model-demo/flows.json) and the [curation script](https://github.com/abossard/sattle/blob/e202100/lab/health-mirror/curate-flows.py#L146) supply tags, operations, routes and roles.
* The [network collection](https://github.com/abossard/sattle/blob/e202100/lab/health-mirror/collect-network.py#L47) selects its endpoints with the model. A later exclusion cannot remove this knowledge.
* Of 84 dependency groups, 44 had a direct parent request, 31 had only the same trace and nine had no match. The groups had no IDs of single operations. They cannot identify one completed task.
* The [flow rule](https://github.com/abossard/sattle/blob/e202100/lab/health-mirror/definitions/mirror.workloadFlows.gkql.json#L680) gives `Unknown` for all four flows. Azure gives `Healthy`.
* The [thresholds for processor and memory use](https://github.com/abossard/sattle/blob/e202100/lab/health-mirror/definitions/mirror.projectHealth.gkql.json#L7) are examples. They are not a user objective.
