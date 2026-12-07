---
type: object
cluster: knowledge
universe: live
status: verified
entity: CLAUDE.md
description: A repository-level rule that every current Sattle worker must apply.
accuracy: 98
confidence: 96
assessed_at: 2026-12-07
assessment_basis: "CLAUDE.md, docs/agents, and decisions in the issue ledger define the durable project rules."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "CLAUDE.md:1-24"
---

# Project rule

A project rule is a repository-level instruction that controls Sattle work.

## Why this shape

One current rule file keeps workers and reviewers from acting on private memory or stale prose.

## Shape

- `CLAUDE.md` owns the design rules.
- `CLAUDE.md` also holds stale model and skill guidance. The record in `_meta/open-gaps.md` names that drift.
- `docs/agents/` owns the worker, review, GitHub, and harness contracts.
- Issue D entries own choices that change or qualify a rule.
- A skill routes to detailed rules when a task needs them.

## Connected to

- **owns:** design and process constraints
- **owned-by:** the repository at the tested commit
- **joins:** [project skill](project-skill.md), [decision](../coordination/decision.md)
- **looks-like-but-is-not:** an agent response or a local session transcript

## If you change this

- **Hits:** worker prompts, reviewer scope, launch checks, documentation, and tests that encode the rule.
- **Does not hit:** a source file that only cites the rule unless its behavior also changes.

## Surfaces

| Surface | Role |
|---|---|
| Worker | reads and applies the current rules |
| Reviewer | checks that the change follows the rules |
| Orchestrator | checks that the brief uses the current rules |

## See

Citation: `CLAUDE.md:1-24`

- [Project rules](../../../CLAUDE.md)
- [Agent contracts](../../../docs/agents/github-flow.md)
- [Decision ledger](https://github.com/abossard/sattle/issues/122)
- [Open model and skill gaps](../../_meta/open-gaps.md)
