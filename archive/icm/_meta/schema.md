---
type: reference
status: verified
accuracy: 99
confidence: 98
assessed_at: 2026-12-07
assessment_basis: "The schema matches the installed ICM system-map form and the source ledger added for this repository."
---

# ICM schema

This file defines the closed set of ICM parts.

## Node types

| `type:` | Lives at | Job |
|---|---|---|
| `catalog` | `AGENTS.md` and `_index.md` | route to one part |
| `contract` | `CONTEXT.md` and form rules | state inputs, process, outputs, and one check |
| `reference` | `_meta/`, a linked rule, or a score record | constrain each run |
| `object` | `objects/<cluster>/` | describe one durable noun and its first-order impact |
| `process` | `processes/` | describe one real movement |
| `source` | `sources/` | record complete evidence coverage |
| `template` | `_templates/` | give a new card the standard shape |
| `tool` | `_tools/` | build or check the map |

## Required frontmatter

Every Markdown part has these fields:

```yaml
type:
status:
accuracy:
confidence:
assessed_at:
assessment_basis:
```

Object cards also have `cluster:`, `universe:`, `entity:`, `revision:`, and `citation:`.

Process cards also have `universe:`, `consumes:`, `produces:`, `revision:`, and `citation:`.

## Scores

`accuracy` is an integer from 0 to 100. It states how closely the part matches the cited source.

`confidence` is an integer from 0 to 100. It states how complete and stable the supporting evidence is.

These scores are review aids. They are not statistical probabilities.

## Status

- `verified`: current evidence supports the part.
- `stale`: the source changed or the claim has an open conflict.
- `generated`: a checked script wrote the file.
- `stub`: the part is not ready for use.

## Naming

Use kebab-case for every file and folder. Use one root `AGENTS.md` in `icm/`.

## Links

Use relative links. One home owns each fact. A card links to the source. It does not copy the full source.
