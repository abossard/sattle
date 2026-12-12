# When recomputation agrees and when it does not

2.3 · 12 December 2026 · 69ddfcd · [Model](model.md) · [Commands and scripts](evidence/runtime.sh)

**The strongest counterexample needs two rows, a join and a withdrawal.** The two evaluators agree with each other. Both preserve a pair after one member has left, despite the withdrawal arriving within that member's declared lateness. A separate exhaustive test of a small untimed fragment found no mismatch. These are compatible results.

From a full checkout run `bash research/phase-2/evidence/runtime.sh` with SDK 11.0.101. It exports the pinned engine twice, compiles temporary tests beside the real differential suite and runs F# scripts beside those assemblies. Package restore or cached dependencies are needed. The current test script has 17 Phase 2 tests and two tests from Phase 0. Passing means that the stated observations, including defects, reproduced. The [Phase 0 patch](../phase-0/evidence/witnesses.patch) **replaces** the fill fixture. Combining it with the new coverage test in one build changed the expected absent result to covered. The separate exports prevent this contamination. No product files change.

## A window keyed by one side of a join

The unchanged [lateness-per-input rule](../../engine/tests/Sattle.Differential/worlds/lateness-per-input/w.ingest.gkql.json#L5) projects B's time away, joins on k and uses A's time for a minute window. A has (k,1,t=0,L=60). B has (k,2,t=120,L=240). Times in [joined.fsx](evidence/joined.fsx) are seconds from a fixed minute boundary. At 0 insert A. In the insert case B first arrives at d. In the withdrawal case insert B at 120 and remove that identical row at d. Advance all runs to 361. The independent answer follows by enumerating the single candidate pair and summing its two numbers when both are live.

| Change at d | Surviving rows | Rebuild from survivors | Engine and reference at d=299 | Both at d=300 and 360 |
| --- | --- | --- | --- | --- |
| +B | A,B | 1 pair, total 3 | 1,3 | empty |
| −B | A | empty | empty | 1,3 |

The [port](../../engine/src/Sattle.Runtime/Engine.cs#L455) admits either sign through 360 inclusive. At frontier 300, [PastRevision](../../engine/src/Sattle.Runtime/Operators.cs#L67) is true for [0,60). [The group](../../engine/src/Sattle.Runtime/Operators.cs#L929) has dropped that table and refuses to recreate it. The [reference](../../engine/tests/Sattle.Reference/ReferenceEvaluator.cs#L209) also applies both [limits](../../engine/tests/Sattle.Reference/ReferenceEvaluator.cs#L244). The first wrong effect is the rejected derived update at 300. Repeating the same ordered log can faithfully reproduce the stale result.

An additional withdrawal trace narrows where this happens. In [joined.fsx](evidence/joined.fsx#L51) inspect the B projection, join, window assignment and summary immediately after removal. Their row counts are (0,0,0,0) at 299, (0,0,0,1) at 300 and 360, and (1,1,1,1) at 361. The late counter is 0, 1, 1 and 1 respectively. At 361 the negative row fails admission before the join. The same counter value can describe two different rejection sites.

The insertion histories have different B arrival stamps. The **withdrawal** histories in the table (299, 300 and 360) share the same original arrivals, surviving input A, no B and final clock. They refute dependence on terminal port collections and clock alone for this interpretation of [R1](../../paper/core/ch07-requirements-on-a-projection-language.md#73-the-requirements). They do not refute [Corollary 6.5](../../paper/core/ch06-time.md#62-when-a-total-stops-changing). B is outside A's window and the corollary only stabilizes in-range on-time rows under its withdrawal premise. Prove temporal locality over the entire join, keep a revisable history or expose a frozen answer with missed corrections. The largest input lateness alone cannot establish finality.

## A positive bounded result

[AllOrdersAndLegalPartitions](evidence/Phase2OracleTests.cs) uses one creator a(K,G,1) and two extenders b(K,H,2), b(K,G,3) in [conflicting-fragments](../../engine/tests/Sattle.Differential/worlds/conflicting-fragments/w.ingest.gkql.json#L8). Each is added once and withdrawn once after its addition. There are 6! / 2³ = 90 orders. Force boundaries across source changes and enumerate all subsets of the other five possible gaps. This yields 564 schedules and 2,550 consumed nonempty batch boundaries including repetitions across schedules.

At each boundary, start with the raw prefix. Retain each positive atom whose negative is absent. No creator means no entity. Otherwise g is the sole distinct group among all live atoms and n the sole distinct number among live extenders, when unique. Multiple candidates omit that field and record the alternatives. For example +a,+b(H) leaves n=2 and g disputed. Removing b restores G and withdraws n. The expected calculation uses plain sets and scalars. It reads no engine or reference answer.

* Compare typed fields, entity existence, edges, windows and current conflict alternatives to the incremental engine, the reference at that prefix and a fresh canonical rebuild for each of eight live sets. Assert one stable opaque ID. Independently apply every structural edit to a replica with checked revision and before-state.
* All matched, including **244 disputed boundaries and 1,136 edits**. This checks a one-ID fragment under its specified omission rule. It does not verify the hash, the lowerer for all programs, every temporal schedule, receipt lineage, conflicts on a wire or an unbounded graph.
* [EngineRun](../../engine/tests/Sattle.Differential/EngineRun.cs#L26) shares the typed catalog and value adapters. [ReferenceEvaluator](../../engine/tests/Sattle.Reference/ReferenceEvaluator.cs#L22) retains temporal state. Its batch calculation is useful but cannot judge common translation or admission mistakes. Equality to a separate expected answer matters.

## Minimal challenges to other premises

| Law or premise | Probe and first difference | Boundary and resolution |
| --- | --- | --- |
| A replacement atomically substitutes one value | [WithdrawalAtAndBeyondThePortBoundary](evidence/Phase2OracleTests.cs) in [window-late-revise](../../engine/tests/Sattle.Differential/worlds/window-late-revise/w.ingest.gkql.json#L5). Submit −(t=1,n=2), +(t=2,n=3) at clock 181 vs 181 + 1 ns. At 182 both evaluators give count/sum (1,3) vs (2,5), under singleton, combined and internally reversed batches. | Both match their admitted rebuild. The desired current set contains only n=3. [Per-sign filtering](../../engine/src/Sattle.Runtime/Engine.cs#L455) drops only the removal, as allowed by [the protocol](../../engine/PROTOCOL.md#L732). This input uses signed rows. The adapter-level control below reaches the same failure class. Treat the correction as one unit or report the surviving stale contribution. |
| Every bound port receives its source | [joined.fsx](evidence/joined.fsx) binds both a and b ports to source a in one graph. One a(k,1,t=0) should self-join at clock 61 into (1,2). Reference does. Engine is empty. | [Checker](../../engine/src/Sattle.Language/Checker.cs#L1363) rejects multiple graphs, accepts this wiring. [One dictionary slot](../../engine/src/Sattle.Runtime/Engine.cs#L397) overwrites the other port, unlike [reference fan-out](../../engine/tests/Sattle.Reference/ReferenceEvaluator.cs#L213). Require total fan-out with independent port admission or reject that binding. |
| One order expression selects one row | [OneSpaceCanSplitOneWinner](evidence/Phase2OracleTests.cs) removes one space in the k aggregate's order in [group-last-of-one-row](../../engine/tests/Sattle.Differential/worlds/group-last-of-one-row/w.ingest.gkql.json#L9). JSON deep equality holds. Tied n=1 rows (A,2),(B,1) yield (A,2) then **(B,2)** in both evaluators, both orders and both batch sizes. | [Lowering](../../engine/src/Sattle.Gkql/GkqlSource.cs#L590) promises one row but [groups by raw text](../../engine/src/Sattle.Gkql/GkqlSource.cs#L637). [Runtime](../../engine/src/Sattle.Runtime/Operators.cs#L616) and [reference](../../engine/tests/Sattle.Reference/Denotation.cs#L273) use those groups. Test membership independently of tie preference. Group by typed expression and declare tie order. Fixed-text determinism is a different property. |
| Minimum respects numeric order | [MinimumIntegerIsAValidMinimum](evidence/Phase2OracleTests.cs) changes arg_max to arg_min. Of −2⁶³ and 1, the engine chooses 1 and the reference chooses −2⁶³. | [Negating the key](../../engine/src/Sattle.Gkql/GkqlSource.cs#L622) hits [unchecked long negation](../../engine/src/Sattle.Runtime/Exprs.cs#L196) vs [reference arithmetic](../../engine/tests/Sattle.Reference/Expressions.cs#L71). Compare directly. No prevalence estimate. |
| A checked graph always conforms | [ObserveR3Conflict](../phase-0/evidence/witnesses.patch) again left Out(k0) without required s when offered g0 and g0!. One property conflict and RequiredProperty. | [ElementLayer](../../engine/src/Sattle.Runtime/ElementLayer.cs#L477) omits a disputed field. [The older test guard](../../engine/tests/Sattle.Differential/TypeSoundnessTests.cs#L158) qualifies the contract. Fail closed for required facts in the typed interface or type a separate conflict result. Resolving the Pod example did not change the general operator. |
| Graph, trace and reference use unambiguous tuples | [group-count.fsx](../phase-0/evidence/group-count.fsx) again gives a reference count 2 vs two correct 1s. [trace.fsx](evidence/trace.fsx) adds a project(k,g) before grouping. With separator U+001F denoted ␟, (a␟tb,c) and (a,b␟tc) form two correct groups but one traced row of weight 2. | [Reference](../../engine/tests/Sattle.Reference/ZSet.cs#L11) uses tag t: and [production trace](../../engine/src/Sattle.Runtime/Engine.cs#L338) uses t. The two fixtures differ. [Preview](../../engine/src/Sattle.Runtime/Drafts.cs#L317) consumes the trace. Use structured keys. No browser result inferred. |
| Composition detects every illegal intermediate | [algebra.fsx](evidence/algebra.fsx) begins with r0(src,dst,Edge). Add r1 with the identical tuple then remove r0. First patch rejected. Combined patch succeeds, as does the legal remove-first chain. | [Theorem 4.4](../../paper/core/ch04-one-change-algebra.md#43-patches) uses per-key guards. [Then](../../engine/src/Sattle.Core/Algebra.cs#L35) composes those, [Graph.Check](../../engine/src/Sattle.Core/Graph.cs#L504) additionally enforces tuple uniqueness. Validate every intermediate before compression. |
| All deltas behave as mathematical integers on well-keyed facts | [Same probe](evidence/algebra.fsx) adds 1 to maximum signed 64-bit weight and observes −2⁶³. Deliberately miskeying r1 under r0 materializes r1 but yields an empty patch. | [Delta](../../engine/src/Sattle.Core/Algebra.cs#L85) accepts the raw pair and operates on long. Require key consistency and representable intermediates. Malformed and extreme API inputs only. No ordinary emitted patch shown to do this. |

## Time and policy controls

[RejectedStillReports](evidence/Phase2CoverageTests.cs) drives the real capture parser, Replay and RecordAdapter. Give the item its own row type to isolate hit progress in [fill-and-no-data](../../engine/tests/Sattle.Differential/worlds/fill-and-no-data/w.view.v.gkql.json#L11). The rule has fill 0, 3 minute freshness and lateness, entry threshold 3 and one entering window. At logical seconds 60, 120 and 300 send an item, test envelope and unrelated heartbeat. Capture stamps lead the logical clock by 60 seconds. Flush without an EOF advance.

| Test envelope or retry | Signal at 300 for chunks 1 and 100000 |
| --- | --- |
| No hit-source envelope or explicit loss at 90 | absent |
| Hit-source heartbeat | off |
| Integer n sent as text “five” | off, one rejection |
| Valid hit 5 at event second 90 | on |
| Reject then valid retry at clock 180 | on, one rejection |
| Reject then valid retry at clock 300 | off, one rejection and one late row |
| Same key, time and hit 5 twice | on, sum 5, no rejection |
| Same hit twice on distinct keys | on, sum 10, no rejection |
| Same key and capture time with hits 1 then 5, or 5 then 1 | off with sum 1, or on with sum 5. One rejection either way. |

[Replay](../../engine/src/Sattle.Runtime/Replay.cs#L299) reports progress before [validation](../../engine/src/Sattle.Runtime/RecordAdapter.cs#L81). The result fits [envelope progress](../../engine/PROTOCOL.md#L392), but progress cannot justify imputing a known zero after rejection. Revoke affected coverage until repair. At the record boundary the [adapter](../../engine/src/Sattle.Runtime/RecordAdapter.cs#L89) rejects a disagreeing second copy while leaving the first active. This differs from the [watch case](replacement.md#counterexamples-beyond-replacement), where the converter suppresses the second report without a rejection. Both differ from withholding the disputed value. The tested rule is synthetic. Neither engine/definitions nor engine/tutorial declares this fill setting at the checkpoint.

Separately, [FillOnlyObservation](../phase-0/evidence/witnesses.patch) reproduced one Signal vs none when including or omitting an advance at 60 before 120, holding final master, progress and frontier fixed. [Presence](../../engine/src/Sattle.Runtime/Output.cs#L337) is inferred from ticks. [Fill itself reads since](../../engine/src/Sattle.Runtime/Output.cs#L213), qualifying the claim in the [time table](../../docs/gkql-conformance.md#L105) that only the no-data record reads it. Require onset as input for last-state semantics. [Current fold](../../engine/src/Sattle.Runtime/Operators.cs#L1093) retains a seed at look-back. [Conformance notes](../../docs/gkql-conformance.md#L108) describe a future faithful drain alongside current behavior. The successful tests do not supply that premise.

### Withdrawing a policy after a window leaves memory

A fresh reviewer proposed [this additional probe](evidence/policy.fsx). In the unchanged [fold fixture](../../engine/tests/Sattle.Differential/worlds/fold-over-a-windowed-summarize/w.ingest.gkql.json#L5), two hits at 0 and 1 reach threshold 2 for the first minute. Add policy at 0. Remove it at 239, or move the same removal just after the advance to 240. With a one-minute window and three minutes of lateness, that advance closes the window and takes it out of the look-back. Both histories end at 241 with identical hits and no policy. A rebuild without policy gives no active key. Both evaluators give no output for the early removal. Both retain Signal on and Transition on for the late removal.

[Touch and Drop](../../engine/src/Sattle.Runtime/Operators.cs#L1386) bound revision to retained windows. [Reference seed semantics](../../engine/tests/Sattle.Reference/Denotation.cs#L423) preserve the expired transition. This is consistent with a frozen decision about the past. It violates recomputation using only the current policy collection. A prospective policy ending, an amendment declaring it invalid from inception and a correction to its recorded start need distinct effective times and revision rules. The [mathematical control](evidence/contracts.py) also tests agreement at the greatest eligible start. If different policies have the same last applicable start, [InForce](../../engine/src/Sattle.Runtime/Operators.cs#L1324) gives `null`. The engine does not reject the rows. See the [policy test](#policy-conflict).

### Adapter and host challenges from the external review

The review asked whether the signed correction really occurs through admission. [SameRecordCorrectionThroughReplay](evidence/Phase2CoverageTests.cs) uses the split fill fixture, capture parser, adapter, replay and engine. Set replay lag to zero and advance resolution to 1 ns so the capture stamp directly controls the clock. Keep the rule's 180 s port lateness. Report item K at 60 and n=5 at t=90 captured at 120. Replace that same record key with n=1 at t=91, captured at 270 or 270 + 1 ns. Advance to 300 with an unrelated heartbeat. The independent current-row answer is 1 in both histories.

At 270 both signs pass. The sum is 1 and the signal off. One nanosecond later only +1 is admissible. The sum is 6 and the signal on. Each result holds at chunk sizes 1 and 100000, with no adapter rejection and late counts 0 and 1 respectively. [Replay](../../engine/src/Sattle.Runtime/Replay.cs#L319) keeps one record's writes in one chunk. [The port](../../engine/src/Sattle.Runtime/Engine.cs#L455) still filters them separately. The custom clock isolates a boundary, without claiming this cadence as a default.

[HostDeduplicatesBeforeRejectingAnEqualTimeDisagreement](evidence/Phase2CoverageTests.cs) repeats the 1 vs 5 disagreement with a common **outer envelope key** as well as a common payload key. In-process [LiveEnvelope](../../engine/src/Sattle.Runtime/Host.cs#L485) with a synthetic source checks the recent-key set and [Counts](../../engine/src/Sattle.Runtime/RecordAdapter.cs#L37) before Consume. Equal capture time gives Duplicate, even for changed content. The source position reaches 4, the envelope log contains three entries and the first value determines off vs on at both chunks. Ordinary replay above reports a rejection. This bounds the claim to a key still in the host's deduplication window. No broker was used.

### Policy conflict

The [test](evidence/Phase2PolicyTests.cs) changes one input to the [fold](../../engine/tests/Sattle.Differential/worlds/fold-over-a-windowed-summarize/w.ingest.gkql.json#L12). The threshold comes from field `n` of the policy row. The initial test fixture used the same threshold for all rows.

| Window end plus lateness in seconds | Policy at this cut | Number of observations | Signal |
| ---: | --- | ---: | --- |
| 240 | No policy | 1 | No signal |
| 300 | Threshold 3 from 240 | 1 | `off` |
| 360 | Thresholds 1 and 2 from 300 | 3 | `off` |
| 420 | Threshold 4 from 360 | 4 | `on` |

At 360, each of the three thresholds gave `on` without the conflict. A duplicate of threshold 1 also gave `on`. With the conflict, the engine kept `off` for the two possible input sequences. With no previous state, it gave no signal.

The [engine](../../engine/src/Sattle.Runtime/Operators.cs#L1554) and the [reference evaluator](../../engine/tests/Sattle.Reference/Denotation.cs#L474) agreed at 32 cuts in eight tests. The two graph reports showed no conflict. The engine gave no fault or conflict indication. **The result does not tell the user that the policy is missing or in conflict.** The [model](model.md#4-time-revision-and-explanation) requires this information.

### Loss of data from a different source

The [adapter](../../engine/src/Sattle.Runtime/RecordAdapter.cs#L48) receives the source ID. [SourceLoss](../../engine/src/Sattle.Runtime/Replay.cs#L271) sends only the time, quantity and cause to [RecordLoss](../../engine/src/Sattle.Runtime/Engine.cs#L508). The engine puts a loss marker on the master window. [The fill rule](../../engine/src/Sattle.Runtime/Output.cs#L213) examines [the interval](../../engine/src/Sattle.Runtime/Output.cs#L143) without the source ID.

The [control tests](evidence/Phase2CoverageTests.cs#L61) gave these results for the batch thresholds 1 and 100000. The window starts at 60 seconds and ends at 120 seconds.

| Input from `R` | Loss marker from `EdgeRow` | Signal at 300 seconds |
| --- | --- | --- |
| Heartbeat | None | `off` |
| Heartbeat | 90 seconds | No signal |
| Heartbeat | 120 seconds | `off` |
| Value 5 | 90 seconds | `on` |

The marker from a different source prevented the fill value in the same window. It did not remove an observation with value 5. Keep the source, scope and time interval with each loss marker. If the source is unknown, identify all possible sources of the loss.

### Property types and conflict text

The [kernel](../../engine/src/Sattle.Core/Kernel.cs#L137) includes `Any`. The [ontology check](../../engine/src/Sattle.Core/Ontology.cs#L177) accepts all value types for `Any`. But [Sets](../../engine/src/Sattle.Language/Checker.cs#L775) uses [KindOfProp](../../engine/src/Sattle.Language/Checker.cs#L703) for an entity property. Its default type is `Text`. The previous source reference was for a row field.

The [test for different types](evidence/Phase2OracleTests.cs#L155) gives property `g` the type `Any`. The checker rejects the integer 7 with the message `property g expects Text, found Integer`. The result shows a difference between the two type checks. It gives no evidence that the engine changed the integer to text.

The [test with two text values](evidence/Phase2ConflictTextTests.cs) uses the type `Text` for all values. The first pair is `["a | b","c"]`. One batch removes the first pair and adds `["a","b | c"]`. The [engine](../../engine/src/Sattle.Runtime/Output.cs#L435) and the [reference evaluator](../../engine/tests/Sattle.Reference/Materialization.cs#L53) give the same conflict text for the two pairs. Each result ends with `a | b | c`.

The two lists of values in the engine are different. The [host](../../engine/src/Sattle.Runtime/Host.cs#L712) also sends different lists. The graph stays at revision 1. The message sequence increases from 2 to 3. [The engine removes the previous conflict](../../engine/src/Sattle.Runtime/ElementLayer.cs#L445) before it adds the next conflict. Thus the text comparison did not prevent publication in this test.

For the host test only, source `b` has a copy of the row type with the name `RB`. The [adapter check](../../engine/src/Sattle.Runtime/Adapters.cs#L65) rejects the same row type on the two sources. Only source `a` supplies data. Compare the lists of values directly. The conflict text is not sufficient.
