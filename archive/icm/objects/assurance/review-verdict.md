---
type: object
cluster: assurance
universe: live
status: verified
entity: docs/agents/briefs/reviewer.md
description: The independent PASS or FAIL result for exact criterion IDs at the PR head.
accuracy: 98
confidence: 95
assessed_at: 2026-12-07
assessment_basis: "The reviewer brief, issue writer, and GitHub flow define independent review and verdict recording."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "docs/agents/briefs/reviewer.md:1-29"
---

# Review verdict

A review verdict is the independent `PASS` or `FAIL` result for exact criterion IDs at the PR head.

## Why this shape

A different session checks the worker's proof and the code. A worker cannot approve its own issue work.

## Shape

- The reviewer reads the named PR commits, issue criteria, decisions, and proof.
- The verdict has one line per criterion ID.
- A pass gives concrete source and test evidence.
- A fail gives a reason that the worker can fix.
- A reviewer stays read-only and does not run the engine build.
- A reviewer checks the named commit, the exact criterion, and the cited proof.
- A weaker criterion does not pass.
- An unrun test does not pass.
- A deleted test does not pass.
- A skipped test does not pass.
- A guard allowlist that hides a failure does not pass.
- A vacuous assertion does not pass.
- `issue.py verdict pass` requires one unblocked issue card in the review stage.
- A pass ticks the named IDs. It closes the issue and marks the card `done` when all A-IDs are checked.
- A fail skips the card check. It can reopen a closed issue.
- Current reviewer and review-brief files still contain trunk-era assumptions. The record in `_meta/open-gaps.md` owns that drift.

## Connected to

- **owns:** an independent criterion judgment
- **owned-by:** the reviewer session and issue
- **joins:** [proof log](proof-log.md), [pull request](../delivery/pull-request.md), [issue card](../coordination/issue-card.md)
- **looks-like-but-is-not:** [CI check](ci-check.md)

## If you change this

- **Hits:** review brief, issue closure, merge gate, and return to the worker.
- **Does not hit:** the worker's pane exit or the PR merge. An exit, a review, a verdict, and a merge are separate events.

## Surfaces

| Surface | Role |
|---|---|
| Reviewer in a different session | reads and judges |
| Worker | fixes findings in the same PR |
| `issue.py` | records the verdict and ticks criteria |
| Orchestrator | waits for a passing verdict at the final head |

## See

Citation: `docs/agents/briefs/reviewer.md:1-29`

- [Reviewer rules](../../../docs/agents/briefs/reviewer.md)
- [Review brief builder](../../../scripts/orch/review-brief.sh)
- [Issue writer](../../../scripts/orch/issue.py)
- [GitHub flow](../../../docs/agents/github-flow.md)
- [Closure and retry gaps](../../_meta/open-gaps.md)
