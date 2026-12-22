# Sattle decisions

These decisions record the project direction agreed on 2026-12-12. Implementation progress belongs in [status](STATUS.md). The [evidence index](EVIDENCE.md) tracks what has been established.

## Rattle in Sattle • The town archive

[Level 3] Use a separate [local engine](engine/examples/rattle/archive/engine.mjs) for each exercise. The player can publish and restore a rule here. Use a different engine for the records that the player has not seen. Compare the graphs by identity, type, properties and endpoints. Accept different programs that meet the task.

[Level 3] The [record adapter](engine/src/Sattle.Runtime/RecordAdapter.cs) needs the source fields when the engine starts. Supply the raw field contracts. Have the player define the entity types, identities, relationships and source connections in the first independent problem. Use the player's earlier projections again when a case needs them.

[Level 4] Give each case a simulation. Start with the objects in the scene and one question. Show errors in red beside the answer. Give the cause in ordinary words. Keep the GKQL names in the program and explain them in context.

Use [Khan Academy's learning path](https://support.khanacademy.org/hc/en-us/articles/47078681852045-Where-can-I-view-my-skill-progress-in-Khan-Academy-Reimagined) as the model for unit navigation and progress. Use [practice with immediate feedback](https://blog.khanacademy.org/meet-the-new-khan-academy-classroom-experience/) and [hints on request](https://cdn.kastatic.org/downloads/texas/Guidance%20for%20interpreting%20student%20performance.pdf#page=6).

[Level 3] A change to an example can change a real draft. Only a complete case earns a place in the progress count. Check every answer on separate records. Use a print shop before the tutorial. Reserve the depots, meters and power network for the independent check. An earlier design used the same problems before and after the lessons. The [review](EVIDENCE.md#the-town-archive) refuted that design.

## Rattle in Sattle • The pond

[Level 4] Use a Three.js scene with a physical simulation above and below the water. Keep the old cases available. Check the new experience against the [pond plan](PLAN.md#rattle-in-sattle--the-pond).

[Level 3] Keep habitat events separate from observations and conclusions. A changed rule can change a conclusion. Only an action in the habitat can change its physical state. Use a private Sattle draft for each visit.

Use [waves at two scales](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-1-effective-water-simulation-physical-models), [reflection and refraction](https://www.pbr-book.org/4ed/Reflection_Models/Specular_Reflection_and_Transmission), [absorption along the light path](https://www.pbr-book.org/4ed/Volume_Scattering/Transmittance) and [light patterns on the bed](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-2-rendering-water-caustics). Check the pixels and motion in a browser.

[Level 3] Use a second simulation with the same starting state to check the effect of opening the inlet. Apply the same surface disturbances to the two ponds. The rule controls which food links the player can follow. It cannot change the feeding records. Keep the latest four strikes for review. Show the same positions from above and below.

[Level 3] Use [prediction, observation and explanation](https://learningandteaching.anu.edu.au/resources/predict-observe-explain-activity/) to structure the visit. Use a second food web to check whether a player can use the rule in another situation. Keep player learning separate from the correctness of the calculation.

[Level 4] The first player could not tell how to start. Put the objective, the next action and the reason for the result inside the tutorial. Keep free exploration available.

[Level 3] The first visit now changes one real rule in the player's draft. Show each meal when the rule reaches it. Teach the difference between the longest path and the total number of pairs. Make the experiment a separate choice. A new lesson opens its own draft to keep edits to an existing rule.

## GKQL editor

[Level 4] Give each operation a declarative editor plugin. The editor must accommodate changes to GKQL.

[Level 3] Keep one program behind the graph, fields and text. Use the engine for execution and type checks. Step through the operator results of one draft preview. Keep each graph instance separate. A breakpoint stops the inspection of the recorded results. Live processing continues.

[Level 3] Keep local text in the draft session until the engine accepts that text. A reply for an earlier edit cannot clear a later edit. After a draft expires, show the files for review before commit. Refer to the [recovery checks](EVIDENCE.md#gkql-editor).

## Knowledge graph on 14 December 2026

[Level 4] Use Sattle to inspect the research itself. Keep all submissions. Separate judgments and evidence. The user confirmed [six requirements](knowledge-graph/REQUIREMENTS.md).

[Level 3] Compare the same questions across three independent contexts. Preserve the original answers before classification. Keep the [field study](PLAN.md#phase-5-checklist) separate.

[Level 4] First check where Sattle depends on infrastructure. Collect problems across input, graph rules, projection, storage, output and Canvas. Correct confirmed infrastructure bias before the demonstration.

[Level 3] A domain preference changes behavior because of the subject or its name. A common limit affects different subjects in the same way. Check both. A successful example establishes only the behavior it exercises.

[Level 3] Use the [generality audit](knowledge-graph/GENERALITY.md) to separate subject preferences from changes to graph semantics. Prefer explicit definitions, declared roles and the active graph. Keep optional domain features available. Require the same behavior for the same graph after renaming. Independent parallel links or a different meaning for path length need their own contract.

[Level 3] Retain the [classification decisions](knowledge-graph/DESIGN.md#evidence-and-grouping-decisions) separately from original contributions. Use intermediate entities before grouping. A scalar union lost the source links in the first replay. Keep the fixed answer key separate from current evidence.

[Level 3] Count agreement from every original answer. Count performance once per investigator and question. Two incompatible answers by one person have no single score for that question. Keep the assignment in the denominator. This decision gave two correct answers out of three possible in the contradiction control. The original study had no contradiction.

[Level 3] Retain the assignment table in the [protocol](knowledge-graph/PROTOCOL.md). Its prose overstates exclusivity. Maple shared each additional topic with another investigator. Give no credit for topic ownership. Bind each review to the original line, including its final line break.

[Level 3] Keep the question on an original answer. Derive the link between a proposal and a question from the classification. Keep an unclassified proposal in the archive and the member list. Do not award credit for a distinction until it has a question. The [review](knowledge-graph/REVIEW.md) gives the reason for this change.

[Level 3] One pending source request can serve more than one selection at the same cut. Each search still has a limit of 400 requests. Keep one historical reader in each host. This can retain an earlier graph while the user inspects it. The [lifetime check](EVIDENCE.md#history-selection-during-the-research-check) covers selection changes, new inputs, activation and disposal.

## Project direction

| Decision | Reason and consequence |
| --- | --- |
| Organize the project around the pitch, white paper, playground and demo. | Readers need a clear entry point at the right level. Shared concepts and examples should have one maintained source. |
| Treat generic workload discovery as a falsifiable hypothesis. | The same evidence can admit different explanations. A useful system must say what it can establish and expose the remaining uncertainty. |
| Keep the general graph model independent of the Azure application. | The computational laws and the empirical limits of cloud observation require different kinds of evidence. |
| Use the real engine in the playground and test the generic deployment against an independent sample. | A curated tutorial can teach a concept. Discovery claims require a separate evaluation with the answers withheld. |
| Keep facts, decisions and planning in Git. Retire the GitHub issue backlog after verified archival. | Preserve historical reasoning, including unfinished work, without requiring future sessions to reconstruct it from live issues. |
| Complete the inventory and independent review before redesign. | The original work spans multiple revisions and conflicting descriptions. The user reviews the findings before structural changes begin. |

For future decisions, record the date, choice, reason, affected work and link to supporting evidence. Mark superseded decisions explicitly so a reader can reconstruct the change.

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

## User decisions for Phase 4

13 December 2026

| Requirement from the user (Level 4) | Phase 3 test result |
| --- | --- |
| If a valid correction or withdrawal arrives late, show `Unknown` until Sattle can recalculate the result. | [Level 2] In the [late change test](research/phase-3/controls.md#results), the state stayed `Unhealthy` after both changes. |
| If data are missing, keep the result when the available evidence still supports it. Show the gap on every affected graph. | [Level 2] The [host reported the gap](research/phase-3/README.md#loss-and-the-state-digest) only for the master graph. [Level 1] [Canvas showed the result](research/phase-3/evidence/screens/marked-signal.png) without a warning. |
| When an operator selects an earlier revision, show the original reading and rule. If the source later withdrew the reading, show the withdrawal and its time. | [Level 1] After the withdrawal, [Canvas showed the earlier result](research/phase-3/README.md#canvas) without its source. |

[Level 4] The user approved Phase 4, then Phase 5, then Phase 6. Use separate agents for the phases. Work only on `main`. Keep the [checklist](PLAN.md#phase-4-checklist) current. Commit and push at each checkpoint.

[Level 3] Use the existing product changes from `bebdf19` where they support Phase 4. Keep the later phases separate. The [starting checks](EVIDENCE.md#phase-4) show why the engine needs further tests.

[Level 3] Use the receipt and the calculation as separate points in the history. A valid late correction can arrive before the graph changes. Identify a reading by its source and key. Use the capture time for the withdrawal notice. The record does not give a separate time for the action at the source.

[Level 2] Keep the [end of a failed poll](EVIDENCE.md#loss-interval) with the loss marker. A single time left the middle of the gap without a warning. If any loss count is unknown, the total is unknown.

[Level 2] Compress the group state after a window closes. Restore it for a late change or expiry. The [small comparison](EVIDENCE.md#memory-check) used less memory with the same result. Check this decision again at one million nodes.

[Level 3] A join cannot multiply the matches of one input row if the other input has a unique key. Use the [identity and key checks](engine/src/Sattle.Runtime/Engine.cs) to avoid copying the graph in this case. Keep the copy when the check cannot exclude repeated matches. The [comparison](EVIDENCE.md#join-keys) includes a second creator and an identity link.

[Level 2] The [first scale test](EVIDENCE.md#first-phase-4-scale-test) exceeded the live memory limit by 70,614,200 bytes. For consecutive windows with the same value, store that value once. Keep the start, period and count. Restore the individual samples when a change requires them. The [small check](EVIDENCE.md#repeated-values) preserved the results.

## Phase 5 on 13 December 2026

[Level 4] Start Phase 5 after the [Phase 4 release checks](EVIDENCE.md#phase-4-release-checks). The user approved the phases in sequence. Keep the [registered experiment](research/phase-1/protocol.md) separate from offline checks and calibration.

[Level 4] On 14 December 2026 the user selected the saved Sattle subscription, the region and a daily spending limit. Use the private values in the [cost check](lab/discovery/monitor/infra/README.md#offline-capacity-and-cost-check). The cost per observed hour in the protocol measures the result of the experiment.

[Level 3] Keep the field comparison blocked under the [calibration rule](research/phase-1/protocol.md#before-field-measurement). The [local control](EVIDENCE.md#phase-5-decision) shows that an accepted request can precede the database write. Neither broker totals nor a final document list supply the missing delivery history.

## Phase 6 on 14 December 2026

[Level 4] The user approved the presentation after Phase 4. The [public report](README.md#what-holds-and-what-is-open) includes the [blocked comparison](EVIDENCE.md#phase-5-decision). Leave the field results and operator assessment open. The [published guides](EVIDENCE.md#published-guides) identify the rules used in each recording.
