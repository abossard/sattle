---
type: process
status: verified
universe: live
description: Reuse the fixed worktree and exact worker session for a new issue after release.
consumes: ["../objects/delivery/merge-release.md", "../objects/execution/worker-session.md", "../objects/execution/fixed-worktree.md"]
produces: ["../objects/execution/issue-brief.md", "../objects/delivery/issue-branch.md"]
accuracy: 99
confidence: 96
assessed_at: 2026-12-07
assessment_basis: "Start-worker.sh and the worker lifecycle tests verify the old closure, merged tip, process release, lock, branch switch, and context edit."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "scripts/orch/start-worker.sh:1-107"
---

# Reuse a worker

Start a new issue in the same fixed worktree and full worker session after the old issue ends.

## Input -> Movement -> Output

The input is a released worktree, a merged old issue, and the full session ID. The process preserves old proof, switches from the fetched base, and replaces the task context. The output is a new issue branch and brief.

## Why this shape

Reuse keeps trust and the session without carrying the old task, files, or ownership state into the new issue.

## Steps

1. Wait for the old PR to merge and the old issue to close.
2. Finish the old pane with the finish check for the owned pane.
3. Stop known child processes. Check that no process uses the worktree.
4. Preserve old briefs, proof, logs, and other ignored task files.
5. Write the new ignored brief.
6. Check that the old card is free.
7. Check the merged branch tip on fetched `origin/main`.
8. Do not use `gh pr merge --delete-branch`. That command can remove a fixed worktree's branch.
9. Record the `freehand trace` edit count before resume.
10. Hold the named session lock.
11. Switch to a new `wip/N` from the fetched base.
12. Check skill visibility again.
13. Resume the full session. Require the worker to replace the old task context.
14. Check that the trace shows a new context edit before file changes.

## If you change this

- **Hits:** old proof, local files, issue state, PR merge, worktree use, session lock, branch, trust, and context edit.
- **Does not hit:** the old issue branch. Keep it intact for proof.

## Surfaces

| Surface | Role |
|---|---|
| Orchestrator | checks release and starts reuse |
| `start-worker.sh` | enforces reuse |
| Worker | replaces the old task context |
| Git and Tuios | expose branch, lock, pane, and card state |

## See

Citation: `scripts/orch/start-worker.sh:1-107`

- Objects: [worktree](../objects/execution/fixed-worktree.md), [session](../objects/execution/worker-session.md), [merge release](../objects/delivery/merge-release.md)
- Source: [reuse launcher](../../scripts/orch/start-worker.sh)
- Source: [orchestrator rules](../../docs/agents/briefs/orchestrator.md)
