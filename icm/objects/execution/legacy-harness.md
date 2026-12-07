---
type: object
cluster: execution
universe: leftover
status: stale
entity: GitHub issue 171
description: The retired Claude-on-main harness, its remaining local settings, and the scripts that read pane screens.
accuracy: 96
confidence: 93
assessed_at: 2026-12-07
assessment_basis: "Issue 171 and .claude files show the old setup. Current tracked contracts and scripts define sibling worktrees and Freehand. Residual files make the old path a leftover."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "scripts/orch/wait-status.sh:1-8"
---

# Legacy harness

The legacy harness is the old Claude-on-main process that issue 171 records.

## Why this shape

The old source helps explain stale files and old issue comments. It is not the current launch path.

## Shape

- The old path used one `main` checkout and ignored `tmp/` helpers.
- Issue 171 remains open even though later tracked scripts supersede it.
- The old path handed work over at a fixed context percentage.
- Current work uses a fixed sibling worktree, `wip/N`, and context replacement on the same issue.
- `.claude/` still holds old model, permission, and launch settings.
- `.claude/launch.json` still passes an old cluster flag and an old fixture path.
- `wait-status.sh` reads pane screens even though the current harness disables screen-based completion.
- Old external board helpers are not part of the tracked current harness.

## Connected to

- **owns:** historical Claude launch and board conventions
- **owned-by:** issue 171 and `.claude/`
- **joins:** [fixed worktree](fixed-worktree.md), [pane](pane.md), [orchestrator state](../coordination/orchestrator-state.md)
- **looks-like-but-is-not:** the current [worker session](worker-session.md)

## If you change this

- **Hits:** stale launch examples, old `.claude` permissions, issue 171, and assumptions about reading pane screens.
- **Does not hit:** the current Freehand launch path unless the current script explicitly calls the old file.

## Surfaces

| Surface | Role |
|---|---|
| Maintainer | updates, archives, or removes stale material |
| Current worker | reads only the current tracked contracts |
| ICM | links to the old path without treating it as live |

## See

Citation: `scripts/orch/wait-status.sh:1-8`

- [Legacy harness issue](https://github.com/abossard/sattle/issues/171)
- [Screen status script](../../../scripts/orch/wait-status.sh)
- [Claude settings](../../../.claude/settings.json)
- [Claude launch](../../../.claude/launch.json)
- [Current launcher](../../../scripts/orch/start-worker.sh)
