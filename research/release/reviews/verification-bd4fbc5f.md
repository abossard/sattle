# Verification of bd4fbc5f

[2] GitHub Copilot CLI 1.0.126-2 reviewed `bd4fbc5fb9af094aa59c7c5d6491f58b40204820`.
The full clean GitHub checkout contained 537 commits and 2,949 tracked files.
The command used `--model gemini-4-neon --reasoning-effort xhigh --context long_context`.
The request log identified this model, effort and context, including a request with 566,340 input tokens.
The catalog gave 1,048,576 total tokens and 983,040 input tokens. The usage record identified Gemini 4 Neon.
The review took 35 min 24 s and used 737.08 credits. It returned status 0. The checkout stayed clean.
The [report](bd4fbc5f.md) uses `$REVIEW_ROOT` and `$NUGET_PACKAGES` for local directory names.
The original report had SHA-256 `83e52c9d46c79321b8dc0bb40db8d2bfb046ec388bfac6911c59c039cabd4f74`.

[2] The review examined project records, history, research, the engine, browser source, lab, deployment and public instructions.
The [verification summary](bd4fbc5f.md#verification-summary-passed-failed-and-unverified) gives the tests and omissions.
There is no record of inspection of each file. Some early probes did not compile.
The reviewer used a substitute parser for a Node dependency in the disposable directory.
The coordinator used the locked package. The review did not execute Chrome, the full learning package, scale runs or any live trial.
The [separate GitHub checkout](../../../EVIDENCE.md#fifth-integration) covers these local omissions.

## Disposition

[2] The coordinator reran the nine C# probes against the release assemblies, the discovery probes against the installed packages,
and the corrected controls on local builds. Use the [release commands](../README.md) and the tests below.
A corrected working build needs a separate clean check and review.

| Item | Result and check |
| --- | --- |
| 1 | [2] Confirmed for signed inputs. Starting with an empty window, +20 and a withdrawal of 10 together, then +10, lost 20. Separate batches gave 20. With 10 already present, +20 and withdrawal of 99 concealed a conflict. The [replacement control](../../../engine/tests/Sattle.Differential/WeightAndFragmentTests.cs) now checks the stored value through the general calculation. Both orders give 20 for the first input and a conflict for the second. A withdrawal before the corresponding addition is outside the normal keyed adapter history. |
| 2 | [2] Confirmed. An overflow in a chain of joins changed master revision 0 to 1. A failed window close also changed the clock. The correction checks the projected inputs and clock first. Both probes now keep revision 0 and the previous time. The [tests](../../../engine/tests/Sattle.Differential/WeightAndFragmentTests.cs) use both shapes of join. Another input with 235 right rows overflowed. Withdrawing one and retrying gave 8,989,320,386,052,055,296, the result for 234 rows. This does not prove rollback for an arbitrary program, callback or store failure. |
| 3 | [2] Confirmed. The failed batch left a row in H. The next single row gave counts 2 and 2. In the [direct control](../../../engine/tests/Sattle.Differential/WeightAndFragmentTests.cs) it now gives 1 and 1, with no conflict. The 1C withdrawal had no earlier positive row. [Six further controls](../../../engine/tests/Sattle.Differential/DifferentialTests.cs) used valid source histories with cancelling join terms. They check average, maximum and distinct count in ordinary and closed window groups. |
| 4 | [2] Confirmed early return and missing close. The metrics-only call returned before cancellation. With a second input, it waited but did not close the client. The [collector test](../../../lab/discovery/deploy/deploy.test.mjs) checks cancellation and both close calls for each configuration. This does not establish when the real SDK would stop its process. |
| 5 | [2] Confirmed the output. The assertion that the last arrival must win is refuted by the [version rule](../rules.md#identity-and-receipt). The poll at T2 reported 10 and 25 at the same capture version. Reversing those reports still disputes the value. Without the second report of 10, the result is 25. A later undisputed version restores 25. A separate defect appeared when 25 arrived first. The host rejected the gap with the conflicting receipt. The [replay](../../../lab/discovery/discovery.test.mjs) now keeps the gap in both orders. |
| 6 | [2] Confirmed. A valid older update to u suppressed v in one receipt. Separate deliveries kept both. After correction the [group control](../../../engine/tests/Sattle.Tests/LineageTests.cs) keeps the newer u and admits v at thresholds 1, 50 and 2,000. It leaves the time unchanged. Malformed input and tied conflicts still block the other changes. |
| 7 | [2] Confirmed. All 5,000 keys remained after all graph elements expired. The [memory calculation](../scale/bd4fbc5f/README.md#minimum-storage-for-two-record-types) also confirms that the long input cannot fit the original heap. The corrected [adapter](../../../engine/src/Sattle.Runtime/RecordAdapter.cs) keeps exact versions in temporary SQLite after the memory threshold. The [restart checks](../../../engine/tests/Sattle.Tests/RecordEnvelopeTests.cs) cross that boundary with both journals and with and without a seal. The logical history still contains all keys. Disk capacity and long replay remain open. |
| 8 | [2] Confirmed. Five matching conditional requests returned 304 for evicted data. The [ETag test](../../../engine/tests/Sattle.Tests/EtagTests.cs) now checks availability after a change to the host. In the separate HTTP test retained data gave 304, evicted data gave 410 and references for a different run gave 409. |
| 9 | [1] Confirmed a limitation in the original contract. An absent optional property appeared twice. A second HTTP test used a creator without the property, an extension with the value and a conflicting extension. The corrected [property test](../../../engine/tests/Sattle.Tests/LineageTests.cs) and HTTP checks show no source, the extension alone, then no source. Earlier cuts agree. A window rule remains distinct from evidence for a specific sample. |
| 10 | [2] Confirmed stale owner bindings in a transport record after an interrupted ReplicaSet watch. No resulting controller edge was observed. The [interruption check](../../../lab/discovery/activity.test.mjs) now removes pending confirmations that depend on the interrupted owner type. |
| 11 | [2] Confirmed. The previous reference could represent only the end of [90,120). It supplied an unsupported off result. It also suppressed off for a loss on unrelated edges. The [reference](../../../engine/tests/Sattle.Reference/ReferenceEvaluator.cs) now checks coverage by interval and loss by source. The [tests](../../../engine/tests/Sattle.Differential/SilenceTests.cs) include partial coverage, a 1 ns gap and full coverage. The two-source test also used 150 generated histories. |

## Additional results

[2] Four of 43 extended tests failed on the GitHub candidate.
Two retained snapshots lost their reference cut. The [host](../../../engine/src/Sattle.Runtime/Host.cs) now keeps the cut for the predecessor of the oldest available patch.
The [reference check](../../../engine/tests/Sattle.Tests/LineageTests.cs) compares a missing endpoint before and after it appears in another graph.
Two [edit tests](../../../engine/tests/Sattle.Tests/LensTests.cs) assumed that two different required IDs could supply one visible capability.
They now check the withheld capability, then withdraw the conflicting value and check the ambiguous identity.
Both edit operations still refuse the ambiguous target. All 43 tests passed on the working build.

[2] The flow probe gave 1970 for an input in seconds. The [local contract](../../../lab/CAPTURE-FORMAT.md) specifies milliseconds.
The [reader tests](../../../lab/discovery/azure/convert.test.mjs) now check the supported 13-digit timestamps and reject incompatible lengths as gaps.
The [Network Watcher example](https://learn.microsoft.com/en-us/azure/network-watcher/vnet-flow-logs-overview#sample-log-record) uses that precision.
The probe does not establish the presence of a seconds field in real VNet logs.

[3] The [scale data](../scale/bd4fbc5f/README.md) and [white paper](../../../paper/README.md#proofs-and-measurements) separate previous results from the current workload.
The [observer](../../../lab/discovery/deploy/README.md) does not collect every registered source.
The optional Event Hubs route, changing endpoint addresses, diagnostic delays, scratch storage, real permissions and the independent queue witness still require verification.
The browser needs its trusted access path for authenticated edits. No field or human newcomer result is available.
