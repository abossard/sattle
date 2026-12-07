---
type: object
cluster: knowledge
universe: live
status: verified
entity: .agents/skills/
description: An installed Agent Skills package that routes one class of task to local guidance.
accuracy: 99
confidence: 97
assessed_at: 2026-12-07
assessment_basis: "The worker launcher checks a skill in the exact worktree. skills-lock.json pins copied external skills."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "skills-lock.json:1-22"
---

# Project skill

A project skill is a package with a `SKILL.md` file that routes one class of task.

## Why this shape

The skill keeps detailed task guidance outside the always-loaded project rule. A worker loads a skill only when the task needs it.

## Shape

- The package name matches its folder.
- `SKILL.md` owns the skill route.
- Local process skills live in `.agents/skills/`.
- The Tuios skill requires `tuios --skill` and an explicit session plus full pane ID.
- The Tuios skill requires `tuios peek-prompt` when a pane needs input. It forbids typing into that pane.
- External copied skills also have a `skills-lock.json` entry.
- The launcher checks that the exact issue worktree can load a project skill.
- The trust check names `hallmark`, while the harness contract names Sattle process skills. The record in `_meta/open-gaps.md` owns that conflict.

## Connected to

- **owns:** task-specific routes and references
- **owned-by:** the repository or its pin in `skills-lock.json`
- **joins:** [project rule](project-rule.md), [fixed worktree](../execution/fixed-worktree.md)
- **looks-like-but-is-not:** the code index, which finds source paths but does not define a process

## If you change this

- **Hits:** skill discovery, trust checks for the exact worktree, worker prompts, lock data, and copied references.
- **Does not hit:** code behavior unless the task follows the changed guidance.

## Surfaces

| Surface | Role |
|---|---|
| Agent | loads the skill when the task needs it |
| Worker launcher | checks that the exact worktree exposes a project skill |
| Maintainer | installs, pins, reviews, and updates the package |

## See

Citation: `skills-lock.json:1-22`

- [Work skill](../../../.agents/skills/sattle-work/SKILL.md)
- [Orchestrator skill](../../../.agents/skills/sattle-orchestrate/SKILL.md)
- [Skill lock](../../../skills-lock.json)
- [Tuios skill](../../../.agents/skills/tuios/SKILL.md)
- [Repowise skill](../../../.agents/skills/repowise/SKILL.md)
- [Launcher](../../../scripts/orch/start-worker.sh)
- [Open skill and trust gaps](../../_meta/open-gaps.md)
