---
type: contract
status: verified
accuracy: 99
confidence: 97
assessed_at: 2026-12-07
assessment_basis: "The source folder has a deterministic inventory of repository files and a complete inventory of GitHub issues in every state."
---

# Source ledgers

One job: prove coverage of the repository and GitHub issue sources.

## Inputs

- Reference (this snapshot): `../_meta/snapshot.json`
- Reference (every run): `../_meta/schema.md`

Do NOT load: the full CSV ledgers. Open a child index, then query one path or one issue.

## Process

1. Keep the Git source file in one place.
2. Keep the GitHub issue in GitHub.
3. Store only the path, link, metadata, classification, and scores here.
4. Use the inventories to prove complete coverage.

## Route by source

| If | Go to |
|---|---|
| a GitHub issue | [GitHub catalog](github/_index.md) and [GitHub contract](github/CONTEXT.md) |
| a repository file | [repository catalog](repository/_index.md) and [repository contract](repository/CONTEXT.md) |

## Outputs

- a ledger of repository files
- a GitHub issue ledger

## Check

`_tools/check_icm.py` compares the repository ledger with the worktree paths. It checks that the GitHub ledger has one row per issue and no duplicate issue number.
