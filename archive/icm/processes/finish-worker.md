---
type: process
status: verified
universe: live
description: Verify the exit of the owned pane, process state, worktree use, and card release.
consumes: ["../objects/execution/pane.md", "../objects/execution/worker-session.md", "../objects/coordination/issue-card.md"]
produces: ["../objects/delivery/merge-release.md"]
accuracy: 99
confidence: 97
assessed_at: 2026-12-07
assessment_basis: "Finish-worker.py and the lifecycle tests check the full pane owner, native result, process group, worktree use, and card."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "scripts/orch/finish-worker.py:42-95"
---

# Finish a worker

Close only the pane that belongs to the launched worker run.

## Input -> Movement -> Output

The input is the issue, card, full pane ID, and launch record. The process checks the exit and owned resources. The output is a closed pane, a released card, and a saved result.

## Why this shape

A pane screen, a process exit, or an empty group can be stale or incomplete. Each proof checks a different fact.

## Steps

1. Match the issue, card, full pane ID, lead pane, session, worktree, and launch record.
2. Read the pane from Tuios.
3. Permit an exit check only when the pane state is `starting`, `idle`, `done`, or `errored`.
4. Wait for the exact pane exit event.
5. Match the native result and the answer digest.
6. Check that the process group for the pane is gone.
7. Check that no process has the worktree open.
8. Check that the pane holds only the expected issue card.
9. Close the pane.
10. Confirm card release and pane removal.
11. Return the native worker exit code.
12. If Git's file monitor owns the worktree, check it with `git -C "$tree" fsmonitor--daemon status`. Stop only that identified monitor.
13. Record any detached child that the process check cannot prove stopped. Do not close that gap by changing a state.
14. Keep the detached-process limit visible. Do not report a criterion pass from this finish result.

## If you change this

- **Hits:** pane states, run records, process ownership, card release, and lifecycle tests.
- **Does not hit:** criterion proof. A saved worker answer is not a criterion verdict.

## Surfaces

| Surface | Role |
|---|---|
| Orchestrator | runs the finish command |
| Tuios | reports pane, state, exit, and card data |
| `finish-worker.py` | checks and closes the owned pane |
| Worker | returns a native exit status and answer |

## See

Citation: `scripts/orch/finish-worker.py:42-95`

- Objects: [pane](../objects/execution/pane.md), [session](../objects/execution/worker-session.md), [card](../objects/coordination/issue-card.md)
- Source: [finish checker](../../scripts/orch/finish-worker.py#L42-L95)
- Source: [focused lifecycle check](../../scripts/orch/test-worker-lifecycle.py#L150-L236)
- Load one source block for one claim. Do not load the full test file with the checker.
- [Detached-process and monitor gaps](../_meta/open-gaps.md)
