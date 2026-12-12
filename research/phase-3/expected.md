# One minute of processor use

12 December 2026 · [Phase 3](../../PLAN.md#phase-3-checklist) · [Test oracle](evidence/oracle.py) · [Expected results](evidence/expected.json)

Does the arithmetic mean in one Azure Monitor record reach 1,200,000 nanocores?
**Yes.** The total is 2,401,268. The count is 2. The arithmetic mean is 1,200,634.
This value agrees with the recorded average. The minimum and maximum are 1,088,185 and 1,313,083.

The investigator selected the threshold after inspection of the source. It is near the mean to permit a boundary test.
This is a test of a health policy for one measurement. Azure did not supply the policy.
The same processor use is possible for correct and incorrect responses. There is no evidence of a user outcome.

## Source and scope

Use [291761e](https://github.com/abossard/sattle/commit/291761e90fb850ccbe7573a187967da9b6a5f1c1) for the product and all public inputs.
Use line 1 of the [recording](../../lab/collector/recordings/app-metrics.ndjson#L1), at `response[0].payload.records[0]`.
The [stream](../../lab/collector/streams.json) is `app-metrics`. The event hub key is `eventhub:metrics/0/3338`.
Only the first of four records in this envelope is in scope.
Use the full resource ID that ends in `res-a09270ac`, the metric `UsageNanoCores`, the time and the interval.
Use the metric name to interpret the unit. The record has no separate unit field or processor limit.

| Time on 25 November 2026, UTC | Meaning |
| --- | --- |
| 09:39:00 to 09:40:00 | Use the recorded time as the start. Use `PT1M` for the interval. Exclude the end. The times of the two samples are unknown. |
| 09:45:27.765 | Time in `enqueuedTimeUtc` for partition 0, sequence number 3338. The collector uses this time for its position. |
| 10:00:18.394725 | Start of the [poll](../../lab/collector/collect.py#L193-L202). The collector uses this time for the output envelope. |
| 10:00:22.953 | Capture time from the [event hub reader](../../lab/capture/eh-consume.mjs). This time is 4.558275 seconds after the start of the poll. |

The [collector report](../../lab/collector/README.md#recordings) identifies recordings from live runs.
Git shows the addition at b930361, the event hub name change at 0d0b825 and the resource ID changes at c5ffd58.
The [conversion of names](../../lab/fixtures/scrub.mjs#L251) protects private data.
The public file cannot confirm the original names, the deployment, the collector version in use or the accuracy of the clocks.
The [earlier reader](https://github.com/abossard/sattle/blob/b930361/lab/capture/eh-consume.mjs#L29-L51) could report success after an error.
There is no proof of full coverage. The time differences do not give a bound on delivery latency.

The [collector](../../lab/collector/sources.py#L305-L315) changes the resource ID to lower case.
It uses UTC with six digits after the decimal point and an interval in seconds.
The [output key](../../lab/collector/collect.py#L102) includes the stream, resource ID, metric, start and interval.
The key does not include the event hub position. Keep the native record for this connection.
The [existing projection](../../lab/collector/definitions/collector.ingest.gkql.json) calculates a mean. It has no health rule.
Use a separate GKQL test fixture. Do not change the product definitions.

## Expected graphs

Start with two empty graphs in each test. Compare each graph by type, all properties and directed relationships.
Use one entity of each specified type. A change from empty to present adds all four elements across both graphs.
A change to empty removes them. Require the same IDs for the same keys across the test runs.
Keep revisions and edits for the check of actual delivery.

* In `master`, make a Resource with the resource ID as its name. Make a Reading with the metric name, time, total, count and collector key. Connect Resource to Reading with Reports.
* In `health`, make a Signal from Reading. Give the metric name, arithmetic mean, threshold and health state. A mean at or above the threshold gives `Unhealthy`. A lower mean gives `Healthy`.
* Without an applicable record, expect two empty graphs. Use `Unknown` for the interpretation of an absent Signal. Do not expect an entity with that value.

## Cuts and controls

Use the start of the capture minute minus 60 seconds for the logical time.
Compare after each envelope. Do not add a final clock advance.
Use the [25 minute limit](../../lab/collector/definitions/collector.ingest.gkql.json#L15) for both signs.
Include the limit. Use a test period of 30 minutes from event time for expiry.
The first cut with the original record has logical time 09:59. All times in the table are logical times in UTC.

| Test | Change to the original test | Expected result at successive cuts |
| --- | --- | --- |
| base | None | Unhealthy |
| equal | Threshold 1,200,634 | Unhealthy |
| above | Threshold 1,200,635 | Healthy |
| limit | Arrival at 10:04 | Unhealthy |
| late | Arrival at 10:05 | Unknown. One late row. |
| withdraw | Withdrawal at 10:01 | Unhealthy, Unknown |
| late_delete | Withdrawal at 10:05. Advance to 10:09. | Unhealthy, Unhealthy, Unknown. One late row from cut 2. |
| expiry | Advance to 10:08 and 10:09. | Unhealthy, Unhealthy, Unknown |
| lost | Replace delivery with one loss marker. | Unknown. One loss. |
| marked | Add a loss marker at 10:01 for the same minute of event time. | Unhealthy, Unhealthy. One loss at cut 2. |

Also test the [evidence model](../phase-2/model.md) separately.
If a late record is valid, use it until expiry. If a withdrawal is authoritative, remove its support immediately.
Thus `late` must give Unhealthy at cut 1. At cut 2 of `late_delete`, the result must be Unknown.
A loss marker alone does not withdraw the known record. It prevents a claim of full coverage.
There is no independent evidence of a correction or loss in the recording. The controls are test inputs.

The independent agent calculated the results from the public record and these conditions.
The test oracle uses no collector, engine, projection code or reference evaluator.
Run `python3 -B research/phase-3/evidence/oracle.py` and compare the output with the expected results.

## Clarification after review

The [poll procedure](../../lab/collector/collect.py#L99-L112) gives records or a heartbeat after a successful read.
It cannot supply the withdrawals and loss markers for this metric. Those controls start at the adapter.
The Signal has no property for the resource or event interval.
The [additional tests](controls.md) check collector corrections separately.

Commit fbe054a contains the original test oracle. Its expected output is unchanged.
The current oracle also calculates [all valid evidence](evidence/evidence-model.json) with `--evidence`.
This calculation uses the previous two expectations for late evidence.
The requirement to show a gap for each graph was added at facd174 after review.
The [test script](evidence/check.py) compares both graphs, the health state and both gap indications at all 16 cuts.
