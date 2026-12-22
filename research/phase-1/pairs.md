# Worlds with the same observations

12 December 2026 · [Claims](claims.md) · [Sources](sources.md)

**An observer in Azure cannot always recover the result that a user sees.** Keep each server, broker, clock, collector and packet in Azure the same. After the last response, change only the delay in the browser from 0 to 5 seconds. The time from the click to the visible result changes from 10 to 5,010 milliseconds. For an objective of one second, the correct answer changes. The records in Azure do not change.

In the same way, a response can agree or disagree with an external ledger that the application never reads.
This is a logical argument. It does not give the accuracy of a rule in a real deployment.

## Reproduce

From the repository root, run this command. Add `--dump` to get all the inputs and outputs.

```sh
python3 -B research/phase-1/evidence/pairs.py
```

The [script](evidence/pairs.py) compares 20 pairs of possible worlds. The two worlds of each pair have different correct answers.

* Ten pairs have the same records before and after conversion.
* Ten pairs have different records before conversion. The collector on main keeps each difference, or it rejects an incomplete poll.
* At b48a6af, the conversion lost the difference in eight of these ten pairs. The [Phase 1 page](README.md#public-reproduction) gives the commands to repeat this result.

"Before conversion" includes all the permitted fields and the envelope. "After conversion" includes only the ordered records that [capture.py](../../lab/collector/capture.py) writes to one output. For a poll, it includes the result of [collect.py](../../lab/collector/collect.py) and the next cursor.
The values are synthetic. Only the log tests use a public response from a recording.
The examples `queue`, `rtt` and `fallback` have no converter. They use a simple model of the records.

## Equal before and after conversion

The interval is one minute, from 00:00 to 00:01 UTC on 12 December. The script checks that the additional record separates the two worlds. It does not check that a real deployment can supply this record.

| Pair and records | Two possible worlds | Record that separates them |
| --- | --- | --- |
| `grant` · One row gives a principal access to a database. | The principal does nothing, or it reads the database. | A count of its data requests. The [Cosmos diagnostics](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/cdbdataplanerequests) can supply it if they are on and complete. |
| `forward` · The source node forwarded one packet. | The client gets HTTP 200, or it gets HTTP 503. | The status that the client received. A server status alone does not show what the client received. |
| `queue` · Two messages, one delivery to each of two consumers, two acknowledgements and no message in the queue. | Consumer C stores message m and D stores n, or the reverse. | A commit record with the message and the consumer. |
| `ready` · A pod is Ready. | The response has the correct value, or it has an incorrect value. | A comparison of the response with the expected value. |
| `silence` · No transport record and no loss report. | Nothing occurred, or one event was lost before export. | An independent counter in front of the loss. A heartbeat alone is not sufficient. |
| `rtt` · One round trip of 8 milliseconds. | The browser shows the result immediately, or it shows the result after a delay. | The times of the click and the display on the clock of the client. |
| `incarnation-gap` · A list has the pod with UID u. Then there is a gap. | The pod continues, or a pod with the same name and UID v replaces it. | A new list at the cut. The new list does not show the pods between the two lists. |
| `opposed-verdicts` · One report shows a forwarded packet and one shows a dropped packet. The addresses, ports and times are the same. | The network dropped the first packet, or it dropped a retry. | A unique ID for each packet. The two reports do not contradict each other. |
| `conflict` · Two observers give different Ready values for one UID and one version. | One report is incorrect, or the other report is incorrect. | An authenticated list at the same version. Without it, show the conflict. Do not use the sequence of arrival. |
| `fallback` · A calls B and gives a correct response. | A needs B, or A can use a stored result when B stops. | A test that stops B under the same conditions. See [causality](claims.md#causality-and-policy). |

Each pair applies only to the records in its row. A different record can separate the pair. For example, the receipts of the client separate the pair `forward`.
The example with the delay in the browser is stronger. All server records, audits, inventory data and source code stay the same.

<a id="distinct-at-n"></a>

## Different before conversion

| Pair | Difference in the source records | At b48a6af | On main |
| --- | --- | --- | --- |
| `port` | The destination port is 80 or 81. | Same records | Different records |
| `point` | The network reports outgoing or incoming traffic. | Same records | Different records |
| `reply-known` | The reply flag is false or missing. A missing flag gives no evidence of the direction. | Same records | Different records |
| `role` | The assignment has role R or role S. | Same records | Different records |
| `overflow` | There is no input, or one marker reports a full queue. | Same records | Different records |
| `empty-log` | An empty result has no warning, or it has the warning [`PartialError`](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/api/response-format). | Same records | Rejected poll |
| `nonempty-log` | A result with rows has no warning, or it has the same warning. | Same records | Rejected poll |
| `relist` | After a gap, an empty list is complete, or the list fails. | Same records | Different records |
| `observed-uid` | The pod has UID u or UID v. | Different records | Different records |
| `loss-report` | The source lost one event or two events. | Different records | Different records |

A marker for a full queue does not identify each lost event. A result without a warning does not show that the source is complete.
The examples do not show how frequently these differences occur.

## When a replacement loses its UID in the graph

**On main, this is corrected.** The complete list gives a withdrawal of the old pod and a row for the new pod. The tutorial graph uses the cluster and the UID as the identity. The test `test_current_identity_and_flow_retraction` in the [replacement tests](../../lab/collector/test_replacement_replay.py) checks the active UIDs and the links at three batch thresholds.

At b48a6af, the replay of two histories gave these results:

* **A list without a withdrawal.** At revision 1 the pod had UID u. At revision 2 the same entity had no UID and kept `ready=true`. The program reported one property conflict and no rejected record.
* **An explicit deletion between the two pods.** The master graph removed the pod. At revision 3 it made the same graph ID again with UID v. There was no conflict.

The records are synthetic. The result does not show an error of a real Kubernetes watch.
To repeat the original test, use .NET SDK 11.0.101 and run these commands from the repository root.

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

Both histories use the entity `e:yvbw4mjjtsj3rlltnyhrp656tg`. The state digests were `e3fce07b6e0fdd2d0a6bc00ccfb4bd284d1113ae97282f2c4d92ddc016963930` and `77a59d6510eca9ebaef0c420838b18a92662257b652f17c4bafa5f4cc83f710c`.

With `--chunk 50`, the conflict counts and the digests are the same. But each history has only one patch in the master graph. Thus the patches alone do not show that the pod was removed and came back.
