---
type: object
cluster: coordination
universe: live
status: verified
entity: scripts/orch/issue.py
description: A D-numbered accepted process or design choice with a reason link.
accuracy: 98
confidence: 94
assessed_at: 2026-12-07
assessment_basis: "Issue.py appends D IDs with dates and reason links. The process contracts point to issue-specific decisions and issue 122."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "scripts/orch/issue.py:1-167"
---

# Decision

A decision is a `D1` to `Dn` entry that records an accepted choice and a reason link.

## Why this shape

The decision record keeps later work from inferring old rationale from a final file state.

## Shape

- The issue body owns the decision line.
- `issue.py decide` appends the next D ID.
- The line stores the date, the decision text, and the reason URL.
- A worker reads the issue decisions and the applicable decisions in issue 122.

## Connected to

- **owns:** one accepted choice
- **owned-by:** [GitHub issue](issue.md)
- **joins:** [acceptance criterion](acceptance-criterion.md), [project rule](../knowledge/project-rule.md)
- **looks-like-but-is-not:** a comment without a D ID and a saved entry in the issue body

## If you change this

- **Hits:** scope, implementation, proof, review, and any copied rule that restates the choice.
- **Does not hit:** the state of the worker pane unless a later command or event applies the change.

## Surfaces

| Surface | Role |
|---|---|
| Person and orchestrator | accept a decision |
| `issue.py` | appends the next D ID |
| Worker and reviewer | read the applicable decisions |

## See

Citation: `scripts/orch/issue.py:1-167`

- [Orchestrator rules](../../../docs/agents/briefs/orchestrator.md)
- [Worker rules](../../../docs/agents/briefs/common.md)
- [Issue writer](../../../scripts/orch/issue.py)
- [Global decision issue](https://github.com/abossard/sattle/issues/122)
