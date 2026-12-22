# Sattle handoff

## Rattle in Sattle • The town archive

[Level 1] The [town archive](engine/examples/rattle/README.md#town-archive) has 17 cases. A Chrome run with reference programs passed the examples, cases and independent problems. The [archive checklist](PLAN.md#rattle-in-sattle--the-town-archive) separates those checks from work by new players.

[Level 2] A first automated visitor solved the print-shop pretest with the visual editor. See [the evidence](EVIDENCE.md#the-town-archive). Retain the separate requirement for human visits.

## Rattle in Sattle • The pond

[Level 4] Use the [pond checklist](PLAN.md#rattle-in-sattle--the-pond) for the current work. Keep the existing game available.

[Level 1] The [pond](engine/examples/rattle/README.md#stillwater) and the [original cases](engine/examples/rattle/README.md#start) passed the browser checks. The guide links the food web, the projection editor and the debugger. The player can inspect the same strike above and below the surface.

[Level 2] All 1,180 Canvas tests and the production build passed. Refer to [the evidence](EVIDENCE.md#rattle-in-sattle--the-pond). The remaining [player check](PLAN.md#rattle-in-sattle--the-pond) needs first-time players and a later visit. The checks did not measure learning.

[Level 1] A new visit starts with the [first lesson](canvas/examples/rattle/pond/Lesson.tsx). The browser check covers a short path, correction, the comparison and free exploration. The [first visit record](EVIDENCE.md#first-visit) separates the automated checks from the player study.

[Level 2] Two fresh automated visitors answered the five questions correctly. The comparison omits one other visit because the answers were visible at startup. The next check needs first-time players.

[Level 1] The pond now uses short questions about meals. The [glossary](canvas/examples/rattle/pond/glossary.ts) is available in the lesson and in free exploration. The [session audit](EVIDENCE.md#session-audit-and-wording) confirms the earlier exposure of answers.

## GKQL editor

[Level 3] The [editor checklist](PLAN.md#gkql-editor-checklist) follows the [current engine](engine/src/Sattle.Gkql/GkqlSource.cs#L265-L291). Use `a4c7645` as the baseline. The engine supplies operator samples. The editor at the baseline displays only counts.

[Level 1] The [editor and recovery checks](EVIDENCE.md#gkql-editor) passed in Chrome. The debugger showed the conflicting readings in the study. The independent review found lost changes after a delayed save. The corrected editor retained the latest text.

[Level 2] The [editor checklist](PLAN.md#gkql-editor-checklist) is complete at `a5c0a23`. All 1,174 Canvas tests and the production build passed. The build reported one large file. To run the checks again, use the [editor instructions](canvas/README.md#edit-a-projection) and the [study results](knowledge-graph/README.md#follow-a-change).

## Knowledge graph

[Level 4] The user confirmed all six [requirements](knowledge-graph/REQUIREMENTS.md). The [protocol](knowledge-graph/PROTOCOL.md) sets the comparison before collection. Use the [checklist](PLAN.md#knowledge-graph-checklist).

[Level 2] All 27 [contributions](knowledge-graph/investigators.ndjson) match the submitted files. The [design checks](EVIDENCE.md#knowledge-graph) passed.

[Level 1] The [generality audit](knowledge-graph/GENERALITY.md) found that the same projection worked for three subjects. Chrome selected an unrelated ontology and failed to create a projection on a graph named `collection`. The command line could replace explicit definitions. Some meter descriptions lost signed values or parts of a second.

[Level 1] The [corrections](EVIDENCE.md#generality-corrections) passed the independent checks. The [research graph](knowledge-graph/README.md) passed all eight steps in a separate export. The [design review](knowledge-graph/REVIEW.md) removed a dependency on classifications. The [evidence](EVIDENCE.md#research-graph) includes the restart, source and browser checks.

[Level 2] A second export at `74fd033` reached the time limit during historical inspection. The [controlled cases](EVIDENCE.md#history-selection-during-the-research-check) and the complete Chrome route passed after the corrections. The original time limit stayed in effect.

[Level 3] For another run, use the [local commands](knowledge-graph/README.md#run-the-example). The [operator exercise](knowledge-graph/README.md#independent-operator-exercise) has no human result. The [remaining limits](knowledge-graph/GENERALITY.md#limits-common-to-different-subjects) apply before extending the claim to another graph model.

[Level 2] The [Phase 5 experiment](PLAN.md#phase-5-checklist) stopped at calibration. The [Phase 6 presentation](PLAN.md#phase-6-presentation) covers the verified results and the reason for the stop. Field acceptance remains open.

## Phase 6

[Level 1] The [public guide](README.md#follow-one-change) traces the two workloads in the synthetic shop through four revisions. The [browser check](EVIDENCE.md#phase-6-presentation) confirmed the change from zero to two ready instances.

[Level 1] The [published guides](EVIDENCE.md#published-guides) passed the Chrome check. The [paper](paper/README.md) identifies the evidence for each measurement. Final acceptance needs the [field study](#phase-5) and observations from a new operator.

## Phase 5

[Level 2] **Field measurement is blocked.** The [local comparison](EVIDENCE.md#phase-5-decision) found no independent link between a broker delivery and the document that the consumer committed. No Azure resources were created.

Resume with an independent history of broker decisions, deliveries, database commits and acknowledgements. Check the [two histories](research/release/evaluation/queue/README.md#two-possible-insertion-histories) and the missing record controls before freezing the inputs. Verify isolation, permissions and the full cost estimate before creating resources.

[Level 4] The user approved the [Azure experiment](PLAN.md#phase-5-checklist) after Phase 4. Work on `main`.
[Level 2] On 14 December 2026 the [sample and scoring checks](EVIDENCE.md#phase-5-inputs) passed. The existing cluster was stopped. The [queue check](research/release/evaluation/queue/README.md) still needs live evidence that connects a delivery to the writer and committed document.

[Level 4] Use the approved subscription, region and daily spending limit. The local file `.work/phase-5/approved-scope.json` identifies the configuration. Keep account details and costs outside Git.

[Level 1] The [local order check](EVIDENCE.md#local-order-check) returned one matching order. The [calibration requirement](research/phase-1/protocol.md#before-field-measurement) remains open. Verify delivery, writer, commit and acknowledgement from independent records before a field measurement.

[Level 1] The [client clock correction](research/release/evaluation/client/README.md#evidence-and-limits) passed twice in Chrome with simulated responses. The [observer checks](EVIDENCE.md#observer-checks) passed locally. The pilot still needs a verified source for the transport evidence.

## Phase 4

[Level 2] The [Phase 4 checklist](PLAN.md#phase-4-checklist) is complete. Read the [release checks and limits](EVIDENCE.md#phase-4-release-checks).

[Level 4] The user selected [three Phase 4 requirements](DECISIONS.md#user-decisions-for-phase-4) for late changes, coverage and lineage.

[Level 2] The [source delivery](EVIDENCE.md#source-delivery), [collector](EVIDENCE.md#collector), [group and rollup](EVIDENCE.md#calculation-and-recovery) and [loss interval](EVIDENCE.md#loss-interval) checks passed. The collector still reports a gap for a correction outside the poll overlap.

[Level 1] The [browser checks](EVIDENCE.md#phase-4-browser-checks) passed for all three requirements. A result with a pending late change shows `Unknown`. The earlier value remains available under **Previous properties**.

[Level 2] The [default engine tests](EVIDENCE.md#engine-tests) passed with two skips. All four process restart checks passed with matching builds. The [public tutorial](EVIDENCE.md#public-tutorial) runs without a private capture.

[Level 2] The [join checks](EVIDENCE.md#join-keys) passed. The earlier extended comparison stopped after a traversal case took more than 15 minutes. The complete repeat passed all 216 extended tests.

[Level 1] [All 17 cases](EVIDENCE.md#playground) passed after correction of the initial drafts. The live dashboard followed the engine.

[Level 2] The [first scale test](EVIDENCE.md#first-phase-4-scale-test) exceeded the live memory and window close limits. Keep those results in `.work/phase-4/scale`. Use a separate directory for the next measurement.
[Level 2] The [repeated value check](EVIDENCE.md#repeated-values) and 110 selected engine tests passed. The [repeat measurement](EVIDENCE.md#phase-4-scale-result) at `a3de1c4` met the four limits. The first populated window took 22.642 seconds.

## Phase 3 results

**Phase 3 research is complete.** 13 December 2026 · [Checklist](PLAN.md#phase-3-checklist) · [Report](research/phase-3/README.md) · [Review](research/phase-3/audit.md)

The recorded Azure Monitor measurement has an arithmetic mean of **1,200,634 nanocores**.
The test threshold of 1,200,000 gives `Unhealthy`. This state applies only to the measurement.
There is no evidence of a user outcome.

The [test oracle](research/phase-3/expected.md) and the engine agreed at all 16 cuts for admitted rows.
Two results differ if all late evidence is valid. A late reading can be absent. A late withdrawal can leave a result until expiry.
[Canvas](research/phase-3/README.md#canvas) showed the properties and the current source.
After withdrawal, the earlier Signal had no lineage in the inspector. The browser did not show a known loss.
Use the source record, GKQL files and host window response for these checks.

## Phase 3 checkpoint

| Commit | Result |
| --- | --- |
| 291761e | Local main and GitHub agreed. The history included c43e056 and the launch prompt. |
| fbe054a | The coordinator published the expected graphs and health states before the engine test. |
| 15f4c1b | The coordinator and a fresh reviewer reproduced the [patch and browser tests](research/phase-3/README.md#reproduction). |
| 221c30b and eeaf068 | The [additional checks](research/phase-3/audit.md) detect a rejected control input and six incorrect patches. The independent reviewer checked the corrections. The clean GitHub replay passed. |

The [Gemini 4 Neon review](research/phase-3/audit.md#items-from-the-review-of-15f4c1b) led to [seven additional controls](research/phase-3/controls.md).
Commit facd174 gives the expected results. At [b924127](https://github.com/abossard/sattle/commit/b924127a024051c3f74acfa968aae2247318d634), the coordinator repeated the acceptance tests in a clean checkout from GitHub.
All 16 original cuts, 19 additional cuts, seven Chrome tests and CLI controls passed.
The independent reviewer checked all seven groups of corrections.
An on-time correction changed the same Signal to Healthy and back.
A late correction left the old state. A source link changed the inspector while the selected graph stayed on health.

The tests reproduce the product limits. Complete inspection in Canvas remains unavailable.
The product code, repository structure, GitHub archive and issues did not change. The tests used no live Azure service.

Keep the [previous changes](research/phase-0/baseline.md) separate. Do not change the archive or GitHub issues.
Check `git log -1 --format=%H -- STATUS.md` against `git ls-remote origin refs/heads/main` before you continue.
If a Git push stopped, check the history on GitHub before you repeat the Git push.

## Phase 2 review

The [Gemini 4 Neon review](research/phase-2/neon.md) identified six items. Commit [c43e056](https://github.com/abossard/sattle/commit/c43e0565009f5ae36ba2e987ac1eb25e9b2f9615) includes the corrections to the Phase 2 records and tests.
A second reviewer examined the corrections. The coordinator did the tests again in a clean checkout from GitHub.
The product code did not change.

**Phase 2 results.** [Ranked decisions](research/phase-2/README.md#discrepancies-and-proposed-decisions) · [Model](research/phase-2/model.md) · [Audit](research/phase-2/audit.md) · [Checklist](PLAN.md#phase-2-checklist)

A corrected relist distinguishes pod generations. Its empty middle revision can be an artifact of batching. The one-ID oracle matched 2,550 consumed boundaries. A joined result can survive an on-time withdrawal, and a claim can stay unchanged while its supporting records change. Neither a matching graph digest nor evaluator agreement proves a correct explanation.

## Phase 2 checkpoint

| Revision | Evidence |
| --- | --- |
| 69ddfcd → ffd08f1 | [Starting receipt](research/phase-2/README.md#starting-receipt). GitHub main verified. Preserve the unrelated 473 deletions and 23 modifications. |
| 8adeac7 → 2e2fbe6 | [Pod matrix](research/phase-2/replacement.md), [model](research/phase-2/model.md), [runtime](research/phase-2/runtime.md), [publication](research/phase-2/publication.md) and published review candidate. |
| e4d1ee2 → e25c8b0 → 81a3f90 | [Audit corrections and clean GitHub checks](research/phase-2/audit.md#coordinator-verification-from-github), including Rubber Duck and MAI Code 2 challenges. The final handoff changes documentation only. |

**Next step.** Wait for user approval. Use [GLOSSARY.md](GLOSSARY.md) and ASD-STE100 for new text.
Before you start again, compare `git log -1 --format=%H -- STATUS.md` with `git ls-remote origin refs/heads/main`.
Examine the [working tree](research/phase-2/README.md#starting-receipt). Keep the previous changes in the working tree.
If a Git push stopped, examine the history on GitHub before you do the Git push again.
Do not change the archive or the GitHub issues.

## Phase 1 and authorized offline follow-up

[Results](research/phase-1/README.md) · [Audit](research/phase-1/audit.md) · [Checklist](PLAN.md#phase-1-checklist) · [Evidence](EVIDENCE.md)

Static rules can recover bounded facts. Even complete Azure-side observations can leave a user's outcome unknown. Ten pairs refute exact answers at their stated boundaries. Eight further distinctions disappeared in the original conversion. How useful a generic deployment is remains an empirical question.

### Offline corrections

[The independent challenge](research/phase-1/follow-up.md) led to [product fixes](https://github.com/abossard/sattle/commit/54a3fe873c5bbce9ed7e902f3441c508215ebc67) and stronger controls. Pod generations now have distinct IDs. Stale evidence no longer migrates to a replacement in the covered cases. The eight record-level differences lost in the original experiment now survive or result in a rejected poll. The ten underlying ambiguities remain. No live Azure activity.

Release engine tests passed 1,511 with two emulator skips. Node passed 209 offline tests. The collector suites include 16 CLI replays. One optional fixture is absent in a clean export. The GQL adapter was checked before database insertion. A local full GQL run was unavailable because the two pinned Python packages could not be fetched.

## Original Phase 1 checkpoint

| Revision | Verified result |
| --- | --- |
| d6d5b40 → 5c3e65a | [Starting receipt](research/phase-1/README.md#starting-checkpoint) and [eleven claim contracts](research/phase-1/claims.md). The unrelated 473 deletions and 23 modifications still have the same diff hash. |
| 43d5d6e, 754899a | [Source matrix](research/phase-1/sources.md), [paired worlds](research/phase-1/pairs.md) and [18 temporal cuts](research/phase-1/time.md). Two prior runtime limitations reproduced in scratch. |
| 136b91c, 5179a90 → 5e81b7a | [Two workload pins](research/phase-1/sample.md), [independent truth plan](research/phase-1/experiment.md), [revised preregistration](research/phase-1/protocol.md). Two fresh reviewers found scoring shortcuts and evidence gaps. The corrected protocol supersedes the draft. |
| [abf8fbc](https://github.com/abossard/sattle/commit/abf8fbc8e632a8e989e5687909aa9cf9b3920ac2) | Published [synthesis](research/phase-1/README.md) and [independent audit](research/phase-1/audit.md). Fresh GitHub clone matched this SHA. Five research scripts and 22 public collector tests passed. One optional private tutorial test skipped. Both replacement digests, 219 archive files, 227 local references and 37 pinned upstream source references checked. |

At the original checkpoint only research and project records changed. No deployment, product or layout changes, new issue actions or empirical claims about discovery performance. Trial thresholds and operating profile are investigator choices for prospective review.

## Phase 0 history

| Revision on main | What it preserves |
| --- | --- |
| [5ea2db8](research/phase-0/baseline.md) | Product baseline. The original working tree included 473 unrelated deletions and 23 modifications. They remain separate. No source moves, product changes, PR edits, live Azure actions or public narrative changes. |
| [5140a3f](https://github.com/abossard/sattle/commit/5140a3f07cf84a78d047e210a18fe7719b859254) | [Pre-closure archive](archive/github/README.md) verified from a clean remote fetch. 214 issues, 663 comments, 3,491 timeline entries and 219 payload hashes. [Six comments and one issue body](archive/github/ERRATA.md) have limited redactions. |
| [7a18c6b](https://github.com/abossard/sattle/commit/7a18c6b9089f8c506b4baf11a652a3a17b0adacd) | [48 of 48 administrative closures](archive/github/closure.md) independently reconciled. Zero open issues. PRs 152 and 232 remained open. Never regenerate the original snapshot from live state or repeat closure. |
| [2618fbd](https://github.com/abossard/sattle/commit/2618fbd2cc07ffe236414e7160c67159bcf51fb0) | Five investigations and executable evidence. The subsequent audit commit containing this handoff records the corrections. Resolve it with `git log -1 --format=%H -- research/phase-0/audit.md`. |

The clean default engine tests passed 1,511 and skipped two Cosmos cases. Canvas passed 1,107. All 103 public checkpoint cuts replayed. Independent probes exposed a reference error, a conflict that loses a required property and history-sensitive fill. A successful policy calculation still cannot establish application success. Private sources, unmerged tests, graph release drift, source-level lineage and scale claims require care. There was no new million-scale, live deployment or human usability study.
