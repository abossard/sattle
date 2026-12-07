---
type: contract
status: verified
accuracy: 99
confidence: 98
assessed_at: 2026-12-07
assessment_basis: "The schema and language rules are explicit in the files in this folder."
---

# ICM rules

One job: define the closed schema, the score method, and the writing rules.

## Inputs

- Reference (every run): `schema.md`
- Reference (every run): `assessment.md`
- Reference (every run): `style.md`
- Reference (every run): `issue-review.md`
- Reference (every run): `open-gaps.md`

## Process

1. Read this contract before you add a card.
2. Use only the node types in `schema.md`.
3. Score each part with the method in `assessment.md`.
4. Apply `style.md` to every sentence that a person can read.

Open [assessment.md](assessment.md) for scores and [style.md](style.md) for writing.

## Outputs

- `schema.md`
- `assessment.md`
- `style.md`
- `issue-review.md`
- `issue-review.csv`
- `snapshot.json`

## Check

`_tools/check_icm.py` rejects an unknown type or a score outside the range 0 to 100. A person checks that each score basis states the evidence.
