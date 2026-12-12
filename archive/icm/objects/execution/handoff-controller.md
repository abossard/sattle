---
type: object
cluster: execution
universe: ghost
status: verified
entity: GitHub issue 227
description: A proposed single-owner controller that resumes safe approved work after a bounded handoff event.
accuracy: 98
confidence: 98
assessed_at: 2026-12-07
assessment_basis: "Issue 227 specifies the object. No matching tracked implementation exists at the mapped commit."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "scripts/orch/inbox.sh:1-27"
---

# Handoff controller

The handoff controller is a proposed single-owner process for approved worker transfers.

## Why this shape

An approved handoff can stall when one pane exits and no person requests status.

## Shape

- Issue 227 specifies the controller.
- The controller should read live board, PR, pane, and result state.
- The controller should start at most one approved successor.
- The controller should emit at most one blocker for a missing decision.
- The controller should stop its owned waiters when the handoff ends.
- No matching implementation exists on the mapped commit.

## Connected to

- **owns:** the proposed handoff event
- **owned-by:** the orchestrator process
- **joins:** [agent mail](agent-mail.md), [pane](pane.md), [issue card](../coordination/issue-card.md)
- **looks-like-but-is-not:** `inbox.sh`, which only reads mail

## If you change this

- **Hits:** issue 227, checks of pane results, merge checks, and future resume tests.
- **Does not hit:** current worker launch until a tracked implementation connects the controller.

## Surfaces

| Surface | Role |
|---|---|
| Future controller | follows one named handoff |
| Person | supplies an approval or a missing decision |
| Current inbox | reads messages but does not own the handoff |

## See

Citation: `scripts/orch/inbox.sh:1-27`

- [Handoff controller issue](https://github.com/abossard/sattle/issues/227)
- [Inbox](../../../scripts/orch/inbox.sh)
- [Finish checker](../../../scripts/orch/finish-worker.py)
