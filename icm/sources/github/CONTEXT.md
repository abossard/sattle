---
type: contract
status: verified
accuracy: 99
confidence: 99
assessed_at: 2026-12-07
assessment_basis: "The ledger copies metadata for every issue from the all-state GitHub query."
---

# GitHub issue ledger

One job: account for every open issue and closed issue.

## Inputs

- Reference (method): `../../_meta/issue-review.md`
- Reference (summary): `../../_meta/snapshot.json`
- Reference (every run): `../../_meta/assessment.md`

Do NOT load: `issues.csv` or `../../_meta/issue-review.csv` into an agent context. Query one named issue number with a script.

## Process

1. Run the snapshot tool with `gh issue list --state all`.
2. Keep one row per issue.
3. Query the reviewed classification for the named issue from `_meta/issue-review.csv`.
4. Link cards to issue URLs. Do not copy full issue conversations here.

## Outputs

- `issues.csv`
- `_index.md`

## Check

The 2026-12-07 snapshot contains 214 issues: 15 direct, 70 related, and 129 domain-only. The issue numbers are unique. Open and closed states both appear.
