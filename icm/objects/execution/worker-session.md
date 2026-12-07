---
type: object
cluster: execution
universe: live
status: verified
entity: scripts/orch/start-worker.sh
description: The named Freehand session that can resume in the same fixed worktree.
accuracy: 98
confidence: 95
assessed_at: 2026-12-07
assessment_basis: "The launcher, reuse rules, and lifecycle test check the full session ID, lock, worktree, prompt, and context edit."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "scripts/orch/start-worker.sh:39-78"
---

# Worker session

A worker session is the full Freehand session ID that one fixed worktree can resume.

## Why this shape

Session reuse preserves project context without moving a directory or creating a second index. It does not preserve the old task.

## Shape

- The full session ID comes from the current worker.
- The session must belong to the exact worktree.
- Reuse requires an exclusive session lock during the branch switch.
- The resume prompt adds the new issue, criteria, branch, and base commit.
- The worker must replace the old task in the editable context.
- Reuse checks the edit count from `freehand trace` before launch and checks a new edit before file work.
- The session must not review its own work.
- The full ID, trace, transcript, and edited context stay private.

## Connected to

- **owns:** the state of the model conversation
- **owned-by:** the Freehand session store
- **joins:** [fixed worktree](fixed-worktree.md), [pane](pane.md), [issue brief](issue-brief.md)
- **looks-like-but-is-not:** [pane](pane.md), which is a Tuios window

## If you change this

- **Hits:** resume, the session lock, branch switch, context edit, and reviewer assignment.
- **Does not hit:** the Git commit. A resumed session does not prove that a criterion passed.

## Surfaces

| Surface | Role |
|---|---|
| Orchestrator | records and supplies the full ID |
| Worker | edits the current task context |
| `start-worker.sh` | checks the session and its lock |
| Different reviewer | reviews the PR in another session |

## See

Citation: `scripts/orch/start-worker.sh:39-78`

- [Reuse rules](../../../docs/agents/briefs/orchestrator.md#L45-L60)
- [Launcher reuse block](../../../scripts/orch/start-worker.sh#L39-L78)
- [One focused lifecycle check](../../../scripts/orch/test-worker-lifecycle.py#L201-L247)
- Load one cited block for one claim. Do not load every target together.
- [Private session and context rules](../../_meta/open-gaps.md)
