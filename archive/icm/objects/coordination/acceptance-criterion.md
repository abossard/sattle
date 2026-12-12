---
type: object
cluster: coordination
universe: live
status: verified
entity: scripts/orch/issue.py
description: An A-numbered condition that controls one issue verdict.
accuracy: 99
confidence: 96
assessed_at: 2026-12-07
assessment_basis: "Issue.py parses A1 IDs and the worker and reviewer contracts state how to prove them."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "scripts/orch/issue.py:1-167"
---

# Acceptance criterion

An acceptance criterion is one checked condition with an `A1` to `An` ID in an issue.

## Why this shape

Stable IDs let the worker, reviewer, proof log, and issue writer refer to the same exact condition.

## Shape

- The issue body owns the criterion text.
- The worker can record evidence of the work, but the worker must not edit the criterion text.
- A passing review posts the result against the named IDs.
- `issue.py verdict` ticks an exact unchecked ID.
- All checked criteria permit a passing verdict.
- A criterion move needs a D-ID and a matching criterion on the target issue.

## Connected to

- **owns:** one expected result
- **owned-by:** [GitHub issue](issue.md)
- **joins:** [proof log](../assurance/proof-log.md), [review verdict](../assurance/review-verdict.md)
- **looks-like-but-is-not:** a test name, which can be weaker than the criterion

## If you change this

- **Hits:** worker scope, proof selection, review scope, and closure.
- **Does not hit:** pane lifecycle or the state of a PR merge. Ticking a criterion does not merge a PR or close a pane.

## Surfaces

| Surface | Role |
|---|---|
| Person | writes and changes the criterion |
| Worker | checks the exact text |
| Reviewer | judges the exact text |
| `issue.py` | ticks an exact ID after a valid verdict |

## See

Citation: `scripts/orch/issue.py:1-167`

- [Worker rules](../../../docs/agents/briefs/common.md)
- [Reviewer rules](../../../docs/agents/briefs/reviewer.md)
- [Issue writer](../../../scripts/orch/issue.py)
- [Closure and retry gaps](../../_meta/open-gaps.md)
