# Verification of c278dd19

[2] [Review report](c278dd19.md) · [Commands](../README.md) · [Rules](../rules.md)

[2] GitHub Copilot CLI 1.0.126-2 ran at the root of a full clone of `c278dd198caab3b3025c04f9c9237c11a504bb40`.
The history had 535 commits. The index had 2,904 files. Before the review, the checkout was clean.
The command used `--model gemini-4-neon --reasoning-effort xhigh --context long_context`.
The log gave `gemini-4-neon`, `xhigh` and a request with 656,033 input tokens.
The catalog gave 1,048,576 total tokens and 983,040 input tokens. The usage record gave Gemini 4 Neon and 677.36 credits.
The process took 43 min 49 s. Exit code 0. The checkout was clean after review.
The report lists the actual checks. It does not show that the reviewer read each file.

## Separate clean checkout

[2] The GitHub clone at the same revision used .NET SDK 11.0.101, Node 26.15.0, Python 3.15.3 and Chrome 158.0.8127.109.
The API protocol was 3. The Release build had zero errors and zero warnings.
Use `git rev-parse HEAD:engine/src HEAD:engine/definitions HEAD:engine/PROTOCOL.md HEAD:canvas HEAD:lab`.
The identifiers below distinguish this clone from the subsequent corrections.

| Item | Git object or SHA-256 |
| --- | --- |
| Engine source | `38445b620ddc6a36e42b37158cbb3c5037484cf8` |
| Operations definitions | `f4e1e8a80d8828ac750bbdd3ea985a6572455fde` |
| Protocol | `76e1ebc1d7cbe44cadb55680c540010758b3177d` |
| Canvas | `22cb64b8269f80a88326b5dcd6b405dedc88977e` |
| Lab | `ca3ce6b3da2955c55dee68f1e7767a7b6a045f44` |
| CLI binary | `1c5faf0ecd38c53ea158d6eab3a764ea35a7792cbc384824d3ae9e5c526d5e73` |

* [2] 706 differential and 909 unit tests passed. Two Cosmos tests were skipped. The separate recovery selection passed 112 tests.
* [1] 35 measurement cuts, seven original Chrome journeys, the editor, retained history and a reconnect to another run passed.
  Rattle checked 17 incorrect initial programs and 119 corrected answers. The game used seven selected states.
* [2] The six-graph static export matched Git. Canvas built. 1,128 pure tests and three engine tests passed.
  The tutorial and kiln commands passed. Other checks found two stale pins outside those examples.
* [2] 21 discovery checks passed. In the lab, 211 tests passed and one failed. Two files made private IDs.
  The collector passed 59 tests and skipped one. The health mirror passed six and skipped four.
  The scorer passed 18 tests. The offline queue check passed four. No live measurements.

## Disposition

[2] The checks below used the review inputs on the original binaries and the corresponding controls on working builds.
They precede the next clean GitHub check. Counts overlap.

| Finding | Independent check and result |
| --- | --- |
| 1 | [1] Confirmed a capability limit. One SYN gave one transport attempt. Later ACK traffic did not cause another attempt. The direct source and target controllers were ReplicaSets. The [activity check](../../../lab/discovery/activity.test.mjs) now shows one Deployment link at 61 s after the original attempt expires. It follows both ownership paths. The [signals graph](../../../lab/discovery/definitions/discovery.signals.gkql.json) gives readiness, aggregate values, diagnostic durations and statuses. The [dimension check](../../../lab/discovery/discovery.test.mjs) recovered 5 and 1 in separate aggregates. Two collector processes preserved four run-scoped IDs and removed stale support on restart. Persistent causality and user outcomes remain unproved. |
| 2 | [2] Confirmed. At 1, 50 and 2,000, a rejected addition removed the old item. Four mixed publications had counts 1, 0, 0, 1. The correction rejects both members, retains the old item and marks a gap. Valid mixed inputs now give two publications with counts 1, 1. See [receipt tests](../../../engine/tests/Sattle.Tests/LineageTests.cs). |
| 3 | [2] Confirmed. A rejected reading at 90 s gave off under complete coverage from 60 to 120 s. The correction gives no answer, as for the loss control. A valid reading gives on. See [fill checks](../../../engine/tests/Sattle.Differential/DifferentialTests.cs). |
| 4 | [2] Confirmed. The two signed overflow probes produced zero entities with zero reported faults. The corrected code refuses unrepresentable results. The [controls](../../../engine/tests/Sattle.Differential/WeightAndFragmentTests.cs) check exact boundary values, joins, groups, rejected batches, retry and subsequent withdrawal. Rollback across arbitrary graph branches remains unverified. |
| 5 | [2] Confirmed. A temporary parallel edge escaped the predecessor check. Sequential, composed and squashed application now refuse it. A distinct endpoint passes. [Tests](../../../engine/tests/Sattle.Tests/AlgebraTests.cs) include the identity and inverse. A separate enumeration of 89,167 three-step cases gave 1,951 legal histories and no application difference. Preserve the vacancy conditions when copying a composed patch. |
| 6 | [2] Confirmed. Reordering the packet and pod updates changed attribution between two UIDs for one address. The [collector](../../../lab/discovery/convert.mjs) now waits for a complete list after receipt. A changed binding prevents attribution. The test does not recover the true earlier owner after loss. |
| 7 | [2] Confirmed with a substitute for the CLI. The original lookup split the resource group into extra arguments. The [correction](../../../lab/sattle-lab/EventHubsSource.cs) gave nine arguments in both runs and refused a failed query. No account or service request. |
| 8 | [2] Confirmed the registry dependency. The three lockfiles had 231, 87 and 176 matching URLs. The corrections preserve package versions and integrity digests. Offline installation added 188, 87 and 72 packages. Access to every public package from an empty cache remains unverified. |
| 9 | [2] Confirmed. The ingestion join gave unknown although only one port supplied the record key. The [forward check](../../../lab/discovery/azure/convert.test.mjs) now matches `records`, key and version. If more than one port can supply the key, the source remains unknown. |
| 10 | [2] Confirmed the missing third event time. The two [restart tests](../../../engine/tests/Sattle.Tests/RecordEnvelopeTests.cs) now retain the 09:39 and 09:40 gaps. The range result is conservative by design. A missing observation at 10:00 can concern the selected element. The 10:05 point can be complete at the same time. The [protocol](../../../engine/PROTOCOL.md#evidence-in-engine-02) now distinguishes the two scopes. |
| 11 | [2] Confirmed. Reversing two candidate receivers changed the gap count from zero to one. Both orders now report ambiguity. A unique child and the original client support one assisted operation. See [checks](../../../lab/discovery/azure/convert.test.mjs). |
| 12 | [3] Confirmed the limits in the [game generator](../../../engine/examples/rattle/prepare.mjs). The first version runs real projections but represents time with integer fields and offers a short list of settings. Execution alone does not demonstrate temporal operators or independent authoring. This remains open. |
| 13 | [2] Confirmed remaining acceptance work. The [six-graph measurement](../scale/operations/README.md) used an earlier binary. An unfiltered run reported 36 foreground focus violations. After correction 39 foreground scans passed. Two focus guards remain when browser focus leaves the page. Human use and live measurements remain open. |

## Additional checks

[1] A five-second Chrome startup check in the dashboard failed on a loaded host. After correction a seven-second startup delay and a 16-second data delay gave warnings. The dashboard passed at 390 and 1,280 pixels in both themes. A 404 still stopped the test. The live document check followed revisions 4 and 5 without reload. A completed input was reported as unavailable for that test.

[2] The original learning test looked for the old structure in the new six-graph export. The two pinned inputs have identical hashes at `fcf7725` and `2883311`. All 21 tests passed with the original input. Four generated files matched the published files. The unique decision register retained digest `096bc3b478cd0594fd180c0a12fb9e15b86a4cb3e15ba7340e2854d44de13088`. The GQL package downloads failed with `ENOTCONN`.

[2] The [review flow](../../../scripts/review-flow.py) and [health policy](../../../lab/health-policy/replay.sh) now pass strict checks. Twelve definition directories passed. The tutorial gave three deferred endpoint warnings. The health policy gave nine replays with zero differences.

[2] Stopping before the final adapter state caused different recovery outcomes. On eight combinations of memory or SQLite, single or mixed records and seal or journal, the host now exposes the incomplete capture and refuses more input. A repeated loss stays at three. An unchanged first member cannot hide a disputed second member after restart. Check [live recovery](../../../engine/tests/Sattle.Tests/LiveResumeTests.cs) and [mixed receipts](../../../engine/tests/Sattle.Tests/LineageTests.cs).

[3] A diagnostic setting might need access that the isolated configuration excludes. Sustained volume growth and repeated reconstruction for historical pages can affect operation. No live check established a delivery guarantee, maximum storage or query time. The expired coverage hypothesis from the previous review was not reproduced. The range check excludes expired windows before each lookup.
