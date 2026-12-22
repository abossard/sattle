# Sattle execution plan

Use the [charter](CHARTER.md) for the research question and the [status page](STATUS.md) for the current checkpoint. Keep detailed tasks here. Link results to the [evidence index](EVIDENCE.md) and record consequential choices in [decisions](DECISIONS.md).

## Sequence

| Phase | Work | Evidence required to finish |
| --- | --- | --- |
| 0. Recover the project | Inventory work, verify the GitHub archive and retire issue-based planning | Reconciled inventory, remote archive verification, closure report, independent audit and a proposal for user review |
| 1. Test the hypothesis | Establish what each observation can identify | Falsifiable claims, counterexamples, necessary evidence and predefined success criteria |
| 2. Reconcile the architecture | Compare theory, implementation and observed behavior | One conceptual model with explicit gaps and reproducible checks |
| 3. Demonstrate one complete case | Follow one real observation through the engine and into Canvas | Replayable input, graph changes, health result, explanation and independent expected answer |
| 4. Complete the product | Fix demonstrated engine and playground gaps | Passing release criteria, including editor, tutorial, recovery and performance checks |
| 5. Run the Azure experiment | Deploy the unchanged sample and generic Sattle deployment independently | Frozen configuration, ground truth, comparative measurements, failures and reproducible teardown |
| 6. Present the four pillars | Reorganize the public entry points and finalize the paper and pitch | Clean-checkout walkthroughs and claims that match the verified implementation and experiment |

The sequence describes when results can be accepted. Record scientific findings and documentation corrections as the work proceeds.

## Rattle in Sattle • The town archive

[Level 4] Use the [17-case plan](engine/examples/rattle/PLAN.md). Keep the [original cases](engine/examples/rattle/README.md#start) and [Stillwater](engine/examples/rattle/README.md#stillwater) available.

| Done | Outcome | Prerequisite | Acceptance test |
| --- | --- | --- | --- |
| [x] | Define three independent problems | The nine skills in the plan | [Specify](engine/examples/rattle/archive/assessment.mjs) each graph, a change that can refute the answer and a separate calculation before writing the lessons. |
| [x] | Teach the language in the archive | The three problems | Check the [language map](engine/examples/rattle/PLAN.md#language-map) against both readers. Complete all 17 lessons and walkthroughs before the first test. |
| [x] | Explore one simulation in each case | The lesson and the draft | [Open every scene](EVIDENCE.md#archive-simulations) in Chrome. Check motion, pause, selection, a change to the rule, a change to the records and a return to an earlier time. Keep the exercise visible beside the editor. |
| [x] | Check the game | The complete tutorial | [Run the checks](engine/examples/rattle/README.md#check-the-town-archive) for the editor, simulation, error recovery and history. Compare every answer on both sets of records. Check the two earlier games. |
| [ ] | Check independent work | Verified editor and separate test data | Record prior skill in a clean browser. Keep the same visitor for the tutorial and final problems. Report help, incomplete visits and later attempts separately. |
| [ ] | Check learning with people | Working game | Record first-time human players separately. Keep this open until people take part. |

## Rattle in Sattle • The pond

[Level 4] Rework the learning experience around one living pond. Start with a heron that returns to a familiar feeding place. Use Three.js for a continuous view above and below the water. Let the player observe without a time limit.

[Level 3] The [food web](engine/examples/rattle/cases.ts#L53) gives the first question. Which food source does the heron need even if it never eats that food? The player must be able to predict, observe, revise a projection and identify the cause of an unexpected result.

| Done | Outcome | Prerequisite | Acceptance test |
| --- | --- | --- | --- |
| [x] | Distinguish facts, inferences and actions | A recorded food web | Use Sattle to follow directed food links. Change a projection without changing a measured fact. Change the habitat and record new evidence. |
| [x] | Give the pond a history | Stable identities and a simulation clock | Replay the same actions with two display rates. Compare the state. Confirm that a change can alter a later decision. Show the evidence behind the decision. |
| [x] | Observe autonomous animals | Recorded food, water and shelter | Observe the heron, its prey and smaller animals. Check perception, memory, competing needs, movement and encounters. Check the pond while the player is idle. |
| [x] | Render a continuous habitat | Shared positions and time | Inspect generated banks, foliage, lighting, atmosphere and sound in motion. Follow a familiar animal without the controls. Check the same site on return. |
| [x] | Cross the water surface | Water depth, wind and animal motion | Record an uninterrupted descent and return. Inspect the waterline, reflections, refraction, wakes, underwater visibility and moving light on the bed. |
| [x] | Learn through experiments | World and projection linked | Predict a change. Inspect the cause, step through the result, compare an alternative and return to the original. Include a gap and a conflicting report. |
| [x] | Check an unfamiliar food web | An independent calculation | Reject a three-link shortcut. Check branching, shared food and the eight-link limit. Preserve results from incorrect attempts. |
| [x] | Check the actual experience | Running browser and engine | Capture frames above, at and below the surface. Record frame times, errors and event delays. Review motion, depth, scale, anatomy and clarity independently. Recheck each correction. |
| [x] | Check the first visit | Keep the original site available | Give a fresh agent the site address and no instructions for the activity. Check the result and give a new problem after the visit. |
| [x] | Teach inside the pond | A first-time visitor could not identify the first action | State a goal. Guide one action at a time. Let the player try a short path, correct it and distinguish a meal from an indirect need. Check the result in the browser. |
| [x] | Check the revised lesson | A separate build and a fresh session | Use the same brief and questions. Record the [results](EVIDENCE.md#first-visit). Keep automated checks separate from human learning. |
| [ ] | Check learning with people | A working experience | Record unaided predictions, explanations, voluntary observation and a later attempt with new data. Keep this open until actual players take part. |

[Level 4] Use these checks as the minimum. Look for other changes that a player can see or hear. Check how a recent strike changes the next approach. Follow a feeding water flea at close range. Listen during a shower and a dive.

[Level 3] A passing graph check cannot prove realism, calm or learning. Report separate results for the calculations, browser, visual review and player observations. Keep recordings and logs in `.work/pond`.

[Level 3] For the [player check](engine/examples/rattle/README.md#stillwater), ask a first-time player to predict which change will reach the heron. Record their reason before they test the idea without a hint. Ask which observation changed their view. On a later visit, ask them to find the missing dependency in the backwater. Report whether they can identify the full path and account for food on two paths. Record pauses and voluntary observation separately.

## GKQL editor checklist

[Level 4] The user requested a complete projection editor with a step debugger and declarative node plugins.

| Done | Outcome | Prerequisite | Acceptance test |
| --- | --- | --- | --- |
| [x] | Identify the current language | Inspect the GKQL reader | Compare the 19 verbs with the published projections. Check the preview data. |
| [x] | Define and compose [plugins](canvas/src/editor/gkql-plugins/core.json) | Confirmed language | Add a verb without changing the editor. Check the menu, ports, settings, validation and undo. |
| [x] | Edit a complete projection | Plugin definitions | Change inputs, expressions, drawings and rules. Create a projection, store the draft and check it with the engine. |
| [x] | Debug a stored draft | Engine preview | Follow the execution order. Check intermediate rows, breakpoints, empty results and changes to a draft. |
| [x] | Verify the operator workflow | Running editor | Repeat in Chrome with a local engine. Compare a breakpoint with the input readings. |
| [x] | Check recovery independently | Working drafts | Delay a save, drop a reply, remove a draft and repeat the edits. Check both files before commit. |
| [x] | Check the final changes | Reviewed editor | Run all Canvas tests and the production build. Check the [plugin and replay instructions](canvas/README.md#edit-a-projection). |

## Knowledge graph checklist

[Level 4] The user confirmed the [six requirements](knowledge-graph/REQUIREMENTS.md) for a separate example.

| Done | Outcome | Prerequisite | Acceptance test |
| --- | --- | --- | --- |
| [x] | Set the question | User confirmation | Check the requirements and [protocol](knowledge-graph/PROTOCOL.md) before collection. |
| [x] | Select a [design](knowledge-graph/DESIGN.md) | Confirmed functions | Check the alternatives, design matrices and build sequence with the BossyCode tools. |
| [x] | Keep independent contributions | Fixed questions | Compare every original with the submitted file and its digest. |
| [x] | [Check general use first](knowledge-graph/GENERALITY.md) | Fixed product revision | Replay unrelated data and rename the subject. Record positive controls, bias, limits, failures and open risks by layer. |
| [x] | Correct the [confirmed defaults](knowledge-graph/GENERALITY.md#results-after-the-corrections) | Completed inventory | Repeat the failing cases and the existing infrastructure checks. Record any differences. |
| [x] | Check the [corrections](EVIDENCE.md#generality-corrections) | Repeatable results | Check the complete local suites and the independent review. Record exclusions. |
| [x] | Calculate the research graphs | Bias checks, original contributions and separate evidence | Check all eight projections. Compare the final data with the separate calculation. |
| [x] | [Check each result and change](EVIDENCE.md#research-graph) | Running projections | Verify the ten questions, the report, each patch and each source at all eight steps. |
| [x] | Check the demonstration | Running engine and Canvas | Trace the result before and after withdrawal. Check recovery and independent review. Record operator evidence separately. |
| [x] | [Review the design](knowledge-graph/REVIEW.md) | Verified demonstration | Remove a classification. Check all original records and run the BossyCode matrix check. |
| [x] | Check the [instructions](knowledge-graph/README.md) | Reviewed design | Repeat the published commands from an export. State the limits of the operator simulation. |
| [x] | [Keep the current selection](EVIDENCE.md#history-selection-during-the-research-check) | Timeout in a second export | Delay both types of lookups. Switch items and cuts. Check failures, retry, release, callback and the request limit. |
| [x] | Check the corrected inspection | Selection and lifetime checks | Repeat the entire study and the Chrome route from a clean export. Keep the original timeout. |

## Phase 0 — recover the project

**Scope.** Recover, categorize and verify what already exists. Prepare the archive and repository records. Propose changes to the source layout, product and paper for review. Leave the existing source tree, product behavior, Azure resources and public narrative unchanged during this phase.

### A. Establish the baseline

See the [baseline and deployment checks](research/phase-0/baseline.md).

- [x] Record the exact Git revision, branch, remote and working tree state. Compare local and remote history, branches, tags, significant pull requests and previous designs. Record inaccessible sources explicitly.
- [x] Identify current and historical ways decisions enter GitHub, including orchestration scripts, workflows, the architecture review dashboard and its deployed versions. Check the implementation and deployment history wherever the documentation disagrees. Account for active writers before closing issues.
- [x] Assign the investigations below. Use a common baseline and record deviations. The coordinator can run the archive work while independent investigations proceed.

### B. Investigate in parallel

All five investigations used the [same product baseline](research/phase-0/baseline.md). Results by assignment are [science](research/phase-0/science.md), [runtime](research/phase-0/runtime.md), [journeys](research/phase-0/experience.md), [Azure](research/phase-0/observations.md) and [history](research/phase-0/history.md).

Each investigation returns a concise inventory with primary references, what was actually checked, contrary evidence, gaps and the implications for the four pillars. Read the underlying records. Treat existing summaries as leads.

| Investigation | Start here | Question to settle |
| --- | --- | --- |
| Scientific foundations | [Paper](paper/README.md), [core](paper/core/), [inventory](paper/inventory.md), research notes, issues #2, #50, #121 and #155 | Which claims have proofs, which rely on premises, and which rest on measurements or conjecture? |
| Engine and language | [Source](engine/src/), [definitions](engine/definitions/), [tests](engine/tests/), [protocol](engine/PROTOCOL.md), [benchmarks](engine/PERF.md) and raw results | Which behaviors can be demonstrated at this revision, and where does the reference evaluator share assumptions with production? |
| User experience | [Canvas](canvas/), [walkthroughs](docs/learn/), [early designs](brainstorm/), [.archify](.archify/), [game design](paper/research/13-rattle-in-sattle.md), issues #6, #137–140 and #199–200 | Which journeys work from a clean checkout? Where do screenshots, generators, commands and runtime diverge? |
| Azure observations | [Lab](lab/), [capture format](lab/CAPTURE-FORMAT.md), [health mirror](lab/health-mirror/), local recordings, original logs, issues #148–150 and #208 | What did the platform actually expose? Which results relied on authored mappings, synthetic input or sample-specific knowledge? |
| History and decisions | Git history, pull requests, original issue bodies and comments, #122, [ICM](https://github.com/abossard/sattle/blob/e202100/icm/AGENTS.md), [architecture review](https://github.com/abossard/sattle/tree/e202100/architecture-review), [worker procedures](https://github.com/abossard/sattle/tree/e202100/docs/agents) | What was decided, superseded, absorbed, parked or left unfinished? Which processes still depend on GitHub issues? |

### C. Migrate the issue record

See the [snapshot](archive/github/README.md), [verification scope](archive/github/verification.md) and [closure report](archive/github/closure.md). The coordinator owns the sequence below. Use the live authorization in the launch request. On resumption, inspect the existing manifest, remote commit and closure report first. Preserve the original pre-closure state.

- [x] Use `gh` with paginated REST and GraphQL requests to enumerate all open and closed issues in `abossard/sattle`. Exclude pull requests from the issue set. Compare with [the historical CSV](https://github.com/abossard/sattle/blob/e202100/icm/sources/github/issues.csv) and the [earlier observed totals](EVIDENCE.md). Explain differences.
- [x] Build `archive/github/` with per-issue machine-readable records, a searchable human index and a dated verification manifest. Preserve original IDs, URLs, titles, bodies, authors, timestamps, labels, assignments, milestones, state and reason, comments, accessible timeline events, parent and child relationships, dependencies, linked decisions and evidence. Preserve referenced material where possible. Identify gaps and inaccessible attachments.
- [x] Reconcile unique issue and comment IDs and per-issue counts against GitHub. Check pagination, relationships, readable bodies, timestamps, hashes and original states. Inspect for private data before publishing. Document redactions and unresolved omissions. A partial export must never be reported as complete.
- [x] Commit only the intended project records and verified archive. Push to the authorized repository through its normal Git workflow. Retrieve the published commit from GitHub and verify its files against the manifest independently of the working tree. Record the commit and checks.
- [x] Refresh GitHub immediately before closure. If issues, comments or decisions changed, capture the changes, publish and verify again. Close only verified open issues. Use `not_planned` for administrative retirement and preserve unfinished work in the repository. Keep already closed issues and all pull requests unchanged.
- [x] Requery GitHub. Reconcile every expected closure by ID, verify the remaining open count, record exceptions and commit the outcome separately from the original snapshot. If interrupted, resume only outstanding work. Never repeat a closure solely because a checkbox is empty.
- [x] Identify the replacement for each issue-dependent planning or decision path. Record how active writers will be retired or migrated. Flag any continuing source of decisions outside Git. Do not re-enable the legacy worker process.

### D. Synthesize and review

See the [inventory and proposed changes](research/phase-0/README.md) and the [fresh review and corrections](research/phase-0/audit.md).

- [x] Produce a linked inventory of research questions, proofs, verified features, unverified behavior, experiments, proposals, discarded approaches, defects, historical assets and operational tooling. Distinguish original artifacts from generated copies. Include a coverage check for omitted areas.
- [x] Map the current architecture from ingestion through transformations, graph differences and presentation. Assess each pillar against the charter. For each significant claim, link the strongest evidence, known contradictions and what remains unknown.
- [x] Propose a simpler repository layout. Identify what to retain, consolidate, move or retire and how links and provenance would survive. Leave the moves for the approved redesign.
- [x] Prepare a dependency-ordered Phase 1 checklist. Give each task a specific question, inputs, acceptance test and expected evidence. For example, construct two workloads with identical permission records but different database use and identify which additional source could distinguish them.
- [x] Give a fresh reviewer the primary sources and the inventory. Ask them to find omissions, unsupported conclusions, archive discrepancies and overlooked counterexamples. Resolve findings or record them explicitly with their impact.
- [x] Update [status](STATUS.md) with actual results, checks, outstanding risks and the next action. Present findings and recommendations to the user. **Stop for review before beginning the redesign.**

<a id="phase-1-proposed-checklist"></a>

## Phase 1 checklist

**Completed 2026-12-12, research only.** [Results and reproduction](research/phase-1/README.md) · [Independent audit](research/phase-1/audit.md). The Phase 0 checklist above is historical. Gather independent source challenges in parallel. Accept results in order. No product, layout, archive or live service changes. Each row depends on the preceding row except where indicated. Retain one dated record per result and index it in [evidence](EVIDENCE.md).

| Done | Task and question | Prerequisite and inputs | Acceptance test and evidence |
| --- | --- | --- | --- |
| [x] | [1.1](research/phase-1/claims.md) What is the unit of a claim? | User approval, [charter](CHARTER.md), [observations](research/phase-0/observations.md) and [runtime](research/phase-0/runtime.md) | Write a claim table for resource, instance, directed service pair, operation, message, time window and user outcome. Every row states subject, predicate, interval, allowed evidence, assumptions, abstention, policy owner and retraction. Identify each authored threshold. |
| [x] | [1.2](research/phase-1/sources.md) What could a generic deployment observe? | 1.1, collector schemas, lab manifests, public recordings and current platform source documentation | Produce a field-level matrix for inventory/permissions, Kubernetes, flows, metrics, logs, probes and queue evidence. Separate present, generically enableable, app-dependent and unavailable fields. Trace an example to native resolution and state identity lifetime, clocks, delay, loss, permission, cost and privacy assumptions. Flag model-selected and sample-derived fields. |
| [x] | [1.3](research/phase-1/pairs.md) Which answers are identifiable? | 1.1–1.2 and the six pairs in the charter | For permission vs use, forwarding vs response, shared queue vs processing, readiness vs correctness, silence vs missing observation and network vs user latency, construct paired worlds or justify why the pair cannot exist. Save observations, hidden truth and comparison. Compare permitted native fields before conversion and retained fields after conversion separately. Require equal inputs at the claimed boundary with distinct truths, preserve the raw distinction if conversion erased it, and test the smallest proposed distinguishing signal or mark it unavailable. Include resource replacement and a conflicting observation. |
| [x] | [1.4](research/phase-1/time.md) How should a conclusion change? | 1.3, explicit time model, coverage and loss information, [known history dependence](research/phase-0/science.md#three-executable-challenges) | Specify hand-checkable expected results at every logical cut of one positive case and one abstention. Vary duplication, reordering, withdrawal, expiry, late data, corrections and clock steps. Name the first divergence, supporting records and the conditions for recovery. Separate contractual behavior from baseline limitations. |
| [x] | [1.5](research/phase-1/experiment.md) How can the test avoid leaking answers? | 1.2–1.4, unchanged sample source and manifests pinned separately from inference | Draft independent truth collection and scoring rules for the full AKS Store candidate. Trace every rule input back to its source. Remove name, route and model hints, isolate truth and tuning data, identify failures to collect truth and define immutable hashes for the future frozen run. Include a trivial constant predictor and a no-declarations control. No deployment in this task. |
| [x] | [1.6](research/phase-1/protocol.md) What would count as success or refutation? | 1.5, charter faults and baseline comparisons | Pre-register denominators, thresholds and uncertainty for precision, recall, health errors, latency and quality error, coverage, abstention, detection and recovery lag, provenance, overhead and cost. Specify inventory-only, network-only, conventional health and leave-one-source-out comparisons. Require missing truth to be counted, all-abstain to fail coverage and the wrong-receiver shortcut to lose credit. Have a fresh reviewer attack the protocol. Record unresolved human choices before architecture reconciliation. |
| [x] | [1.7](research/phase-1/audit.md) Does the evidence survive independent review? | Committed 1.1–1.6 candidate including protocol, fixtures and sources | Fresh-context reproduction and adversarial scoring review. Resolve or qualify challenges, verify clean replay, scope, links and remote publication, stop for user review. |

**Historical Phase 1 review boundary.** No later phase was authorized at that checkpoint. If approved, begin Phase 2 by reconciling the competing identity, coverage and revision contracts against the [replacement example](research/phase-1/pairs.md#when-a-replacement-loses-its-uid-in-the-graph). Keep later work at the level of the sequence until then.

## Follow-up before Phase 2

Completed [offline corrections and independent recheck](research/phase-1/follow-up.md) on 2026-12-12. The Phase 1 results above describe the original observations at their pinned revisions.

| Done | Work and prerequisite | Acceptance |
| --- | --- | --- |
| [x] | Review the b48a6af handoff with Rubber Duck and MAI Code 2 | Reproduce material objections independently and record dispositions. |
| [x] | Correct the observed collector failures using the Phase 1 witnesses | Verify scoped replacement, interrupted lists, source loss and partial queries with offline fixtures. Compare the tutorial master with explicit deletion for small and large batches. |
| [x] | Correct the research controls against the published protocol | Run the positive and adversarial tests. Preserve the original study and report changes separately. |
| [x] | Verify the integrated changes and leave the next launch prompt | Check a clean export and independent review, record scope and limitations. No live Azure tests or Phase 2 execution. |

## Phase 2 checklist

**Completed 2026-12-12. Research only.** Work from the [receipt](research/phase-2/README.md). Independent investigations may overlap. Accept in row order, each after the preceding row. Preserve the historical prompts. No changes to product code, layout or live services.

| Done | Outcome | Inputs and acceptance test |
| --- | --- | --- |
| [x] | 2.0 Verify the starting point | User approval, Git and both prior investigations including audits and follow-up. Match 69ddfcd on GitHub, protect the unrelated diff and replay the five Phase 1 checks. |
| [x] | [2.1](research/phase-2/replacement.md) Resolve the pod example | Compare b48a6af and 69ddfcd on identical receipts. Assert retained rows, identities, edits, explanations and missing intervals for explicit deletion, complete and interrupted relists, chunks 1 and 50. |
| [x] | [2.2](research/phase-2/model.md) Define a single model | Use 2.1, core proofs, Phase 1 predicates and primary literature. State admissibility, equality, time, coverage, conflicts, provenance, policy and recovery. Prove conditional laws and identify countermodels. |
| [x] | [2.3](research/phase-2/runtime.md) Challenge the engine and its reference | Compare generated histories with an independent recomputation at shared cuts. Vary orders, duplicates, batches, late changes, withdrawals and clocks. Preserve minimal discrepancies and the exact extent of agreement. |
| [x] | [2.4](research/phase-2/publication.md) Check delivery and explanation | Reconstruct published changes, challenge support loss, replay, restart and catch-up against independent expectations. Locate the first irrecoverable distinction and test repair boundaries. |
| [x] | [2.5](research/phase-2/README.md) Reconcile and rank | Tie each disputed law to source locations, observations, a reproducible check, impact and recommended resolution. Separate mathematical, implementation and workload claims. Rank decisions for review. |
| [x] | [2.6](research/phase-2/audit.md) Audit and stop | Audit candidate 2e2fbe6 with fresh independent, Rubber Duck and MAI Code 2 reviews. Resolve or bound objections including host deduplication, correction admission and cursor ties, rerun from a clean GitHub checkout, check links, scope, remote and handoff. Stop for user review. |

**Previous review boundary.** The [ranked decisions](research/phase-2/README.md#discrepancies-and-proposed-decisions) were proposals.
The user subsequently gave approval for the Phase 3 investigation.

### Phase 2 review after commit 222a151

| Done | Task | Acceptance test |
| --- | --- | --- |
| [x] | Add the text rule and the [Sattle glossary](GLOSSARY.md). | Examine the definitions. Correct the eight review items. Make sure that each term has one entry. |
| [x] | Use GitHub Copilot with [Gemini 4 Neon](research/phase-2/neon.md) to examine 222a151. | Compare each review item with the source code and the evidence. Record the result of each check. |
| [x] | Prepare the [Phase 3 launch prompt](#start-phase-3) after the review. | Do the applicable tests in a clean checkout. Give the user the prompt. Do not start Phase 3. |

## Phase 3 checklist

**12 and 13 December 2026.** The user gave approval for Phase 3 only. See the [launch prompt](#start-phase-3).
Each task needs the result of the previous task. Independent agents can examine the inputs at the same time.

| Done | Task and input | Acceptance test |
| --- | --- | --- |
| [x] | [3.0](research/phase-3/audit.md#starting-point) Check the starting point and previous reports. | Compare 291761e with GitHub. Check c43e056, the launch prompt, the Phase 2 evidence and the previous changes. |
| [x] | [3.1](research/phase-3/expected.md#source-and-scope) Select one public platform observation. | Check the source history, times, fields and limits. Reproduce the collector output and identify one record by its key. |
| [x] | [3.2](research/phase-3/expected.md) Specify the claim and the test oracle. | Commit the expected graphs and health states for all cuts before the first engine test. Use only the public input and the test conditions for the calculation. |
| [x] | [3.3](research/phase-3/README.md#changes-at-each-cut) Replay the record and the controls. | Check the adapter, the clock and both projections. Apply each patch. Compare the graphs and health states at each common cut. Identify the first difference for each control. |
| [x] | [3.4](research/phase-3/README.md#canvas) Examine the result in Canvas. | Use a browser and the local host. Check the changes, lineage, property sources, threshold and evidence limits. Record each missing item. |
| [x] | [3.5](research/phase-3/audit.md) Check the evidence independently. | Get a fresh review and a GitHub Copilot review with Gemini. Check each item against the source. Correct errors in the research. Identify product problems separately. Recheck the 19 additional cuts and seven browser tests. |
| [x] | [3.6](research/phase-3/audit.md#tests-from-github) Check the published result. | Repeat the acceptance tests in a clean checkout from GitHub. Check the links, scope, previous changes and remote commit. Update the handoff and stop for user review. |

**Phase 3 review boundary.** The research checks passed. The [report](research/phase-3/README.md) identifies the product limits.

- [x] [Level 4] Record the [user decisions for Phase 4](DECISIONS.md#user-decisions-for-phase-4) on late changes, coverage and lineage.

## Phase 4 checklist

[Level 4] Work on `main`. Commit and push each verified change. Start Phase 5 after Phase 4. Start Phase 6 after Phase 5.

| Done | Outcome | Prerequisite | Acceptance test |
| --- | --- | --- | --- |
| [x] | Confirm the [starting point](EVIDENCE.md#phase-4) | Phase 3 results and user review | Match GitHub, the protected changes, both result files and seven browser tests. |
| [x] | Keep source records through a retry | Recorded inputs and local test sources | [Check](EVIDENCE.md#source-delivery) a refused send, the next page of results and a partial list. Keep the unsent records. |
| [x] | Preserve the result of a poll | Source records and the local engine | [Compare both orders](EVIDENCE.md#collector) of a disputed value. Verify a gap, the other reading and the tutorial data. |
| [x] | Correct the group and rollup results | Existing engine changes and failing cases | [Reproduce the three failures](EVIDENCE.md#calculation-and-recovery). Compare the engine with the independent calculation. Check changes after restart. |
| [x] | Preserve the complete loss interval | Failed poll and both graphs | [Check both response formats](EVIDENCE.md#loss-interval) before the gap, at its start, inside it and at its end. |
| [x] | Show the effect of late changes | [User decisions](DECISIONS.md#user-decisions-for-phase-4) and the recorded measurement | Show `Unknown` while a valid late change prevents a result. Verify the [corrected result and the withdrawal](EVIDENCE.md#phase-4-browser-checks). |
| [x] | Show gaps and previous results | Recorded loss and withdrawal | Keep the supported result and show the gap on each affected graph. Check the start and end of a failed poll. Select the earlier revision. Verify the [reading, rule, withdrawal and capture time](EVIDENCE.md#phase-4-browser-checks). |
| [x] | Verify the editor and public data | Recorded measurement and local engine | [Check](EVIDENCE.md#phase-4-browser-checks) preview, commit, restore, undo, redo and reconnect. Regenerate all six graphs and compare every file. |
| [x] | Run the public tutorial | Public example and local engine | [Compare](EVIDENCE.md#public-tutorial) two policy settings in the tutorial and the kiln. Check the first change and recovery. |
| [x] | Check a restart after the process stops | Matching files from a clean build | [Run the four interruption cases](EVIDENCE.md#engine-tests) with the same runtime in both processes. Check that a saved seal works. |
| [x] | Reduce memory allocation for a join | The [overflow cases](EVIDENCE.md#calculation-and-recovery) and a known unique key | [Compare both plans](EVIDENCE.md#join-keys) at each input. Keep the checks for repeated keys and rejected changes. |
| [x] | Check the playground | Verified engine and public data | [Run the dashboard and game](EVIDENCE.md#playground). Check keyboard access and accessibility. |
| [x] | Measure the first Phase 4 build | Seven input files and the [original limits](research/phase-0/runtime.md#scale-evidence) | [Compare all six graphs](EVIDENCE.md#first-phase-4-scale-test). Measure memory, processor use and window close times. Keep both failures. |
| [x] | Keep repeated values through a restart | Closed windows and a change to a previous sample | [Compare sample order and values](EVIDENCE.md#repeated-values) before and after a snapshot restore. Repeat the browser tests from GitHub. |
| [x] | Meet the release limits | Reproduce the live memory and time failures | [Repeat the 101-minute workload](EVIDENCE.md#phase-4-scale-result). Require identical results, at most 8 gigabytes live, 12 gigabytes peak, 37 microseconds per record and 5 seconds at the 99th percentile for window closes. |
| [x] | Verify the release | Reviewed changes on GitHub | Repeat the release checks from clean files. Resolve independent review findings. Report the [results and limits](EVIDENCE.md#phase-4-release-checks) before Phase 5. |

## Phase 5 checklist

[Level 4] The user approved Phase 5 after Phase 4. Use the [experiment](research/phase-1/experiment.md) and the [registered protocol](research/phase-1/protocol.md).

| Done | Outcome | Prerequisite | Acceptance test |
| --- | --- | --- | --- |
| [x] | Verify the sample inputs | [Pinned sample](research/phase-1/sample.md) and registry records | Compare both revisions, the manifest and all ten [image records](EVIDENCE.md#phase-5-inputs). |
| [x] | Check the scoring controls | Independent test data | [Reject ambiguous evidence](EVIDENCE.md#phase-5-inputs) and keep missing labels in the scheduled population. |
| [x] | Check the client clock | The pinned store and simulated responses | Compare response and display times on the same clock. [Repeat all seven client outcomes](research/release/evaluation/client/README.md#evidence-and-limits). |
| [x] | Check the observer locally | Separate observer and evaluator | [Check the available inputs](EVIDENCE.md#observer-checks) and the result of an interrupted source. |
| [x] | Build the observer | Verified observer changes | [Build the three Linux images](EVIDENCE.md#observer-images) from one revision. Check local execution before release. |
| [x] | Check the effect of stopping the consumer | Isolated local sample | [Compare the broker and database](research/release/evaluation/queue/README.md#local-order-delivery-on-14-december-2026) during and after the pause. Repeat the request. |
| [ ] | Check the operating conditions | Actual Azure access and the registered scope | Identify the subscription, region, isolation, permissions, capacity, cost limit, data retention and removal procedure. |
| [x] | Check the pinned order path locally | Four original images on an isolated network | [Submit a synthetic order](EVIDENCE.md#local-order-check), inspect the pending list and check the available fields. Remove the local resources. |
| [ ] | Verify the queue observations | Isolated calibration with independent labels | Distinguish publication, delivery, settlement and effects. Detect missing observations before scoring. |
| [ ] | Freeze the experiment | Successful calibration and verified operating conditions | Record the input digests, rules, traffic, assignments, baselines, observation sources and fault controls before deployment. |
| [ ] | Run the registered comparison | Independent deployments and frozen inputs | Collect the measurements and check the denominators, missing evidence and uncertainty for each [registered condition](research/phase-1/protocol.md#population-and-timing). |
| [ ] | Check removal and the results | Deployment and measurement records | Verify removal, remaining costs and independent review. Identify unsupported claims before Phase 6. |

**Blocked at calibration.** The [local result](EVIDENCE.md#phase-5-decision) cannot establish which delivery caused a particular insertion. Keep the field measurement open. Retain the separate acceptance criteria for Phase 6.

## Phase 6 presentation

[Level 4] The user approved the presentation after Phase 4. Use the [Phase 5 finding](EVIDENCE.md#phase-5-decision) for the scope of the current report. Keep final acceptance open until the field comparison is available.

| Done | Outcome | Prerequisite | Acceptance test |
| --- | --- | --- | --- |
| [x] | Explain one workload change | Public replay and rules | [Trace the readiness change and traffic link](docs/learn/README.md) to their inputs. State what remains unknown. |
| [x] | Reconcile the paper and measurements | Proof inventory, original reports and current results | [Check the version, scope, sources and limits](archive/paper/platform-observations.md#what-was-measured) of each headline claim. |
| [x] | Connect the playground and demo | Public example and guides | [Check the local instructions](EVIDENCE.md#phase-6-presentation), report, rule changes, links and packaged walkthroughs. |
| [x] | Verify the public account | Published project records and independent review | [Check the results from GitHub](EVIDENCE.md#published-guides). Identify missing user and field evidence. |
| [ ] | Accept the complete presentation | Independent field comparison | Reconcile the paper, pitch, playground and demo with the registered results and the operator checks. |

## Session prompts

### Start Phase 3

The user gave approval for Phase 3. Keep this prompt as a record of the scope.

```text
I give approval for Phase 3 only.

Work in /Users/abossard/Desktop/projects/sattle as principal investigator and coordinator.
Use ASD-STE100 and GLOSSARY.md for all new text.
Add necessary technical terms to GLOSSARY.md.

Read AGENTS.md, CHARTER.md, PLAN.md, STATUS.md, DECISIONS.md and EVIDENCE.md.
Read the reports, audits and corrections for Phases 0, 1 and 2.
Include research/phase-2/neon.md.

Compare the local branch with main on GitHub.
Make sure that the history includes commit c43e056 and this launch prompt.
Keep the previous changes in the working tree.
Use one checklist in PLAN.md with an acceptance test for each task.
Give independent agents the source checks, the test oracle and the Canvas checks.

Select one recorded platform observation from a known source.
Use public data for offline replay.
Do not replace the observation with synthetic data.
Keep private data and credentials out of Git.

Identify the claim, scope, time interval and evidence limits.
Record the expected result before you examine the engine output.
The test oracle must not use the engine or the reference evaluator.

Follow the observation through the collector, adapter, engine and projections to Canvas.
Record the input and rule versions.
Use the patches to make each subsequent graph.
Compare each graph and health state with the expected result at each common cut.
Examine Canvas in a browser.
Show the source records, property sources, rules, thresholds and gaps.
Identify the claims that the evidence cannot support.

Use control tests for late data, withdrawal, expiry and loss.
Record the first difference and its cause if known.
Keep the inputs, commands, results and decisions in Git.

I give approval for commits to main and Git pushes to abossard/sattle.
Do the acceptance tests in a clean checkout from GitHub.
Get an independent review.
Correct the review items.
If a product problem prevents acceptance, record the problem and the missing evidence.

Do not use live Azure services.
Do not change the product design or repository structure.
Do not change the GitHub archive or issues.
Do not start Phase 4.
Record the results in STATUS.md.
Stop for my review.
```

### Start Phase 2

Historical launch prompt, superseded by the Phase 2 authorization.

> I approve Phase 2 only. Work in /Users/abossard/Desktop/projects/sattle as principal investigator and coordinator. Read AGENTS.md, CHARTER.md, PLAN.md, STATUS.md, DECISIONS.md, EVIDENCE.md and the Phase 0 and Phase 1 reports, including subsequent corrections. Verify Git root, branch, remote, checkpoint and working tree. Preserve unrelated changes. Do not repeat archival or issue actions.
>
> Reconcile the paper, implementation and observed behavior into one explicit computational model. Begin by independently reproducing the original same-name pod replacement and the corrected path. Compare explicit deletion, complete and interrupted relists, and small and large batches. Trace native receipt → evidence retained → graph identity and revisions → published changes → operator explanation. Distinguish identity of a name slot from identity of an incarnation. Explain what can be concluded about missing intervals.
>
> Maintain one dependency-ordered checklist in PLAN.md. Use independent investigators for the formal model, runtime and reference evaluator, collection and identity, and publication and lineage. For each disputed contract state the intended law and premises, exact implementation and counterevidence, minimal offline test, consequences and recommended resolution. Cover conflicts, event time, coverage, late changes, withdrawal, equivalence to recomputation at common cuts, replay, recovery, provenance and policy. Separate mathematical results from observed implementation behavior and workload truth.
>
> Deliver a unified model, a discrepancy table linked to primary sources, reproducible tests and a ranked set of decisions for review. Commit and push Phase 2 research records and offline evidence to abossard/sattle on main. Verify a clean checkout and commission a fresh independent audit. Update the handoff and stop for my review. No live Azure activity, product redesign, source moves or later phases.

### Start Phase 0

Historical launch prompt only. The archive and closures have already been verified. Never rerun the prompt against the live backlog.

> Work in my existing Sattle checkout. Read AGENTS.md, CHARTER.md, STATUS.md and PLAN.md. Execute Phase 0 only. Use independent read-only subagents for the five investigations and a fresh reviewer for the audit. You own the synthesis. I authorize you to commit and push the project records and issue archive to abossard/sattle, verify the remote archive, then close all verified open issues as specified in the plan. Leave pull requests and unrelated changes untouched. Record the outcome and stop for my review before redesign.

### Resume a later session

> Read AGENTS.md, STATUS.md, CHARTER.md and PLAN.md. Verify the last checkpoint against the actual repository and evidence. Resume the next authorized incomplete task. Use independent subagents where helpful, run the acceptance checks and update the repository records. Respect the Phase 0 review boundary and do not repeat completed external actions.
