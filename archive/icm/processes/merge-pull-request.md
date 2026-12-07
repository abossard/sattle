---
type: process
status: verified
universe: live
description: Squash merge a passing PR, confirm the issue state, and start worker release.
consumes: ["../objects/delivery/pull-request.md", "../objects/assurance/ci-check.md", "../objects/assurance/review-verdict.md"]
produces: ["../objects/delivery/merge-release.md", "../objects/coordination/issue.md"]
accuracy: 99
confidence: 96
assessed_at: 2026-12-07
assessment_basis: "The GitHub flow and orchestrator rules require passing CI and a passing independent review before squash merge."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "docs/agents/github-flow.md:1-11"
---

# Merge the pull request

Squash merge a passing PR, then confirm the issue state and start worker release.

## Input -> Movement -> Output

The input is a final PR head with passing CI and a passing independent review. The process squash merges the PR. The output is the `main` merge commit and a recorded issue state.

## Why this shape

The same final head controls both automated and human evidence.

## Steps

1. Check CI at the final PR head.
2. Check the independent verdict at the same head.
3. If either gate is pending or failed, stop.
4. Squash merge the PR as the orchestrator.
5. Confirm that `main` contains the merge.
6. Confirm the issue state. Do not use closure alone as merge proof.
7. Record the known conflict between `issue.py` criterion closure and PR closure through `Closes #N`.
8. Keep proof with the issue.
9. Do not let the worker merge the PR.

## If you change this

- **Hits:** PR merge, issue closure, card stage, branch tip, and worker reuse.
- **Does not hit:** a separate release package. A merge to `main` triggers only the configured repository jobs.

## Surfaces

| Surface | Role |
|---|---|
| Orchestrator | checks and merges |
| GitHub | merges and closes |
| CI | supplies the automated gate |
| Independent reviewer | supplies the review gate |

## See

Citation: `docs/agents/github-flow.md:1-11`

- Objects: [PR](../objects/delivery/pull-request.md), [CI](../objects/assurance/ci-check.md), [verdict](../objects/assurance/review-verdict.md)
- Source: [GitHub flow](../../docs/agents/github-flow.md)
- Source: [orchestrator rules](../../docs/agents/briefs/orchestrator.md)
