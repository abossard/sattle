---
type: object
cluster: execution
universe: live
status: verified
entity: docs/agents/briefs/common.md
description: The ignored local file that gives one worker its current issue, criteria, and paths.
accuracy: 97
confidence: 94
assessed_at: 2026-12-07
assessment_basis: "The worker and orchestrator contracts and start-worker.sh use tmp/briefs/N.md as a required ignored input."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "docs/agents/briefs/common.md:1-46"
---

# Issue brief

An issue brief is the ignored local file that gives one worker its current issue task.

## Why this shape

The brief selects the issue, criteria, and paths for one worker. It keeps the public issue and the local launch context separate.

## Shape

- The path is `tmp/briefs/N.md` in the issue worktree.
- Git must ignore the file.
- The launch requires a regular file that is not a symbolic link.
- The current worker prompt names the brief.
- The reuse process replaces the old task with a new brief.

## Connected to

- **owns:** one local task selection
- **owned-by:** [fixed worktree](fixed-worktree.md)
- **joins:** [GitHub issue](../coordination/issue.md), [worker session](worker-session.md)
- **looks-like-but-is-not:** the public issue body

## If you change this

- **Hits:** worker scope, resume context, handover input, and reuse checks for ignored files.
- **Does not hit:** the public issue criteria. The worker must not change criteria in the brief or in the issue.

## Surfaces

| Surface | Role |
|---|---|
| Orchestrator | writes the brief |
| Worker | reads the brief |
| `start-worker.sh` | checks the brief and launch prompt |
| Reuse gate | checks and preserves old ignored files |

## See

Citation: `docs/agents/briefs/common.md:1-46`

- [Worker rules](../../../docs/agents/briefs/common.md)
- [Orchestrator rules](../../../docs/agents/briefs/orchestrator.md)
- [Launcher](../../../scripts/orch/start-worker.sh)
