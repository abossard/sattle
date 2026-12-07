---
type: object
cluster: knowledge
universe: live
status: verified
entity: paper/glossary.md
description: The one vocabulary set for project, process, and plain technical terms.
accuracy: 94
confidence: 91
assessed_at: 2026-12-07
assessment_basis: "The glossary owns process terms and technical terms. The issue review found old domain terms in the same file, so the card marks that file as live with leftovers."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "paper/glossary.md:212-217"
---

# Approved vocabulary

The approved vocabulary is the term set that workers use in code, issues, PRs, and user-facing text.

## Why this shape

One term for one meaning keeps the map and the public record clear.

## Shape

- `paper/glossary.md` owns the project terms.
- Process terms include `Harness`, `Orchestrator`, `Worker`, `Skill`, and `Proof`.
- The worker rules require ASD-STE100 English in public text.
- The stop-slop skill checks selected hard-to-read constructions.
- The glossary still holds some superseded domain terms. Link to the current decision before you reuse one.

## Connected to

- **owns:** approved project terms
- **owned-by:** [project rule](project-rule.md)
- **joins:** [project skill](project-skill.md), [public text](../assurance/public-text.md)
- **looks-like-but-is-not:** a model-generated synonym

## If you change this

- **Hits:** docs, issue prose, PR prose, process cards, and terms in source comments.
- **Does not hit:** a code identifier until a separate code change renames it.

## Surfaces

| Surface | Role |
|---|---|
| Writer | uses the approved term |
| Reviewer | checks that a new term is necessary |
| Glossary | owns the definition |

## See

Citation: `paper/glossary.md:212-217`

- [Process terms in the glossary](../../../paper/glossary.md#L212-L217)
- Load only those lines for the process terms in this card.
- [Worker rules](../../../docs/agents/briefs/common.md)
- [ASD process issue](https://github.com/abossard/sattle/issues/209)
