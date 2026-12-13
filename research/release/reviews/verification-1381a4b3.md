# Verification of 1381a4b3

[2] [Review report](1381a4b3.md) · [Release procedure](../README.md) · [Scale data](../scale/1381a4b3/README.md)

[2] GitHub Copilot CLI 1.0.126-2 reviewed a complete clean GitHub clone at `1381a4b33c97fc6dcb160c15bae96cb11f751aef`.
There were 536 commits and 2,917 tracked files.
The options were `--model gemini-4-neon --reasoning-effort xhigh --context long_context`.
The log identified `gemini-4-neon`, `xhigh` and a request with 551,737 input tokens.
The catalog specified 1,048,576 total tokens and 983,040 input tokens.
The usage record identified Gemini 4 Neon. The check used 936.86 credits in 47 min 53 s and returned status 0.
The checkout stayed clean. The report gives the scope and limits. It does not establish that each file was read.
In the public copy, `$REVIEW_ROOT` replaces two local absolute path prefixes.
The local report before this substitution had SHA-256 `4ba6192ef11b3770053045ae0b22050131dccaee443d6e31fead674636b9f2c0`.

## Clean GitHub checkout

[2] A second checkout at the same commit used .NET SDK 11.0.101, Python 3.15.3, Node 26.15.0, Playwright 1.65.2 and Chrome 158.0.8127.109.
The [binary and definition hashes](../scale/1381a4b3/files.sha256) identify the actual inputs.
The engine source was `02e96f35ae5baa605106c5b734b755cee02df54a`, the protocol `3cc65d8aeb9fe422d66259782f8e4bfa6d4e8d5d`,
Canvas `cd59c7d08bd7641e05bcc7e8dfa3f77ee06bd57c` and the lab `a073b37e8c443d12470cc24bbfdada4f88a8b37a`.
The engine build gave zero warnings and errors. Twelve strict plans passed with three deferred endpoint warnings in the tutorial.

* [2] 734 differential and 926 unit tests passed. Two Cosmos checks were skipped. The separate recovery selection passed 114 checks.
* [1] All 35 cuts and seven original browser journeys passed. Editor, reconnect, retained and missing history checks passed. Canvas built, and all 1,128 pure and three engine checks passed. Regeneration gave no static export difference.
* [2] The 26 discovery and 212 lab checks passed. Collector 59 passed and one skipped. Health mirror six passed and four skipped. Health model four passed. Health policy one passed. Scorer 18 passed. Queue five passed. Four source comparisons passed.
* [2] Dashboard checks, design generators, 21 guide checks, the walkthrough test and packaged GQL replay passed.
  The GQL Python suite had one failure. The unprepared Node test could not find the generated replay.
  The package mirror supplied the pinned dependencies after direct downloads failed. The original decision register retained its digest.
* [2] The ten-minute replays met the processor and memory targets. The first populated close gave a warning in each run.
  Admission failed on a 101-minute input. See [the failure and raw measurements](../scale/1381a4b3/README.md#101-minutes).

## Disposition

[2] I repeated the executable probes and checked the cited records. The corrected results below apply to working builds.
The next review must use the integrated sources. Some early probes had invalid definitions. The controls below use valid definitions.

| Item | Result, correction and limits |
| --- | --- |
| 1 | [2] Confirmed. A projection with both graph and row inputs passed validation. The master and reference had one result. The derived graph was empty. The corrected [mixed-input test](../../../engine/tests/Sattle.Differential/WeightAndFragmentTests.cs) gives one match in either input order. |
| 2 | [1] Confirmed activity loss. A pod readiness change, delayed list or direct StatefulSet owner could remove or prevent a valid edge. The [packet tests](../../../lab/discovery/activity.test.mjs) preserve a continuous binding and check actual ownership changes, address reuse, both directions and interruption. The [diagnostic summary](../../../lab/discovery/README.md#reported-operations-in-one-minute) gives counts, elapsed time and an observed success fraction. The inference that these determine user health is unsupported. |
| 3 | [2] Confirmed. The first cross-graph probe had an empty control. A separate unit-weight input with two A rows and 100 B rows gave 2,560,000,000,000,000,000 before the failing batch. Overflow advanced the master from 3 to 4. One subsequent y produced a count of 1 even though the master held two. After correction the master stays at 3. One valid y gives 1. Retry gives 256 and withdrawal restores 1. [Controls](../../../engine/tests/Sattle.Differential/WeightAndFragmentTests.cs) also cover retained joins, required properties and optional properties. A private validation copy adds a cost for mixed inputs and nested products. No general proof of rollback across arbitrary graphs, storage failures or callbacks. |
| 4 | [2] Confirmed. An unrelated deletion took effect before the next member conflicted with x. The [receipt tests](../../../engine/tests/Sattle.Tests/LineageTests.cs) check conflicts within one receipt and with earlier evidence at the same version. In all three batch sizes u stays and x is disputed. |
| 5 | [2] Confirmed. A missing key, bad loss count or malformed input line permitted an off result. The corrected [fill tests](../../../engine/tests/Sattle.Differential/DifferentialTests.cs) withhold it for each of the three cases. Valid positive data gives on. A missing event time prevents an inference from silence. |
| 6 | [2] Confirmed a composition domain error. The report's 50,000 triples use individually legal patches. Only 1,939 have a common legal chain. The 33 associativity and 884 inverse differences do not prove a wrong applied graph for a valid chain. The correction checks the predecessor and final uniqueness constraints as well as the intermediate ones. The [algebra checks](../../../engine/tests/Sattle.Tests/AlgebraTests.cs) passed. A separate enumeration of all 300,763 triples found 11,679 feasible chains and no remaining differences. The domain used two relationship IDs and two endpoint triples. |
| 7 | [2] Confirmed. Repeating only index zero after a complete group gave a false gap. Repeating index one did not. Neither causes a gap after correction. A changed second member still reports its conflict. See [recovery cases](../../../engine/tests/Sattle.Tests/LineageTests.cs). |
| 8 | [2] Confirmed. The original standalone configuration lacked federation and the reader had no blob input. See [Monitor configuration](../../../lab/discovery/monitor/infra/README.md), [combined reader controls](../../../lab/discovery/deploy/deploy.test.mjs) and [pilot isolation](../../../lab/discovery/pilot/README.md). One observer can use distinct identities. Live identity exchange, routing, delivery and removal remain unverified. |
| 9 | [2] Confirmed. The output key came from `leftSrc` after the right projection removed its key. Declaring the unused right key changed the reported source to unknown. The corrected [lineage tests](../../../engine/tests/Sattle.Tests/LineageTests.cs) give `leftSrc` in both cases. An ambiguous union still gives unknown. |
| 10 | [2] Confirmed. With no references the invalid cut returned 200 in both requests. With a dangling endpoint it returned 200 without a run and 410 with a run. All four requests now give 410. Both the 60 s and 300 s points report the loss at 10:02. See the [HTTP](../../../engine/tests/Sattle.Tests/ServerTests.cs) and [window](../../../engine/tests/Sattle.Tests/HostTests.cs) tests. |
| 11 | [1] Confirmed missing preparation and game limitations. The original packaged replay already worked after generation. The direct [learning check](../../../docs/learn/tests/gql-replay.test.mjs) now prepares the missing input and passes all nine checks with dependencies installed. The [game](../../../engine/examples/rattle/README.md) now uses actual temporal and recursive operators. Chrome submitted edited GKQL for 17 cases and checked 119 changed answers. Live field evidence and human newcomer sessions remain unavailable. |

## Further checks

[2] The version update hypothesis was confirmed. A valid import with `version` first caused a commit refusal. The opposite order passed.
Both pass after parsing the import object. A separate constrained test of 46,341 matching rows on each side of a join ran out of memory before the correction.
It now refuses the unrepresentable batch and accepts a later valid row. This test does not reproduce the original five-stage expansion exactly.
One attempt at the larger probe was stopped to limit memory use.

[2] The [GQL check](../../../lab/gql/test_gql.py) found 206 data records and one additional loss.
The event time of the loss is 10:17. Its receipt time is 10:26:52.904821.
The original command identified the loss as a measurement. All 12 tests passed after correction.

[3] The number of private addresses needed for the workspace, actual diagnostic delivery to the event hub and the cost of reconstructing historical pages remain open.
No Bicep compilation, local role check or simulated response can establish these field properties.

## Independent checks of the working corrections

[2] Repeat the [client checks](../evaluation/client/README.md) and [scorer tests](../evaluation/test_score.py).
An extra control used 30 synthetic campaigns with one positive and one negative health result each.
An always healthy answer had zero advantage. Missing or inverted predictions in both constant comparison arms gave a false advantage of 0.50.
The corrected comparison refuses both cases. A consumer with no known identity no longer removes a verified release from the roster.
An insertion with the wrong customer or an empty cart previously counted as a unique match. It now gives unknown.

[2] For the [combined collector](../../../lab/discovery/deploy/deploy.test.mjs), delay each simulated query response by 5,100 ms.
An early stop gave four records instead of six. All six records now reach the check. It gives a warning at 5 s.
Delaying the CLI launch by 31 s also caused a test failure. The corrected check waits for the exit code and the input error.
The [timeline control](../../../canvas/tests/ui/timeline.test.tsx) used to get two seeks instead of three when each callback took an additional 505 ms.
It now advances the test clock three times and checks each seek.

[2] The first validation copy for nested joins caused a regression.
Use the [scale commands](../scale/1381a4b3/README.md#repeat) with 100 nodes, 101 minutes, one worker and `--census`.
The working build copied the engine for all 505 ingests.
It took 139.85 s and allocated 294,370 MB in total for 8,306 rows.
A join on every key of a grouped input has at most one matching group for that key.
After using this constraint in the plan, the same test took 0.56 s and allocated 45 MB.
The 29 arithmetic and fragment checks passed. Both runs gave `sha256:96481d26e53966982d6965dfee42d0e47b9b2fb78559b52338e446d1c2a50589`.

[2] The original census had no adapter category. The corrected census identified 3.2 MB in adapters for this small input.
The benchmark now keeps the replay in memory through the final measurement.
The previous figures for live bytes after compaction do not establish the cost of a receiver that must still accept corrections.
