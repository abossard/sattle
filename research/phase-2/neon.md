# Phase 2 review with Gemini 4 Neon

12 December 2026 · [Commit 222a151](https://github.com/abossard/sattle/commit/222a1513d4e7027c769e8759bfe9ac1bf8062e69) · [Glossary](../../GLOSSARY.md)

The review identified four groups of errors in the research records and two conditions for the model.
The corrections are in the reports and the offline tests. The product code stays at the Phase 2 version. The results identify limits of that version.

## Review method

GitHub Copilot CLI 1.0.126-2 used `--model gemini-4-neon --reasoning-effort xhigh --context long_context`. The model selector showed Gemini 4 Neon, Extra High and 983K for the 1M context window. The usage record identified only `gemini-4-neon`.

The reviewer examined the Phase 2 reports, tests, source code and previous audit. The reviewer looked for incorrect claims and missing tests. The reviewer could read files. The coordinator did the tests and compared the files with a clean checkout from GitHub.

The review used 827 files from commit 222a151 and one file with the commit ID. The 827 files agreed byte for byte with a second copy from GitHub. To get the same files, use Bash from the repository root.

```sh
set -euo pipefail
d=$(mktemp -d)
git archive 222a151 AGENTS.md CHARTER.md PLAN.md STATUS.md EVIDENCE.md DECISIONS.md \
  research/phase-{0,1,2} engine/src engine/tests engine/definitions engine/tutorial \
  engine/PROTOCOL.md lab/collector lab/capture/lib docs/gkql-conformance.md \
  paper/core canvas/src canvas/tests | tar -xf - -C "$d"
git rev-parse 222a151 > "$d/REVIEW-REVISION"
```

The review did not use a live service for the tests. It did not include the Git history. The coordinator used the Git history for the tests with two versions. The [previous audit](audit.md) gives the results for the previous test scripts.

## Review items and results

| Item | Result of the check | Correction |
| --- | --- | --- |
| 1. Coverage conflict | The two calculations at 222a151 gave different results for a gap and full coverage at one version. | [The test oracle](model.md#coverage-and-policy-checks) now includes the two possible coverage values. The calculations agree at all 322,560 cuts in the new test. |
| 1. Policy start | The model test stopped if there was no applicable start. The engine kept a previous state during a conflict without a rejection. | The model now shows missing policies and conflicts. [Eight engine tests](runtime.md#policy-conflict) examine 32 cuts. At 11 cuts, there is no applicable policy start. At 3 cuts, the policies disagree. |
| 2. Property source | The host gave `complete=true` for an entity without the source of a property. | [The test](publication.md#the-source-of-a-property) adds and removes the property through an extension rule. The report identifies the limit of the result. |
| 2. Seal data | With one incorrect byte in place of the seal data, journal replay gave `SealChecked=true`. Normal restart rejected the seal. | [The report](publication.md#journal-check-and-seal-data) identifies the data that each procedure examines. |
| 2. Cursor and page limits | The sequence of sources with the same role and ID is not specified. A missing source does not show that this sequence changes between test runs. | [The client tests](publication.md#a-third-failure-at-the-client-limit) now include reverse lineage, references and HTTP 500 on page 2. The reference result has no cursor field. |
| 3. Type check | The check for an entity property uses `KindOfProp`. Its default for `Any` is `Text`. The ontology permits other types. | Corrected the [source reference](runtime.md#property-types-and-conflict-text). The checker rejected an integer. It did not change the value to text. |
| 3. Conflict text | Different pairs of strings gave the same text. The host sent the different lists. | The [new test](evidence/Phase2ConflictTextTests.cs) compares the lists and the messages at the same graph revision. |
| 4. Loss marker | A loss from one source prevented a fill value for a different source. The marker did not remove an input value. | [The test](runtime.md#loss-of-data-from-a-different-source) compares the same window and the next window. Keep the source ID with a loss marker. |
| 5. Version sequence | The general claim that Kubernetes cannot supply a version sequence is incorrect. Its rules permit some comparisons. | The [model](model.md#version-sequence) gives the conditions and the API source. The test of a partial order examines 600 cuts. |
| 6. Receipt group | At threshold 50, the effect of 49 other pods depends on the cluster and the sequence of records. | [20 tests](replacement.md#batch-threshold-and-receipt-groups) show why a batch threshold cannot keep all receipt groups together. |

## Independent check of the corrections

A reviewer examined [commit c43e056](https://github.com/abossard/sattle/commit/c43e0565009f5ae36ba2e987ac1eb25e9b2f9615) and confirmed the corrections for all six items.
The reviewer requested a more accurate count for the policy test.
Of 32 cuts, 18 had one applicable policy value, 11 had no applicable start and 3 had a conflict.
The engine and the reference evaluator agreed at all 32 cuts.

The coordinator did the tests again in a clean checkout of c43e056 from GitHub.
The Git tree ID for `research/phase-2/evidence` was `8b9ac9052a676c22cbf08bb13ee18b74665230ab`.

## Test commands

Use the [reproduction instructions](README.md#reproduce-by-question) from a clean checkout. The tests use the product at 69ddfcd. The replacement tests also use b48a6af.

* [Model](evidence/contracts.py). The seven inputs from the previous test gave 35,280 cuts. The new test has eight inputs. The policy calculation also passed all 729 correction tests.
* [Engine](evidence/runtime.sh). All 17 Phase 2 tests and two Phase 0 tests passed. The test script also did the checks for patches, joins, policies, operator rows and group counts.
* [Collector](replacement.md#reproduction). All 20 replacement tests, 24 collector tests and 20 batch tests passed. The producer test used a test fixture.
* [Host and Canvas](publication.md#reproduction). The host tests and 128 Canvas tests passed. The client tests used synthetic responses or copies of host responses. No browser was necessary.

Some tests give a satisfactory test result only if the product gives the specified incorrect result. These tests do not give approval for a product release.
