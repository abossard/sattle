---
type: contract
status: verified
accuracy: 94
confidence: 90
assessed_at: 2026-12-07
assessment_basis: "Rows summarize direct callers, contracts, and tests. The independent review checks the first-order scope."
---

# Change effects

One job: route a change to the cards that can change.

## Inputs

- Reference (every run): `../objects/_index.md`
- Reference (every run): `../processes/_index.md`
- Reference (this snapshot): `../_meta/snapshot.json`

Do NOT load: the full CSV ledgers. Query the source folder for one path or one issue.

## Process

1. Find the changed object or process.
2. Open the listed cards.
3. Follow the first-order paths on those cards.
4. Add a row only when a real source change creates a new route.

## Outputs

- one impact route for each shared process part

## Check

A new reader follows a row to the first cards that can change. The row does not copy the full chain of downstream changes.

## Route by change

| If you change | Open first | Also check |
|---|---|---|
| issue or criterion text | [issue](../objects/coordination/issue.md), [criterion](../objects/coordination/acceptance-criterion.md) | issue writer, worker brief, and review brief |
| global process state or a D entry | [orchestrator state](../objects/coordination/orchestrator-state.md), [decision](../objects/coordination/decision.md) | launch, review, merge, and the known `D37` conflict |
| lifecycle states or events | [issue card](../objects/coordination/issue-card.md), [pane](../objects/execution/pane.md) | launch, finish, harness, and lifecycle tests |
| a rule for worker launch | [worktree](../objects/execution/fixed-worktree.md), [session](../objects/execution/worker-session.md) | trust, branch, card, brief, and reuse checks |
| a harness, hook, or rule for the command guard | [Freehand harness](../objects/execution/freehand-harness.md), [pane](../objects/execution/pane.md) | native results, pane reports, command checks, and copies of user-installed hooks |
| a finish or release rule | [pane](../objects/execution/pane.md), [merge release](../objects/delivery/merge-release.md) | result, exit event, process group, open files, and card |
| a proof rule | [proof log](../objects/assurance/proof-log.md), [verdict](../objects/assurance/review-verdict.md) | logger, worker brief, and reviewer brief |
| public text or a privacy pattern | [public text](../objects/assurance/public-text.md) | issue writer, worker rules, PR text, and comments |
| the weekly review site or a provenance claim | [architecture review site](../objects/assurance/architecture-review-site.md) | static evidence, build check, and deployment notice |
| a skill or rule file | [project rule](../objects/knowledge/project-rule.md), [skill](../objects/knowledge/project-skill.md) | trust check for the exact worktree and the agent entry |
| a term or glossary entry | [approved vocabulary](../objects/knowledge/approved-vocabulary.md) | public text, process cards, and the glossary |
| the index or a search result | [code index](../objects/knowledge/code-index.md) | the named source commit, branch caller, and focused test |
| a mail or handoff rule | [agent mail](../objects/execution/agent-mail.md), [handoff controller](../objects/execution/handoff-controller.md) | inbox lock, expected commit, pane owner, and issue card |
| a branch or PR object | [issue branch](../objects/delivery/issue-branch.md), [pull request](../objects/delivery/pull-request.md) | push guard, CI, independent review, and merge tip |
| a brief or worker handover | [issue brief](../objects/execution/issue-brief.md), [handoff controller](../objects/execution/handoff-controller.md) | ignored local paths, card, pane, and context replacement |
| a legacy launch or audit source | [legacy harness](../objects/execution/legacy-harness.md), [audit of session failures](../objects/assurance/session-failure-audit.md) | current tracked rules and the named leftover path |
| a CI workflow | [CI check](../objects/assurance/ci-check.md) | GitHub flow, review gate, and changed test paths |
| an ICM card | [schema](../_meta/schema.md), [source ledgers](../sources/CONTEXT.md) | generated index, links, and score fields |

## Current limits

Open [known process gaps](../_meta/open-gaps.md) before a change to closure, retry, process ownership, command safety, or indexed search.

## Outside consumers

The map also affects copies and services outside the repository. These consumers cannot be found by an inward link scan.

- A person copies the reviewed harness manifest and hooks into user configuration.
- A local Repowise service reads its own index and configuration.
- Historical board helpers read issue and pane state outside the repository.
- GitHub Pages consumes the learning package.
- The `sattle-architecture-review` Cloudflare project consumes the static review build when deployment secrets exist.
