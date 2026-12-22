# From one Azure Monitor record to Canvas

Phase 3 · 13 December 2026 · [Research index](../README.md) · [Expected results](expected.md) · [Recorded results](evidence/results.json) · [Additional controls](controls.md)

**The arithmetic mean was 1,200,634 nanocores.** The test threshold was 1,200,000. Thus Sattle and Canvas gave `Unhealthy` for this measurement. The observation gives no evidence that an application failed.

The engine and an independent calculation agreed at all 16 cuts for the rows that the engine accepted.
The test used commit [b924127](https://github.com/abossard/sattle/commit/b924127). It found three limits. Later work corrected them:

* The engine did not use a correction or a withdrawal that arrived after 25 minutes.
* Only one of the two graphs showed a known gap.
* Canvas did not show the source of an earlier result.

A person can check the calculation with the public recording and the rules.

## From the source to the signal

1. Open [line 1](../../lab/collector/recordings/app-metrics.ndjson#L1) of the recording. Find `eventhub:metrics/0/3338`.
   Use the first record for the minute from 09:39 to 09:40 UTC on 25 November 2026.
   The [source check](expected.md#source-and-scope) identifies the four times and the limit of the claim.
2. The [collector](https://github.com/abossard/sattle/blob/b924127/lab/collector/collect.py#L99-L111) reads the two recorded polls of the stream `app-metrics`.
   Of 64 records, 16 are duplicates. The first poll gives 40 new records and the second poll gives 8.
   The [test](evidence/inputs.py) uses the first output envelope without changes.
3. The [adapter](https://github.com/abossard/sattle/blob/b924127/engine/src/Sattle.Runtime/RecordAdapter.cs#L80) reads the row `MetricRow`.
   The [test module](evidence/definitions/minute.module.gkql.json) requires the total and the count.
4. The [first projection](evidence/definitions/minute.ingest.gkql.json) requires an interval of 60 seconds and a positive count.
   It accepts a row for 25 minutes. It removes the row 30 minutes after the event time.
5. The [second projection](evidence/definitions/minute.policy.gkql.json) uses the Reading for `UsageNanoCores`.
   It divides the total by the count and compares the result with the threshold.

### Property sources

| Graph and rule | Sources of the identity and the properties |
| --- | --- |
| master · `resourceName` | The resource ID in lower case gives the identity and the name of the Resource. A new instance can have the same ID. |
| master · `recordReading` | The collector key gives the identity of the Reading and `receiptKey`. The source gives the name, the time, `total` and `count`. |
| master · `connectReading` | Reports connects the Resource to the Reading from the same row. It has no properties. It does not show a service call. |
| health · `compareMean` | The Reading key gives the identity of the Signal. The Reading gives the name and the two inputs of `mean`. The rule gives `threshold`. The comparison gives `state`. |

The Signal has one source: the Reading. It has no resource ID and no event time. Use the Reading to find both.
The [lineage results](evidence/results.json) include the IDs, the rules, the operators and the reverse connection.
The export uses the names `minute.name` and `minute.threshold`, because the [kernel](https://github.com/abossard/sattle/blob/b924127/engine/src/Sattle.Core/Kernel.cs#L74-L82) also has a `name` and a `threshold`.
The collector key does not identify the delivery from the event hub. Use the [recording](expected.md) for that evidence.

## Changes at each cut

We published the [expected results](https://github.com/abossard/sattle/commit/fbe054a134e1b0f58cb80de263aa531cb9d0a595) before the first engine test.

* The independent calculation gets each answer again from all the inputs through that cut.
* The [check](evidence/check.py) starts a new local host for each cut. A separate replay of the same input gives the same state digest.
* For each patch, the check compares both revisions and each previous value. It applies the edits and compares the result with the snapshot.

Revision 1 adds the Resource, the Reading, the Reports link and the Signal. Revision 2 removes them. Revisions 0 and 2 have no Signal. Read this as Unknown. All times are logical times in UTC.

| Test | Time, revision and health state in sequence | First effect and cause |
| --- | --- | --- |
| base | 09:59 · 1 Unhealthy | `metrics#2` adds the row. The mean is 634 above the threshold. |
| equal | 09:59 · 1 Unhealthy | The threshold is equal to the mean. An equal value meets the condition. |
| above | 09:59 · 1 Healthy | The threshold is 1,200,635. The source is identical. |
| limit | 10:04 · 1 Unhealthy | The row arrives at the limit. The port accepts it. |
| late | 10:05 · 0 Unknown | The port rejects the row. The count of late rows is 1. |
| withdraw | 09:59 · 1 Unhealthy → 10:01 · 2 Unknown | `metrics#4` removes the result. |
| late_delete | 09:59 · 1 Unhealthy → 10:05 · 1 Unhealthy → 10:09 · 2 Unknown | The port rejects the withdrawal. The count of late rows is 1. The row expires at 10:09. |
| expiry | 09:59 · 1 Unhealthy → 10:08 · 1 Unhealthy → 10:09 · 2 Unknown | The value stays until 10:09. `advance#4` causes the expiry. |
| lost | 09:59 · 0 Unknown | There is a loss marker and no measurement. |
| marked | 09:59 · 1 Unhealthy → 10:01 · 1 Unhealthy | The marker shows a gap. The row stays. |

**Present result.** Two rows of this table are different on main, because the engine now applies a valid late change:

| Test | Result on main |
| --- | --- |
| late | 10:05 · 1 Unhealthy. The count of late rows is 1. |
| late_delete | 09:59 · 1 Unhealthy → 10:05 · 2 Unknown. The count of late rows is 1. |

These results agree with the [calculation from all the valid evidence](evidence/evidence-model.json). The [present check](../release/measurement.py) compares them.

The test makes the withdrawals and the losses after the collection. They do not show that Azure lost or withdrew the recorded observation.

### Loss and the state digest

At b924127, the host showed a gap only for the master graph. On main, each affected graph shows the gap.
The state digest includes the elements and the window values. It does not include the gaps. Thus `base` and `marked` have the same digest. [Two more controls](controls.md#additional-expected-results) compare a loss with a heartbeat at the same time.

## Canvas

At b924127, Canvas showed an earlier result without its source, and it showed a gap without a warning. The [pictures](https://github.com/abossard/sattle/tree/e202100/research/phase-3/evidence/screens) and the [browser test](https://github.com/abossard/sattle/blob/e202100/research/phase-3/evidence/canvas.mjs) of that commit are in the history.

On main, the inspector shows the reading and the rule of an earlier result. It also shows a later withdrawal and each gap. The [present browser test](../release/canvas.mjs) checks these cases. It gives no evidence of use by a new operator.

## Reproduction

The original test used Python 3.15.3, .NET SDK 11.0.101, Node 26.15.0 and Google Chrome 158.0.8127.109. The present browser test also uses Playwright 1.65.2.

**Present engine.** From the repository root, build the engine and run the check. It compares 35 cuts of 17 inputs. The [evidence record](../../EVIDENCE.md) gives the command for the browser test.

```sh
dotnet build engine -c Release
python3 -B research/release/measurement.py
```

**Original results.** Use a separate copy of b924127 and Bash. The commands compare the results with both recorded files.

```sh
set -euo pipefail
d=$(mktemp -d)
git archive b924127 engine lab/collector research/phase-3 | tar -x -C "$d"
cd -P "$d"
e=research/phase-3/evidence
python3 -B "$e/oracle.py" | cmp - "$e/expected.json"
dotnet build engine/src/Sattle.Cli -c Release -p:NuGetAudit=false
python3 -B "$e/check.py" --output "$d/results.json"
cmp "$d/results.json" "$e/results.json"
python3 -B "$e/extra.py" "$d/extra.json"
cmp "$d/extra.json" "$e/extra.json"
```
