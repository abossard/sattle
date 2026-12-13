# Implementation baseline

13 December 2026. [2] At `/Users/abossard/Desktop/projects/sattle`, `git rev-parse HEAD origin/main` and `git ls-remote origin HEAD refs/heads/main` gave `28833115d5eb27fa849842e956d37daa88b34127`. No intervening commits. The remote was `https://github.com/abossard/sattle`. The Git index had no changes. The 473 deletions and 23 modifications gave the [original diff digest](../phase-0/baseline.md). The implementation branch is `research/charter-implementation`. Its working tree is in `.work/research/charter-implementation` under the original root.

[3] Push events for [Pages](../../.github/workflows/pages.yml), [architecture review](../../.github/workflows/architecture-review-pages.yml) and [CI](../../.github/workflows/ci.yml) require main. [Heavy tests](../../.github/workflows/heavy.yml) require manual operation. Do not dispatch workflows or merge this branch.

[2] `git diff --stat HEAD...ee3d4d2` gave 873 changed files for PR 232. The path list with `--name-only --no-renames` includes all 496 local changes. PR 152 at `6ed88a7` has 74 changed files and no common path with these 496. `git rev-parse HEAD:brainstorm/dist/adrs.json d7554a0:brainstorm/dist/adrs.json` gave `0d4d4057ff83e53473c7760d80d00010b7a5a689` twice. Keep the 94 [decisions](../../brainstorm/dist/adrs.json).

## Historical controls

[2] Use the commands in each linked study from the baseline. SDK 11.0.101, Node 26.15.0, Python 3.15.3. Use disposable exports. `git rev-parse 69ddfcd:engine b924127:engine 2883311:engine` gave `64f87a503a4bf8f85db4084458d944057c328906` three times. The Canvas tree was `f79f2e1458f2bcba60a461c12c92ec15d683e49a` at all three commits.

| Revision and check | Repeated result |
| --- | --- |
| 5ea2db8 [science](../phase-0/science.md#three-executable-challenges) | Both tests reproduced the conflict and fill faults. The reference gave one group of count 2. The engine gave two of count 1. |
| 5ea2db8 [scale](../phase-0/runtime.md#scale-evidence) and [journeys](../phase-0/experience.md#clean-runs-at-5ea2db8) | All eight stored file hashes matched. The new small input had 971 skipped native envelopes and 600 rejections after conversion with the default definitions. The demo generator required six absent graphs. The tutorial stopped at `enterAfter`. |
| b48a6af and 2883311 [pairs](../phase-1/follow-up.md#verify-the-correction) | The old conversion lost eight differences. Five current research scripts passed. Ten pairs still have different truths for equal inputs. |
| b48a6af and 69ddfcd [replacement](../phase-2/replacement.md#reproduction) | Twenty replays, 24 additional checks and 20 batch checks. At thresholds 50 and 2,000 a complete list could give an empty middle revision. The mock producer sent 2 of 3 and reported no loss. |
| 69ddfcd [runtime](../phase-2/runtime.md) | `bash research/phase-2/evidence/runtime.sh` exported the old engine. All 17 tests and two earlier tests passed. Aggregate counts after withdrawal were 0, 1, 1, 1. The correction sums were 1 and 6. |
| 69ddfcd [publication](../phase-2/publication.md#reproduction) | A tied page gave 500 of 501. A mixed result had 501 members and matched neither cut. A substituted seal changed the next withdrawal. One invalid byte gave `SealChecked=true`. All 128 historical client tests passed. |
| b924127 [measurement](../phase-3/README.md#reproduction) | [1] All 16 original cuts, 19 additional cuts and seven Chrome journeys reproduced the original results. Both result files matched Git byte for byte. The source link left the health graph active. |
| 2883311 [model](../phase-2/model.md) | `python3 -B research/phase-2/evidence/contracts.py` checked 322,560 cuts, 600 partial order cuts and 729 policy corrections. |
| 2883311 [definitions](../../engine/definitions/) | `dotnet engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll check --defs engine/definitions --plan` gave 20 errors. The first missing pin was for `sattle.infra`. |

[2] The [upstream checks](../phase-1/sample.md#two-pins-for-one-candidate) matched the release source tree, the full manifest and all ten image records. The manifest SHA-256 was `c290390edb7e26396a498dd5cbcf7ace94115fe4be813cd80f4fda69d6cbcfee`. The image record SHA-256 was `7d5bf8da1b7c8f929645945128b6c8c26fd78703720e5a75266315f182d8ee6c`. The Go test reproduced an order ID collision. No image ran. No deployment or field measurement.

[3] Exclude the [lab workload edits](../../lab/hooks/postprovision.sh#L29) and [named filters and authored inputs](../../lab/capture/eh-forward.mjs#L75) from generic discovery. The [study](../phase-1/experiment.md) requires separate workloads, observers and evaluators.

[1] At 5ea2db8 the six [public health checks](../phase-0/observations.md#three-different-health-experiments) gave 4, 1, 1, 1, 48 and 48 replays. Each comparison gave zero differences. These inputs include an authored model.

[2] In the upstream repository, `git diff --stat 2.2.0 1d61b20 -- src` gave 21 changed files. The application paths in the [sample check](../phase-1/sample.md) agreed. The two complete source trees differ. Keep the release source and the manifest revision separate.

[2] At 2883311 a Release build and `npm ci --prefix lab/capture --offline --ignore-scripts --no-audit --no-fund` gave the prerequisites for `node --test lab/tests/*.test.mjs` and `python3 -B -m unittest discover -s lab/health-mirror`. All 209 Node tests passed. Six Python tests passed and four were skipped. Without these prerequisites the review clone could not load the Node modules or the CLI.

[2] The [statement register](../phase-0/evidence/claims.csv) gave 92 earlier results and 42 core results at 5ea2db8. The 34 other results are at `1f1970e^`. For every row, read `git show <revision>:<source>` and check that the specified line contains the statement ID. All 168 matched. Twelve of the 92 earlier results are outside the original inventory.

[2] `python3 -B scripts/kiln-guide.py compare` stopped at `StopIteration` in line 28. The current definition uses `crossingPolicy` and `crossingFold`. The editor test at b924127 restored an earlier definition after a commit. The editor expected a patch. [The host](../../engine/src/Sattle.Runtime/Drafts.cs#L253) returned a check result. The browser still showed 1,200,635 instead of 1,200,000.
