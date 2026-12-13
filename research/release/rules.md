# Release rules and expected results

13 December 2026. [3] These rules specify the release tests. Use [the model](../phase-2/model.md) and the [claim table](../phase-1/claims.md). Check each result at the same logical time and input cut. Keep four results separate.

* Compare all valid evidence with the independent answer.
* Compare each signed input with the admission decision at each bound port.
* Apply each published patch to its own previous graph. Compare the graph, exact revisions, types, previous values, cause and snapshot. Include publications between common cuts.
* Compare the claim with the independent workload result. Use unknown when there is no independent result.

## Identity and receipt

[3] Use the source scope, object kind and UID to identify an incarnation. A name identifies a slot. Use the source version sequence only in its specified scope. Retain all maximal alternatives when the order is partial. A complete list can remove absent objects only in its scope. An interruption leaves a gap. A later complete list can restore the current inventory only. A binding needs support throughout the possible event interval. A file name cannot resolve a tie.

Use the delivery key, record key and source version separately. For the keyed record adapter, capture time is the version of the submitted update for one source and key. It does not order native changes across sources. An equal version and equal typed data give no change. Different contents at one version give a conflict. Withhold the disputed value until an authoritative later version. Preserve deletion versions. Only the source responsible for the key can replace or withdraw it.

Keep the receipt group together for a source claim. Retain the source position and time at native resolution. At batch thresholds 1, 50 and 2,000, a complete replacement removes u and adds v. A partial publication gives no evidence of downtime. Check [all variations](../phase-2/replacement.md), including tied files, 1 ns and 1 μs differences, missing sequences and a refused send. Do not count a refused send as delivered. Retry only the part that did not succeed.

## Time and calculation

[3] Use event time for membership in [start, end). Use arrival at the logical clock for lateness. The clock cannot go back. Validate the envelope and source type before a clock advance. A rejected envelope cannot cause expiry. A change at the limit is on time. One nanosecond later it is late. Count late rows even when the engine can still apply them. Update both signs of a correction together. Recalculate dependent joins, windows, folds and graphs while evidence is available. A limit on one port cannot finalize a join. Do not restore expired claims. Withhold affected claims and report a gap if the evidence necessary for repair is missing.

| [Test](../phase-2/runtime.md) | Independent answer |
| --- | --- |
| One pair, B at 120, change at 299, 300, 360 or 361 seconds | A alone after withdrawal. No pair or total at all four cuts. With insertion only, one pair and total 3. Only 361 is late at B. |
| Replace 5 by 1 at 270 s or 270 s + 1 ns | One live contribution, sum 1 and off in both cases. Late count 0 then 1. The signed 181 s control gives one contribution and sum 3 on both sides. |
| Both ports bound to a | One pair and sum 2. Check each port limit independently. |
| Policy withdrawn at 239 or 240 s | No current Signal or Transition at 241. Use the greatest policy start strictly before close. No eligible policy means missing. Distinct policies tied at that start mean conflict. Do not carry the last decision through either condition. |
| Loss, rejection and fill | No zero from a rejection, heartbeat alone or missing coverage. Use explicit onset and complete coverage for fill. Loss on an unrelated source must not suppress an eligible fill. Preserve an independent positive. |
| Property and type disputes | Keep typed alternatives and their supports. Withhold a fact with an invalid required field. Omit disputed optional fields. Keep the creator and all applicable extensions in the explanation. |
| Tuple and numeric controls | Two distinct groups of count 1 in the reference and trace. Compare typed tuples. Reject an inconsistent key or a weight outside the integer range. The minimum of −2⁶³ and 1 is −2⁶³. Report overflow for integer negation of −2⁶³. Count arithmetic faults only in the selected branch. Use one row for all fields of one order expression. Resolve ties with the same ordered tuple of result values, independent of JSON spacing. |
| Patches | Reject an illegal intermediate graph before composition, even if a later edit removes the fault. |

## Measurement and inspection

[3] Use the [original 16 cuts](../phase-3/evidence/evidence-model.json) for all valid evidence and the [19 controls](../phase-3/controls.md). Preserve the historical studies. Use these release expectations.

* The recorded 60 s interval starts at 09:39 UTC. Total 2,401,268 and count 2 give mean 1,200,634 nanocores. The test policy uses ≥ 1,200,000 for Unhealthy. The result applies to this measurement. Dependency, application health, latency and user outcome are unknown.
* At 10:05 the late reading is present. A late withdrawal removes it at 10:05. The late correction gives Healthy at 10:05 and no Signal at 10:06. Expiry at 10:09 removes the uncorrected reading. Keep fractional means. Reject zero counts and other intervals from this calculation.
* A disputed value cannot support a Signal. A later duplicate cannot add another contribution. The full poll crosses the overlap. Show incomplete coverage if the correction cannot reach the adapter. The short poll can deliver the correction. Preserve the difference.
* Loss and heartbeat can give equal graph digests. Mark both affected graphs for loss. Show clock, late rows, gaps and support changes even without an edit. Show subject, unit, interval, total, count, mean, policy source, threshold, input, rule version and receipt. Selection changes graph, list, time and inspector together. Check both lineage directions at earlier cuts after removal.
* Use one run and cut per inspection. Return all 501 sources, including the tied roles across graphs. Read 10,001 sources. Never merge pages across cuts. Report a failed second page or unavailable history explicitly. Reconnect to a different run at the same sequence with a new snapshot. Verify the seal data against its journal prefix and release. Compare memory and SQLite after another withdrawal. A mismatch requires replay or an explicit refusal.

## Acceptance limits

[4] A missing or exceeded test time limit gives a warning. Record the measured time. Check the expected result separately. Do not report an interrupted check as a pass. Keep the protocol deadlines for scoring.

[3] Apply these limits before release. An untested condition stays open.

| Area | Limit |
| --- | --- |
| Correctness and recovery | Zero unexplained differences at common cuts, invalid accepted patches, unreported gaps or stale claims. Repeat after restart, disconnect, missing history and changed inputs. |
| Scale | Use [the original targets](../phase-0/runtime.md#scale-evidence). Require zero skipped or rejected inputs and all required graphs populated before measurement. Report 8 GB live, 12 GB peak resident, 37 μs of processor time per record and 5 s for the 99th percentile of window closes as limits. Report the first populated close separately. Nine subsequent observations cannot establish a population percentile. |
| Reliability and security | No silent loss or unreported partial result. Zero writes outside approved scope, credentials in public data, answer leaks or successful unauthorized edits. Check permissions with a denied control. |
| Browser | All seven journeys must pass in Chrome. Require keyboard access, visible focus and accessible names for each required action. No serious or critical automated accessibility violations in the tested views. |
| Ease of use | One minute to explain the claim. Each [newcomer task](../../CHARTER.md#verify-approachability) must succeed without help. Record each failure and elapsed time. Report automated checks separately. |
| Field study | Use [protocol version 2](../phase-1/protocol.md) without changing denominators. Require approval, independent calibration, frozen inputs and verified removal. Keep pilot results separate. |
