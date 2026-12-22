# When recomputation agrees and when it does not

12 December 2026 · [Model](model.md) · [Commands and scripts](evidence/runtime.sh)

This report describes tests of commit [69ddfcd](https://github.com/abossard/sattle/commit/69ddfcd3a942d6b71f576aaf36e5589b995f58e7). The source links use that commit. **Later work corrected most of these faults.** The first table shows the present state.

**The most important fault needed two rows, a join and a withdrawal.** The engine and the reference evaluator gave the same incorrect answer. Both kept a pair of rows after the withdrawal of one row. The withdrawal was in the permitted time.

**Agreement between the two programs is not sufficient.** They use the same parser, the same catalog and the same helpers for values. Thus one incorrect interpretation can pass in both programs. The reference evaluator also keeps its own state. A test needs an expected answer that uses neither program. The present comparison with [SQLite](../../engine/tests/outside/sqlite.mjs) uses no code of Sattle.

## Present state

The engine tests include each test in this table.

| Finding | State | Present test |
| --- | --- | --- |
| [A withdrawal leaves an old pair](#a-window-keyed-by-one-side-of-a-join) | Corrected | `A_change_of_either_input_revises_the_join_while_the_window_is_retained` in the [differential tests](../../engine/tests/Sattle.Differential/DifferentialTests.cs) |
| [A replacement keeps the old row and the new row](#minimal-challenges-to-other-premises) | Corrected | `A_signed_replacement_keeps_only_the_new_row` in the same file |
| [One source supplies only one of two ports](#minimal-challenges-to-other-premises) | Corrected | `A_source_supplies_every_bound_port` in the same file |
| [One sequence rule selects values from two rows, and the minimum of integers is incorrect](#minimal-challenges-to-other-premises) | Corrected | `One_order_selects_one_input_row` in the [refactoring tests](../../engine/tests/Sattle.Differential/RefactoringTests.cs) |
| [Two different tuples have the same text](#minimal-challenges-to-other-premises) | Corrected | `Two_text_tuples_remain_distinct_in_the_trace_and_group_count` in the same file |
| [A conflict removes a required property and keeps the entity](#minimal-challenges-to-other-premises) | Corrected | `A_disputed_required_property_withholds_the_element` in the [type tests](../../engine/tests/Sattle.Differential/TypeSoundnessTests.cs) |
| [A combined patch hides an incorrect intermediate graph](#minimal-challenges-to-other-premises) | Corrected | `A_combined_patch_rejects_an_illegal_intermediate_relationship` in the [algebra tests](../../engine/tests/Sattle.Tests/AlgebraTests.cs) |
| [A row weight can overflow, and a change can have an incorrect key](#minimal-challenges-to-other-premises) | Corrected | `A_delta_requires_a_matching_key_and_representable_weight` in the same file |
| [A rejected record permits a fill value](#time-and-policy-controls) | Corrected | `An_unusable_observation_prevents_a_negative_fill_even_after_coverage` in the [differential tests](../../engine/tests/Sattle.Differential/DifferentialTests.cs) |
| [A clock step supplies a missing start time](#time-and-policy-controls) | Corrected | `A_clock_step_cannot_supply_a_missing_onset` in the [silence tests](../../engine/tests/Sattle.Differential/SilenceTests.cs) |
| [A withdrawn policy leaves its result](#withdrawing-a-policy-after-a-window-leaves-memory) | Corrected | `Withdrawing_the_only_policy_retracts_the_signal_and_transition` in the [fold tests](../../engine/tests/Sattle.Differential/FoldLookBackTests.cs) |
| [The host drops a different value as a duplicate](#adapter-and-host-challenges-from-the-external-review) | Corrected | `One_delivery_key_does_not_hide_a_dispute` in the [record tests](../../engine/tests/Sattle.Tests/RecordEnvelopeTests.cs) |
| [A missing or disputed policy gives no indication](#policy-conflict) | Corrected | `A_missing_or_disputed_policy_withholds_the_current_signal` in the [fold tests](../../engine/tests/Sattle.Differential/FoldLookBackTests.cs) |
| [A loss from one source affects a different source](#loss-of-data-from-a-different-source) | Corrected | `A_loss_applies_only_to_the_source_and_windows_that_feed_a_fill` in the [differential tests](../../engine/tests/Sattle.Differential/DifferentialTests.cs) |
| [The checker uses Text for a property with the type Any](#property-types-and-conflict-text) | Open | None. The [checker](../../engine/src/Sattle.Language/Checker.cs) still uses this default. |
| [Two different conflicts have the same text](#property-types-and-conflict-text) | Open | None. The host sends the separate values. No test found an incorrect publication. |

## Reproduce

From a full clone, run this command with .NET SDK 11.0.101. It exports 69ddfcd two times and adds the test files. It does not change a product file.

```sh
bash research/phase-2/evidence/runtime.sh
```

The script has 17 tests of Phase 2 and two tests of Phase 0. **Some tests pass only if the old engine gives the specified incorrect result.** The [Phase 0 patch](../phase-0/evidence/witnesses.patch) replaces a test input, so it needs a separate copy.

## A window keyed by one side of a join

The [rule](https://github.com/abossard/sattle/blob/69ddfcd/engine/tests/Sattle.Differential/worlds/lateness-per-input/w.ingest.gkql.json#L5) joins the rows of A and B with the key k. It uses the time of A for a window of one minute.

* A has one row at time 0. Its permitted lateness is 60 seconds.
* B has one row at time 120. Its permitted lateness is 240 seconds.
* All times are seconds. The [test](evidence/joined.fsx) adds or removes the row of B at different times d.

If the two rows are present, the correct answer is one pair with the sum 3. If one row is absent, the correct answer is empty.

| Change at d | Correct answer | Both programs at d = 299 | Both programs at d = 300 and 360 |
| --- | --- | --- | --- |
| Add the row of B | 1 pair, sum 3 | 1 pair, sum 3 | empty |
| Remove the row of B | empty | empty | 1 pair, sum 3 |

The [input port](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Runtime/Engine.cs#L455) accepted both changes through 360. But at 300 the [group](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Runtime/Operators.cs#L929) had removed its table and rejected the change. The [reference evaluator](https://github.com/abossard/sattle/blob/69ddfcd/engine/tests/Sattle.Reference/ReferenceEvaluator.cs#L209) used the same condition.

The counter of late rows did not show the difference. It had the value 1 when the group rejected the change at 300, and also when the port rejected the change at 361.

This result does not contradict [Corollary 6.5](../../paper/core/ch06-time.md#62-when-a-total-stops-changing). The row of B is not in the window of A. To make a window final, set a limit for each input that can change it.

## A positive bounded result

[One test](evidence/Phase2OracleTests.cs) uses one row that makes an entity and two rows that extend it. It adds each row one time and removes it one time.

* There are 90 possible orders and 564 batch sequences, with 2,550 batch boundaries.
* At each boundary the test calculates the expected answer with sets and single values. It uses no answer of the engine or the reference evaluator.
* All answers were equal, with 244 disputed boundaries and 1,136 edits.
* The test also applied each edit to a separate copy of the graph.

The test applies to one entity ID and one conflict rule. It does not include lineage, all programs or all times.

## Minimal challenges to other premises

| Expected behavior | Result at 69ddfcd | Source |
| --- | --- | --- |
| A replacement changes one value as one step. | At 181 seconds, the count and the sum were 1 and 3. One nanosecond later, they were 2 and 5. The port dropped the removal and accepted the new row. | [Port](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Runtime/Engine.cs#L455), [protocol](https://github.com/abossard/sattle/blob/69ddfcd/engine/PROTOCOL.md#L732) |
| Each port gets its source. | Two ports used the same source. The reference evaluator gave the pair. The engine gave no result, because one port replaced the other port. | [Engine](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Runtime/Engine.cs#L397), [reference](https://github.com/abossard/sattle/blob/69ddfcd/engine/tests/Sattle.Reference/ReferenceEvaluator.cs#L213) |
| One sequence rule selects one row. | The text of one rule had one space less than the text of the same rule in a different column. This made two groups. For the rows (A,2) and (B,1), both programs gave (B,2). | [Translation](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Gkql/GkqlSource.cs#L637) |
| The minimum uses the sequence of numbers. | For −2⁶³ and 1, the engine selected 1. The negative of −2⁶³ does not fit in 64 bits. | [Translation](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Gkql/GkqlSource.cs#L622), [arithmetic](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Runtime/Exprs.cs#L196) |
| A checked graph has all its required properties. | A conflict removed the required property. The entity stayed in the graph. | [Element layer](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Runtime/ElementLayer.cs#L477) |
| Different tuples stay different. | The programs put a separator between two fields. A field with the same separator gave an equal text. The reference evaluator and the engine trace each combined two groups. | [Reference](https://github.com/abossard/sattle/blob/69ddfcd/engine/tests/Sattle.Reference/ZSet.cs#L11), [trace](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Runtime/Engine.cs#L338) |
| A combined patch finds each incorrect graph. | One patch added a second relationship with the same ends and type. The next patch removed the first one. The graph rejected the first patch, but it accepted the combined patch. | [Combination](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Core/Algebra.cs#L35), [graph check](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Core/Graph.cs#L504), [Theorem 4.4](../../paper/core/ch04-one-change-algebra.md#43-patches) |
| Row weights are correct integers. | The largest 64-bit weight plus 1 gave −2⁶³. A change with an incorrect key gave an empty patch. | [Changes](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Core/Algebra.cs#L85) |

The tests are in [Phase2OracleTests.cs](evidence/Phase2OracleTests.cs), [joined.fsx](evidence/joined.fsx), [algebra.fsx](evidence/algebra.fsx), [trace.fsx](evidence/trace.fsx) and [group-count.fsx](../phase-0/evidence/group-count.fsx). They do not show how frequently a user finds these cases.

## Time and policy controls

[One test](evidence/Phase2CoverageTests.cs) used a rule that fills a missing count with zero. The rule entered the state `on` when a window had three or more hits. The test sent records at 60, 120 and 300 seconds. It used the batch thresholds 1 and 100000.

| Record of the hit source | State at 300 seconds |
| --- | --- |
| No record, or a loss marker at 90 | No state |
| Heartbeat | `off` |
| An incorrect type of value | `off`, one rejection |
| Value 5 at 90 | `on` |
| An incorrect type, then a valid copy at 180 | `on`, one rejection |
| An incorrect type, then a valid copy at 300 | `off`, one rejection and one late row |
| The same record two times | `on`, sum 5 |
| The same value with two different keys | `on`, sum 10 |
| Values 1 and 5 with the same key and time | The first value gives the state. One rejection. |

The third result was incorrect. The [replay](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Runtime/Replay.cs#L299) moved the clock before the [adapter](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Runtime/RecordAdapter.cs#L81) checked the record. A rejected record cannot show that the count is zero.

A [separate test](../phase-0/evidence/witnesses.patch) changed only the clock steps. With a step at 60 seconds, the graph had one signal. Without this step, it had no signal. The final input and the final clock were the same. The engine used the [clock step](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Runtime/Output.cs#L337) as the start of the entity.

### Withdrawing a policy after a window leaves memory

In [this test](evidence/policy.fsx), two hits reach the threshold in the first minute. The policy starts at 0. The test removes the policy immediately before or after the clock step to 240. At this step the window closes.

At 241, the two histories have the same hits and no policy. The correct answer has no signal. For the early removal, both programs gave no signal. For the late removal, both programs kept the signal and its transition.

A policy can end, or it can be incorrect from its start. These two changes need different rules for the previous results.

### Adapter and host challenges from the external review

* **A correction through the adapter.** The [test](evidence/Phase2CoverageTests.cs) replaced the value 5 with the value 1 for one record key. The correct answer is 1. At 270 seconds, the sum was 1. One nanosecond later, the sum was 6 and the state was `on`. The port dropped only the removal.
* **A different value with the same delivery key.** The [host](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Runtime/Host.cs#L485) checked the delivery key before the content. It reported a duplicate, and the first value gave the state. A replay of a file reported a rejection for the same records.

### Policy conflict

The [test](evidence/Phase2PolicyTests.cs) changes one input to the [fold](https://github.com/abossard/sattle/blob/69ddfcd/engine/tests/Sattle.Differential/worlds/fold-over-a-windowed-summarize/w.ingest.gkql.json#L12). The threshold comes from field `n` of the policy row.

| Window end plus lateness in seconds | Policy at this cut | Number of observations | Signal |
| ---: | --- | ---: | --- |
| 240 | No policy | 1 | No signal |
| 300 | Threshold 3 from 240 | 1 | `off` |
| 360 | Thresholds 1 and 2 from 300 | 3 | `off` |
| 420 | Threshold 4 from 360 | 4 | `on` |

At 360, each of the three thresholds gave `on` without the conflict. A duplicate of threshold 1 also gave `on`. With the conflict, the engine kept `off` for the two possible input sequences. With no previous state, it gave no signal.

The [engine](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Runtime/Operators.cs#L1554) and the [reference evaluator](https://github.com/abossard/sattle/blob/69ddfcd/engine/tests/Sattle.Reference/Denotation.cs#L474) agreed at 32 cuts in eight tests. **The result did not tell the user that the policy was missing or in conflict.** The [model](model.md#4-time-revision-and-explanation) requires this information.

### Loss of data from a different source

The [adapter](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Runtime/RecordAdapter.cs#L48) received the source ID. But the [replay](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Runtime/Replay.cs#L271) sent only the time, quantity and cause to the engine. The [fill rule](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Runtime/Output.cs#L213) examined the interval without the source ID.

The [control tests](evidence/Phase2CoverageTests.cs#L61) gave these results for the batch thresholds 1 and 100000. The window starts at 60 seconds and ends at 120 seconds.

| Input from `R` | Loss marker from `EdgeRow` | Signal at 300 seconds |
| --- | --- | --- |
| Heartbeat | None | `off` |
| Heartbeat | 90 seconds | No signal |
| Heartbeat | 120 seconds | `off` |
| Value 5 | 90 seconds | `on` |

The marker from a different source prevented the fill value in the same window. It did not remove an observation with value 5. Keep the source, scope and time interval with each loss marker. If the source is unknown, identify all possible sources of the loss.

### Property types and conflict text

The [kernel](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Core/Kernel.cs#L137) includes `Any`. The [ontology check](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Core/Ontology.cs#L177) accepts all value types for `Any`. But [Sets](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Language/Checker.cs#L775) uses [KindOfProp](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Language/Checker.cs#L703) for an entity property. Its default type is `Text`.

The [test for different types](evidence/Phase2OracleTests.cs#L155) gives property `g` the type `Any`. The checker rejects the integer 7 with the message `property g expects Text, found Integer`. The result shows a difference between the two type checks. It gives no evidence that the engine changed the integer to text.

The [test with two text values](evidence/Phase2ConflictTextTests.cs) uses the type `Text` for all values. The first pair is `["a | b","c"]`. One batch removes the first pair and adds `["a","b | c"]`. The [engine](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Runtime/Output.cs#L435) and the [reference evaluator](https://github.com/abossard/sattle/blob/69ddfcd/engine/tests/Sattle.Reference/Materialization.cs#L53) give the same conflict text for the two pairs. Each result ends with `a | b | c`.

The two lists of values in the engine are different. The [host](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Runtime/Host.cs#L712) also sends different lists. The graph stays at revision 1. The message sequence increases from 2 to 3. [The engine removes the previous conflict](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Runtime/ElementLayer.cs#L445) before it adds the next conflict. Thus the text comparison did not prevent publication in this test.

Compare the lists of values directly. The conflict text is not sufficient.
