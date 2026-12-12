---
type: process
status: verified
universe: live
description: Build, test, package, and publish the Sattle learning site after a selected change reaches main.
consumes: ["../objects/delivery/merge-release.md"]
produces: ["../objects/delivery/merge-release.md"]
accuracy: 99
confidence: 98
assessed_at: 2026-12-07
assessment_basis: "The current pages.yml workflow contains the trigger, build, replay checks, package step, and deployment."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: ".github/workflows/pages.yml:1-62"
---

# Publish the learning site

Build, check, package, and publish the learning content after a selected change reaches `main`.

## Input -> Movement -> Output

The input is the current `main` commit and the recorded walkthrough commit. The workflow regenerates the guide, checks references and replays, and packages the site. The output is a GitHub Pages deployment.

## Why this shape

The site combines generated evidence, fixed replay sources, and the current learning package. The workflow checks them before deployment.

## Steps

1. Run after a push to `main` that changes a configured learning or packaging path.
2. Fetch the recorded walkthrough commit.
3. Install the GQL replay dependencies.
4. Regenerate the guide and design download.
5. Test the guide and source references.
6. Run the two recorded walkthrough checks.
7. Package the learning guides with the current source base.
8. Test GQL in the packaged replay.
9. Upload and publish the Pages artifact.

## If you change this

- **Hits:** site generation, recorded replay checks, package output, the Pages artifact, and publication.
- **Does not hit:** the PR CI gate unless the changed source also enters the default CI workflow.

## Surfaces

| Surface | Role |
|---|---|
| GitHub Actions | builds and publishes |
| Python and Node tools | generate and check the site |
| GitHub Pages | serves the final artifact |

## See

Citation: `.github/workflows/pages.yml:1-62`

- Objects: [merge release](../objects/delivery/merge-release.md)
- Source: [Pages workflow](../../.github/workflows/pages.yml)
- Source: [learning package script](../../scripts/package-learn.py)
