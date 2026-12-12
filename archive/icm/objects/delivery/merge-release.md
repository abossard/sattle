---
type: object
cluster: delivery
universe: live
status: verified
entity: docs/agents/github-flow.md
description: The controlled transition from a reviewed PR to main and a released worker.
accuracy: 98
confidence: 95
assessed_at: 2026-12-07
assessment_basis: "The GitHub flow and reuse checks define passing CI, independent review, squash merge, issue closure, and card release."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "docs/agents/github-flow.md:1-11"
---

# Merge and release

Merge and release is the controlled transition from a reviewed pull request to `main` and a reusable worker.

## Why this shape

The process separates code merge from worker cleanup. A worker exit, a passing check, or a closed pane is not enough on its own.

## Shape

- CI passes at the final PR head.
- An independent review passes at the same head.
- The orchestrator squash merges the PR to `main`.
- The PR contains `Closes #N`. Current `issue.py` can close the issue when all criteria pass, so the merge can find that the issue is already closed.
- Issue closure alone does not prove a merge.
- Proof stays with the old issue.
- The pane, child processes, worktree use, and card state each pass the release check.

## Connected to

- **owns:** the `main` tip and the release gate
- **owned-by:** the orchestrator
- **joins:** [pull request](pull-request.md), [issue card](../coordination/issue-card.md), [pane](../execution/pane.md)
- **looks-like-but-is-not:** the pane exit event

## If you change this

- **Hits:** merge permission, issue closure, worker reuse, proof retention, and branch lookup.
- **Does not hit:** an open worker from a different issue.

## Surfaces

| Surface | Role |
|---|---|
| Orchestrator | merges and checks release |
| GitHub | records the merge and issue closure |
| Worker | keeps the proof and does not merge |
| Reuse gate | checks that the old unit of work ended |

## See

Citation: `docs/agents/github-flow.md:1-11`

- [GitHub flow](../../../docs/agents/github-flow.md)
- [Orchestrator rules](../../../docs/agents/briefs/orchestrator.md)
- [Reuse checks](../../../scripts/orch/start-worker.sh)
