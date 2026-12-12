---
type: object
cluster: delivery
universe: live
status: verified
entity: docs/agents/github-flow.md
description: The wip/N branch that holds the commits and pull request for one issue.
accuracy: 99
confidence: 97
assessed_at: 2026-12-07
assessment_basis: "The GitHub flow, worker rules, launcher, command guard, and setup tests all enforce the branch shape."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "docs/agents/github-flow.md:1-11"
---

# Issue branch

An issue branch is the `wip/N` Git branch that holds one issue's changes.

## Why this shape

One branch links one worktree, one issue, and one PR. It avoids a shared branch or a direct push to `main`.

## Shape

- The branch name is `wip/N`.
- The first branch starts from the current `origin/main`.
- The worker pushes only the named issue branch to `origin`.
- The command guard rejects a force push, an implicit destination, and a push to `main`.
- Reuse starts a new `wip/N` only after the old PR merged and the old issue closed.

## Connected to

- **owns:** the issue commits
- **owned-by:** [fixed worktree](../execution/fixed-worktree.md)
- **joins:** [pull request](pull-request.md), [GitHub issue](../coordination/issue.md)
- **looks-like-but-is-not:** the `main` branch

## If you change this

- **Hits:** launch, push guard, reuse, PR lookup, and CI.
- **Does not hit:** criterion content unless a branch change also changes the implementation that proves it.

## Surfaces

| Surface | Role |
|---|---|
| Worker | edits and pushes only the named branch |
| Git | stores the branch and commits |
| Command guard | rejects unsafe literal push forms |
| Orchestrator | checks the merged branch tip before reuse |

## See

Citation: `docs/agents/github-flow.md:1-11`

- [GitHub flow](../../../docs/agents/github-flow.md)
- [Launcher](../../../scripts/orch/start-worker.sh)
- [Command guard](../../../scripts/orch/command_guard.py)
- [Process issue](https://github.com/abossard/sattle/issues/214)
