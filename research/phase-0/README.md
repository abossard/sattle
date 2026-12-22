# Sattle recovery findings

**Baseline [5ea2db8](baseline.md) · 12 December 2026 · [Independent audit and corrections](audit.md)**

Sattle can turn observations into inspectable graph changes. On a small estate we reconstructed all 18 final structural snapshots from their edits. The operator's harder question is what those changes mean. In real test traffic, all 209 selected forwarded observations had a nearby ingress drop. A rule that calls forwarding a successful operation can be reproducible and wrong.

Start with the [network example](observations.md#one-network-event-has-several-observers), then follow [a different, synthetic event through the running engine](runtime.md#a-trace-with-a-known-stopping-point). The distinction matters. The first supplies counterevidence about a signal. The second demonstrates computation. They are not one continuous trace. No single recovered example met the entire charter.

## Four ways to read the findings

| Pillar | Strongest result | What prevents acceptance |
| --- | --- | --- |
| Pitch | A rule can lift observed endpoints into a service dependency and expose a policy result. [Trace](runtime.md) | The higher business mapping is authored. The green state measures a drop rule. The available lineage does not name the individual receipt. A newcomer could read it as a service guarantee. |
| White paper | [Conditional graph laws and exact limits](science.md), 42 numbered core results and [preserved scale data](runtime.md#scale-evidence) | Three executable challenges, two generations of claims, no validated tail estimate, incomplete independent oracle and no evidence yet of a novel general solution. |
| Playground | [Real engine, browser and policy previews](experience.md), working receiver correction and a public estate fixture | Different graph releases, a failed generator, a no-effect exercise and incomplete explanation. Production readiness, accessibility and independent newcomer outcomes unestablished. |
| Demo | [Real captures, controls and checkpoint comparisons](observations.md) | Platform configuration and application knowledge enter upstream. Named flows disappear when declarations are removed. No blind one-deployment trial, independent queue truth or cost and error accounting. |

**Research priority.** Specify the strongest conclusion justified by each observation at its actual resolution. Correctness of a graph transformation, faithful delivery of changes, and correctness of a statement about the workload need separate tests. Explicit unknowns need denominators too. Otherwise a rule can appear accurate simply by declining difficult cases.

## Recovery inventory and coverage

The five read-only investigations used the same Git baseline. Science, runtime and journeys formed the first batch. Azure and history followed as slots became free. The coordinator checked original issue records, reran the three small counterexamples, applied edits independently, recounted claims and measurements, rechecked private aggregates and investigated conflicting versions. [Decision genealogy](history.md) accounts for all unfinished numbers and all previous administrative transfers. [Publication and closure](../../archive/github/closure.md) are independent of product progress.

Recount with `git ls-tree -r --name-only 5ea2db8 | cut -d/ -f1 | sort | uniq -c`. The table accounts for all **2,551** tracked files. Classification is at directory level. Primary claims were sampled and reproduced where indicated. This is not line-by-line certification of every file. Ignored assets and unmerged tips are separate populations.

| Baseline paths | Files | Original work, copies and gaps |
| --- | ---: | --- |
| [paper](../../paper/) | 198 | Core, older chapters, 118 evidence files and 55 research files. [Claim register](evidence/claims.csv), [formal audit](science.md). Research 00–07 covers status, storage, performance and critique, 08–12 metaprogramming, authoring, alternatives and review, 13–17 game, language, graph equality, fold and outside review. Historical comparisons and proposals, no automatic conformance. |
| [engine](../../engine/) | 602 | Five source projects, 477 test-tree files, 19 default definition files plus examples, standard and tutorial. [Runtime checks](runtime.md). [Experiments](../../engine/experiments/) include P1 journal, V1 phantom, V2 passes, X2 lineage, X4 windows, X10 row journal and X11 aggregation. Experimental entry points were inventoried, not rerun. X12 survives in history and recordings. Local build remnants are not tracked sources. |
| [canvas](../../canvas/) and [docs](../../docs/) | 331 + 146 | Source, examples, tests, generated demo, screenshots, film, guide generators, captions and architectural notes. [Checks and drift](experience.md). No human sessions or cross-browser matrix. |
| [lab](../../lab/) | 184 | azd/Bicep, hooks, capture and collector, synthetic deployment, GQL lab, health mirror, checkpoint model, policy cases and tests. [Observation boundary](observations.md). No Azure or infrastructure changes. |
| [brainstorm](../../brainstorm/) and [.archify](../../.archify/) | 213 + 1 | Contracts, tests and generators, 130 dist files including the irreplaceable ADR copy. [History](history.md). Archify candidate and packaged presentation have separate provenance. |
| [architecture-review](https://github.com/abossard/sattle/tree/e202100/architecture-review) and [icm](https://github.com/abossard/sattle/tree/e202100/icm) | 54 + 87 | Curated review, explanatory simulators, generated site, historical knowledge and issue snapshots. [Writers and deployments](baseline.md). No proof of private deployment state. |
| [scripts](../../scripts/), .agents, .claude, .github | 26 + 688 + 2 + 14 | Launchers, packaging and old coordination, bundled skills and third-party code, permissions and four workflows. Preserve notices. No vendor or security audit. |
| Root | 5 | README, LICENSE, CLAUDE.md, .gitignore and skills-lock.json. The new project records and archive postdate this tree. |

[Side branches](baseline.md#branches-and-reviews) contain real alternative work. [Ignored scale reports](evidence/scale/) were small synthetic outputs suitable for preservation. Raw cloud data, local state, build caches, worktrees and private reviews stay separate. Independent access to all historical sources is impossible from a clean clone.

## Proposed reorganization

Keep the current product boundaries until a verified case exposes a reason to change them. Make the four pillars **entry points**, with one owner for each concept and one source for each example.

| Future destination | Keep and consolidate | Retire or leave historical |
| --- | --- | --- |
| Root README and a short guide under docs | One minute from a real observation to a bounded claim, link the rule, supporting evidence, counterexample and next steps. Keep the six project records small. | Competing quick starts, stale deployment instructions and the suggestion that any dashboard verdict is ground truth. |
| paper | One core, a versioned language conformance appendix and an evaluation indexed by workload, revision and evidence. Keep the [claims matrix](evidence/claims.csv) as a migration map. | Freeze prior chapters and inventories with their original commit links. Do not splice theorem numbers across generations. |
| engine and canvas | Keep the actual engine, public protocol, definitions and UI. Use one public example directory per verified case containing bounded source records, manifest and expected revision sequence established separately. Derive the tutorial, game, static export and screenshots from the same release. | Obsolete graph copies, teaching-only alternate semantics and screenshot-based release claims. Keep comparison implementations deliberately independent. |
| lab | Separate collection from workload deployment and independent scoring. Keep an unchanged sample, a generic collector and a withheld evaluator in distinct paths. Preserve the synthetic lab, checkpoint reconstruction and Grafeo comparison as named experiments. | Embedded sample mappings in the generic path. Never publish private captures or put evaluation answers into discovery. |
| research and archive | Keep dated recovery findings, historical designs, ADRs, review evidence and [immutable issue data](../../archive/github/README.md). Evaluate [PR 232](https://github.com/abossard/sattle/pull/232) against the dirty paths and review [PR 152](https://github.com/abossard/sattle/pull/152) as a code change. | Issue-based worker and dashboard write paths. Defer file moves, changes to deployed sites and any credential retirement until approved. |

**Migration order after review.** Settle claim and measurement boundaries first. Then reconcile the execution model. Prove one complete case before making it the common source. For each later move record old path and anchor, new owner, originating commit, content digest and generator. Move originals with Git history, retain redirects or forwarding pages for public URLs and pinned links for superseded facts. Build from a clean clone, compare generated results and run link, replay and browser checks before removing a duplicate. Keep changes reversible in separate commits. This proposal makes no moves and approves neither open PR.

See [Phase 1 questions and acceptance tests](../../PLAN.md#phase-1-proposed-checklist). They require user review before work begins.
