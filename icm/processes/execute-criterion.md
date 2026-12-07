---
type: process
status: verified
universe: live
description: Change only the named paths needed to prove one criterion.
consumes: ["../objects/coordination/acceptance-criterion.md", "../objects/execution/issue-brief.md", "../objects/knowledge/project-rule.md"]
produces: ["../objects/delivery/issue-branch.md", "../objects/assurance/proof-log.md"]
accuracy: 97
confidence: 94
assessed_at: 2026-12-07
assessment_basis: "Worker rules and the code index skill define scoped edits and focused checks. The command guard constrains unsafe literal commands."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "docs/agents/briefs/common.md:1-46"
---

# Execute a criterion

Change the named paths and run the smallest check that proves the exact criterion.

## Input -> Movement -> Output

The input is the exact criterion, the decision set, and the named source paths. The process changes those paths and runs one focused check. The output is a change limited to the task and evidence from the check.

## Why this shape

A broad edit can change the index or the behavior that another issue owns. A broad test can hide which change caused a failure.

## Steps

1. Match the issue, criterion, worktree, branch, and base commit.
2. Read the affected source at the current commit.
3. Use the code index to find leads. Verify each lead in the source.
4. Change only paths named by the issue.
5. Add or update a focused test when the criterion needs new behavior.
6. Run only the check that covers the changed path.
7. Do not use `git commit -- <paths>` to commit staged work. That command can use working-tree files.
8. Build before a test that can run a stale binary. A failed warnings-as-errors build does not prove the test run.
9. If the result does not prove the criterion, stop.

## If you change this

- **Hits:** project rules, task scope, source selection, focused tests, and proof.
- **Does not hit:** the independent review verdict.
- **Does not hit:** a process check outside the named test paths.

## Surfaces

| Surface | Role |
|---|---|
| Worker | edits and checks |
| Repowise skill | supplies a source lead |
| Command guard | rejects selected unsafe literal commands |
| Proof logger | records the command result |

## See

Citation: `docs/agents/briefs/common.md:1-46`

- Objects: [criterion](../objects/coordination/acceptance-criterion.md), [code index](../objects/knowledge/code-index.md), [proof log](../objects/assurance/proof-log.md), [Freehand harness](../objects/execution/freehand-harness.md)
- Source: [worker rules](../../docs/agents/briefs/common.md)
- Source: [command guard](../../scripts/orch/command_guard.py)
