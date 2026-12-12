---
type: object
cluster: execution
universe: live
status: verified
entity: scripts/orch/lifecycle.py
description: The Tuios window that runs one worker process and reports its own state.
accuracy: 99
confidence: 97
assessed_at: 2026-12-07
assessment_basis: "Lifecycle.py, the Freehand harness, finish-worker.py, and their tests define pane states and exit checks."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "scripts/orch/lifecycle.py:1-25"
---

# Worker pane

A worker pane is the named Tuios window that runs one worker process.

## Why this shape

The pane state reports what the harness observed in this window. It does not report the GitHub issue result.

## Shape

- The states are `starting`, `working`, `needs_input`, `idle`, `done`, and `errored`.
- The harness reports only known transitions for the named pane and session.
- `done` and `errored` permit an exit check.
- The daemon value `none` maps to pane state `starting` for the exit check.
- A literal `starting` state and an `unknown` state do not pass the transition read as pane output.
- `idle` permits an exit check, but it does not prove that the process exited.
- The finish command waits for an exit event and checks the saved native result.

## Connected to

- **owns:** pane state and process exit
- **owned-by:** the Tuios session
- **joins:** [issue card](../coordination/issue-card.md), [worker session](worker-session.md), [fixed worktree](fixed-worktree.md)
- **looks-like-but-is-not:** [issue card](../coordination/issue-card.md)

## If you change this

- **Hits:** harness reports, completion checks, pane closure, card release, and lifecycle tests.
- **Does not hit:** GitHub merge state or criterion truth.

## Surfaces

| Surface | Role |
|---|---|
| Freehand harness | reports a known pane transition |
| Orchestrator | observes and finishes the owned pane |
| `finish-worker.py` | checks exit, result, owner, process group, worktree, and card |

## See

Citation: `scripts/orch/lifecycle.py:1-25`

- [Table of lifecycle states](../../../scripts/orch/lifecycle.py)
- [Freehand harness](freehand-harness.md)
- [Freehand harness](../../../scripts/orch/freehand_harness.py)
- [Finish checker](../../../scripts/orch/finish-worker.py)
- [Harness test](../../../scripts/orch/test-freehand-harness.py)
