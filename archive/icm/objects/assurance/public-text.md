---
type: object
cluster: assurance
universe: live
status: verified
entity: scripts/orch/issue.py
description: Text for a public issue, decision, verdict, PR, or handover after a privacy check.
accuracy: 97
confidence: 94
assessed_at: 2026-12-07
assessment_basis: "Issue.py checks text sent to issues for selected private patterns. Worker rules require a wider manual review before publication."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "scripts/orch/issue.py:1-167"
---

# Public text

Public text is the content that enters a public issue, comment, PR, or handover.

## Why this shape

The repository is public. A local worker can publish a private path, secret, raw log, transcript, address, or model detail by mistake.

## Shape

- `issue.py` rejects selected GUID, IP address, email, local path, Azure path, and lab-name patterns.
- The script scan is a guard, not a proof of complete privacy.
- The scan misses some local path forms. The committed source still contains one private-folder pattern that must move to local configuration.
- A full manual check covers public issues, comments, PR text, handovers, and screenshots.
- Worker rules keep briefs, logs, and raw results under ignored `tmp/`.
- The worker checks the staged diff and the PR text.
- Public text uses ASD-STE100 English and the project glossary terms.
- Public text excludes contributor names, local paths, transcripts, model attribution, and raw private data.
- A scrubbed lab output uses one scrub module and one gitignored salt for that output directory.
- Keep raw cloud captures local. Keep resource maps, cloud environment names, Repowise data, and session traces local too.
- A worker needs owner approval before a cloud cost run and keeps local cloud state out of Git.
- For lab tests under Node 24, name the test files explicitly. A package-wide default glob can skip tests.

## Connected to

- **owns:** the public wording and references
- **owned-by:** [GitHub issue](../coordination/issue.md) or [pull request](../delivery/pull-request.md)
- **joins:** [proof log](proof-log.md), [review verdict](review-verdict.md), [decision](../coordination/decision.md)
- **looks-like-but-is-not:** a local proof log or a private session transcript

## If you change this

- **Hits:** the issue writer, handover checks, PR text, comments, privacy patterns, and the worker check before publication.
- **Does not hit:** private local files unless a process also publishes their content.

## Surfaces

| Surface | Role |
|---|---|
| `issue.py` | scans selected issue and comment text |
| Worker | checks text that leaves the worktree |
| Reviewer | does not post public text in the review-only role |

## See

Citation: `scripts/orch/issue.py:1-167`

- [Issue writer](../../../scripts/orch/issue.py)
- [Worker rules](../../../docs/agents/briefs/common.md)
- [Orchestrator rules](../../../docs/agents/briefs/orchestrator.md)
- [Privacy gaps](../../_meta/open-gaps.md)
- [Scrub implementation](../../../lab/fixtures/scrub/core.mjs)
- [Lab scrubbing issue](https://github.com/abossard/sattle/issues/176)
