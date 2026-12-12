# Sattle handoff

**Phase 2 in progress, 2026-12-12.** [Checklist](PLAN.md#phase-2-checklist) · [Research](research/phase-2/README.md)

Verified through [2.5](research/phase-2/README.md). [Ranked decisions](research/phase-2/README.md#discrepancies-and-proposed-decisions) are proposals. Audit 2.6 is underway at 2e2fbe6. Fresh checks exposed policy freezing, order-dependent handling of equally timestamped conflicts and a second pagination failure even at a fixed cut. Both external reviews returned. Adapter, host and client challenges reproduced. Next, verify the final additions from GitHub and record dispositions before review. On interruption check GitHub main, local HEAD and the unrelated diff against the receipt. Inspect the last commit touching STATUS.md before retrying publication. Research only, stop after audit for user review.

## Phase 1 and authorized offline follow-up · [Results](research/phase-1/README.md) · [Audit](research/phase-1/audit.md) · [Checklist](PLAN.md#phase-1-checklist) · [Evidence](EVIDENCE.md)

Static rules can recover bounded facts. Even complete Azure-side observations can leave a user's outcome unknown. Ten pairs refute exact answers at their stated boundaries. Eight further distinctions disappear in conversion. How useful a generic deployment is remains an empirical question.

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
