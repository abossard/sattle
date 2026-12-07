---
type: contract
status: verified
accuracy: 97
confidence: 93
assessed_at: 2026-12-07
assessment_basis: "Issue, criterion, and decision behavior comes from issue.py, the worker contracts, and the issue ledger."
---

# Coordination objects

One job: define the records that assign work and state which decisions control it.

## Inputs

- Reference (every run): `../../_meta/schema.md`
- Reference (every run): `../../../docs/agents/github-flow.md`
- Reference (every run): `../../../scripts/orch/issue.py`

## Process

1. Distinguish an issue, a criterion, a decision, and an issue card.
2. State the current owner of each object.
3. Link to the current process source.

## Outputs

- cards for the issue, criterion, decision, issue card, and orchestrator state

## Check

A new reader can identify which object a worker can edit and which object a worker cannot edit.
