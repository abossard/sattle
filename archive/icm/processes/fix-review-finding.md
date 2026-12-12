---
type: process
status: verified
universe: live
description: Fix a blocking review finding on the same issue branch and repeat the required checks.
consumes: ["../objects/assurance/review-verdict.md", "../objects/delivery/issue-branch.md"]
produces: ["../objects/delivery/pull-request.md", "../objects/assurance/proof-log.md"]
accuracy: 97
confidence: 94
assessed_at: 2026-12-07
assessment_basis: "The GitHub flow and worker rules require fixes in the same PR and a new check of CI and review."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "docs/agents/github-flow.md:1-11"
---

# Fix a review finding

Fix a blocking finding on the same issue branch, then repeat the required checks.

## Input -> Movement -> Output

The input is a failing review verdict. The process fixes the named finding and records new proof. The output is the same PR at a new head.

## Why this shape

The PR and its criterion trail must show the correction. A new PR can detach the issue from the evidence.

## Steps

1. Match the finding to the criterion and the cited source.
2. Change only the affected paths.
3. Repeat the focused check and proof log.
4. Push the same `wip/N` branch.
5. Request CI and independent review at the new head.
6. Wait until CI and independent review pass.

## If you change this

- **Hits:** worker edits, proof, PR head, CI, and review.
- **Does not hit:** the criterion text unless the process accepts a separate D decision.

## Surfaces

| Surface | Role |
|---|---|
| Worker | fixes the finding |
| Reviewer | checks the new head |
| Orchestrator | waits for both gates |

## See

Citation: `docs/agents/github-flow.md:1-11`

- Objects: [verdict](../objects/assurance/review-verdict.md), [branch](../objects/delivery/issue-branch.md), [PR](../objects/delivery/pull-request.md)
- Source: [GitHub flow](../../docs/agents/github-flow.md)
- Source: [worker rules](../../docs/agents/briefs/common.md)
