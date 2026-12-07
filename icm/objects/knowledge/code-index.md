---
type: object
cluster: knowledge
universe: live
status: verified
entity: .agents/skills/repowise/SKILL.md
description: The local index that finds declarations, callers, decisions, and focused test leads.
accuracy: 94
confidence: 88
assessed_at: 2026-12-07
assessment_basis: "The Repowise contract is explicit. The index command was unavailable in the current environment, so no indexed result is treated as proof."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: ".agents/skills/repowise/SKILL.md:1-46"
---

# Code index

The code index is a local lookup service that points to declarations, callers, decisions, and focused tests.

## Why this shape

The index reduces the first search. It does not replace a read of the source at the tested commit.

## Shape

- The Repowise service indexes `main`, not the worker branch.
- A search result is a lead.
- A worker checks the result with Git and source at the current commit.
- A history result is not a decision.
- A #229 code-shape result uses the same named commits and settings for the before and after reads.
- A worker checks generated extraction plans for semantics. The worker does not copy a plan as proof.
- If the service is unavailable, Git search and the issue history are the fallback.
- The local index, server configuration, raw responses, and query data stay local.

## Connected to

- **owns:** ranked local leads
- **owned-by:** the local Freehand setup
- **joins:** [project rule](project-rule.md), [worker session](../execution/worker-session.md)
- **looks-like-but-is-not:** source proof or a public issue decision

## If you change this

- **Hits:** search commands, worker and reviewer lookup steps, and focused test selection.
- **Does not hit:** the source tree. An index result does not authorize an implementation change.

## Surfaces

| Surface | Role |
|---|---|
| Worker | asks for a declaration, caller, history, or test lead |
| Reviewer | checks a cited lead at the PR head |
| Repowise skill | defines the lookup and fallback route |

## See

Citation: `.agents/skills/repowise/SKILL.md:1-46`

- [Repowise skill](../../../.agents/skills/repowise/SKILL.md)
- [Worker skill](../../../.agents/skills/sattle-work/SKILL.md)
- [Reviewer rules](../../../docs/agents/briefs/reviewer.md)
- [Code-shape issue](https://github.com/abossard/sattle/issues/229)
- [Privacy and local-index gaps](../../_meta/open-gaps.md)
