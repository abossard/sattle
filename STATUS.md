# Sattle handoff

## Implementation

[2] Branch `research/charter-implementation` in `.work/research/charter-implementation`. GitHub main and the protected checkout are at `28833115d5eb27fa849842e956d37daa88b34127`. The last reviewed candidate is `bd4fbc5fb9af094aa59c7c5d6491f58b40204820`. Use `git log -1 --format=%H -- STATUS.md` for the exact revision of this checkpoint.

[2] [One checklist](PLAN.md#implementation-checklist) · [Fifth integration](EVIDENCE.md#fifth-integration) · [Raw scale data](research/release/scale/bd4fbc5f/README.md) · [Previous 11 dispositions](research/release/reviews/verification-1381a4b3.md).

[2] [Review 5](research/release/reviews/bd4fbc5f.md) completed. Check [all 11 dispositions](research/release/reviews/verification-bd4fbc5f.md).
At `bd4fbc5fb9af094aa59c7c5d6491f58b40204820`, 71 extended differential tests passed and four of the 43 further host checks failed.
The corrected build passed those 43 checks and the new input, property, timing and arithmetic controls.
The next candidate needs another full review, release tests and a repeat of the long admission check. Keep the original memory failure.

[4] Authorization covers calibration and one matched pilot only. The remaining operating conditions need explicit approval. Do not repeat the pending request.
[2] This work created no live resources. There were no live faults, charges, setting changes or publications.
[3] Keep the [pilot](lab/discovery/pilot/README.md) disabled. Verify access, capacity, isolation, rates, the independent queue witness and the frozen procedure before deployment.
Neither the 30 campaigns nor site publication has approval.

[3] Run `git status --short --branch && git rev-parse HEAD && git ls-remote origin refs/heads/main refs/heads/research/charter-implementation` from the implementation tree.
Then use `rev=$(git rev-parse --short=7 HEAD) && tail -12 "../../reviews/$rev/output.log" && cat "../../accept/$rev/checks.log"`. If a file is missing, verify the commit before starting its check.
Use the [release commands](research/release/README.md). Keep historical fault tests separate. Do not repeat a deployment.

## Previous checkpoint

**Phase 3 research is complete. Stop for user review.** 13 December 2026 · [Checklist](PLAN.md#phase-3-checklist) · [Report](research/phase-3/README.md) · [Review](research/phase-3/audit.md)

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

**Next action.** Wait for user review of [late changes](research/phase-3/controls.md#results), [coverage](research/phase-3/README.md#loss-and-the-state-digest) and [lineage](research/phase-3/README.md#canvas).

Keep the [previous changes](research/phase-0/baseline.md) separate. Do not change the archive or GitHub issues.
Check `git log -1 --format=%H -- STATUS.md` against `git ls-remote origin refs/heads/main` before you continue.
If a Git push stopped, check the history on GitHub before you repeat the Git push.
Do not start Phase 4.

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
