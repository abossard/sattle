---
type: contract
status: verified
accuracy: 99
confidence: 98
assessed_at: 2026-12-07
assessment_basis: "The templates are copied from the pinned icm-architect skill and include the required assessment fields."
---

# Card templates

One job: give each new card the same shape.

## Inputs

- Reference (every run): `object.md`
- Reference (every run): `process.md`
- Reference (every run): `../_meta/schema.md`

## Process

1. Copy the correct template to the correct folder.
2. Replace every placeholder.
3. Add source links, impact, accuracy, and confidence.
4. Do not leave `status: stub`.

## Outputs

- one object card
- one process card

## Check

`_tools/check_icm.py` rejects a missing required section and an invalid score.
