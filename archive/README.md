# Archive

These parts show how Sattle developed. They do not describe the present system. Start with the [README](../README.md).

## In this folder

| Part | Contents | Present part |
| --- | --- | --- |
| [GitHub issues](github/README.md) | The closed issues and their decisions | The [decisions](../DECISIONS.md) |

## In the Git history

We removed these parts from the tree on 22 December 2026. Each link shows the part at a public commit before the removal.

| Part | Contents | Present part |
| --- | --- | --- |
| [3D pond and first version of the 17 cases](https://github.com/abossard/sattle/tree/ff29755/engine/examples/rattle) | Two older games. Their scenes are in the [Canvas examples](https://github.com/abossard/sattle/tree/ff29755/canvas/examples/rattle). | The [town archive](../engine/examples/rattle/README.md) |
| [Graph projection atlas](https://github.com/abossard/sattle/tree/e202100/brainstorm/dist) | The first public site. It described a planned engine. | The [site](../site/index.html) |
| [Contract design](https://github.com/abossard/sattle/tree/e202100/brainstorm/contracts) | The first types, schemas and checks, before the engine | The [protocol](../engine/PROTOCOL.md) and the [core paper](../paper/core/README.md) |
| [Earlier paper](https://github.com/abossard/sattle/tree/e202100/paper) | Chapters 2 to 14, their glossary, the test logs and the research notes. They describe an engine with KQL rules. | The [paper](../paper/README.md) and the [core paper](../paper/core/README.md) |
| [Introduction to the paper](https://github.com/abossard/sattle/blob/2d03fa7/archive/paper/platform-observations.md) | The text of 15 December 2026 about platform observations | The [paper](../paper/README.md) |
| [Recorded walkthroughs](https://github.com/abossard/sattle/tree/e202100/docs/learn) | Films and guides that use earlier rules | The site and its games |
| [Data flow map](https://github.com/abossard/sattle/tree/e202100/docs/learn/data-flow) | One change in an earlier version of the engine | The [engine guide](../engine/README.md) |
| [Pictures for closed issues](https://github.com/abossard/sattle/tree/e202100/docs/evidence) and [pictures of Canvas](https://github.com/abossard/sattle/tree/e202100/docs/screenshots) | Canvas with older graphs and an older editor | The [Canvas guide](../canvas/README.md) |
| [Canvas product note](https://github.com/abossard/sattle/blob/e202100/canvas/PRODUCT.md) and [lessons with private records](https://github.com/abossard/sattle/tree/e202100/canvas/examples/developer-guide) | The first aims of Canvas. The lessons needed recordings that are not public. | The [Canvas guide](../canvas/README.md) |
| [Engine experiments](https://github.com/abossard/sattle/tree/e202100/engine/experiments) | Seven programs for a study of memory and speed | The [measurements](../engine/PERF.md) |
| [Health mirror](https://github.com/abossard/sattle/tree/e202100/lab/health-mirror) | A copy of a private Azure health model | The [comparison with Azure](../lab/health-model/README.md) |
| [Health policies](https://github.com/abossard/sattle/tree/e202100/lab/health-policy) | Rules and cases for one closed issue | The [kiln example](../engine/standard/README.md) |
| [Live demonstration](https://github.com/abossard/sattle/blob/e202100/lab/DEMO-LIVE.md) | Steps for a connection to a live cluster | The [lab](../lab/README.md) |
| [Flow discovery note](https://github.com/abossard/sattle/blob/e202100/docs/flow-discovery-and-ontology-coverage.md) | The conditions for four closed issues | The [standard projections](../engine/standard/README.md) |
| [GKQL migration note](https://github.com/abossard/sattle/blob/e202100/docs/gkql-migration.md) | A link to the closed issue for the change to GKQL | The [language page](../docs/gkql-conformance.md) |
| [Project recovery](https://github.com/abossard/sattle/tree/e202100/research/phase-0) | The inventory of 12 December 2026 and its review | The [evidence index](../EVIDENCE.md) |
| Reviews of the research: [first](https://github.com/abossard/sattle/blob/e202100/research/phase-1/audit.md) with its [corrections](https://github.com/abossard/sattle/blob/e202100/research/phase-1/follow-up.md), [second](https://github.com/abossard/sattle/blob/e202100/research/phase-2/audit.md) with a [Gemini review](https://github.com/abossard/sattle/blob/e202100/research/phase-2/neon.md), [third](https://github.com/abossard/sattle/blob/e202100/research/phase-3/audit.md) | Who checked which result, and what changed | The [evidence index](../EVIDENCE.md) |
| Work logs: [plan](https://github.com/abossard/sattle/blob/e202100/PLAN.md), [status](https://github.com/abossard/sattle/blob/e202100/STATUS.md), [evidence](https://github.com/abossard/sattle/blob/e202100/EVIDENCE.md), [decisions](https://github.com/abossard/sattle/blob/e202100/DECISIONS.md) and [charter](https://github.com/abossard/sattle/blob/e202100/CHARTER.md) | The complete text until 15 December 2026 | The pages with the same names |
| [Week review](https://github.com/abossard/sattle/tree/e202100/architecture-review) | A page about the work from 23 to 26 November | The site and its games |
| [Process map](https://github.com/abossard/sattle/tree/e202100/icm) | A map of the work with issues and workers | The [working agreement](../AGENTS.md) |
| [Worker instructions](https://github.com/abossard/sattle/tree/e202100/docs/agents) and [worker scripts](https://github.com/abossard/sattle/tree/e202100/scripts/orch) | The tools for the work with issues | The [working agreement](../AGENTS.md) |

## Which issue continued a closed issue

We closed 22 issues as "not planned" before we made the copy. Their last comments name the issues that continued the work. An arrow does not show that each test passed.

- 3 → 43, 119, 123. 37 → 38. 42 → 49. 55 → 130. 61 to 65 → 6.
- 73, 141, 143 and 145 → 142. The feed refresh of 143 and the work of 146 → 147. 74 → 50, or no more work. 99 → 122.
- 126 and 128 → 127, with the editor work → 130. 129 → 132, with the domain work → 142. 131 → the replay in 132. 156 → 155. 157 → 158.

The [history report](https://github.com/abossard/sattle/blob/e202100/research/phase-0/history.md#transfers-and-scope-left-open) also lists the 48 issues that were open at that time.
