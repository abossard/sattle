---
type: process
status: verified
universe: live
description: Remove private local data from issue, PR, comment, and handover text before publication.
consumes: ["../objects/assurance/public-text.md", "../objects/assurance/proof-log.md"]
produces: ["../objects/assurance/public-text.md"]
accuracy: 96
confidence: 92
assessed_at: 2026-12-07
assessment_basis: "Issue.py performs selected literal scans. Worker rules require a manual public-data check and define what stays local."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "scripts/orch/issue.py:1-167"
---

# Check public text

Check text for private data before the text enters GitHub.

## Input -> Movement -> Output

The input is a draft issue, comment, PR, verdict, or handover. The process removes private local data and checks the terms. The output is text that is safe to publish.

## Why this shape

The automatic scan handles only selected literal patterns. A model or a person can still add a private path, transcript, or identifier.

## Steps

1. Keep briefs, raw logs, transcripts, IDs, and model output in ignored local paths.
2. Run issue text through `issue.py` so that its selected pattern scan can run.
3. Check PR text and changed files manually. The issue writer does not scan pull requests.
4. Remove secrets, addresses, local paths, private identifiers, transcripts, and model attribution.
5. Use ASD-STE100 English and the terms in the project glossary.
6. Remove contributor names, full session IDs, model names, cloud resource names, local paths, and raw outputs.
7. Keep the scrub salt, raw capture, resource map, local cloud state, index response, trace, and transcript local.
8. Check screenshots for private identifiers before publication.
9. Publish only the result, criterion, check, and source link that another session needs.

## If you change this

- **Hits:** issue writes, comments, handovers, PR text, worker rules, and privacy patterns.
- **Does not hit:** the code check. A privacy pass and a criterion pass are separate checks.

## Surfaces

| Surface | Role |
|---|---|
| Worker | drafts and checks public text |
| `issue.py` | blocks selected literal patterns |
| Orchestrator | checks process-level publication |

## See

Citation: `scripts/orch/issue.py:1-167`

- Objects: [public text](../objects/assurance/public-text.md), [proof log](../objects/assurance/proof-log.md)
- Source: [issue writer](../../scripts/orch/issue.py)
- Source: [worker rules](../../docs/agents/briefs/common.md)
