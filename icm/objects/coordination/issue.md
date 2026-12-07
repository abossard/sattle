---
type: object
cluster: coordination
universe: live
status: verified
entity: scripts/orch/issue.py
description: The GitHub record that owns scope, criteria, decisions, and state.
accuracy: 98
confidence: 95
assessed_at: 2026-12-07
assessment_basis: "The worker contracts, GitHub flow, issue.py, and all issue rows define this object."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "scripts/orch/issue.py:1-167"
---

# GitHub issue

A GitHub issue is the public record that owns one unit of Sattle work.

## Why this shape

The issue keeps scope and proof in one public place. A worker and an index handle one active issue at a time.

## Shape

- The issue title and body state the work.
- `A1` to `An` criteria state the checks.
- `D1` to `Dn` entries state accepted decisions.
- The issue state is `OPEN` or `CLOSED`.
- `issue.py` writes issue bodies and records verdicts with re-read and retry checks.

## Connected to

- **owns:** [acceptance criterion](acceptance-criterion.md), [decision](decision.md)
- **owned-by:** the GitHub repository
- **joins:** [issue card](issue-card.md), [issue brief](../execution/issue-brief.md), [pull request](../delivery/pull-request.md)
- **looks-like-but-is-not:** [issue card](issue-card.md), which holds local task state

## If you change this

- **Hits:** issue creation, worker scope, review IDs, verdict posting, and issue closure.
- **Does not hit:** the pane lifecycle. A closed issue does not prove that its pane exited.

## Surfaces

| Surface | Role |
|---|---|
| Person and orchestrator | write scope and decisions |
| Worker | reads the issue and reports proof |
| `issue.py` | writes checked body changes and verdicts |
| Reviewer | checks criteria at the PR head |

## See

Citation: `scripts/orch/issue.py:1-167`

- [Worker rules](../../../docs/agents/briefs/common.md)
- [GitHub flow](../../../docs/agents/github-flow.md)
- [Issue writer](../../../scripts/orch/issue.py)
- [Issue evidence](https://github.com/abossard/sattle/issues/122)
