---
type: process
status: verified
universe: live
description: Transfer stopped issue work to the next worker session with an eight-part handover.
consumes: ["../objects/coordination/issue.md", "../objects/execution/issue-brief.md", "../objects/coordination/issue-card.md"]
produces: ["../objects/execution/pane.md", "../objects/execution/fixed-worktree.md"]
accuracy: 98
confidence: 94
assessed_at: 2026-12-07
assessment_basis: "The worker and orchestrator handover rules and the handover launcher test require all eight sections and a matching comment URL."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "docs/agents/briefs/common.md:1-46"
---

# Transfer work

Transfer stopped issue work through one complete handover comment that has eight linked parts.

## Input -> Movement -> Output

The input is a stopped worker, a released card, and a handover comment. The process validates the comment and launches a fresh pane. The output is a new worker pane for the same issue and worktree.

## Why this shape

A short status message cannot carry the commit, open criteria, decisions, artifacts, and pitfalls that a replacement worker needs.

## Steps

1. Stop the old worker and its child processes.
2. Release the old card.
3. Write eight numbered handover sections on the issue.
4. Put the HEAD commit in the first section.
5. List open criterion IDs and all new D IDs.
6. Name the next action and unfinished changes.
7. Supply the exact URL of the issue comment to `handover.sh`. This path launches a fresh pane, not a Freehand session resume.
8. Check that the comment belongs to the same issue.
9. Check that the comment has literal `1. ` through `8. ` prefixes. Check the backticked commit SHA in the first section.
10. Start the worker through the normal launch checks.
11. Write the expected SHA to `tmp/orch/expect/<pane8>` for the first status message.

## If you change this

- **Hits:** handover shape, comment validation, launch prompt, inbox expectation, and setup tests.
- **Does not hit:** the public issue criteria.

## Surfaces

| Surface | Role |
|---|---|
| Old worker | writes the handover and stops |
| Orchestrator | validates and starts the transfer |
| `handover.sh` | delegates to the normal launcher |
| New worker | reads the handover before file edits |

## See

Citation: `docs/agents/briefs/common.md:1-46`

- Objects: [brief](../objects/execution/issue-brief.md), [pane](../objects/execution/pane.md), [issue card](../objects/coordination/issue-card.md), [issue](../objects/coordination/issue.md)
- Source: [worker rules](../../docs/agents/briefs/common.md)
- Source: [handover launcher](../../scripts/orch/handover.sh)
- Source: [setup test](../../scripts/orch/test-worker-setup.sh)
