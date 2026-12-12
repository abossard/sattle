---
type: contract
status: verified
accuracy: 96
confidence: 92
assessed_at: 2026-12-07
assessment_basis: "Proof, verdict, CI, review, and test contracts provide independent evidence at different gates."
---

# Assurance objects

One job: define the records that support a pass or fail decision.

## Inputs

- Reference (every run): `../../../scripts/orch/run-logged.sh`
- Reference (every run): `../../../docs/agents/briefs/reviewer.md`
- Reference (every run): `../../../.github/workflows/ci.yml`

## Process

1. Distinguish a local proof log, a review verdict, and a CI check.
2. State what each record proves.
3. State what each record does not prove.

## Outputs

- cards for proof logs, verdicts, CI checks, public text, the static review site, and the dated audit of session failures

## Check

A new reader does not accept a worker report, a pane state, or a passing test as proof of the whole issue.
