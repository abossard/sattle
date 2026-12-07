---
type: object
cluster: delivery
universe: live
status: verified
entity: docs/agents/github-flow.md
description: The one PR that carries an issue branch through CI and independent review.
accuracy: 98
confidence: 96
assessed_at: 2026-12-07
assessment_basis: "The GitHub flow, worker brief, reviewer brief, and issue link define the PR path."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "docs/agents/github-flow.md:1-11"
---

# Pull request

A pull request is the one GitHub record that carries an issue branch to `main`.

## Why this shape

The PR keeps the implementation, proof, CI, and independent review at one head commit.

## Shape

- One issue branch produces one PR.
- The PR body names `Closes #N`.
- The PR lists criterion IDs, proof, and check results.
- The worker fixes findings on the same PR.
- The orchestrator waits for passing CI and a passing independent review at the final head before merge.

## Connected to

- **owns:** the reviewable diff and check history
- **owned-by:** GitHub
- **joins:** [issue branch](issue-branch.md), [CI check](../assurance/ci-check.md), [review verdict](../assurance/review-verdict.md)
- **looks-like-but-is-not:** a merge commit

## If you change this

- **Hits:** worker delivery, review scope, CI, merge, and issue closure.
- **Does not hit:** the issue criteria. The PR proves them, but it does not rewrite them.

## Surfaces

| Surface | Role |
|---|---|
| Worker | opens and updates the PR |
| Reviewer | reviews the PR head |
| Orchestrator | checks CI and review |
| GitHub | runs checks and stores review data |

## See

Citation: `docs/agents/github-flow.md:1-11`

- [GitHub flow](../../../docs/agents/github-flow.md)
- [Worker rules](../../../docs/agents/briefs/common.md)
- [Reviewer rules](../../../docs/agents/briefs/reviewer.md)
