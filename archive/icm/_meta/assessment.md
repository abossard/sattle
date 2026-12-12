---
type: reference
status: verified
accuracy: 96
confidence: 94
assessed_at: 2026-12-07
assessment_basis: "Scores are based on direct source inspection, deterministic inventories, link checks, and the independent review listed in snapshot.json."
---

# Accuracy and confidence method

This file scores each ICM folder and each major part.

## Meaning

Accuracy answers, "How well does this part match its cited source?"

Confidence answers, "How well do the available sources support the result?"

Use 100 only when a script copied a fact from a source without interpretation. Lower the score when the part classifies, infers, or resolves competing evidence.

## Folder and part scores

| Path | Part | Accuracy | Confidence | Basis |
|---|---|---:|---:|---|
| `icm/` | routing and form | 98 | 94 | matches the installed system-map method and the repository process sources |
| `_meta/` | schema and score rules | 99 | 98 | rules are explicit and checked by script |
| `_templates/` | card shapes | 99 | 98 | copied from the pinned ICM skill and changed to match this deployment |
| `_tools/` | generated checks | 99 | 97 | standard-library tools plus direct fixture checks |
| `objects/` | durable process nouns | 96 | 92 | current code and contracts cite each claim |
| `objects/coordination/` | issue, criterion, and decision cards | 97 | 93 | GitHub flow and issue writer agree |
| `objects/execution/` | worktree, worker, pane, and session cards | 98 | 95 | launch, finish, and lifecycle tests agree |
| `objects/assurance/` | proof, review, CI, and verdict cards | 96 | 92 | tests and workflow files support the claims |
| `objects/knowledge/` | skill and code-index cards | 94 | 90 | some local-index behavior needs an installed tool to run |
| `objects/delivery/` | branch, PR, merge, and release cards | 97 | 93 | GitHub flow and CI define the path |
| `processes/` | real process movements | 96 | 93 | each movement has executable or contractual evidence |
| `effects/` | impact on the next part | 94 | 90 | impact is checked from callers, scripts, and tests |
| `sources/` | source catalogs | 99 | 97 | inventories cover repository files and all issues |
| `sources/github/` | issue inventory | 99 | 99 | GitHub metadata is copied for all 214 issues and classifications are reviewed |
| `sources/repository/` | file inventory | 99 | 97 | Git paths are copied from the worktree and classifications use calibrated rules |
| `../.agents/skills/icm-architect/` | installed skill | 100 | 100 | installer hash and pinned source commit match the lock |
| `../skills-lock.json` | skill lock | 100 | 100 | the installer wrote the source, commit, path, and computed hash |
| `../CLAUDE.md` | map route | 99 | 98 | the route points to the checked ICM entry |

Scores on cards can be different. Their frontmatter states the local score and its basis.
