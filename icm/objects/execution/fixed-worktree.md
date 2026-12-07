---
type: object
cluster: execution
universe: live
status: verified
entity: scripts/orch/start-worker.sh
description: One sibling Git worktree and index that holds one active worker task.
accuracy: 99
confidence: 97
assessed_at: 2026-12-07
assessment_basis: "The launcher and the setup test for the lifecycle bind the path, Git common directory, branch, trust check, and index."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "scripts/orch/start-worker.sh:1-107"
---

# Fixed worktree

A fixed worktree is the sibling Git worktree that one worker uses across issue launches.

## Why this shape

Separate worktrees give each worker a separate Git index. A fixed path preserves trust. It also preserves the path for the full worker session.

## Shape

- The worktree is a sibling of the main checkout.
- The worktree shares the repository common directory with the main checkout.
- One active issue uses the worktree.
- The branch name is `wip/N`.
- The worktree must load project skills at that exact path.
- Parent-folder trust does not grant trust to a nested worktree. Only the person can grant that trust.
- Reuse starts from the current `origin/main`.

## Connected to

- **owns:** [issue brief](issue-brief.md), one local Git index
- **owned-by:** the repository
- **joins:** [worker session](worker-session.md), [issue branch](../delivery/issue-branch.md), [pane](pane.md)
- **looks-like-but-is-not:** the main checkout

## If you change this

- **Hits:** trust, branch checks, session locks, local changes, process ownership, and every reuse check.
- **Does not hit:** a different worker worktree that shares only the Git common directory.

## Surfaces

| Surface | Role |
|---|---|
| Orchestrator | creates and reuses the worktree |
| Worker | edits only task paths |
| `start-worker.sh` | checks path, branch, trust, and reuse |
| `finish-worker.py` | checks that no process uses the worktree |

## See

Citation: `scripts/orch/start-worker.sh:1-107`

- [Launcher](../../../scripts/orch/start-worker.sh)
- [Worker setup test](../../../scripts/orch/test-worker-setup.sh)
- [Worker rules](../../../docs/agents/briefs/common.md)
- [Trust and process gaps](../../_meta/open-gaps.md)
