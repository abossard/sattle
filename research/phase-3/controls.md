# Additional controls from the Gemini review

13 December 2026 · [Original test](expected.md) · [Review](audit.md)

## Expected results before the additional engine tests

Keep the original ten tests and expected results. Use the same clock and rules unless specified.
The test inputs below are changes to the public recording or its delivery.
The additional controls do not supply evidence of a real correction, withdrawal or loss.
Use a new host for each history. Use one batch for each envelope that supplies rows.

Use A, B, C and D for records 0, 1, 2 and 3 of the [first event](../../lab/collector/recordings/app-metrics.ndjson#L1).
They have the same resource ID. Each has count 2 and an interval of 60 seconds.
A, B and C give `UsageNanoCores` at 09:39, 09:40 and 09:41 UTC.
Their arithmetic means are 1,200,634, 1,225,932 and 1,233,382.5 nanocores.
Each gives Unhealthy. D gives `WorkingSetBytes` at 09:39. It gives no Signal.

For each applicable record, expect one Reading and one Reports edge from the single Resource.
Keep the Resource while at least one Reading remains.
Use the [property sources](README.md#property-sources) for each element.
Use the collector key of each record for its identity.
In the published properties expect `minute.name` and `minute.threshold`.
The [export](../../engine/src/Sattle.Runtime/Export.cs#L37-L42) adds the module name because the [kernel](../../engine/src/Sattle.Core/Kernel.cs#L74-L82) also uses both names.

Make correction R for A by changing the total to 2,000,000 and the minimum, maximum and average to 1,000,000.
Keep the count, key and event time. Use the [collector](../../lab/collector/collect.py#L67-L86) to get this change.
Expect a mean of 1,000,000 and Healthy. Use these sequences for the checks.
Times in the table are logical times. A dash means two empty graphs.

| Test | Changes | Expected active readings after each envelope | Other checks |
| --- | --- | --- | --- |
| revision | A, R at 10:01, restore A at 10:02 | A → R → A | Each correction gives two rows. Keep both graph IDs for the Reading and Signal. Change only the total, mean and state. |
| late_revision | A, R at 10:05, withdrawal at 10:06 | A → A → A | The port excludes both rows of R. It also excludes the withdrawal. Expect 2 and then 3 late rows. For authoritative evidence expect A → R → empty. |
| duplicate | A, same value at 10:00, withdrawal at 10:01 | A → A → — | No row for the duplicate. One withdrawal removes the support. |
| conflict | A and R at the same capture time, in that order | A → A | One adapter rejection. The second value cannot replace the first. |
| group | A, B, C, D, withdraw A at 10:01, advance to 10:09 | A → AB → ABC → ABCD → BCD → BC | D adds no Signal. Removal of A leaves B and C. Only D expires at this last cut. |
| zero | Set count to zero | — | The count condition excludes this row. |
| grain | Set the interval to 120 seconds | — | The interval condition excludes this row. |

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
