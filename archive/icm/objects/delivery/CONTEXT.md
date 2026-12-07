---
type: contract
status: verified
accuracy: 97
confidence: 93
assessed_at: 2026-12-07
assessment_basis: "The GitHub flow, launcher, review brief, and workflows define the branch-to-merge path."
---

# Delivery objects

One job: define the branch and pull request records that move a change to `main`.

## Inputs

- Reference (every run): `../../../docs/agents/github-flow.md`
- Reference (every run): `../../../.github/workflows/ci.yml`
- Reference (every run): `../../../docs/agents/briefs/reviewer.md`

## Process

1. Name the branch, PR, check, review, and merge objects.
2. State the required order.
3. Link each object to its owner.

## Outputs

- cards for the issue branch, pull request, and merge release

## Check

A new reader can state why a worker can push a branch but cannot merge the pull request.
