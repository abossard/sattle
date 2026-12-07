---
type: object
cluster: assurance
universe: live
status: verified
entity: .github/workflows/ci.yml
description: The automated engine and canvas checks for a push or pull request.
accuracy: 99
confidence: 97
assessed_at: 2026-12-07
assessment_basis: "The checked workflow files define the current CI and the manual heavy-test command."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: ".github/workflows/ci.yml:1-46"
---

# CI check

A CI check is the GitHub Actions result for one push or pull request.

## Why this shape

The check gives one repeatable result from a clean runner. It does not replace the independent criterion review.

## Shape

- `ci.yml` runs on each PR and on pushes to `main`.
- The engine job builds and runs default Release tests.
- The canvas job installs locked packages, runs the type check, and runs the test command.
- `heavy.yml` offers manual `slow` and `all` dispatches, but current D37 policy does not allow a heavy run. The file is a leftover.
- The workflow does not run tests for `scripts/orch/`.
- Canvas `npm test` builds and serves the Release engine CLI. Canvas-only checks use `npx vitest run --project pure`.
- The orchestrator checks PR results with `gh pr checks PR`, not with `gh run watch --exit-status`.

## Connected to

- **owns:** clean-run build and test results
- **owned-by:** GitHub Actions
- **joins:** [pull request](../delivery/pull-request.md), [merge release](../delivery/merge-release.md)
- **looks-like-but-is-not:** [review verdict](review-verdict.md)

## If you change this

- **Hits:** the gate that permits a PR to merge, the engine Release build and default test job, and the canvas type-check and test job.
- **Does not hit:** the local proof-log format unless the worker contract also changes.

## Surfaces

| Surface | Role |
|---|---|
| GitHub Actions | runs the defined commands |
| Worker | checks the PR run |
| Orchestrator | requires passing CI before merge |
| Reviewer | judges criterion evidence separately |

## See

Citation: `.github/workflows/ci.yml:1-46`

- [Default CI](../../../.github/workflows/ci.yml)
- [Heavy tests](../../../.github/workflows/heavy.yml)
- [GitHub flow](../../../docs/agents/github-flow.md)
- [Process issue](https://github.com/abossard/sattle/issues/205)
- [Heavy-test and CI gaps](../../_meta/open-gaps.md)
