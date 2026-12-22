# Additional controls

13 December 2026 · [Phase 3](README.md) · [Original test](expected.md)

This report describes tests of commit [b924127](https://github.com/abossard/sattle/commit/b924127). The source links use that commit. Two results are different on main. The [present state](#present-state) gives them.

## Expected results before the additional engine tests

Keep the original ten tests and expected results. Use the same clock and rules unless specified.
The test inputs below are changes to the public recording or its delivery.
The additional controls do not supply evidence of a real correction, withdrawal or loss.
Use a new host for each history. Use one batch for each envelope that supplies rows.

Use A, B, C and D for records 0, 1, 2 and 3 of the [first event](https://github.com/abossard/sattle/blob/b924127/lab/collector/recordings/app-metrics.ndjson#L1).
They have the same resource ID. Each has count 2 and an interval of 60 seconds.
A, B and C give `UsageNanoCores` at 09:39, 09:40 and 09:41 UTC.
Their arithmetic means are 1,200,634, 1,225,932 and 1,233,382.5 nanocores.
Each gives Unhealthy. D gives `WorkingSetBytes` at 09:39. It gives no Signal.

For each applicable record, expect one Reading and one Reports edge from the single Resource.
Keep the Resource while at least one Reading remains.
Use the [property sources](README.md#property-sources) for each element.
Use the collector key of each record for its identity.
In the published properties expect `minute.name` and `minute.threshold`.
The [export](https://github.com/abossard/sattle/blob/b924127/engine/src/Sattle.Runtime/Export.cs#L37-L42) adds the module name because the [kernel](https://github.com/abossard/sattle/blob/b924127/engine/src/Sattle.Core/Kernel.cs#L74-L82) also uses both names.

Make correction R for A by changing the total to 2,000,000 and the minimum, maximum and average to 1,000,000.
Keep the count, key and event time. Use the [collector](https://github.com/abossard/sattle/blob/b924127/lab/collector/collect.py#L67-L86) to get this change.
Expect a mean of 1,000,000 and Healthy. Use these sequences for the checks.
Times in the table are logical times. The word "empty" means two empty graphs.

| Test | Changes | Expected active readings after each envelope | Other checks |
| --- | --- | --- | --- |
| revision | A, R at 10:01, restore A at 10:02 | A → R → A | Each correction gives two rows. Keep both graph IDs for the Reading and Signal. Change only the total, mean and state. |
| late_revision | A, R at 10:05, withdrawal at 10:06 | A → A → A | The port excludes both rows of R. It also excludes the withdrawal. Expect 2 and then 3 late rows. For authoritative evidence expect A → R → empty. |
| duplicate | A, same value at 10:00, withdrawal at 10:01 | A → A → empty | No row for the duplicate. One withdrawal removes the support. |
| conflict | A and R at the same capture time, in that order | A → A | One adapter rejection. The second value cannot replace the first. |
| group | A, B, C, D, withdraw A at 10:01, advance to 10:09 | A → AB → ABC → ABCD → BCD → BC | D adds no Signal. Removal of A leaves B and C. Only D expires at this last cut. |
| zero | Set count to zero | empty | The count condition excludes this row. |
| grain | Set the interval to 120 seconds | empty | The interval condition excludes this row. |

Also compare the CLI defaults with the specified test options.
With the default final clock advance, the first two inputs of `expiry` give logical time 10:11 and empty graphs.
With the final advance off, expect time 10:08 and A.
For a withdrawal one second after the original capture, both records have the same logical time.
The default batch threshold of 2,000 can combine them. Expect no graph patch.
At threshold 1 expect one addition patch and one removal patch for each graph.

For the original tests, calculate the [second answer](expected.md#cuts-and-controls) at all 16 cuts.
Require a visible gap for each affected graph after a loss marker.
The known reading still supports the narrow claim in `marked`.
Expect the implementation to give the marker for master only. Compare this result with the evidence requirement for both graphs.

## Additional expected results

The original test compares the graph after a loss marker with the graph at the preceding cut.
Also compare two deliveries at the same logical time. Replace only the loss payload with a heartbeat.
For `lost` at 09:59 expect two empty graphs. For `marked` at 10:01 expect the same Reading and Unhealthy Signal.
Expect the same patches and graph digests in each pair. Only the loss input must give a partial window.

Challenge the patch check with a wrong previous value, a repeated edit and a wrong initial revision.
Each change must cause the check to fail. An unchanged sequence must give two empty graphs after withdrawal.

## Results

The [seven tests](evidence/extra.py) matched the table at all 19 cuts.
The [results](evidence/extra.json) include the input digests, edits for each graph, state digests, rows, late rows and rejections.
Use the [reproduction commands](README.md#reproduction) with the original tests.

* **Collector limit.** The [control inputs](evidence/controls.py) use the actual poll function.
  After the full first poll, the cursor is at 09:57:41.115. The first event at 09:45:27.765 is outside the poll overlap of 300 seconds.
  Another poll with that event and the correction gives a heartbeat and `outside overlap: 4`. No correction reaches the adapter.
  To test admission of the correction, use only the first event in the initial poll.
  Its four output envelopes agree with the first four of the full poll. This restriction keeps the position in the overlap.
* **Value correction.** At 10:01 the correction changes one Reading and one Signal. Each patch gives both the previous and the new properties.
  The same Signal changes from Unhealthy to Healthy and back to Unhealthy at 10:02. Both changes keep the IDs.
  At 10:05 the late correction gives two late rows, one for each sign.
  At 10:06 the adapter gives the withdrawal. The late count increases to three.
  The original Unhealthy Signal stays at both cuts. An authoritative correction would give Healthy and then Unknown.
* **Repeat delivery and conflict.** The unchanged poll gives a heartbeat.
  The duplicate test repeats the reading after collection and changes its capture time. No second row enters the engine.
  The conflict test gives the two different values at one capture time. The first remains and the adapter rejects the second.
* **Four records.** The first four cuts give four master patches and three health patches.
  The third mean keeps its fractional part. D has a Reading and no Signal.
  The withdrawal removes one Reading, one edge and one Signal. Expiry removes D and its edge.
  The Resource, B and C remain. The two separate filter controls give empty graphs.
  The zero count with a positive total is an intentionally incorrect input.
* **CLI defaults.** Both comparisons gave the expected result.
  The [final advance](https://github.com/abossard/sattle/blob/b924127/engine/src/Sattle.Runtime/Replay.cs#L364-L369) changed the last result of the two-input expiry test.
  The default batch combined the same-minute addition and withdrawal. At threshold 1 both patches were available for each graph.
  The original case uses `--chunk 1 --no-flush` to keep each cut available for inspection.

## Present state

The [present check](../release/measurement.py) uses the same seven inputs with the engine on main. These two tests have a different result:

| Test | Result at b924127 | Result on main |
| --- | --- | --- |
| late_revision | A → A → A | A → R → empty. The engine applies the late correction and the late withdrawal. |
| conflict | A → A | A → empty. Both graphs show a gap with the reason `recordConflict`. |

The limit of the collector stays. A change outside the poll overlap gives a gap, and the engine does not receive the change.
