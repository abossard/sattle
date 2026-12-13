---
type: object
cluster: knowledge
universe: live
status: verified
entity: CLAUDE.md
description: Git searches for declarations, callers, change history and focused tests at a named commit.
accuracy: 94
confidence: 88
assessed_at: 2026-12-12
assessment_basis: "The project now uses the Git fallback from the original lookup procedure. The declaration, implementation and test were checked at the same commit."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "CLAUDE.md:9-11"
---

# Code lookup

Search a specific Git revision to locate a declaration, its callers and a focused test.

## Why this shape

The worker branch and the review commit can differ. Naming the commit makes a search repeatable from either checkout.

## Shape

- Search with `git grep -n GraphSource HEAD -- canvas/src/source`. Read the interface in `types.ts` and its implementation in `static.ts`.
- Locate the patch-order test with `git grep -n 'patches apply in order' HEAD -- canvas/tests`. Check what the assertion covers.
- For a review, replace `HEAD` with the PR commit. Use `git show <commit>:<path>` to read the full file.
- Use `git log -- <path>` to find a change. Check its linked issue for the decision.
- A #229 code-shape result uses the same named commits and settings for the before and after reads.
- A worker checks generated extraction plans for semantics. The worker does not copy a plan as proof.

## Connected to

- **owns:** the path from a symbol to its callers and tests
- **owned-by:** the project rules for code lookup
- **joins:** [project rule](project-rule.md), [worker session](../execution/worker-session.md)
- **looks-like-but-is-not:** source proof or a public issue decision

## If you change this

- **Hits:** search commands, worker and reviewer lookup steps, and focused test selection.
- **Does not hit:** the source tree. A search result does not authorize an implementation change.

## Surfaces

| Surface | Role |
|---|---|
| Worker | traces a declaration to a caller and test |
| Reviewer | checks the cited path at the PR head |

## See

Citation: `CLAUDE.md:9-11`

- [Project lookup rules](../../../CLAUDE.md#code-lookup)
- [Worker skill](../../../.agents/skills/sattle-work/SKILL.md)
- [Reviewer rules](../../../docs/agents/briefs/reviewer.md)
- [Code-shape issue](https://github.com/abossard/sattle/issues/229)
- [Privacy checks](../../_meta/open-gaps.md)
