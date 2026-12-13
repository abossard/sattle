# Independent review of Sattle at `bd4fbc5fb9af094aa59c7c5d6491f58b40204820`

* [2] Candidate checkout: `$REVIEW_ROOT/research/charter-implementation` at `bd4fbc5fb9af094aa59c7c5d6491f58b40204820`. `git status --porcelain` stayed empty before and after all checks.
* [2] All builds, tests and probes ran offline in disposable `$TMPDIR` (`$TMPDIR/repo`, `$TMPDIR/probes`) using `.NET 11.0.101`, `Node v26.15.0`, `Python 3.15.3`, local NuGet cache `$NUGET_PACKAGES`, and no live services.

---

## Verified findings ranked by impact

### Finding 1 (Critical): `WindowSupport.Settle` fast path skips stored-value checks, breaking batch-boundary invariance and hiding or inventing window conflicts

* **Affected goal**: [CHARTER.md](CHARTER.md) ("Compare incremental execution with full recomputation at equivalent logical times under ... different batch boundaries"), [research/release/rules.md](research/release/rules.md#time-and-calculation).
* **Exact revision**: `bd4fbc5fb9af094aa59c7c5d6491f58b40204820`.
* **Source location**: `engine/src/Sattle.Runtime/WindowSupport.cs`, `WindowSupport.Settle`, line 242.
* **Expected result**: For any signed batch `net` applied to window `(elem, prop, ws)`, the resulting window value and conflict status must match the Z-set sum of prior support plus `net` and agree with `ReferenceEvaluator`, independent of batch boundaries.
* **Observed result**: Line 242 executes `if (!shared && net.Count == 2 && (Int128)net[0].Weight + net[1].Weight == 0 && Math.Max(net[0].Weight, net[1].Weight) == 1) { Set(res, key, per, inputId, net[0].Weight == 1 ? net[0].Value : net[1].Value); return; }` without reading `StoredOf(store, g, key)`.
  * Case A (empty store, batch `[(20, +1), (10, -1)]` then batch `[(10, +1)]`): drops `(10, -1)` instead of saving it in `sharedWindows`. The second batch then collides with `20`, deletes the window and emits a false conflict.
  * Case C (stored `10` at weight `+1`, then batch `[(20, +1), (99, -1)]`): overwrites `10` with `20` and reports zero conflicts even though both `10` and `20` have positive weight (`+1`).
* **Impact**: Silent data corruption in event windows, false conflict deletion or missed real conflicts, and direct disagreement between the production engine and `ReferenceEvaluator` under different batch boundaries.
* **First point of disagreement**: `WindowSupport.Settle` line 242 returns before `StoredOf(store, g, key)` (line 245) verifies that the `-1` entry actually cancels the stored value.
* **Evidence (Form A, executed)**: [2]
  * Prerequisites: Built Release engine in `$TMPDIR/repo/engine` and harness `$TMPDIR/probes/cs/Probes.csproj` (`Probe2_WindowSupportFastPathBug`).
  * Smallest input: Single entity `M(k="m1")` with delta event property `v` (period 1m) at `T0 = 2026-01-01T00:00:00Z`. Case A: batch 1 `[(m1, 20, +1), (m1, 10, -1)]`, batch 2 `[(m1, 10, +1)]`. Case C: batch 1 `[(m1, 10, +1)]`, batch 2 `[(m1, 20, +1), (m1, 99, -1)]`.
  * Command: `dotnet run --project "$TMPDIR/probes/cs/Probes.csproj" -c Release --source $NUGET_PACKAGES`.
  * Observed output:
    * `Case A (same batch +1@20, -1@10 then +1@10): windowValues=[], conflicts=1 (expected [20], conflicts=0!)`
    * `Control B (separate batches):               windowValues=[20], conflicts=0`
    * `Reference Evaluator:                        windowValues=[20], conflicts=0`
    * `Case C (existing 10 + batch (+1@20,-1@99)): Engine=[20] conflicts=0 vs Reference=[] conflicts=1`
  * Control: Delivering the exact same three rows of Case A in three separate batches (`Control B`) skips line 242 (`net.Count == 1`) and matches `ReferenceEvaluator` (`[20]`, `conflicts=0`), isolating line 242 as the sole cause.
* **Contrary evidence and uncertainty**: For the normal case where a single-row window `v_old` is revised by `(v_old, -1)` and `(v_new, +1)` in one batch, line 242 gives the right value. Negative-weight updates from unaggregated sources, unions or out-of-order retractions reach this path.
* **Smallest correction**: Read `stored = StoredOf(store, g, key)` before the fast path and require `stored is { } s && s == retractedValue` (or remove line 242 so lines 245-257 handle all two-element batches uniformly).
* **Test for acceptance**: Add Case A (same-batch vs separate-batch) and Case C (existing `10` + `[(20,+1),(99,-1)]`) to `Sattle.Differential/WeightAndFragmentTests.cs` and require exact equality with `ReferenceEvaluator`.

---

### Finding 2 (Critical): Derived-graph overflow rollback (`preflight`) is bypassed on linear join chains and on `Engine.Advance`, leaving `master` and logical time permanently diverged

* **Affected goal**: [DECISIONS.md](DECISIONS.md) ("Check nested join products and mixed graph and row inputs before publication"), [research/release/rules.md](research/release/rules.md#acceptance-limits) ("Zero unexplained differences at common cuts").
* **Exact revision**: `bd4fbc5fb9af094aa59c7c5d6491f58b40204820`.
* **Source location**: `engine/src/Sattle.Runtime/Engine.cs`, `PlanCompiler.Compile` line 178 (`if (upstream == 2) nestedProduct = true;`), `Engine` constructor line 475, `Engine.IngestGroup` lines 515-521, and `Engine.Advance` lines 617-622.
* **Expected result**: When a derived graph fails with `OverflowException` on `Ingest` or `Advance`, no upstream graph (`master`) commits and `Engine.LogicalTime` does not advance.
* **Observed result**:
  * In `PlanCompiler.Compile` line 178, a left-deep join chain `((s1 ⋈ s2) ⋈ s3) ⋈ s4` has `upstream == 1` at `j2` and `j3`, never `2`. Thus `NestedProduct` is `false`, `preflight` stays `null`, `master` commits (`Head = 1`), and `derived` throws `OverflowException` (`Head = 0`).
  * In `Engine.Advance` lines 619-621, `lambda` is mutated before `Run(...)` and `preflight` is never invoked even when `NestedProduct == true`. A window close that overflows in `derived` permanently advances `Engine.LogicalTime` and commits `master` (`Head = 1`) while `derived` fails (`Head = 0`).
* **Impact**: Permanent cross-graph divergence between `master` and derived graphs after an unrepresentable step.
* **First point of disagreement**: `Engine.cs:178` checks `upstream == 2` instead of `upstream >= 1` (and does not cover arbitrary derived failures); `Engine.cs:619-621` mutates `lambda` and executes without preflight.
* **Evidence (Form A, executed)**: [2]
  * Prerequisites: `$TMPDIR/probes/cs/Probes.csproj` (`Probe1A_LinearJoinChainBypassesPreflight`, `Probe1B_AdvanceBypassesPreflight`).
  * Smallest input: Two-graph space (`master`, `derived`). One unit-weight entity doubled 16 times via `union` (`2^16` weight) into four join sides (`(2^16)^4 = 2^64 > long.MaxValue`). Probe 1A compares left-deep `((s1 ⋈ s2) ⋈ s3) ⋈ s4` against balanced `(s1 ⋈ s2) ⋈ (s3 ⋈ s4)`. Probe 1B uses balanced `(s1 ⋈ s2) ⋈ (s3 ⋈ s4)` (`NestedProduct = True`) downstream of a 60s window closed by `Advance(T0 + 60s)`.
  * Command: `dotnet run --project "$TMPDIR/probes/cs/Probes.csproj" -c Release --source $NUGET_PACKAGES`.
  * Observed output:
    * `Case A  (linear chain, upstream==1) : threw=True, master.Head=1, master.Entities=1, derived.Head=0, derived.Entities=0`
    * `Control (balanced tree, upstream==2): threw=True, master.Head=0, master.Entities=0, derived.Head=0, derived.Entities=0`
    * `derived.Plan.NestedProduct=True`
    * `Before Advance: logicalTime=-9223372036854775808, master.Head=0`
    * `After failed Advance: threw=True, logicalTime=1767225660000000000 (advanced? True), master.Head=1, master.Entities=1, derived.Head=0`
  * Control: In Probe 1A, only changing join associativity from left-deep to balanced flips `NestedProduct` from `false` to `true` and keeps `master.Head=0, master.Entities=0`. In Probe 1B, `NestedProduct` is already `true`, isolating `Engine.Advance`'s missing guard.
* **Contrary evidence and uncertainty**: `STATUS.md` line 7 notes "General rollback ... remain[s] unverified". Validation copies also carry high memory cost (`verification-1381a4b3.md`).
* **Smallest correction**: Set `nestedProduct = true` whenever `upstream >= 1` (or any derived graph has a join/accumulator that can overflow), and run the same preflight check in `Engine.Advance` before mutating `lambda`.
* **Test for acceptance**: Add both Probe 1A (linear join chain vs balanced tree) and Probe 1B (`Advance` window close triggering derived overflow) to `Sattle.Differential/WeightAndFragmentTests.cs`, asserting `master.Head == 0`, `LogicalTime` unchanged, and clean retry on a valid batch.

---

### Finding 3 (Critical): `AggregatingOp.Accumulate` only rolls back `AddCnt`, so secondary-accumulator overflow permanently corrupts both the failing group and unrelated sibling groups

* **Affected goal**: [research/release/rules.md](research/release/rules.md#time-and-calculation) ("Reject ... a weight outside the integer range"), [CHARTER.md](CHARTER.md).
* **Exact revision**: `bd4fbc5fb9af094aa59c7c5d6491f58b40204820`.
* **Source location**: `engine/src/Sattle.Runtime/Operators.cs`, `AggregatingOp.Accumulate`, lines 714-744 (specifically lines 739-743 outside the `try`/`catch` at lines 717-738).
* **Expected result**: A batch that throws `OverflowException` inside `GroupOp` leaves no mutated counts, distinct multisets or dirty `TouchedList` entries; subsequent valid rows produce exact counts with zero spurious conflicts.
* **Observed result**: Lines 717-738 roll back only `table.AddCnt`. Lines 739-743 call `Accumulate(table, slot, ...)` (`count_distinct`, `min`, `max`, `mean`, `last`, `sum`) outside any `try`/`catch`. When `AddCnt` fits (`long.MaxValue - 1 + 1`) but `AddLong` for `count_distinct` overflows, neither `AddCnt` nor earlier rows' accumulators nor `table.TouchedList` are undone. On the next valid batch for sibling group `H`:
  * `H` retains the ghost row from the failed batch (`c=2, d=2` after only one valid row).
  * `G` (untouched by the valid batch) stays in `TouchedList` without a retraction, emits a second `+1` fragment, and is deleted from the graph with a spurious property conflict (`9223372036854775806 | 9223372036854775807`).
* **Impact**: Silent state corruption and false deletion of unrelated groups after a rejected overflow batch.
* **First point of disagreement**: `Operators.cs:739-743` mutates secondary accumulators outside the rollback block and leaves `table.ClearTouched()` unexecuted when `OverflowException` unwinds `GroupOp.Run`.
* **Evidence (Form A, executed)**: [2]
  * Prerequisites: `$TMPDIR/probes/cs/Probes.csproj` (`Probe1C_GroupSecondaryAccumulatorCorruption`).
  * Smallest input: `summarize by g: d = count_distinct(v), c = count()`. Step 1: `(G, 1, +long.MaxValue)`. Step 2: `(G, 2, -1)`. Step 3 (overflow batch): `[(H, 1, +1), (G, 1, +1)]`. Step 4 (valid): `(H, 2, +1)`.
  * Command: `dotnet run --project "$TMPDIR/probes/cs/Probes.csproj" -c Release --source $NUGET_PACKAGES`.
  * Observed output:
    * `Step 3 threw=True, master entities after rejected Step 3: 1`
    * `After valid Step 4 (only 1 valid row for H):`
    * `  Entity g=H: c=IntegerValue { Kind = Integer, N = 2 }, d=IntegerValue { Kind = Integer, N = 2 }`
    * `  Conflicts: [property e:vsukmpxjxqtgfbvc2omnfjslqf d:p1c/prop:c : 9223372036854775806 | 9223372036854775807]`
    * `Control (AddCnt overflow):`
    * `  Entity g=G: c=IntegerValue { Kind = Integer, N = 9223372036854775807 }, d=IntegerValue { Kind = Integer, N = 1 }`
    * `  Entity g=H: c=IntegerValue { Kind = Integer, N = 1 }, d=IntegerValue { Kind = Integer, N = 1 }`
    * `  Conflicts: []`
  * Control: Omitting Step 2 causes the exact same Step 3 batch to overflow in `AddCnt` (line 722), where rollback runs and leaves `G` intact, `H` at `c=1, d=1` and zero conflicts.
* **Contrary evidence and uncertainty**: Requires a net negative weight on one value alongside near-`long.MaxValue` weight on another value in the same group (or an analogous weight overflow in `RollupOp`, which lacks any `try`/`catch` around `AddCnt` or `Accumulate`).
* **Smallest correction**: Pre-check weight addition bounds for all active accumulators/multisets before mutating `KeyTable`, or undo applied secondary accumulator updates and call `table.ClearTouched()` / `ReleaseIfDead` inside the `catch (OverflowException)` handler (in both `AggregatingOp` and `RollupOp`).
* **Test for acceptance**: Add Probe 1C (including sibling group `H` and post-failure valid step) to `Sattle.Differential/WeightAndFragmentTests.cs` for `count_distinct`, `min`/`max`, `mean` and `RollupOp`.

---

### Finding 4 (High): `lab/discovery/deploy/observe.mjs` exits immediately in standalone Event Hubs (`METRICS_NAMESPACE`) mode and leaks `EventHubConsumerClient` on shutdown

* **Affected goal**: [CHARTER.md](CHARTER.md) ("Deploy Sattle separately through one generic deployment"), [lab/discovery/deploy/README.md](lab/discovery/deploy/README.md), [lab/discovery/deploy/deploy.test.mjs](lab/discovery/deploy/deploy.test.mjs) line 76.
* **Exact revision**: `bd4fbc5fb9af094aa59c7c5d6491f58b40204820`.
* **Source location**: `lab/discovery/deploy/observe.mjs`, lines 10-12, 37-40, 81-95.
* **Expected result**: When configured with `METRICS_NAMESPACE` only (permitted by `observe.mjs:11`, `observer.yaml:15`, and rendered as a valid release by `deploy.test.mjs:76`), `observe()` stays alive receiving Event Hubs messages until `signal` aborts, then closes both `subscription` and `EventHubConsumerClient`.
* **Observed result**: The `if (METRICS_NAMESPACE)` block (lines 81-93) creates `client` and `subscription` without pushing a shutdown-waiting Promise into `loops`. With no `TARGET_CLUSTER` or `MONITOR_WORKSPACE`, `loops` is empty and `await Promise.all(loops)` (line 94) resolves in 2 ms before `signal` aborts and before any Event Hub message can arrive. In combined mode, `stop()` calls `subscription?.close()` (line 39) but never calls `client.close()`.
* **Impact**: Standalone Event Hubs observer deployments immediately exit with code 0, causing Kubernetes `collector` pods to loop continuously, repeatedly writing `start` and `collectorRestart` gaps while collecting zero metrics. Combined deployments leak the AMQP `EventHubConsumerClient` on stop.
* **First point of disagreement**: `observe.mjs:81-94` never adds an abort-bound wait/cleanup Promise to `loops` and never closes `client`.
* **Evidence (Form A, executed)**: [2]
  * Prerequisites: `$TMPDIR/probes/probe_discovery.mjs` + `$TMPDIR/probes/mock-saxes.cjs` against `$TMPDIR/repo/lab/discovery/deploy/observe.mjs`.
  * Smallest input: `observe({ env: { METRICS_NAMESPACE, METRICS_CLIENT_ID, METRICS_TENANT_ID, AZURE_FEDERATED_TOKEN_FILE }, signal, load: mockLoad, ... })` vs Control B adding `MONITOR_WORKSPACE`.
  * Command: `node "$TMPDIR/probes/probe_discovery.mjs"`.
  * Observed output:
    * `Case A (METRICS_NAMESPACE only): returned BEFORE abort=true, elapsedMs=2, subscribeCalls=1, subClosed=0, clientClosed=0, written=sattle-forwarder`
    * `Control B (MONITOR + METRICS): aliveBeforeAbort=true, pollCalls=3, subClosedAfterAbort=1, clientClosedAfterAbort=0`
  * Control: Adding `MONITOR_WORKSPACE` (`Control B`) keeps `observe()` alive until `acB.abort()`, proving the empty `loops` array in the `METRICS_NAMESPACE` branch is the cause, while still showing `clientClosedAfterAbort=0`.
* **Contrary evidence and uncertainty**: `deploy.test.mjs` only tested `observe()` with `MONITOR_WORKSPACE` + `FLOW_STORAGE` + `METRICS_NAMESPACE` combined, which masked the missing loop in standalone `METRICS_NAMESPACE` mode.
* **Smallest correction**: Push a Promise onto `loops` inside `if (METRICS_NAMESPACE)` that waits for `signal` abort, then awaits `subscription.close()` and `client.close()`.
* **Test for acceptance**: Add a test in `lab/discovery/deploy/deploy.test.mjs` invoking `observe()` with `METRICS_NAMESPACE` only, emitting a simulated Event Hub batch after 50 ms, asserting receipt before abort, then aborting and asserting both `subscription.close()` and `client.close()` ran once.

---

### Finding 5 (High): `lab/discovery/azure/convert.mjs` mutates `old.stamp` on duplicate overlap polls, turning a later valid update or withdrawal at that timestamp into a false `versionConflict` and deleting the observation

* **Affected goal**: [CHARTER.md](CHARTER.md) ("Check that corrections, expiry, withdrawal, conflicts and loss give explainable results at the correct time"), [lab/discovery/deploy/observe.mjs](lab/discovery/deploy/observe.mjs) lines 73-78 (5-minute overlapping polls).
* **Exact revision**: `bd4fbc5fb9af094aa59c7c5d6491f58b40204820`.
* **Source location**: `lab/discovery/azure/convert.mjs`, `createAzure`, lines 219-233 (specifically line 226: `if (old?.version === version && !old.conflict) { old.stamp = stamp; return; }`).
* **Expected result**: Re-polling an unchanged Azure Monitor record during an overlapping window produces no change and must not prevent a subsequent correction or withdrawal at that capture timestamp from applying cleanly.
* **Observed result**: Poll 1 at `T1 = 10:00:00Z` writes `Diagnostic(item-1, DurationMs=10)`. An identical overlap re-poll at `T2 = 10:01:00Z` hits line 226, emits zero rows, and mutates `old.stamp = T2`. A subsequent valid correction (`DurationMs=25`) or explicit withdrawal (`meta.deleted = true`) at `T2` then triggers `old?.stamp === stamp` (line 228), sets `conflict = true`, emits a false `versionConflict` gap and `{ deleted: true }`, and deletes the observation and `DiagnosticMinute` from `signals`.
* **Impact**: Valid late corrections or withdrawals during overlapping Azure Monitor polls silently disappear and inject false `versionConflict` gaps into `master` and `signals`.
* **First point of disagreement**: `lab/discovery/azure/convert.mjs:226` overwrites `old.stamp` to `stamp` even though no new version was written at `stamp`.
* **Evidence (Form A, executed)**: [1] (end-to-end through `convert.mjs` and `sattle replay`)
  * Prerequisites: `$TMPDIR/probes/probe_discovery.mjs` (`probeAzureRepollStampConflict`) and `sattle.dll` replay against `lab/discovery/definitions`.
  * Smallest input: `AzureDiagnostics` item `item-1` (`DurationMs: 10`) at `10:00:00Z`; identical item at `10:01:00Z`; updated item (`DurationMs: 25`) at `10:01:00Z`. Control omits the identical re-poll.
  * Command: `node "$TMPDIR/probes/probe_discovery.mjs"` and end-to-end `sattle replay` on converted NDJSON.
  * Observed output:
    * Converter (`probe_discovery.mjs`):
      * `Case A (with overlap re-poll at T2): rA2.len=0, rA3 gaps=versionConflict,versionConflict, deleted=1, activeDiag=0`
      * `Control B (no overlap re-poll at T2): rB3 gaps=0, deleted=0, activeDiag=1, value=25`
      * `Case C (withdrawal at T2 after overlap re-poll at T2): rC3 gaps=versionConflict`
    * End-to-end `sattle replay` (`lab/discovery/definitions`):
      * `with-overlap-repoll exit=0 PlatformSignals=0 DiagnosticMinutes=0 meanMs=NONE` (master has only `Gap(reason=versionConflict)`, 1 partial window)
      * `control-no-repoll   exit=0 PlatformSignals=1 DiagnosticMinutes=1 meanMs=25` (0 partial windows)
  * Control: Removing only the no-op duplicate re-poll (`control-no-repoll`) yields `PlatformSignals=1, DiagnosticMinutes=1, meanMs=25` and zero gaps.
* **Contrary evidence and uncertainty**: If two genuinely distinct records for the same `_ItemId` arrive inside the exact same single `capturedAt` instant without a prior older record, `old.stamp === stamp` is a genuine conflict. The defect occurs specifically because line 226 advances `old.stamp` for a duplicate of an earlier timestamp.
* **Smallest correction**: Do not mutate `old.stamp` on line 226 (`if (old?.version === version && !old.conflict) return;`), so `old.stamp` records when that version was actually established.
* **Test for acceptance**: Add Case A (overlap re-poll + correction at `T2`), Case C (overlap re-poll + withdrawal at `T2`), and a genuine same-timestamp conflict control (two distinct payloads at `T1`) to `lab/discovery/azure/convert.test.mjs`, replaying through `sattle`.

---

### Finding 6 (High): `RecordAdapter.ReadRecord(sink=null)` rejects a valid, complete `size >= 2` receipt group when any member is older than the stored key version, dropping unrelated valid keys and injecting false `incompleteReceipt` loss

* **Affected goal**: [research/release/rules.md](research/release/rules.md#identity-and-receipt) ("Use the source version sequence only in its specified scope", "At batch thresholds 1, 50 and 2,000..."), [CHARTER.md](CHARTER.md) (out-of-order / late delivery).
* **Exact revision**: `bd4fbc5fb9af094aa59c7c5d6491f58b40204820`.
* **Source location**: `engine/src/Sattle.Runtime/RecordAdapter.cs`, `RecordAdapter.ReadRecord`, line 188 (`if (exists && previous.At > envelope.CapturedNs) return false;` vs line 203 `return true;`), and `engine/src/Sattle.Runtime/Replay.cs`, `Replay.Admit`, lines 443-449.
* **Expected result**: An older version of key `u` inside a complete, well-formed `size >= 2` receipt group is ignored just as in `size == 1` envelopes, while a brand-new key `v` in the same group is admitted with zero rejections and zero `incompleteReceipt` loss.
* **Observed result**: Because line 188 returns `false` when `sink is null` (used exclusively by `Replay.Admit` for `size >= 2` groups), `Replay.Admit` jumps to `Incomplete()` (line 447), rejecting both `u` and `v` as `"Incomplete receipt group."`, dropping brand-new key `v`, and recording a false `incompleteReceipt` partial window at `10:00:00Z`.
* **Impact**: Any out-of-order multi-record receipt group containing even one previously superseded key loses every other valid key in the group and injects false loss markers (which also suppress eligible `Series` fills).
* **First point of disagreement**: `RecordAdapter.cs:188` returns `false` where `RecordAdapter.cs:203` returns `true` for the identical condition `exists && previous.At > envelope.CapturedNs`.
* **Evidence (Form A, executed)**: [2]
  * Prerequisites: `$TMPDIR/probes/cs/Probes.csproj` (`Probe3_ReceiptGroupRejectsOutOfOrderMember`).
  * Smallest input: Envelope 1 (`key="u"`, `val="new"`, `capturedAt=10:01:00Z`). Then two envelopes at `10:00:00Z`: stale `("u", "old")` and fresh `("v", "fresh")`, sent as `size: 2` (`Case A`) vs two `size: 1` envelopes (`Control`).
  * Command: `dotnet run --project "$TMPDIR/probes/cs/Probes.csproj" -c Release --source $NUGET_PACKAGES`.
  * Observed output:
    * `Case A  (size=2 receiptGroup): entities=[u=new], rejected=2, samples=[records:R: Incomplete receipt group.; records:R: Incomplete receipt group.], partialWindows=[2026-01-01T10:00:00Z:incompleteReceipt]`
    * `Control (size=1 receiptGroup): entities=[u=new, v=fresh], rejected=0, samples=[], partialWindows=[]`
  * Control: Changing only `size: 2` to `size: 1` admits `v=fresh` with `rejected=0` and zero partial windows, proving line 188 in the `sink is null` pre-check is the exact cause.
* **Contrary evidence and uncertainty**: If a receipt group should be treated as atomic only when all members advance versions, the current error message (`"Incomplete receipt group."`) and `incompleteReceipt` loss reason are still wrong because the receipt was complete and intact.
* **Smallest correction**: Change `RecordAdapter.cs:188` from `return false;` to `return true;` so stale keys inside a complete group are skipped cleanly without adding to `proposed` or triggering `Incomplete()`.
* **Test for acceptance**: Add Case A (`size=2`) and Control (`size=1`) to `engine/tests/Sattle.Tests/LineageTests.cs`, verifying `v` is present, `u` keeps `"new"`, `Rejected == 0`, and `PartialWindows` is empty.

---

### Finding 7 (High): Unbounded key retention in `RecordAdapter.current` causes linear memory growth and crashes the 101-minute million-node admission with `OutOfMemoryException`

* **Affected goal**: [CHARTER.md](CHARTER.md) ("The engine is intended for large, rapidly changing graphs. Measure that claim."), [research/release/rules.md](research/release/rules.md#acceptance-limits) (8 GB live, 12 GB peak RSS, zero skipped/rejected inputs), [PLAN.md](PLAN.md#implementation-checklist) ("Verify the long workload").
* **Exact revision**: `bd4fbc5fb9af094aa59c7c5d6491f58b40204820`.
* **Source location**: `engine/src/Sattle.Runtime/RecordAdapter.cs`, fields `current` and `disputed`, lines 15-16 (also confirmed in `research/release/scale/1381a4b3/README.md` lines 25-36).
* **Expected result**: Expired unique-keyed event records (past `RetainOp` age and window retention) do not grow memory without bound during sustained operation, and the 101-minute million-node workload passes admission within the 12 GB RSS ceiling.
* **Observed result**: `RecordAdapter.current` inserts every `(Type, Key)` and never evicts expired keys. In our controlled 10-minute probe with 5,000 unique keys followed by 60 minutes past `RetainOp` expiry, `liveMasterEntities` dropped to `0` while `retainedRecordAdapterKeys` remained `5,000` (100%). In the repository's own 101-minute million-node run (`research/release/scale/1381a4b3/README.md`), admission crashed with `System.OutOfMemoryException` in `RecordAdapter.Encode` at 12,923,305,984 bytes RSS under the 12 GiB managed heap limit. The same unbounded pattern exists in `lab/discovery/definitions/discovery.ingest.gkql.json` (`observations` sink keeps every Hubble packet `Observation` node in `master` without `retain`).
* **Impact**: Sustained production operation on high-cardinality event/measurement/packet streams exhausts memory and crashes.
* **First point of disagreement**: `RecordAdapter.cs:15-16` retains full encoded row values indefinitely for every key ever seen, with no retention horizon or eviction tied to `WindowRetentionNs` / `RetainOp` / `LatenessNs`.
* **Evidence (Form A + Form B, executed)**: [2]
  * Prerequisites: `$TMPDIR/probes/cs/Probes.csproj` (`Probe10_RecordAdapterUnboundedRetention`) plus recorded log `research/release/scale/1381a4b3/scale101-preflight-time.log.gz` and `research/release/scale/1381a4b3/README.md`.
  * Smallest input: 5,000 unique-keyed records over 10 minutes into a projection with `retain: 60s`, followed by an empty heartbeat 60 minutes later (`T0 + 70m`).
  * Command: `dotnet run --project "$TMPDIR/probes/cs/Probes.csproj" -c Release --source $NUGET_PACKAGES`.
  * Observed output: `After 5,000 unique keys + 60m past expiry: liveMasterEntities=0, retainedRecordAdapterKeys=5000`.
  * Control: `liveMasterEntities` drops to `0` via `RetainOp`, isolating `RecordAdapter.current` as retaining 100% of expired keys.
* **Contrary evidence and uncertainty**: `STATUS.md`, `PLAN.md`, and `research/release/scale/1381a4b3/README.md` explicitly acknowledge the 101-minute OOM as open work. Evicting adapter state must preserve refusal/gap reporting if a late correction arrives for an evicted key.
* **Smallest correction**: Bound `RecordAdapter.current` (or spill/compact keys whose event times and capture times precede the space's retention horizon) and record `historyUnavailable` / `sourceLoss` if a correction later references an evicted key.
* **Test for acceptance**: Run Probe 10 asserting `retainedRecordAdapterKeys == 0` (or bounded by retention window) after advancing past retention, plus complete the 101-minute million-node admission and replay within 8 GB live / 12 GB peak RSS.

---

### Finding 8 (Medium): `Server.Cached` + `Etags.Decide` returns `304 Not Modified` for evicted revisions instead of `410 Gap`

* **Affected goal**: [engine/PROTOCOL.md](engine/PROTOCOL.md#reads) ("Revisions that are older than the retained history answer `410 { "error": { "code": "Gap", "lastAvailable": "5" } }`"), [research/release/rules.md](research/release/rules.md#measurement-and-inspection) ("Report ... unavailable history explicitly").
* **Exact revision**: `bd4fbc5fb9af094aa59c7c5d6491f58b40204820`.
* **Source location**: `engine/src/Sattle.Cli/Server.cs`, `Cached` lines 35-44 and routes at lines 186, 193, 201, 207, 215; `engine/src/Sattle.Cli/Etags.cs`, `Decide` lines 18-25.
* **Expected result**: Once `SpaceHost.Trim` evicts revision 1 (`sg.Dropped > 0`), `GET /graphs/master/snapshot?revision=1`, `/patches?after=0&to=1` and `/revisions?after=0&to=1` must return `410 Gone` (`Gap`), whether or not the client sends `If-None-Match`.
* **Observed result**: For `Cache.Revision`, `Server.Cached` passes `host.Instance` (which never changes within a run) as `stamp` to `etags.Decide`. Because `etags.Decide` checks `memo[key]` before invoking `make()`, revalidating an evicted revision with its previous `ETag` returns `304 Not Modified` instead of `410 Gap`.
* **Impact**: HTTP clients and browsers revalidating cached revisions (`Cache-Control: no-cache` forces revalidation) are falsely told evicted history is still current instead of receiving `410 Gap`.
* **First point of disagreement**: `Server.cs:40` keys `Cache.Revision` on `host.Instance` alone instead of including the graph's retention floor (`Dropped`).
* **Evidence (Form A, executed)**: [2]
  * Prerequisites: `$TMPDIR/probes/cs/Probes.csproj` (`Probe5_Stale304AfterRevisionEviction`) using `SpaceHost` with `RetainPatches = 2` and `Server.Build(host, 0)`.
  * Smallest input: Commit revision 1, fetch `snapshot?revision=1`, `patches?after=0&to=1`, `revisions?after=0&to=1` (capturing ETags), commit revisions 2..5 (evicting revision 1), then re-fetch all three with and without `If-None-Match`.
  * Command: `dotnet run --project "$TMPDIR/probes/cs/Probes.csproj" -c Release --source $NUGET_PACKAGES`.
  * Observed output:
    * `Before eviction: snap1=OK ("bee201ecccada04ccf5903c8cddf48ca"), patch1=OK ("b334819f6876bc1f91ae56778c75439c"), rev1=OK ("d2f3848ad2704376ffb511e0410d902b")`
    * `Control (no If-None-Match):   snap1=410, patch1=410, rev1=410`
    * `Case A  (with If-None-Match): snap1=304 (NotModified), patch1=304 (NotModified), rev1=304 (NotModified)`
  * Control: Identical requests without `If-None-Match` return `410`, isolating `Etags.Decide` + `host.Instance` stamp as the cause.
* **Contrary evidence and uncertainty**: Does not occur when `RetainPatches == 0` or before `sg.History.Count` exceeds `RetainPatches + RetainPatches / 10`.
* **Smallest correction**: Include `sg.Dropped` (or verify `revision >= sg.Dropped` / `after >= sg.Dropped`) before calling `etags.Decide` for `Cache.Revision`.
* **Test for acceptance**: Add Probe 5 to `engine/tests/Sattle.Tests/ServerTests.cs`, asserting `410` with and without `If-None-Match` after eviction.

---

### Finding 9 (Medium): `LineageReader.ForwardOf` attributes optional/absent properties statically to every contributing sink rather than to the sinks whose rows actually set them

* **Affected goal**: [CHARTER.md](CHARTER.md) ("An operator must be able to trace each result through the intermediate graphs, rule versions, time windows and source records that support it"), [DECISIONS.md](DECISIONS.md) ("The source of an entity can differ from the source of a property"), [STATUS.md](STATUS.md) line 7.
* **Exact revision**: `bd4fbc5fb9af094aa59c7c5d6491f58b40204820`.
* **Source location**: `engine/src/Sattle.Runtime/LineageReader.cs`, `ForwardOf`, lines 103-106.
* **Expected result**: Property lineage identifies which rule/sink actually supplied each present property on the element, and does not claim a sink supplied a property whose value was absent/null on that sink's rows.
* **Observed result**: Lines 103-106 iterate every `set` declared statically in `TEmitEntity.Sets` / `TEmitRel.Sets` for every sink in `info.Origins`, without checking whether that sink's rows actually wrote a non-null value for `set.PropId` or whether the property exists on the resolved element.
* **Impact**: When a sink declares optional properties (`p1`, `p2`) and emits a row where `p2` is null/absent, `propertySources` still attributes `p2` to that sink (and to any extension sink declaring `p2`), preventing exact per-property attribution in Canvas (`Inspector.tsx`).
* **First point of disagreement**: `LineageReader.cs:103-106` reads static `cur.Sets` from the compiled plan instead of per-property support from `ElementLayer`.
* **Evidence (Form A, executed)**: [2]
  * Prerequisites: `$TMPDIR/probes/cs/Probes.csproj` (`Probe7_LineagePropertyAttribution`).
  * Smallest input: Entity `Item(k, p1?, p2?)` emitted by creator sink `creator` and extension sink `extender` (both declaring `p1, p2`), given one row `(k="k1", p1="hello", p2=null)`.
  * Command: `dotnet run --project "$TMPDIR/probes/cs/Probes.csproj" -c Release --source $NUGET_PACKAGES`.
  * Observed output:
    * `Entity actual props: [k=TextValue { Kind = Text, S = k1 }, p1=TextValue { Kind = Text, S = hello }] (p2 is ABSENT)`
    * `Lineage propertySources: [k<-creator(ext=false), p1<-creator(ext=false), p2<-creator(ext=false), p1<-extender(ext=true), p2<-extender(ext=true)]`
  * Control: Inspecting `ent.Props` directly confirms `p2` is absent on the entity while `propertySources` reports both `creator` and `extender` for `p2`.
* **Contrary evidence and uncertainty**: `engine/PROTOCOL.md` line 11 qualifies `propertySources` as "a rule and sink that can supply that field", and `STATUS.md` line 7 explicitly lists "field attribution" as unverified. This is an acknowledged incomplete capability rather than a silent regression.
* **Smallest correction**: Record per-property contributing sink indices from positive fragments in `ElementLayer` and emit `propertySources` only for properties actually contributed by each sink (marking disputed properties separately).
* **Test for acceptance**: Add Probe 7 (plus a case where creator sets `p1` with `p2=null` and extender sets `p2` with `p1=null`) to `engine/tests/Sattle.Tests/LineageTests.cs`, asserting `p1` attributes only to `creator` and `p2` only to `extender` (and absent properties do not appear as supplied).

---

### Finding 10 (Medium): `lab/discovery/convert.mjs` confirms pending Hubble packets as `consistentBindings` without checking whether ReplicaSet or Deployment ownership lists were interrupted

* **Affected goal**: [CHARTER.md](CHARTER.md) ("Challenge missing data, ambiguous identity, policy assumptions and misleading conclusions"), [lab/discovery/README.md](lab/discovery/README.md#meaning-of-the-result) ("The pod IDs, addresses and owner bindings must stay consistent").
* **Exact revision**: `bd4fbc5fb9af094aa59c7c5d6491f58b40204820`.
* **Source location**: `lab/discovery/convert.mjs`, `relist-end` handler, lines 209-231 (specifically `stable` at lines 218-220).
* **Expected result**: If the ReplicaSet or Deployment inventory watch fails (`watch-error` / `relist-failed`) before a pending Hubble packet is confirmed, the collector does not emit `reason: "consistentBindings"` carrying withdrawn `srcOwnerBinding` / `srcRootBinding` values.
* **Observed result**: `stable()` checks only `byAddress.get(address) === uid && objects.get(uid)?.binding === binding` (the Pod object). Even after a `watch-error` on `/apis/apps/v1/replicasets` withdraws every ReplicaSet and adds `ReplicaSet` to `blocked`, the subsequent Pod `relist-end` still confirms the packet with `reason: "consistentBindings"` and non-null `srcOwnerBinding` and `srcRootBinding`.
* **Impact**: `master` contains a `Transport` observation labeled `consistentBindings` with stale owner/root bindings, and `PacketSource` / `PacketTarget` edges still emit in `master` despite an active controller-inventory gap.
* **First point of disagreement**: `convert.mjs:218-225` validates only Pod bindings and omits `srcOwnerBinding` / `dstOwnerBinding` / `srcRootBinding` / `dstRootBinding` and owner list health.
* **Evidence (Form A, executed)**: [2]
  * Prerequisites: `$TMPDIR/probes/probe_discovery.mjs` (`probeDiscoveryOwnerInterruption`).
  * Smallest input: Initial Deployment, ReplicaSet and Pod lists at `t=1`; Hubble TCP SYN packet at `t=5`; `sattle-forwarder` `watch-error` on `/apis/apps/v1/replicasets` at `t=6`; Pod `relist-start`..`relist-end` at `t=7..8`.
  * Command: `node "$TMPDIR/probes/probe_discovery.mjs"`.
  * Observed output:
    * `Confirmed transport records after ReplicaSet watch-error: 1`
    * `  srcOwnerBinding=present, srcRootBinding=present`
* **Contrary evidence and uncertainty**: Downstream, `discovery.activity.gkql.json` joins `fromOwner == sourceOwner` and `fromRoot == sourceRoot` against current `Owner` edges in `master`, which prevents a false `ObservedActivity` edge while the ReplicaSet is withdrawn (and after relist creates a new binding). However, `master` itself still marks the packet `consistentBindings` and `discovery.connections.gkql.json` does not check `srcOwnerBinding`/`dstOwnerBinding`.
* **Smallest correction**: In `convert.mjs:218-225`, also require that any recorded `srcOwnerBinding` / `dstOwnerBinding` / `srcRootBinding` / `dstRootBinding` still matches an active, non-blocked owner object in `objects` (otherwise emit `gap('N', 'bindingChanged', 0, record.at)`).
* **Test for acceptance**: Add Probe 13 (both ReplicaSet `watch-error` and Deployment `watch-error`) to `lab/discovery/activity.test.mjs`, asserting zero `consistentBindings` records and one `bindingChanged` gap.

---

### Finding 11 (Medium): `Sattle.Reference` lacks interval `Coverage` and per-source `Loss`, leaving release coverage rules outside differential testing

* **Affected goal**: [CHARTER.md](CHARTER.md) ("Inspect the independence of the reference evaluator and differential tests"), [research/release/rules.md](research/release/rules.md#time-and-calculation) ("Use explicit onset and complete coverage for fill. Loss on an unrelated source must not suppress an eligible fill.").
* **Exact revision**: `bd4fbc5fb9af094aa59c7c5d6491f58b40204820`.
* **Source location**: `engine/tests/Sattle.Reference/ReferenceEvaluator.cs`, lines 12-14 (`ProgressInput(string Source, long Until)`, `LossInput(long Time)` with no source), lines 50-60 (`ImmutableSortedSet<long> Lost`), and lines 165-183; compare with `engine/src/Sattle.Runtime/Output.cs` lines 148-174 (per-source `lost[]` and interval `coverage` spans).
* **Expected result**: The reference oracle models interval coverage (`Coverage(source, from, until)`) and per-source loss (`Loss(source, time)`) so differential tests verify `SeriesOp` against an independent reference.
* **Observed result**: `ReferenceEvaluator` models only monotone prefix `ProgressInput` and one global `Lost` set across all sources.
* **Impact**: Randomized differential tests (`Sattle.Differential`) cannot catch discrepancies in interval coverage merging, retroactive gap-filling coverage, or source-scoped loss isolation in `SeriesOp`.
* **First point of disagreement**: `ReferenceEvaluator.cs:14` defines `LossInput(long Time)` without `Source`, and `ReferenceEvaluator.cs:12` has no `CoverageInput(Source, From, Until)`.
* **Evidence (Form B, independently verifiable)**: [3]
  * Check: Run `nl -ba engine/tests/Sattle.Reference/ReferenceEvaluator.cs | sed -n '12,18p;50,62p'` and compare against `nl -ba engine/src/Sattle.Runtime/Output.cs | sed -n '145,175p'`.
* **Contrary evidence and uncertainty**: `engine/tests/Sattle.Differential/DifferentialTests.cs` and `SilenceTests.cs` contain hand-written unit assertions for engine `Coverage` and per-source `RecordLoss`, but those do not run through `ReferenceEvaluator`.
* **Smallest correction**: Add `CoverageInput(string Source, long From, long Until)` and `string? Source = null` on `LossInput` in `Sattle.Reference`, update `Denotation.Series`, and exercise them in generated differential logs.
* **Test for acceptance**: Add randomized differential worlds with multi-source `CoverageInput` (including out-of-order intervals) and per-source `LossInput` comparing `Engine` against `ReferenceEvaluator`.

---

## Missing capabilities and unmet project goals

These items are required by [CHARTER.md](CHARTER.md), [PLAN.md](PLAN.md#implementation-checklist) and [research/release/rules.md](research/release/rules.md#acceptance-limits) and are not yet satisfied at `bd4fbc5fb9af094aa59c7c5d6491f58b40204820`:

1. [2] **Long-duration million-node scale & window-close p99**:
   * Requirement: [research/release/rules.md](research/release/rules.md#acceptance-limits) (8 GB live, 12 GB peak RSS, <= 37 us/record, p99 window close <= 5 s, zero skipped/rejected inputs).
   * Search scope: `research/release/scale/1381a4b3/`, `PLAN.md`.
   * Failed/unmet check: The 101-minute admission crashed with `OutOfMemoryException` in `RecordAdapter.Encode` (12.92 GB RSS). The 10-minute run had first populated closes of 22.075 s and 24.172 s (> 5 s warning) and only 9 subsequent closes (insufficient for p99), and has not yet been rerun on `bd4fbc5`.
2. [2] **Independent live Azure / AKS Store Demo experiment**:
   * Requirement: [CHARTER.md](CHARTER.md#4-the-demo), [CHARTER.md](CHARTER.md#evaluate-the-demo-independently), [research/phase-1/protocol.md](research/phase-1/protocol.md) (30 independent campaigns, 486,000 starts, live calibration, fault injection, overhead, teardown verification).
   * Search scope: `lab/discovery/`, `research/release/evaluation/`, `EVIDENCE.md`, `STATUS.md`.
   * Failed/unmet check: Zero live Azure deployments, live calibrations, live fault runs or teardowns have been executed. All discovery, Monitor, Event Hubs, blob, pilot and traffic-client tests use simulated responses or local files.
3. [2] **Human newcomer approachability study**:
   * Requirement: [CHARTER.md](CHARTER.md#verify-approachability) and [research/release/rules.md](research/release/rules.md#acceptance-limits) ("Each newcomer task must succeed without help. Record each failure and elapsed time.").
   * Search scope: `EVIDENCE.md`, `STATUS.md`, `research/release/`.
   * Failed/unmet check: Zero human newcomer sessions recorded (`EVIDENCE.md`: "No human newcomer test"; `STATUS.md`: "human newcomer tasks remain unverified").
4. [3] **Generic observer deployment gaps vs charter experience**:
   * Requirement: [CHARTER.md](CHARTER.md#the-experience-we-want) (single generic deployment discovering available sources including Azure Resource Graph, Azure Monitor, Kubernetes, Hubble, Service Bus where applicable).
   * Search scope: `lab/discovery/deploy/chart/templates/observer.yaml`, `lab/discovery/deploy/observe.mjs`, `lab/discovery/deploy/README.md`, `canvas/src/source/engine.ts`.
   * Unmet checks:
     * `lab/discovery/deploy/README.md` explicitly states the observer installation does not read Azure Resource Graph or Prometheus.
     * `observer.yaml` restricts collector egress for `identityAddress` (Entra ID) and `monitor.address` (Log Analytics) to single static `/32` IPv4 addresses; live Entra token issuance and AMPLS multi-endpoint resolution remain unverified in any real cluster.
     * `lab/discovery/deploy/sink.bicep` sets `disableLocalAuth: true` on the Event Hubs namespace while exporting `RootManageSharedAccessKey` (`ruleId`) for `diagnostics.bicep`; live delivery under `disableLocalAuth: true` is unverified (`verification-1381a4b3.md`).
     * `canvas/src/source/engine.ts` has no `Authorization` header support when `SATTLE_SERVER_TOKEN` is enabled (`PROTOCOL.md` notes a trusted proxy is required for browsers).
5. [3] **White paper reconciliation with current implementation**:
   * Requirement: [CHARTER.md](CHARTER.md#2-the-white-paper) ("Reconcile the proof inventory and benchmark claims against original artifacts").
   * Search scope: `paper/ch13-performance.md`, `paper/README.md`, `paper/inventory.md`.
   * Unmet check: `paper/ch13-performance.md` still reports the historical 13-graph runs (9.0 GB live, 65-67 us/record) rather than the current 6-graph measurements or the 101-minute OOM, and 34 of 114 `paper/inventory.md` statements refer to historical revision `1f1970e^` (acknowledged in `paper/README.md`).

---

## Unproved hypotheses, preferences and proposed design changes (separate from verified defects)

* [3] **Hypothesis (unverified without live Azure)**: `sink.bicep` setting `disableLocalAuth: true` while `diagnostics.bicep` binds `eventHubAuthorizationRuleId: '${ns.id}/authorizationRules/RootManageSharedAccessKey'` may fail on live Azure Monitor Diagnostic Settings creation or event delivery. Could not be tested without contacting live Azure.
* [3] **Hypothesis (unverified without live Azure)**: Pinning a single `/32` IPv4 address for `identityAddress` in `observer.yaml` `NetworkPolicy` may fail against Entra ID's rotating public IP pools in a real AKS cluster.
* [3] **Hypothesis (unverified without live Azure)**: `observe.mjs` polls Log Analytics with a 5-minute lookback (`end - 300000`); real Azure Monitor ingestion delays exceeding 5 minutes will miss records without emitting a gap.
* [3] **Design observation**: `AppendFileSource.cs` uses default `Encoding.UTF8` (which replaces invalid bytes with `U+FFFD` rather than rejecting corrupt lines) and buffers lines in an unbounded `MemoryStream` (no 1 MiB cap like `Server.cs`).
* [3] **Design observation**: `Engine.IngestGroup` copies the entire engine state via gzip `StateSnapshot.Save` + `StateSnapshot.Load` on every ingest when `preflight != null`; extending `preflight` to cover all derived graphs without a cheaper rollback mechanism (e.g. staging patches/deltas before commit) would hurt throughput on large graphs.

---

## Verification summary: passed, failed, and unverified

### Passed at `bd4fbc5fb9af094aa59c7c5d6491f58b40204820`

* [2] `dotnet build engine -c Release` (offline against local NuGet cache): 0 warnings, 0 errors.
* [2] `sattle check --plan` across all 12 definition directories (`engine/definitions`, `engine/tutorial`, `engine/examples/kiln`, `engine/standard/coverage`, `engine/standard/flows/definitions`, `lab/collector/definitions`, `lab/discovery/definitions`, `lab/health-{mirror,model,policy}/definitions`, `research/{phase-3/evidence,release}/definitions`): 0 errors (3 expected deferred endpoint warnings in `engine/tutorial`).
* [2] `dotnet test -c Release --no-build`:
  * `Sattle.Differential`: **746 passed, 0 failed, 0 skipped**.
  * `Sattle.Tests` (default): **944 passed, 0 failed, 2 skipped** (Cosmos emulator).
  * `Sattle.Tests` (`all.runsettings` recovery subset): **114 passed, 0 failed, 0 skipped**.
* [2] Python suites:
  * `research/release/measurement.py` (35 measurement & control cuts): **passed**.
  * `research/release/evaluation/test_score.py`: **18 passed**.
  * `research/release/evaluation/projection/test_projection.py`: **2 passed**.
  * `lab/collector` unittest discovery: **59 passed, 1 skipped** (optional private fixture).
  * `research/release/evaluation/queue/test_calibrate.py` + `calibrate.py`: **5 passed**.
  * `lab/discovery/monitor/test_collect_monitor.py`: **3 passed**.
  * `docs/learn/tests/test_walkthroughs.py` (run in git checkout): **1 passed**.
* [2] Public playground & CLI examples:
  * `./scripts/tutorial.sh prepare`, `verify`, `compare-health 4`: **passed**.
  * `python3 -B scripts/kiln-guide.py compare`: **passed**.
  * `node engine/examples/rattle/prepare.mjs` + `sattle check --plan`: **passed** (0 errors, 0 warnings).
* [2] Node offline suites (without external npm packages):
  * `lab/tests/*.test.mjs` (excluding `@azure/identity` & NuGet-restoring `operations-estate`): **207 passed**.
  * `lab/discovery/discovery.test.mjs`, `lab/discovery/activity.test.mjs`: **passed**.
  * `lab/discovery/monitor/infra/infra.test.mjs` + `lab/discovery/pilot/pilot.test.mjs` (with `DOTNET_BUNDLE_EXTRACT_BASE_DIR=$TMPDIR/dotnet-bundle`): **8 passed, 0 failed**.
  * `brainstorm/tests/atlas.test.cjs`, `brainstorm/tests/content-projection.test.cjs`, `docs/learn/tests/graph-journey.test.cjs`: **21 passed, 0 failed**.

### Failed (independent reproducible probes on `bd4fbc5`)

* [2] `Probe2_WindowSupportFastPathBug`: **failed** (`WindowSupport.Settle` disagrees with separate-batch control and `ReferenceEvaluator`).
* [2] `Probe1A_LinearJoinChainBypassesPreflight`: **failed** (`master.Head=1`, `derived.Head=0` on left-deep join chain).
* [2] `Probe1B_AdvanceBypassesPreflight`: **failed** (`Engine.Advance` advances `LogicalTime` and `master.Head=1` while `derived` throws).
* [2] `Probe1C_GroupSecondaryAccumulatorCorruption`: **failed** (overflow in `count_distinct` leaves `H` with ghost row `c=2, d=2` and deletes `G` via spurious conflict).
* [2] `probeObserveMetricsOnly`: **failed** (`observe.mjs` returns in 2 ms before abort in standalone `METRICS_NAMESPACE` mode and never closes `EventHubConsumerClient`).
* [1] `probeAzureRepollStampConflict` + end-to-end `sattle replay`: **failed** (overlap re-poll causes false `versionConflict` and deletes valid updated diagnostic observation).
* [2] `Probe3_ReceiptGroupRejectsOutOfOrderMember`: **failed** (`size=2` receipt group with one stale key rejects fresh key `v` and injects `incompleteReceipt` loss).
* [2] `Probe5_Stale304AfterRevisionEviction`: **failed** (`snapshot`, `patches`, `revisions` return `304 Not Modified` instead of `410 Gap` after eviction).
* [2] `Probe7_LineagePropertyAttribution`: **failed** (`propertySources` attributes absent `p2` to both creator and extender sinks).
* [2] `probeDiscoveryOwnerInterruption`: **failed** (`convert.mjs` emits `consistentBindings` with stale owner/root bindings after ReplicaSet `watch-error`).
* [2] `Probe10_RecordAdapterUnboundedRetention`: **failed** (`RecordAdapter` retains 5,000 of 5,000 expired keys after `RetainOp` empties `master`).

### Unverified in this offline sandbox

* [2] Canvas build, Vitest suite, static demo regeneration, and Chrome/Playwright journeys (`canvas`, `rattle`, `measurement.py --pictures`, `live.test.mjs`, `architecture-review` browser check): blocked because `canvas/node_modules`, `lab/capture/node_modules`, and Playwright were not pre-installed and npm registry access is disabled offline.
* [2] `lab/tests/listen-diagnostics.test.mjs`, `lab/discovery/deploy/deploy.test.mjs`, `lab/discovery/azure/convert.test.mjs` (full file): require `@azure/identity` / `saxes` / `vite` from uninstalled `node_modules`.
* [2] `lab/gql/test_gql.py` and `docs/learn/tests/gql-replay.test.mjs`: require pinned Python GQL packages not installed offline.
* [2] `research/release/evaluation/client/check.py` and `test_check.py`: require a local clone of pinned upstream `Azure-Samples/aks-store-demo` plus npm cache and Chrome.
* [2] Cosmos DB store tests (`Sattle.Tests.StoreConformanceTests`): 2 tests skipped (no Cosmos emulator).
* [2] Million-node 10-minute / 101-minute benchmarks at `bd4fbc5`, Docker image builds, live Azure pilot/calibration/study campaigns, and human newcomer usability sessions.
