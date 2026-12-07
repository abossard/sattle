---
type: contract
status: verified
accuracy: 98
confidence: 95
assessed_at: 2026-12-07
assessment_basis: "Launcher, finish checker, harness, lifecycle state machine, and lifecycle tests define this cluster."
---

# Execution objects

One job: define the places and state records that hold an active worker.

## Inputs

- Reference (every run): `../../../scripts/orch/start-worker.sh`
- Reference (every run): `../../../scripts/orch/finish-worker.py`
- Reference (every run): `../../../scripts/orch/lifecycle.py`

## Process

1. Separate the worker worktree from the pane and the worker session.
2. Name the checks that bind them together.
3. State the owner of each state record.

## Outputs

- cards for the worktree, worker session, pane, issue brief, agent mail, Freehand harness, legacy harness, and handoff controller

## Check

A new reader can name the separate objects that prove launch, state, and exit. No single object proves all three.
