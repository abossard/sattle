---
type: reference
status: verified
accuracy: 99
confidence: 97
assessed_at: 2026-12-07
assessment_basis: "A complete review read all 214 issues and all 663 comments. The issue metadata comes from GitHub, and the source links remain the one home for each fact."
---

# Complete issue review

This review classifies every GitHub issue. It includes open and closed issues.

## Coverage

| Class | Count | Meaning |
|---|---:|---|
| direct | 15 | the issue defines or changes the operational process |
| related | 70 | the issue applies, tests, or documents an operational constraint |
| domain-only | 129 | the issue does not add a new operational process rule |

| Universe | Count | Meaning |
|---|---:|---|
| live | 102 | the evidence is current on the mapped commit |
| leftover | 68 | the evidence remains but a later source supersedes it |
| ghost | 44 | the evidence names parked, removed, or unbuilt work |

## Review rule

The review reads the issue body and all available comments. It does not infer a process rule from an issue label alone.

`issue-review.csv` owns the class, universe, accuracy, confidence, and review date for each issue. `sources/github/issues.csv` joins that review to current GitHub metadata.

Direct-process rows start at accuracy 99 because the cited issue owns the process. Related-process rows start at accuracy 96 because the issue applies a process inside product work. Domain-only rows start at accuracy 98 because the review found no new operational rule. Each row can have a lower confidence when the source remains incomplete.

## Privacy

The review file does not copy issue bodies or comments. It does not copy contributor names, session IDs, local paths, model names, or raw results. The issue URL stays the source.

## Check

`_tools/snapshot.py` stops if an issue lacks a review, if a state changed, or if the review has an extra issue. `_tools/check_icm.py` verifies one row for each of the 214 issues.
