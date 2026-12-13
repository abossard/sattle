---
type: contract
status: verified
accuracy: 94
confidence: 90
assessed_at: 2026-12-07
assessment_basis: "The project rules describe code lookup. The skill lock records the sources of installed skills."
---

# Knowledge objects

One job: define the rule sets and lookup systems that guide work.

## Inputs

- Reference (every run): `../../../CLAUDE.md`
- Reference (every run): `../../../skills-lock.json`

## Process

1. Separate a project rule from an agent skill.
2. Check search results against the source at the cited commit.
3. State the installed source and the source path.

## Outputs

- cards for project rules, vocabulary, skills, and code lookup

## Check

A new reader can find the rule owner and verify a search result.
