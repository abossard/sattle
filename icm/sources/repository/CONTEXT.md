---
type: contract
status: verified
accuracy: 99
confidence: 97
assessed_at: 2026-12-07
assessment_basis: "The ledger copies every relevant path from Git and scores its process classification separately."
---

# Repository file ledger

One job: account for the files that can hold process knowledge.

## Inputs

- Reference (every run): `../../_meta/schema.md`
- Reference (summary): `../../_meta/snapshot.json`

Do NOT load: `files.csv` into an agent context. Query one named path with a script.

## Process

1. Read the tracked and visible untracked paths from Git.
2. Exclude `icm/` to avoid a self-reference.
3. Classify each path as `direct`, `related`, or `domain-only`.
4. Keep the source file as the one home for the content.

## Outputs

- `files.csv`
- `_index.md`

## Check

The file ledger covers every eligible repository path. The checker reports a missing or an extra path.
