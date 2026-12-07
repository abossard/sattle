---
type: process
status: verified
universe: live
description: Create one issue with exact acceptance criteria before work starts.
consumes: ["../objects/knowledge/project-rule.md", "../objects/coordination/decision.md"]
produces: ["../objects/coordination/issue.md", "../objects/coordination/acceptance-criterion.md"]
accuracy: 98
confidence: 94
assessed_at: 2026-12-07
assessment_basis: "Issue.py requires A1 for a new issue. Worker and orchestrator rules require exact criteria and applicable decisions."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "scripts/orch/issue.py:1-167"
---

# Create and scope an issue

Create an issue that one worker can prove before work starts.

## Input -> Movement -> Output

The input is the accepted need and the applicable decisions. The process writes one issue with exact criteria. The output is one scoped issue.

## Why this shape

A vague issue cannot produce exact proof or an independent verdict.

## Steps

1. Read the applicable issue decisions and the global decisions in issue 122.
2. Write one issue title and one public body.
3. Add criteria as unchecked `A1` to `An` lines.
4. Add a reason link when a decision changes scope.
5. Run `issue.py new` for a new issue. The command rejects a body without `A1`.
6. Stop if a criterion is missing.

## If you change this

- **Hits:** `issue.py`, worker scope, review scope, the issue card, and criterion proof.
- **Does not hit:** the pane state.

## Surfaces

| Surface | Role |
|---|---|
| Person and orchestrator | define and approve scope |
| `issue.py` | creates and writes issue data |
| Worker | reads the final criteria |
| Reviewer | judges the exact criteria |

## See

Citation: `scripts/orch/issue.py:1-167`

- Objects: [issue](../objects/coordination/issue.md), [criterion](../objects/coordination/acceptance-criterion.md), [decision](../objects/coordination/decision.md)
- Source: [issue writer](../../scripts/orch/issue.py)
- Source: [worker rules](../../docs/agents/briefs/common.md)
