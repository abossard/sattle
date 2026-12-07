---
type: object
cluster: assurance
universe: live
status: verified
entity: architecture-review/
description: The static weekly report of the architecture review, separate from the removed live feedback dashboard.
accuracy: 97
confidence: 95
assessed_at: 2026-12-07
assessment_basis: "Issue 188 defines the static report decision. Open issue 154 still describes a removed live feedback product, and issue 200 records current provenance gaps."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: ".github/workflows/architecture-review-pages.yml:1-54"
---

# Site for the architecture review

This site is a static report for the architecture review. It explains one reviewed week.

## Why this shape

Issue 188 removed the live issue reader, score engine, feedback form, and server function. The current tree is a checked static product.

## Shape

- `architecture-review/` owns the static weekly report.
- The workflow runs the local `npm run check`.
- Cloudflare deployment stops with a notice when the required secrets are absent.
- Open issue 154 describes the old live feedback product. That product is a ghost on the mapped commit.
- Open issue 200 records questions about some provenance labels in the static report.

## Connected to

- **owns:** the static review artifacts
- **owned-by:** the repository and issue 188
- **joins:** [CI check](ci-check.md), [merge release](../delivery/merge-release.md), [public text](public-text.md)
- **looks-like-but-is-not:** a live GitHub feedback dashboard

## If you change this

- **Hits:** the review UI, evidence files, build check, page deployment, and provenance claims.
- **Does not hit:** the default engine and canvas CI job unless the changed source enters that workflow.

## Surfaces

| Surface | Role |
|---|---|
| Repository | stores the static source and evidence |
| GitHub Actions | checks and optionally deploys |
| Reviewer | checks that displayed figures cite the source |

## See

Citation: `.github/workflows/architecture-review-pages.yml:1-54`

- [Static review decision](https://github.com/abossard/sattle/issues/188)
- [Parked dashboard issue](https://github.com/abossard/sattle/issues/154)
- [Provenance issue](https://github.com/abossard/sattle/issues/200)
- [Deployment workflow](../../../.github/workflows/architecture-review-pages.yml)
