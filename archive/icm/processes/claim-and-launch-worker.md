---
type: process
status: verified
universe: live
description: Bind one issue card, fixed worktree, branch, brief, pane, and worker session.
consumes: ["../objects/coordination/issue.md", "../objects/coordination/issue-card.md", "../objects/execution/issue-brief.md"]
produces: ["../objects/execution/fixed-worktree.md", "../objects/execution/worker-session.md", "../objects/execution/pane.md"]
accuracy: 99
confidence: 97
assessed_at: 2026-12-07
assessment_basis: "Start-worker.sh and the setup and lifecycle tests bind every launch object before a worker starts."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "scripts/orch/start-worker.sh:1-107"
---

# Claim and launch a worker

Bind one free issue card to one worker path and one worker pane.

## Input -> Movement -> Output

The input is a scoped issue, a free card, a fixed worktree, and an ignored brief. The process checks trust, branch, and ownership. The output is one named pane that runs one worker task.

## Why this shape

A launch that skips one binding can let two workers edit the same index or can attach proof to the wrong issue.

## Steps

1. Check that the issue card is free. Stop if a holder already owns it.
2. Create or select the fixed sibling worktree.
3. Fetch `origin/main`. Start `wip/N` from the fetched base for a first run.
4. Write the ignored brief in that worktree.
5. Run `start-worker.sh`. It checks the main checkout, branch, worktree, lead record, brief, and exact-worktree trust.
6. Let the launcher start the pane and write the `<pane>.owner` record.
7. In the worker pane, claim the issue card. Stop if the claim fails.
8. Set the card to `doing` and report the pane as `working`.
9. Read the issue, decisions, rules, and brief before any edit.
10. Stop on a mismatch. Do not repair a failed binding by hand.

## If you change this

- **Hits:** trust, branch, brief, card, pane, session lock, and the launch tests.
- **Does not hit:** independent review. The worker session cannot review its own output.

## Surfaces

| Surface | Role |
|---|---|
| Orchestrator | checks and starts |
| `start-worker.sh` | enforces the launch contract |
| Tuios | stores the card and pane |
| Worker | checks the assignment before edits |

## See

Citation: `scripts/orch/start-worker.sh:1-107`

- Objects: [card](../objects/coordination/issue-card.md), [worktree](../objects/execution/fixed-worktree.md), [session](../objects/execution/worker-session.md)
- Source: [launcher](../../scripts/orch/start-worker.sh)
- Source: [setup test](../../scripts/orch/test-worker-setup.sh)
