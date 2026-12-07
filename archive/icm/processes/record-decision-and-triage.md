---
type: process
status: verified
universe: live
description: Record an accepted decision, file a new issue with criteria, or park work that is not active.
consumes: ["../objects/coordination/orchestrator-state.md", "../objects/coordination/decision.md", "../objects/coordination/acceptance-criterion.md"]
produces: ["../objects/coordination/orchestrator-state.md", "../objects/coordination/issue.md"]
accuracy: 97
confidence: 94
assessed_at: 2026-12-07
assessment_basis: "Issue.py records D entries. Issues 9 and 122 define global triage, and issues 189 and 203 define evidence-backed external review triage."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "scripts/orch/issue.py:1-167"
---

# Record a decision and triage work

Record a reasoned choice on the issue that owns the choice, then file or park the affected work.

## Input -> Movement -> Output

The input is a scope choice, defect, design question, or external review finding. The process writes a reason and a D entry, creates one issue with acceptance criteria, or parks the work. The output is one updated issue record.

## Why this shape

Mail or a transient session note cannot safely move a criterion or a run-level rule.

## Steps

1. Decide which issue owns the choice.
2. Write the reason to a local file.
3. Run `scripts/orch/issue.py decide N "text" --reason FILE`.
4. Let `issue.py` post the reason comment and append the next D ID with its URL.
5. Use issue 122 for a run-level rule and issue `N` for a rule that applies to one issue.
6. Create a new issue with `A1` to `An` criteria when the finding needs a separate fix.
7. Mark review findings by priority when an external review produces several issues.
8. Use the `parked` and `Later` state only when the source supports that state.
9. Keep an external review read-only at a pinned commit.
10. Put each review check that expects a known failure in an isolated harness outside the tests that run by default.
11. Create owner issues by priority when a finding has proof.

## If you change this

- **Hits:** `issue.py`, D entries, criteria, the state issue, review reports, and task priority.
- **Does not hit:** a criterion that another issue still owns.

## Surfaces

| Surface | Role |
|---|---|
| Orchestrator and person | choose the owner and state |
| `issue.py` | appends the D entry |
| Worker or reviewer | supplies evidence, not a silent scope change |

## See

Citation: `scripts/orch/issue.py:1-167`

- Objects: [orchestrator state](../objects/coordination/orchestrator-state.md), [decision](../objects/coordination/decision.md), [criterion](../objects/coordination/acceptance-criterion.md)
- Source: [issue writer](../../scripts/orch/issue.py)
- Source: [housekeeping issue](https://github.com/abossard/sattle/issues/9)
- Source: [external review issue](https://github.com/abossard/sattle/issues/203)
- Source: [issue for the engine review](https://github.com/abossard/sattle/issues/189)
