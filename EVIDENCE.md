# Sattle evidence index

Start with the [findings and coverage](research/phase-0/README.md) and [independent review](research/phase-0/audit.md). All product observations refer to [5ea2db8](research/phase-0/baseline.md) unless a different revision is given. The linked reports contain inputs, commands, counterevidence and limitations. Keep subsequent results versioned and distinguish statements in a proof from conformance of a running implementation.

## Implementation

[2] [Baseline checks and versions](research/release/baseline.md) · [Release criteria](research/release/rules.md) · [Checklist](PLAN.md#implementation-checklist)

[2] At `28833115`, the unchanged product failed the two new producer checks, three delta and patch checks, four order and tuple checks and seven of nine lineage and seal checks. The two valid seals passed. Run the release tests on the candidate separately from the [historical tests](research/release/baseline.md#historical-controls).

[2] The first full review started at `28833115d5eb27fa849842e956d37daa88b34127`. GitHub Copilot CLI 1.0.126-2 used `--model gemini-4-neon --reasoning-effort xhigh --context long_context`. The log identified `gemini-4-neon` and `xhigh`. The model catalog gave 1,048,576 tokens in total and 983,040 for input. The clean clone had 2,877 files and 532 commits. The [full report](research/release/reviews/28833115.md) gives the checks and limits. The [scale runs](research/release/scale/report.md) and the SQLite tests used the original stores. The reviewer's temporary build excluded SQLite. The review ended with exit 0. The usage record gave `gemini-4-neon`. A request with 465,128 input tokens exceeded the default limit of 200,000.

[2] The review used the complete Git repository. It examined the charter, research records, engine and lab code, Canvas, deployment, public instructions and selected tests. It did not check every tracked file. It did not run the browser, the full .NET test suite, the Azure study, the million-node benchmark, the GQL lab or a newcomer study. The original report is a source for investigation. Use independently verified results for acceptance.

### Integrated correction

[2] [Independent checks of the 12 findings](research/release/reviews/verification.md) · [Offline scoring](research/release/evaluation/README.md) · [35 cuts](research/release/measurement.py) · [Browser checks](research/release/canvas.mjs)

[1] The working build passed the 16 original and 19 additional measurement cuts. The input hashes matched the two original studies. The release expectations include authoritative late changes and a disputed reading. Seven Chrome histories and one editor test passed on a separate development build. The editor test included direct loopback PUT, invalid preview, threshold change and restore. A different test used SQLite for restart. The accessibility test gave 39 automated scans with no violations in the tested views. No human newcomer test.

[2] The working builds passed 124 targeted temporal tests, 20 arithmetic and type tests, 131 storage, record and algebra tests, 64 draft, server and lineage tests, 40 producer tests and 28 poll tests. These selections overlap. The 18 independent scorer controls used synthetic inputs. Thirty synthetic schedules retained 486,000 starts. They give no evidence of workload performance. Repeat the integrated checks from GitHub before release.

### Second integration

[2] The [second full review](research/release/reviews/ddd74907.md) examined `ddd749071229c81aba3dd7f17bc5ee6f7c411639`. See [model, coverage, results and 11 dispositions](research/release/reviews/verification-ddd74907.md). The clean GitHub checkout passed the Canvas build, 1,127 pure tests, three engine tests, the measurement tests and 211 lab tests. Four default .NET tests and nine additional recovery tests failed. The [next controls](research/release/reviews/verification-ddd74907.md#further-controls) found incorrect arithmetic, invalid composition and partial receipts in the working build.

[1] The corrected build showed 35 measurement cuts, the seven original Chrome journeys, editor changes, retained evidence and a new run at the same sequence. Chrome 158.0.8127.109 showed Unhealthy before reconnect and Healthy after reconnect. Two local streams showed transport and withdrawal in Canvas. The [game](engine/examples/rattle/README.md) compared 119 answers and identified errors in all 17 initial programs. These are automated checks.

[2] The [scale check](research/release/scale/operations/README.md) used a separate working build. The [observer](lab/discovery/README.md) test selection passed 59 cases including the two local streams, deployment templates, application traces, Network Watcher and shell controls. Three [monitor tests](lab/discovery/monitor/test_collect_monitor.py) used simulated responses. The [queue controls](research/release/evaluation/queue/README.md) use synthetic data. No test proves live calibration or capacity.

### Third integration

[2] The [third full review](research/release/reviews/c278dd19.md) and [13 checks](research/release/reviews/verification-c278dd19.md) used `c278dd198caab3b3025c04f9c9237c11a504bb40`. See the [versions and clean results](research/release/reviews/verification-c278dd19.md#separate-clean-checkout). The original lab failure and the two stale import pins needed corrections. The [current procedure](research/release/README.md) includes the full definition selection.

[1] On working builds the [four local input comparisons](research/release/evaluation/projection/README.md) found one confirmed connection attempt with inventory and packet data. Neither virtual network data alone nor a confirmed connection identified an application receiver. In the two assisted tests, one receiver was supported initially and none after withdrawal. The [queue comparison](research/release/evaluation/queue/README.md#two-possible-insertion-histories) gives two distinct histories with the same final documents.

[2] The third integration changed the sequence of causes for replacements. The receipt precedes one group input with its new logical time. The 35 expected cuts passed after checking this cause. The original 17 input digests did not change. The earlier Chrome test waited for a receipt at the new time. Its recorded cut was at the previous time. The corrected retained-history test passed. Rerun all checks together.

### Fourth integration

[2] The [fourth full review](research/release/reviews/1381a4b3.md) and [11 independent checks](research/release/reviews/verification-1381a4b3.md) used `1381a4b33c97fc6dcb160c15bae96cb11f751aef`. The [raw scale results](research/release/scale/1381a4b3/README.md) include a failed admission for 101 minutes of input. Both ten-minute replays gave the same six graphs and digest. Nine subsequent closes cannot establish the population percentile.

[1] On working builds, Chrome submitted changed GKQL in all [17 cases](engine/examples/rattle/README.md) and checked 119 results. The [independent client](research/release/evaluation/client/README.md) tested the pinned frontend in Chrome with synthetic responses. The initial nine controls and eight further controls checked the recorded traffic. A delayed response can miss the objective while the replay test passes.

[2] The [source comparisons](research/release/evaluation/projection/README.md) include an incorrect receiver prediction from a correct transport edge. The [observer tests](lab/discovery/deploy/deploy.test.mjs) used simulated input from Monitor, flow storage and Event Hubs. The [pilot templates](lab/discovery/pilot/README.md) do not prove actual isolation or permission. A field test still needs separate evidence for settlement, insertion and the receiver identity.

### Fifth integration

[2] A full clean GitHub checkout at `bd4fbc5fb9af094aa59c7c5d6491f58b40204820` had 537 commits and 2,949 files.
The engine source tree was `a98f586bdcccafa498e6e032c95cb6a654911eb8`. Protocol 3 had object ID `17f1c96ed6235756df2940df29d11b73e6d829c8`.
The [binary and definition hashes](research/release/scale/bd4fbc5f/files.sha256) and [commands](research/release/README.md) identify the tested inputs.
The Release build and all 12 strict plans passed.
There were 746 differential tests and 944 other default .NET passes.
Two Cosmos tests were skipped. The separate recovery selection passed all 114 checks. The [million-node runs](research/release/scale/bd4fbc5f/README.md) included retained adapter state.

[1] Chrome 158.0.8127.109 checked all 35 measurement cuts with engine replay and the seven original browser journeys.
It also checked the editor, errors on historical reads, retained evidence and reconnect.
The [game](engine/examples/rattle/README.md) used 5,837 records. All 17 initial answers had an error.
All seven changed inputs passed after each edit. The first browser process stayed open after all cases.
The coordinator stopped this process and repeated the full test separately. The repeat returned status 0.
The 39 automated accessibility scans had zero violations in these views. The keyboard checks passed. No participant study.

[2] Canvas passed 1,128 pure tests and three engine tests. The regenerated six graphs matched the tracked files.
The tutorial, kiln, dashboard build and 153 dashboard tests passed.
The learning tests passed before generation. In a disposable checkout 12 GQL tests, 21 guide checks, the walkthrough and the packaged replay passed.
The generators changed seven outputs in that checkout. The original decision register stayed unchanged.

[2] There were 212 lab passes and 38 discovery passes. The collector suite ran 60 tests and skipped one.
The three health suites ran 15 tests and skipped four. The 18 scorer tests, five synthetic queue tests, three Monitor tests and
19 [source selections](research/release/evaluation/projection/README.md) passed. The [traffic client](research/release/evaluation/client/README.md)
used the pinned storefront dependencies including Playwright 1.58.2. Canvas used Playwright 1.65.2.
All seven client outcomes and 17 replay controls passed. The client used simulated responses.

[1] The [playground instructions](README.md#run-the-playground) exposed a unit error. The original inspector displayed 60.0% for 0.6 per second.
On a corrected working build it displayed 0.600 1/s. Selecting a source changed the graph from serviceTree at revision 7 to master at revision 44.
Both showed 10:26 UTC. The selected grid row, its selected cell and the inspector identified the source.
The first test counted both the row and cell. The repeat counted rows only. The editor opened the serviceDeps projection.
The [unit tests](canvas/tests/windows.test.ts) failed in three cases before correction. All 50 passed after correction.
A further three controls checked small rates and the percentage format after loading JSON. All 53 window tests passed.
In the corrected example, a reading of 1/3,600 per second displays as 0.000278 1/s. Its threshold displays as 0.000200 1/s.

[2] The [host check](engine/tests/Sattle.Tests/LineageTests.cs) read 10,001 sources in 21 pages on the working build.
The [client tests](canvas/tests/engine-source.test.ts) used simulated page errors.
The [scorer check](research/release/evaluation/queue/README.md#from-the-witness-to-the-scorer) found a lost release when the delivery time was missing.
All six cases passed after correction. The [alternate receiver result](research/release/evaluation/projection/README.md#alternate-receivers) falls below the coverage criterion.

[2] Further checks on the working build used the six [queue trials](research/release/evaluation/queue/README.md) and [20 client cases](research/release/evaluation/client/README.md).
The original scorer gave two credits for one order and could accept a Boolean ordinal.
The corrected scorer refuses conflicting order identities, repeated customers, transfers and documents.
It retains uncertainty for a different writer or an unverified cart. The original calibration digest did not change.
Both assignment histories in the final [receiver control](research/release/evaluation/projection/README.md#alternate-receivers) have identical inputs after link removal.
The test rejects an incorrect initial answer even when a correction gives the correct final answer.

[2] The [fifth review](research/release/reviews/bd4fbc5f.md) identified [11 issues](research/release/reviews/verification-bd4fbc5f.md).
The extended GitHub checks added 71 differential passes. Four of 43 further checks failed before correction.
The corrected histories and edit controls passed all 43 on the working build.
The coordinator also ran the nine C# probes with the GitHub assemblies and with the working assemblies.
The signed window, chained join, clock, sibling group, stale receipt, HTTP and property source controls gave the expected corrected results.
The trial with missing onset withheld fill. The 5,000-key history retained all correction keys. The new [storage checks](engine/tests/Sattle.Tests/RecordEnvelopeTests.cs)
distinguish total keys from keys held in memory. The long run still needs independent measurement.

## Phase 3

The [test oracle](research/phase-3/expected.md) uses the public Azure Monitor record.
Commit fbe054a gives the expected results before the engine test.
The [graphs and health states](research/phase-3/README.md#changes-at-each-cut) agree for admitted rows at 16 cuts.
The [browser tests](research/phase-3/README.md#canvas) show limits on the inspection of loss and previous revisions.
The health policy applies only to one measurement.
The [independent review](research/phase-3/audit.md) identified a missing check for adapter rejection.
The [corrected tests](research/phase-3/evidence/check.py) detect the rejection and six incorrect patches.
A loss marker and a heartbeat gave the same graphs and different coverage information at the same logical time.
The [Gemini review](research/phase-3/audit.md#items-from-the-review-of-15f4c1b) led to [19 additional cuts](research/phase-3/controls.md#results).
An applicable correction can change two elements and keep their IDs.
A correction outside the poll overlap can stop at the collector.

## Phase 2

The [Gemini 4 Neon review](research/phase-2/neon.md) gives the six review items and the result of each check.
The [current reports and tests](research/phase-2/README.md) include the corrections.
See the [independent check and test results](research/phase-2/neon.md#independent-check-of-the-corrections) at c43e056.

The [Sattle glossary](GLOSSARY.md) includes corrections from an independent review.
The [batch threshold](engine/src/Sattle.Runtime/Replay.cs#L319) can be less than the number of rows in a batch.
A [withdrawal](research/phase-2/runtime.md) can leave the previous result in the graph.
The [quality example](GLOSSARY.md#quality-example) includes a trial with an unknown result.

[Independent audit, corrections and clean reproduction](research/phase-2/audit.md) · [Ranked decisions](research/phase-2/README.md#discrepancies-and-proposed-decisions)

[Starting receipt and public reproduction](research/phase-2/README.md#starting-receipt) · 69ddfcd · 2026-12-12

* **Measured and refuted.** [20 replacement replays and 24 additional CLI controls](research/phase-2/replacement.md) distinguish receipt from row boundaries. Equal written data can conceal different binding state. Tied capture order changes attribution.
* **Conditional laws and finite checks.** [One model](research/phase-2/model.md) defines input equality, a closure condition for joins, the patch domain and checkpoint sufficiency. 35,280 prefix and 729 policy comparisons in a synthetic fragment.
* **Measured and refuted.** [Incremental and reference comparisons](research/phase-2/runtime.md) passed bounded conflict checks but shared stale join and tied aggregate failures. The trace, reference and numeric edge cases have different failure domains.
* **Measured and fault-injected.** [Host and Canvas](research/phase-2/publication.md) show invisible changes in support, mixed pages, a history change and a deliberately mismatched seal. Memory and SQLite controls passed.
* **Synthesis for review.** [Ranked discrepancies](research/phase-2/README.md#discrepancies-and-proposed-decisions) link the laws to implementation evidence and limits.
* **Independent additions.** [Policy withdrawal](research/phase-2/runtime.md#withdrawing-a-policy-after-a-window-leaves-memory) can leave a stale transition. [At one fixed cut](research/phase-2/publication.md#a-second-failure-without-concurrent-change) the cursor can skip a different graph's contribution.
* **External challenges.** [Host deduplication and signed correction](research/phase-2/runtime.md#adapter-and-host-challenges-from-the-external-review) reproduced. A proposed mixed-type collision failed to pass checking. [The client cap](research/phase-2/publication.md#a-third-failure-at-the-client-limit) can hide a continuation.

## Offline follow-up on 2026-12-12

[Independent challenge and fixes](research/phase-1/follow-up.md) · [Product revision](https://github.com/abossard/sattle/commit/54a3fe873c5bbce9ed7e902f3441c508215ebc67)

* **Measured.** [Replay](lab/collector/test_replacement_replay.py) separates Pod UIDs, retires old calls and checks the active UID set at two batch sizes. [Eight former conversion collisions](research/phase-1/evidence/pairs.py) now differ in output or poll disposition. Ten equal-input examples remain ambiguous.
* **Adversarial controls.** [Deadline and receiver scoring](research/phase-1/evidence/scoring.py), [serialized blinding checks](research/phase-1/evidence/blinding.py) and [support deltas](research/phase-1/evidence/cuts.py) passed offline. The [protocol](research/phase-1/protocol.md) now separates absolute and comparative performance. No field performance measurements.

## Phase 1

[Research record](research/phase-1/README.md) · 2026-12-12

| Status | Finding and boundary | Reproduction and limits |
| --- | --- | --- |
| Conditional proof | Exact answers require constancy on each observation class. Identical observed paths can have different causal effects. | [1.1 claim contracts](research/phase-1/claims.md). Information sufficiency grants no implementation result. |
| Measured and documented | 353 plugin readings from 19 scrubbed responses gave 206 rows. All 834 selected local drops have missing reply status. | [1.2 sources and commands](research/phase-1/sources.md). Neither a loss rate nor a packet join. |
| Refutation and controls | Ten equal-input pairs with unequal answers, eight distinctions erased by conversion, two controls retained. An external display stall can leave the full Azure execution unchanged. | [1.3 comparisons](research/phase-1/pairs.md). Restricted pairs apply only at their stated boundary. |
| Executable specification | 18 cut answers, duplication and reordering controls. Dropping late events first changes cut 7. | [1.4 hand trace](research/phase-1/time.md). Strong coverage is synthetic. Runtime probes repeated separately. |
| Source, experiment and proposal | The full sample consumes via makeline, has conflicting status semantics and can reuse order IDs. | [Pins and Go test](research/phase-1/sample.md), [isolation and truth plan](research/phase-1/experiment.md). No live observations. |
| Measured at baseline | Without a withdrawal the replacement lost uid and kept ready=true. An explicit deletion restored uid. Batching hid intermediate edits. | [Tutorial replay](research/phase-1/pairs.md#when-a-replacement-loses-its-uid-in-the-graph). Synthetic records only. |
| Preregistration and refutations | A constant receiver can meet pooled targets while missing a whole role. Subtracting two recall floors overstates a possible gain. | [1.6 prospective gates](research/phase-1/protocol.md) and [adversarial controls](research/phase-1/evidence/scoring.py). No field score. |
| Independent review | Two fresh reviewers challenged the evidence and protocol. Both scoring attacks reproduced and are covered in the revised design. | [Audit and dispositions](research/phase-1/audit.md). Feasibility, costs and accuracy await an authorized trial. |

<a id="research-results"></a>

## Phase 0 research results

| Status | Narrowest supported conclusion | Check and remaining question |
| --- | --- | --- |
| Conditional proof | Signed changes add. Guarded graph patches compose in order. A legal sequence with a known base reconstructs the final state. | [Arguments and premises](research/phase-0/science.md#premises-that-survive-a-change-of-implementation), [statement locations](research/phase-0/evidence/claims.csv). No blanket GKQL conformance result. |
| Measured | Three cuts of a 2,831-record estate produced the same end digest. An independent application of 245 patches and 601 edits reconstructed 18 structural snapshots. | [Runtime checks](research/phase-0/runtime.md#checks-on-clean-inputs). Revision paths differed. This does not prove semantic equivalence at every logical cut. |
| Counterexamples | A checked program can lose a required property on conflict. Series fill can depend on an earlier advance. Two input tuples collide in the reference evaluator. | [Three reproducible witnesses](research/phase-0/science.md#three-executable-challenges). The last example favors the engine. The first two depend on the specified input and conflict contracts. |
| Implemented with gaps | A synthetic flow contributes to a lifted service edge and a policy state. The lineage record stops short of individual receipt keys. | [Follow r57](research/phase-0/runtime.md#a-trace-with-a-known-stopping-point). Strict import checking and live replay handle missing pins differently. |
| Historical measurement | Five later full synthetic runs fell below the live managed memory threshold and exceeded the process CPU budget. There are nine steady closes per run. | [Original reports and denominator](research/phase-0/runtime.md#scale-evidence). No present-day million-node p99 or current binary comparison. |
| Contrary observation | For 209 selected forwarded TCP observations, every one had a nearby ingress drop on the same ordered tuple. | [Aggregate reproduction](research/phase-0/observations.md#one-network-event-has-several-observers). Individual packet identity and business success remain unknown. |
| Measured with supplied knowledge | Six public checkpoint cases replayed from a clean copy. Two retained private evaluations matched their supplied model. A trivial endpoint assignment ties the curated flow score. | [Separate populations](research/phase-0/observations.md#three-different-health-experiments), [control](research/phase-0/observations.md#why-four-out-of-five-is-misleading). Generic discovery, degraded-state accuracy and message completion remain open. |
| Verified journey and failure | The real receiver preview works. Static and live graphs differ. A kiln edit can change intermediate windows while preserving the final digest. | [Browser, generator and replay results](research/phase-0/experience.md). No newcomer study. |
| Proposal | A visual case runner could score solutions over changing inputs. A separate experiment could measure independent deployment discovery. | [Original game intent](research/phase-0/experience.md#recover-the-game-without-losing-its-test) and [proposed checklist](PLAN.md#phase-1-proposed-checklist). Neither outcome is established. |

## GitHub inventory

The [pre-closure snapshot](archive/github/README.md) has 214 issues, 48 then open and 166 then closed, and 663 issue comments. See [normalization, privacy and CSV comparison](archive/github/verification.md), the [manifest](archive/github/manifest.json), the [correction to the seven redacted texts](archive/github/ERRATA.md) and the [separate closure audit](archive/github/closure.md). Zero open issues were left. [History](research/phase-0/history.md) preserves transfers and unresolved work.

## Architecture review

The [root README](README.md#architecture-review-dashboard) describes the earlier writer. The [dashboard README](architecture-review/README.md) describes the later static review. [Implementation, deployment and replacement checks](research/phase-0/baseline.md#decision-paths-and-writer-check) explain both accounts. Independent private copies and feedback remain unverified.
