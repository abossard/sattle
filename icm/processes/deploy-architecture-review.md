---
type: process
status: verified
universe: live
description: Check and optionally deploy the architecture review after selected source changes.
consumes: ["../objects/assurance/architecture-review-site.md", "../objects/delivery/merge-release.md"]
produces: ["../objects/assurance/architecture-review-site.md"]
accuracy: 99
confidence: 99
assessed_at: 2026-12-07
assessment_basis: "The current architecture-review-pages.yml workflow gives the complete trigger, build check, and optional deployment rule."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: ".github/workflows/architecture-review-pages.yml:1-54"
---

# Deploy the architecture review

Build the architecture review and deploy it only when the required secrets exist.

## Input -> Movement -> Output

The input is a `main` commit that changes one configured source path. The workflow checks and builds the site. The output is a Cloudflare deployment or an explicit notice that deployment was skipped.

## Why this shape

The build check always verifies the review. The deployment step does not fail a public build when Cloudflare secrets are absent.

## Steps

1. Run on a manual dispatch or on a push to `main` that changes a configured path.
2. Install the locked Node packages.
3. Run the check for the architecture review.
4. Check for the Cloudflare token and account ID.
5. Stop with a notice if either secret is absent.
6. Deploy the `dist` directory when both secrets exist.

## If you change this

- **Hits:** the site check, the `dist` build, the publication notice, and the optional Cloudflare deployment.
- **Does not hit:** the default CI workflow for a PR.

## Surfaces

| Surface | Role |
|---|---|
| GitHub Actions | checks and deploys |
| Cloudflare | hosts the optional deployment |
| Maintainer | supplies deployment secrets |

## See

Citation: `.github/workflows/architecture-review-pages.yml:1-54`

- Objects: [merge release](../objects/delivery/merge-release.md)
- Objects: [site for the architecture review](../objects/assurance/architecture-review-site.md)
- Source: [architecture review workflow](../../.github/workflows/architecture-review-pages.yml)
