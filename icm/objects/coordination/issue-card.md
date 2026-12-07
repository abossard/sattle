---
type: object
cluster: coordination
universe: live
status: verified
entity: scripts/orch/lifecycle.py
description: The Tuios task that shows who holds an issue and its process stage.
accuracy: 98
confidence: 95
assessed_at: 2026-12-07
assessment_basis: "Lifecycle.py, start-worker.sh, finish-worker.py, and issue.py read and update the task board."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "scripts/orch/lifecycle.py:1-25"
---

# Issue card

An issue card is a Tuios task that records ownership and the process stage for one GitHub issue.

## Why this shape

The card prevents two workers from holding the same issue. It keeps process state separate from GitHub issue content.

## Shape

- The title starts with the GitHub issue number.
- The project is `github.com/abossard/sattle`.
- The holder is one pane.
- The stage follows the closed state table in `lifecycle.py`.
- The allowed stages are `planned`, `doing`, `verify`, `review`, `blocked`, and `merged`.
- A passing verdict requires one unblocked card in `review`.
- When all A-IDs pass, `issue.py` closes the issue and marks this card `done`.
- A failing verdict skips the card check and can reopen a closed issue.

## Connected to

- **owns:** holder and stage
- **owned-by:** the Tuios task board
- **joins:** [GitHub issue](issue.md), [pane](../execution/pane.md), [worker session](../execution/worker-session.md)
- **looks-like-but-is-not:** [GitHub issue](issue.md)

## If you change this

- **Hits:** claim, start, verdict, finish, reuse, and handover gates.
- **Does not hit:** code correctness. A card stage does not prove a criterion.

## Surfaces

| Surface | Role |
|---|---|
| Worker | claims and updates the card |
| Orchestrator | checks ownership and release |
| `issue.py` | requires one unblocked `review` card for a pass; it skips that check for a fail |
| `finish-worker.py` | closes the pane and then checks card release |

## See

Citation: `scripts/orch/lifecycle.py:1-25`

- [Table of lifecycle states](../../../scripts/orch/lifecycle.py)
- [Launch checks](../../../scripts/orch/start-worker.sh)
- [Finish checks](../../../scripts/orch/finish-worker.py)
- [Issue writer](../../../scripts/orch/issue.py)
- [Closure and retry gaps](../../_meta/open-gaps.md)
