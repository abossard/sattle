---
type: process
status: verified
universe: live
description: Push one issue branch and open one pull request with criterion proof.
consumes: ["../objects/delivery/issue-branch.md", "../objects/assurance/proof-log.md"]
produces: ["../objects/delivery/pull-request.md"]
accuracy: 98
confidence: 95
assessed_at: 2026-12-07
assessment_basis: "The GitHub flow, worker rules, command guard, and review brief define the branch and PR handoff."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "docs/agents/github-flow.md:1-11"
---

# Submit a pull request

Push the issue branch and open the one PR that carries its proof.

## Input -> Movement -> Output

The input is the issue branch and the criterion proof. The process pushes only that branch and opens a PR to `main`. The output is one PR with an issue link.

## Why this shape

One PR at one head gives CI and the reviewer the same exact source state.

## Steps

1. Read unread mail. Inspect the final diff.
2. Push `wip/N` to `origin` with an explicit destination.
3. Open one PR to `main`.
4. Add `Closes #N`.
5. List each criterion ID, the tested commit, the command, and the result.
6. Mark an unchecked criterion as open.
7. Move the issue card to `review`.
8. Send the PR link to the orchestrator.

## If you change this

- **Hits:** issue delivery, command guard, PR checks, review scope, and issue closure.
- **Does not hit:** the merge permission. A worker never merges.

## Surfaces

| Surface | Role |
|---|---|
| Worker | pushes and opens the PR |
| Git and GitHub | store the branch and PR |
| Orchestrator | receives the PR and review request |

## See

Citation: `docs/agents/github-flow.md:1-11`

- Objects: [branch](../objects/delivery/issue-branch.md), [proof](../objects/assurance/proof-log.md), [PR](../objects/delivery/pull-request.md)
- Source: [GitHub flow](../../docs/agents/github-flow.md)
- Source: [worker rules](../../docs/agents/briefs/common.md)
