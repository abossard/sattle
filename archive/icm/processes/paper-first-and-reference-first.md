---
type: process
status: verified
universe: live
description: Extend the paper and its checked reference before the engine implements a new or changed concept.
consumes: ["../objects/knowledge/approved-vocabulary.md", "../objects/coordination/decision.md", "../objects/coordination/acceptance-criterion.md"]
produces: ["../objects/knowledge/project-rule.md", "../objects/assurance/proof-log.md"]
accuracy: 96
confidence: 94
assessed_at: 2026-12-07
assessment_basis: "Issues 2, 8, 122, 172, 180, 182, and 185 apply the paper-first and Reference First sequence."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "docs/agents/briefs/common.md:1-46"
---

# Check the paper and the reference first

Extend the paper and its checked reference before the engine implements a new or changed concept.

## Input -> Movement -> Output

The input is a concept gap, semantic defect, or architecture question. The process writes a plain design note, updates the paper, and builds an independent reference. The output is reviewed evidence for the engine change.

## Why this shape

An engine session that writes its own reference can copy the same defect into the test. A paper decision also needs a check before code makes the choice hard to change.

## Steps

1. Write a plain design note when the architecture changes.
2. Run the stop-slop check on the design note. Complete two plain-language reviews before owner approval.
3. Update the paper first if a use case exposes a concept gap.
4. Keep each core chapter of the paper at or below 150 lines. Keep the required short summary and top diagram.
5. Keep Chapter 7 fixed unless its owning issue changes that rule.
6. Use two review passes by a referee for a paper change.
7. Keep each hypothesis and benchmark claim only when a recorded run supports it.
8. Use dark-mode Mermaid 11 with no custom colors for the required diagrams.
9. Ask a session that does not work on the engine to write the test reference from the reviewed paper.
10. Ask a separate review session to check the reference.
11. When the engine does not yet pass a test case, record that expected failure with a D entry.
12. Change the engine only after the paper and reference checks pass.
13. Update the use case after the engine change.

## If you change this

- **Hits:** the paper, glossary, reference tests, engine tests, use-case tests, and review scope.
- **Does not hit:** a local bug that the existing paper and reference already define.

## Surfaces

| Surface | Role |
|---|---|
| Author | updates the paper and design note |
| Reference writer | writes the independent check |
| Separate reviewer | checks the reference |
| Engine worker | consumes the approved reference |

## See

Citation: `docs/agents/briefs/common.md:1-46`

- Objects: [vocabulary](../objects/knowledge/approved-vocabulary.md), [decision](../objects/coordination/decision.md), [proof](../objects/assurance/proof-log.md)
- Source: [paper-first issue](https://github.com/abossard/sattle/issues/2)
- Source: [design-note issue](https://github.com/abossard/sattle/issues/182)
- Source: [reference-first example](https://github.com/abossard/sattle/issues/172)
- Source: [evidence rule for the paper](https://github.com/abossard/sattle/issues/50)
- Source: [diagram rule](https://github.com/abossard/sattle/issues/52)
