---
type: object
cluster: assurance
universe: live
status: stale
entity: docs/agents/session-failures.md
description: A dated audit of failures in worker sessions and the controls that existed at its source commit.
accuracy: 98
confidence: 93
assessed_at: 2026-12-07
assessment_basis: "The audit gives an exact time range, source set, counts, controls, and limitations. Later files can supersede its missing-check claims."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "docs/agents/session-failures.md:1-21"
---

# Audit of session failures

The audit of session failures is a dated record of observed Sattle worker failures from 13 November to 3 December 2026.

## Why this shape

The audit separates observed events, lower-bound counts, proven controls, and missing checks. It does not treat silence or a worker report as proof.

## Shape

- The audit covers 472 local sessions in its stated scope.
- The rows count distinct sessions or records of provider errors.
- The document marks controls that exist on the cited commit.
- The document marks missing checks that can still exist.
- Later tests and issue decisions can replace an entry for a missing check.

## Connected to

- **owns:** the dated observation table and its stated limits
- **owned-by:** issue 220 and the audit source
- **joins:** [pane](../execution/pane.md), [proof log](proof-log.md), [merge release](../delivery/merge-release.md)
- **looks-like-but-is-not:** a live success report

## If you change this

- **Hits:** failure claims, current controls, tests that close a gap, and the audit issue.
- **Does not hit:** an unobserved session. Missing records do not prove success or failure.

## Surfaces

| Surface | Role |
|---|---|
| Audit author | records observed events and limits |
| Maintainer | checks current controls against the cited commit |
| Process cards | link to the current source, not to an audit count as proof |

## See

Citation: `docs/agents/session-failures.md:1-21`

- [Audit of session failures](../../../docs/agents/session-failures.md)
- [Audit issue](https://github.com/abossard/sattle/issues/220)
- [Missing controls](../../_meta/open-gaps.md)
