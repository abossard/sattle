# Sattle decisions

These decisions record the project direction agreed on 2026-12-12. Implementation progress belongs in [status](STATUS.md). The [evidence index](EVIDENCE.md) tracks what has been established.

| Decision | Reason and consequence |
| --- | --- |
| Organize the project around the pitch, white paper, playground and demo. | Readers need a clear entry point at the right level. Shared concepts and examples should have one maintained source. |
| Treat generic workload discovery as a falsifiable hypothesis. | The same evidence can admit different explanations. A useful system must say what it can establish and expose the remaining uncertainty. |
| Keep the general graph model independent of the Azure application. | The computational laws and the empirical limits of cloud observation require different kinds of evidence. |
| Use the real engine in the playground and test the generic deployment against an independent sample. | A curated tutorial can teach a concept. Discovery claims require a separate evaluation with the answers withheld. |
| Keep facts, decisions and planning in Git. Retire the GitHub issue backlog after verified archival. | Preserve historical reasoning, including unfinished work, without requiring future sessions to reconstruct it from live issues. |
| Complete the inventory and independent review before redesign. | The original work spans multiple revisions and conflicting descriptions. The user reviews the findings before structural changes begin. |

For future decisions, record the date, choice, reason, affected work and link to supporting evidence. Mark superseded decisions explicitly so a reader can reconstruct the change.

## Implementation on 2026-12-13

[4] Treat missing or exceeded test time limits as warnings. Keep measured times. A test still needs its expected result. An interrupted check remains unverified. Preserve event-time rules and [registered scoring deadlines](research/phase-1/protocol.md).

[4] Limit live preparation to calibration and one pilot with its matched control. Prefer [Azure Monitor and network evidence](lab/discovery/monitor/README.md). Keep existing application telemetry in a separate comparison. Do not change the sample. The complete study and publication have no approval.

[3] Use [resource definitions](lab/discovery/monitor/infra/README.md) and independent before and after inventories. Keep private inputs outside Git. Check the actual region, available capacity, costs, permissions, isolation, evaluation evidence and removal before a live run. The [offline results](EVIDENCE.md#second-integration) cannot establish these conditions.

[3] Validate a receipt before applying its rows. Use a single calculation for the different row types and any associated clock movement. A rejected update cannot support a negative result. A capture that lacks its final adapter state cannot receive more records. See [recovery evidence](research/release/reviews/verification-c278dd19.md#additional-checks).

[3] A connection attempt and recent packet activity answer different questions. Check a later complete list before assigning addresses. Keep each opaque ID stable within one observer run. Keep source changes, gaps and unknowns visible after restart. Separate [provider signals](lab/discovery/README.md) and application telemetry from independent user measurements.

[3] Retain the test for a loss in an empty window. The graph interval can have a gap even when all supplied points are complete. Show both scopes. Preserve all intermediate uniqueness conditions when composing patches. See the [third review checks](research/release/reviews/verification-c278dd19.md#disposition).

## Phase 0 on 2026-12-12

| Decision | Reason and evidence |
| --- | --- |
| Freeze product observations at 5ea2db8. Compare separate releases explicitly. | The [working tree](research/phase-0/baseline.md) includes unrelated changes. [Older walkthroughs](research/phase-0/experience.md) and [measurements](research/phase-0/runtime.md) use different graph spaces. Neither an unmerged branch nor a local artifact defines the released behavior. |
| Keep the public issue snapshot immutable and retirement separate. Supersede issue 122, worker briefs and issue-driven decisions for this project. | [Verification](archive/github/verification.md) documents narrow privacy exclusions. [Receipts](archive/github/closure.md) record administrative retirement without claiming delivery. Use [replacement paths](research/phase-0/baseline.md#replacement-paths). No PR merge, external settings change or migration of historical files follows from this decision. |
| Report formal statements, executable witnesses and empirical limits independently. | The [reference mismatch](research/phase-0/science.md#three-executable-challenges), [overlapping network verdicts](research/phase-0/observations.md) and [receiver control](research/phase-0/observations.md#why-four-out-of-five-is-misleading) show how apparently successful checks can miss the question under study. |
| Defer adoption of the proposed layout, sample and scoring rules. | [The recovery proposal](research/phase-0/README.md#proposed-reorganization) is for user review. No implementation or Phase 1 investigation is authorized by recording it. |

## Phase 1 on 2026-12-12

| Decision | Reason and evidence |
| --- | --- |
| Accept the user's authorization for all of [Phase 1](PLAN.md#phase-1-checklist), including research commits and push. | Supersedes the Phase 0 pause for this investigation only. The proposed layout, live resources, product work and later phases stay outside scope. [Checkpoint](research/phase-1/README.md). |
| Define dependency separately as a transport observation, received operation and causal effect. | [1.1](research/phase-1/claims.md) gives distinct evidence and withdrawal conditions. Success on one cannot substitute for another. |
| Compare permitted source, collected, converted and projection-visible fields separately. | [Observed losses](research/phase-1/pairs.md#distinct-at-n) include partial log query status, role definition and relist completion. A conversion collision leaves open better collection. |
| Use explicit onset, versioned support and revisable coverage in the observation experiment. | [Cut checks](research/phase-1/time.md) separate a progress report from a completeness guarantee. No new engine behavior implied. |
| Evaluate the unchanged full RabbitMQ and local DocumentDB variant first. Separate status, insertion, settlement, receipt and UI. | [Source and image checks](research/phase-1/sample.md) contradict a single completion label. A Service Bus variant needs its own study. This narrows a test configuration only. |
| Register empirical gates separately for each endpoint and receiver. Charge uncertainty against the claimed gain. | The [two scoring attacks](research/phase-1/protocol.md#shortcut-tests-and-open-choices) defeated pooled accuracy and a difference of lower bounds. These thresholds are prospective research choices pending owner review. |

## Approved offline follow-up on 2026-12-12

| Decision | Reason and evidence |
| --- | --- |
| Apply and publish the reviewed fixes on main under the user's subsequent authorization. No live Azure tests. Phase 2 still awaits launch. | [Review](research/phase-1/follow-up.md) supersedes the research-only scope solely for these fixes. |
| Use cluster and UID for tutorial Pod identity. Require a validated complete list for absence, or an authoritative superseding occupant or deletion for a specific UID. | [Replacement tests](lab/collector/test_replacement_replay.py) distinguished stale membership from conflicting properties. The identity and row changes require fresh conversion and replay. |
| Refuse partial polls without emitting success progress. Keep incomplete evidence visible. | [Query controls](lab/collector/test_collect.py) and [mock transport](lab/tests/consumer.test.mjs). Collection can still fail before evidence reaches the observer. |
| Separate sample utility from transfer and superiority. Replace the received-edge recall-only gain gate with conservative F1 gain. | [Adversarial checks](research/phase-1/evidence/scoring.py) show that recall alone can miss a precision improvement from 1/2 to 1. [Version 2](research/phase-1/protocol.md) supersedes the initial comparison before any field run. |

## Phase 2 on 2026-12-12

| Decision | Reason and evidence |
| --- | --- |
| Accept the user's authorization for Phase 2 research and publication on main. Freeze implementation claims at [69ddfcd](research/phase-2/README.md#starting-receipt) unless explicitly historical. | Supersedes the post-correction pause for this investigation only. Scope excludes product redesign, moves, live Azure and subsequent phases. |
| Compare histories at the ends of complete receipt groups for source claims. Retain every actual publication for delivery and scoring questions. | [The empty intermediate revision](research/phase-2/replacement.md) splits one relist into two edits. A final digest hides both that distinction and loss status. This sets a research comparison boundary only. |
| Define the target using versioned evidence, effective policy and an explicit clock. Treat accepted signed inputs and ordered execution as separate comparisons. | [Model](research/phase-2/model.md). Otherwise dropping information or declaring hidden state to be input can mask a failure of recomputation. |
| Require independent expected results and a bound on every changing contributor for finalization. | [Runtime tests](research/phase-2/runtime.md). Reference agreement misses both a join horizon error and a raw-text lowering dependency. |
| Test the same future withdrawal after restart. Require the same history for catch-up and one evidence cut for inspection. | [Publication](research/phase-2/publication.md). Equal graph snapshots need not have the same supports or future behavior. |
| Keep the [ranked resolutions](research/phase-2/README.md#discrepancies-and-proposed-decisions) as proposals. | The tests establish bounded consequences and counterexamples. They do not authorize changes to service contracts or support deployment claims. |
| Require both a pinned support cut and a total cursor order. Define policy conflicts at the greatest eligible start, without fallback. | [Fixed-cut pagination failure](research/phase-2/publication.md#a-second-failure-without-concurrent-change) and [tied-policy control](research/phase-2/evidence/contracts.py) refine the model during audit. |
| Close Phase 2 research for user review only. | [Independent audit](research/phase-2/audit.md). The added probes qualify conformance, delivery and recovery. Product choices, live activity and Phase 3 remain outside this authorization. |

## Sattle text, 12 December 2026

Use ASD-STE100 and the [Sattle glossary](GLOSSARY.md) for all new Sattle text. The user gave approval to add technical terms.
Keep [the paper glossary](paper/glossary.md) for previous versions of the paper.
See the [instructions](AGENTS.md#sattle-text).

## Phase 2 review with Gemini 4 Neon, 12 December 2026

Keep the [review corrections](research/phase-2/neon.md) in the model, reports and offline tests.
The evidence shows that a batch threshold cannot keep all changes of a receipt together.
The source of an entity can differ from the source of a property.
The journal check does not examine the seal data.
These results change the [proposed decisions](research/phase-2/README.md#discrepancies-and-proposed-decisions).
Do not change the product or start Phase 3 without user approval.

## Phase 3 on 12 December 2026

Use [one recorded metric](research/phase-3/expected.md) and two test projections.
The source gives the total and count for an independent calculation.
The user gave approval for Phase 3 research and publication on main. Keep the product and repository structure unchanged.

Compare the result for admitted rows with the result for all applicable evidence.
The [Phase 2 model](research/phase-2/model.md) distinguishes these questions.
A late withdrawal can change the second answer only.

## Phase 3 review on 13 December 2026

Keep the [result for admitted rows](research/phase-3/README.md#changes-at-each-cut) separate from a result for all valid evidence.
The late controls give different answers for these conditions.
Use the loss information and the rule version with the graph for inspection.
Two [controls at the same logical time](research/phase-3/audit.md#additional-expected-results) gave the same graph with different evidence of loss.
The [browser test](research/phase-3/README.md#canvas) shows the limits of the current explanation.
Keep the product unchanged for user review.

## Implementation on 13 December 2026

[4] The user authorized all remaining charter work on a dedicated implementation branch. This supersedes the earlier stops. Live Azure work requires a separate decision on the actual scope, cost, time, access, isolation, data, faults and removal. Site publication also needs separate approval. Preserve the existing working tree, issues, archive and pull requests.

[3] Adopt the [release rules](research/release/rules.md) for the five [ranked decisions](research/phase-2/README.md#discrepancies-and-proposed-decisions) and the [Phase 3 controls](research/phase-3/controls.md). Distinguish late delivery from expiry. Apply authoritative changes together. A previous publication remains part of the history. Check coverage apart from graph equality. Use an explicit interval to justify fill. Keep the general engine independent of Azure.

[3] Use the six current operations graphs for the public static replay. Keep the 13-graph measurements and examples identified by their original versions. Keep the [94 decisions](brainstorm/dist/adrs.json) at their current path. [The path comparison](research/release/baseline.md) shows that PR 232 overlaps all 496 previous local changes.

[3] Use protocol 3 with the [engine 0.2 additions](engine/PROTOCOL.md#evidence-in-engine-02). A new host must start a new inspection run. Keep the graph sequence separate from the evidence cut. This permits an explanation to change without an edit. Preserve the old [static example](https://github.com/abossard/sattle/tree/28833115d5eb27fa849842e956d37daa88b34127/canvas/public/demo/estate) in Git. Its tree ID is `bbf77ce39d7efe328e398a3d40133b837d8bfa2d`.

[4] If a test time limit is missing or the test takes more time, give a warning. Keep the measured result. Test the content independently. An interrupted test has no verified result. The [study](research/phase-1/protocol.md) still measures responses against its objectives. A warning cannot authorize a deployment.

[3] Use [active identity intervals](lab/discovery/README.md) to resolve network observations. Keep a reported server result separate from the client result. Keep application instrumentation in the assisted comparison. Reject a claim of a specific receiver if the only evidence is transport.

[3] Check nested join products and mixed graph and row inputs before publication. The [regression tests](engine/tests/Sattle.Differential/WeightAndFragmentTests.cs) check rejection, retry and withdrawal. A validation copy can increase memory use. Reassess this choice with the cost of large affected graphs.

[3] Preserve the unit that a source specifies. A number less than 1 gives no evidence that the number is a percentage. Use an explicit percentage format for the three fractions in the synthetic example. Check a rate at two different display ranges. See the [display test](canvas/tests/windows.test.ts).

[3] Keep the adapter in memory through the final measurement. A receiver must retain its correction history. Compare measurements only when the retained state is the same. See the [measurement change](research/release/scale/bd4fbc5f/README.md).

[3] Keep corrections on temporary storage after the adapter reaches its memory limit. Preserve the exact source key, time, value, deletion and dispute.
The host needs the journal or original capture for recovery. Keep the last valid seal if the history is too large for another seal.
See [storage rules](engine/PROTOCOL.md#evidence-in-engine-02). This choice needs disk space and additional processor time.

[3] A complete receipt may contain a valid member that is older than an admitted version of that key.
It cannot replace the newer value. Keep the other valid updates in the receipt. An equal version with different data is a conflict.
Preserve the loss notice even if the host cannot admit the disputed group.
