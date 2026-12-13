---
type: object
cluster: coordination
universe: live
status: stale
entity: GitHub issue 122
description: The one GitHub issue that holds the active plan, run-level decisions, handovers, and next orchestration action.
accuracy: 97
confidence: 95
assessed_at: 2026-12-07
assessment_basis: "Issues 9, 99, and 122 identify the source. Current files and later decisions show that some worker lists and D entries in the source are stale."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "scripts/orch/issue.py:1-167"
---

# Orchestrator state

The orchestrator state is GitHub issue 122. It owns the run-level plan and the global decision ledger.

## Why this shape

One state issue prevents active decisions and worker handovers from scattering across local notes.

## Shape

- Issue 122 owns the active goal, ordered plan, global decisions, questions, and handover record.
- Issue 9 established issue 122 as the single state issue.
- Issue 99 is a historical roadmap that later moved into issue 122.
- The ledger has duplicate `D37` entries and some stale worker rows.
- The recorded decisions include D31 for the process reset and Reference First, the 2026-11-30 D37 for branches and PR merge, the 2026-12-03 D37 for the Freehand restart, and D38 through D42 for context, reuse, long context, and code lookup.
- Decisions D7, D15, D30, and D35 remain in the public body as superseded history.
- The orchestrator marks a superseded decision in place and does not delete it.
- A new issue decision stays on its own issue unless it changes the run-level process.

## Connected to

- **owns:** global D entries and the active orchestration plan
- **owned-by:** the GitHub repository
- **joins:** [decision](decision.md), [issue card](issue-card.md), [project rule](../knowledge/project-rule.md)
- **looks-like-but-is-not:** [legacy harness](../execution/legacy-harness.md)

## If you change this

- **Hits:** worker launch, reuse, handover, review scope, and the global decision references.
- **Does not hit:** a criterion that belongs to one issue unless a run-level decision moves it.

## Surfaces

| Surface | Role |
|---|---|
| Orchestrator | reads and updates run-level state |
| `issue.py` | appends a global decision with a reason link |
| Workers and reviewers | read the applicable global decisions |

## See

Citation: `scripts/orch/issue.py:1-167`

- [State issue](https://github.com/abossard/sattle/issues/122)
- [Housekeeping issue](https://github.com/abossard/sattle/issues/9)
- [Historical roadmap](https://github.com/abossard/sattle/issues/99)
- [Issue writer](../../../scripts/orch/issue.py)
- [State and roadmap gaps](../../_meta/open-gaps.md)
