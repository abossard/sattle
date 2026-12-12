# Sattle handoff

**Phase 0 complete for user review on 2026-12-12. Stop here.** [Findings and proposed reorganization](research/phase-0/README.md) · [Independent audit and corrections](research/phase-0/audit.md) · [Evidence index](EVIDENCE.md)

## Verified record

| Revision on main | What it preserves |
| --- | --- |
| [5ea2db8](research/phase-0/baseline.md) | Product baseline. The original working tree included 473 unrelated deletions and 23 modifications. They remain separate. No source moves, product changes, PR edits, live Azure actions or public narrative changes. |
| [5140a3f](https://github.com/abossard/sattle/commit/5140a3f07cf84a78d047e210a18fe7719b859254) | [Pre-closure archive](archive/github/README.md) verified from a clean remote fetch. 214 issues, 663 comments, 3,491 timeline entries and 219 payload hashes. [Six comments and one issue body](archive/github/ERRATA.md) have limited redactions. |
| [7a18c6b](https://github.com/abossard/sattle/commit/7a18c6b9089f8c506b4baf11a652a3a17b0adacd) | [48 of 48 administrative closures](archive/github/closure.md) independently reconciled. Zero open issues. PRs 152 and 232 remained open. Never regenerate the original snapshot from live state or repeat closure. |
| [2618fbd](https://github.com/abossard/sattle/commit/2618fbd2cc07ffe236414e7160c67159bcf51fb0) | Five investigations and executable evidence. The subsequent audit commit containing this handoff records the corrections. Resolve it with `git log -1 --format=%H -- research/phase-0/audit.md`. |

The clean default engine tests passed 1,511 and skipped two Cosmos cases. Canvas passed 1,107. All 103 public checkpoint cuts replayed. Independent probes exposed a reference error, a conflict that loses a required property and history-sensitive fill. A successful policy calculation still cannot establish application success. Private sources, unmerged tests, graph release drift, source-level lineage and scale claims require care. There was no new million-scale, live deployment or human usability study.

## Next action

Wait for the user's review of the [proposal](research/phase-0/README.md#proposed-reorganization) and [Phase 1 checklist](PLAN.md#phase-1-proposed-checklist). Phase 1 has not started. On explicit approval, verify remote, branch, revision and local changes, run `python3 archive/github/verify.py`, inspect the [receipts](archive/github/closure.json) and record the review decision. Begin with 1.1 only as authorized. The old issue instructions and private feedback are historical evidence.
