# What changes at each logical cut?

**Follow-up.** [Offline fixes and current checks](follow-up.md) supersede the original converter, tutorial and scoring observations below. Use b48a6af to reproduce the historical result.

1.4 · 2026-12-12 · [Input distinctions](pairs.md) · [Independent specification](evidence/cuts.py)

**Contract for a finite experiment.** Does at least one witnessed initiating attempt from A map to B in W? Separately, did the client of trial k receive a 2xx response in W? The trial is specified independently of A → B. A transport witness cannot answer the client question. These are research expectations, with one extra withheld client instrument introduced as a positive control.

## Clock and support

* W = [0,10) seconds. In this fixture event times are exact. Receipt time is the logical clock on entry, which can stay still while the cut number increases. Use a monotone logical frontier. In a deployment retain source time, observation/ingestion time, arrival, processing and actual publication clocks separately. A timestamp with error ε denotes [t−ε,t+ε]. Require every admissible time to fall in W and the unique binding interval, or carry possible membership. A possible but uncertain witness can block a negative. For two clocks with bounded errors subtract endpoints conservatively, adding both uncertainties to each side of the duration. Without a bound, abstain on ordering or lag that requires one. Reject clock regression as an invalid schedule, record a wall clock step as loss of calibration, and re-establish bounds before joining across it.
* At cut i take all delivered records through i, grouped by scoped key. Use greatest authoritative version **per key**. Same-version duplicates add no support. Same-version disagreement blocks the affected predicate until superseded. A higher tombstone removes the fact but stays in the version history. These versions are stipulated source revisions, never arrival timestamps or cross-resource Kubernetes comparisons.
* f and g certify distinct initiating attempts from known A to endpoint x at the stated second. j maps x to one controller generation throughout W. z certifies or disputes an exhaustive census of the relevant attempts through W, including all producers, pre-export capture, transport, admission and corrections known to that checkpoint. z is a **strong synthetic premise**, revocable on contrary evidence. A contradiction to a certified empty census must revoke or dispute it in the same cut. Do not infer z from a timer. k reports the matched external client status at second 9. A later revision replaces its earlier value. No receipt gives no status.
* Accept backdated corrections and recompute current answers for W until display expiry at 30 s. Preserve all cuts and later amendments in history. Expiry only removes the current view. A missing history requires an explicit gap and recovery from an authoritative replay before claiming repaired results. The 10, 30 and mutant 2 s constants are investigator choices for this test. They carry no production recommendation.

## Hand calculation

Each row is a cut, with all additions in that row atomic. The j column is the complete binding support carried forward. Read Y and N as supported true and false, ? as abstention. A gap is retained even when a positive witness suffices. A change in support alone revises the explanation. Before z, coverage is unknown.

| Cut | Clock | Change | j | z | A → B in W | Client 2xx |
| ---: | ---: | --- | --- | --- | --- | --- |
| 0 | 0 | empty | – | – | ? | ? |
| 1 | 5 | f1 at 4 | – | – | ? unbound | ? |
| 2 | 6 | j1 maps x to B | j1 | – | Y f1 | ? |
| 3 | 6 | redeliver f1 | j1 | – | Y f1 | ? |
| 4 | 10 | f2 withdraws f1 | j1 | – | ? | ? |
| 5 | 12 | z1 complete | j1 | z1 | N | ? |
| 6 | 12 | z2 reports loss | j1 | z2 | ? gap | ? |
| 7 | 14 | late g1 at 8 | j1 | z2 | Y g1 | ? |
| 8 | 15 | j1 also names D | j1×2 | z2 | ? conflict | ? |
| 9 | 16 | j2 confirms B | j2 | z2 | Y g1 | ? |
| 10 | 16 | g2 corrects time to 10 | j2 | z2 | ? gap | ? |
| 11 | 17 | stale g1 | j2 | z2 | ? gap | ? |
| 12 | 18 | z3 complete after repair | j2 | z3 | N | ? |
| 13 | 19 | f3 restores at 6, z4 revokes coverage | j2 | z4 | Y f3 | ? |
| 14 | 20 | k1 says 200 | j2 | z4 | Y f3 | Y k1 |
| 15 | 21 | k2 corrects to 503 | j2 | z4 | Y f3 | N k2 |
| 16 | 22 | k3 withdraws status | j2 | z4 | Y f3 | ? |
| 17 | 30 | display expiry | j2 | z4 | expired | expired |

At 5 the negative also needs tombstone f2. At 12 it needs f2 and g2 excluding the endpoint of W. At 16 the abstention depends on k3. An explanation of absence must retain the census and superseded keys needed to replay the exclusion. A result delta removes the exact old claim and inserts the new one with the corresponding supports. When two witnesses support the same edge, deleting one changes the support set and preserves the edge.

## Challenges and comparison

`python3 -B research/phase-1/evidence/cuts.py` matched all 18 handwritten answer pairs for forward, reversed and doubled **receipt sets at each cut**. It checks decisive witness IDs in the output and uses j and z from the inputs. It also checks two simultaneous supports, removal of one, an intermediate clock tick and all 24 orders of f1, j1, f2 and z1 at 12. With f1 vs j1 first at the same clock the first prefix differs (missing binding vs no event), then converges at the joint cut. A duplicate must not increment the count at 3. A last-arrival rule can resurrect g1 at 11. The executable late-drop control first differs at 7 (gap vs yes). Recover by reopening W from g1 and the binding. Waiting alone supplies neither. A forwarded-means-success shortcut first overclaims at 2. It cannot repair the missing client receipt without another source.

The fixture deliberately requires an identity binding even for a negative census, and treats a conflict anywhere in the attempt inputs as blocking the entire edge. These are conservative abstentions. With an independently scoped empty census or an unchallenged sufficient witness, a more precise rule can sometimes answer despite other missing or conflicting evidence. This is a batch oracle over explicit histories. It does not run Sattle's incremental graph. [DBSP](https://arxiv.org/abs/2203.16684) places incremental maintenance relative to a specified query. Equality must be tested after applying changes at equivalent cuts, including support and policy state, before testing the query against the world. [Watermarks in Stream Processing](https://www.vldb.org/pvldb/vol14/p3135-begoli.pdf) distinguishes timing guarantees from heuristics. [Core §6](../../paper/core/ch06-time.md#61-two-times-and-a-clock) distinguishes lateness from the choice to discard a row.

At d6d5b40, [RecordAdapter](../../engine/src/Sattle.Runtime/RecordAdapter.cs#L57) orders by capturedAt, ignores older data and rejects distinct values at equal time. [Replay](../../engine/src/Sattle.Runtime/Replay.cs#L295) can advance reported progress before consumption, even for an envelope subsequently rejected. [Engine](../../engine/src/Sattle.Runtime/Engine.cs#L455) can discard late withdrawals on constrained ports, maps a loss to a window and ignores non-increasing advances. None of these guarantees the synthetic census. [Output](../../engine/src/Sattle.Runtime/Output.cs#L337) records presence at a clock tick. Re-ran the two [Phase 0 observation probes](../phase-0/science.md#three-executable-challenges) on an isolated engine archive of d6d5b40 with the same patch, Release SDK 11.0.101. Both passed by reproducing the limitations. Including a 60 s advance before 120 gave one Signal vs zero, despite equal final master and frontier. The separate conflict removed required s. Extra advances are inert in this finite oracle at common cuts because onset is explicit. Do not assume this for programs that infer onset from the first advance, or infer failure to replay the very same log.
