---
type: process
status: verified
universe: live
description: Build and test engine and canvas code on each PR and on main.
consumes: ["../objects/delivery/pull-request.md"]
produces: ["../objects/assurance/ci-check.md"]
accuracy: 97
confidence: 99
assessed_at: 2026-12-07
assessment_basis: "The current ci.yml workflow gives the complete trigger and command list."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: ".github/workflows/ci.yml:1-46"
---

# Run default CI

Run the clean default build and test jobs for a PR or a push to `main`.

## Input -> Movement -> Output

The input is a repository ref. The workflow builds and tests the engine and canvas. The output is the CI check and test artifacts.

## Why this shape

A clean runner checks the locked dependencies and the current source without local caches.

## Steps

1. Run on every PR and on every push to `main`.
2. Build the engine in Release mode.
3. Run the default Release tests for the engine without a rebuild.
4. Upload the result file for the engine even if the test fails.
5. Install the canvas packages with `npm ci`.
6. Run the type check for canvas.
7. Run the test command for canvas.

## If you change this

- **Hits:** pull request gates, action versions, build tools, test categories, and artifacts.
- **Does not hit:** `heavy.yml`. D37 forbids heavy runs. `ci.yml` covers only `engine/` and `canvas/`.
- **Does not hit:** `scripts/orch/`. The default CI workflow does not run the tests for orchestration scripts.

## Surfaces

| Surface | Role |
|---|---|
| GitHub Actions | runs the workflow |
| Engine | builds and tests |
| Canvas | type-checks and tests |
| Orchestrator | waits for the PR check |

## See

Citation: `.github/workflows/ci.yml:1-46`

- Objects: [CI check](../objects/assurance/ci-check.md), [PR](../objects/delivery/pull-request.md)
- Source: [default CI](../../.github/workflows/ci.yml)
- Source: [heavy tests](../../.github/workflows/heavy.yml)
- [Heavy-test and CI gaps](../_meta/open-gaps.md)
