# Independent checks of the Phase 3 evidence

13 December 2026 · [Test report](README.md) · [Original expectations](expected.md)

## Starting point

The coordinator checked `/Users/abossard/Desktop/projects/sattle`, branch `main` and remote `https://github.com/abossard/sattle`.
The local commit, `origin/main` and `git ls-remote origin refs/heads/main` agreed at 291761e90fb850ccbe7573a187967da9b6a5f1c1.
The history included c43e056 and the launch prompt. The [previous review](../phase-2/neon.md) gave the same evidence tree ID as
`git rev-parse 291761e:research/phase-2/evidence`, `8b9ac9052a676c22cbf08bb13ee18b74665230ab`.
The [previous changes](../phase-0/baseline.md) had the same SHA-256. The Git index had no changes.

Three separate agents checked the source, calculated the expected results and examined Canvas.
The coordinator checked the source history and the [adapter](../../engine/src/Sattle.Runtime/RecordAdapter.cs).
The coordinator published the expected results at fbe054a before the replay.
The product, the original test oracle and its output stayed unchanged at 15f4c1b.

## Additional expected results

The original test compares the graph after a loss marker with the graph at the preceding cut.
Also compare two deliveries at the same logical time. Replace only the loss payload with a heartbeat.
For `lost` at 09:59 expect two empty graphs. For `marked` at 10:01 expect the same Reading and Unhealthy Signal.
Expect the same patches and graph digests in each pair. Only the loss input must give a partial window.

Challenge the patch check with a wrong previous value, a repeated edit and a wrong initial revision.
Each change must cause the check to fail. An unchanged sequence must give two empty graphs after withdrawal.

## Independent review of 15f4c1b

A fresh reviewer used a separate clean copy and repeated the calculations and browser tests.
The reviewer also used the CLI to check the ten final states.
The coordinator compared the following items with the product and the measured results.

| Review item | Check and correction |
| --- | --- |
| Policy version | The module version stays at 1.0.0. The [results](evidence/results.json) now identify each input and policy file by SHA-256. The threshold controls give three different policy digests including the original. |
| Rejected control input | The reviewer replaced the second payload in `expiry` with `{"invalid":1}`. The original test passed. The [clock advance](../../engine/src/Sattle.Runtime/Replay.cs#L301-L319) occurs before the adapter check. The host row count cannot show this rejection. |
| Check for rejection | The [test script](evidence/check.py) now checks the [CLI report](../../engine/src/Sattle.Cli/Program.cs#L277-L284) at all 16 cuts. The incorrect payload gives one rejection and the same state digest as the valid heartbeat. All original inputs give zero rejections. |
| Source references and terms | Corrected the line numbers for conversion, key, lateness, admission and clock. Added the terms GKQL module and row weight to the [glossary](../../GLOSSARY.md). The expected values and test oracle did not change. |
| Screenshots | A button in one picture had a different color in the reviewer's test. Compare the data, actions and responses. Do not require the same image bytes. |

The additional tests specified at 221c30b passed.
For each loss control, the heartbeat gave the same patches, graphs, state digest and health state at the same logical time.
The host gave a partial window only with the loss marker.
All six incorrect patches failed the check. The two original patch sequences gave empty graphs after withdrawal.

The independent reviewer checked eeaf068 again. The normal check detected the incorrect heartbeat.
The reviewer verified all ten input digests, all three policies, both heartbeat controls and the six patch tests.
All 16 cuts passed. Both JSON results agreed byte for byte.
Use `cd -P .` before the build to resolve the physical directory on macOS.

## GitHub Copilot review

GitHub Copilot CLI 1.0.126-2 used `--model gemini-4-neon --reasoning-effort xhigh --context long_context`.
Only the tools `view`, `grep` and `glob` were available.
The review used a separate copy of 197 public files at 15f4c1b and two records from Git.
The coordinator compared all 199 files with a second copy from Git. All bytes agreed.
The reviewer could examine the files and screenshots. The coordinator did the tests on the computer.

To make the same copy, run these commands in Bash from the repository root.

```sh
set -euo pipefail
r=$(mktemp -d)
git archive 15f4c1b AGENTS.md CHARTER.md PLAN.md STATUS.md GLOSSARY.md DECISIONS.md EVIDENCE.md \
  research/phase-3 research/phase-2/model.md research/phase-2/neon.md lab/collector \
  lab/capture/eh-consume.mjs lab/capture/lib/envelope.mjs lab/fixtures/scrub.mjs \
  engine/src engine/PROTOCOL.md canvas/src canvas/vite.config.ts | tar -xf - -C "$r"
git rev-parse 15f4c1b > "$r/REVIEW-REVISION"
git log --format='%H %s' 291761e..15f4c1b > "$r/REVIEW-HISTORY"
```

### Items from the review of 15f4c1b

The usage record identified Gemini 4 Neon. The coordinator checked all seven groups of findings.
The review of 15f4c1b and the separate check of eeaf068 had different inputs.
The changes below include additional tests after both reviews.

| Review item | Result and correction |
| --- | --- |
| 1. Property names | The initial browser test removed any module name. The [host and browser tests](README.md#property-sources) now require the exact two names with `minute.`. The engine distinguishes identical names in different modules. The error was in the comparison. |
| 2. Loss | The [state digest](README.md#loss-and-the-state-digest) excludes partial windows. The host marks master only. The batch format omits the gap. Compare both graphs and the gap indication separately. |
| 3. Canvas | The [seven browser tests](README.md#canvas) check the graph, source link, time control and both directions of lineage. They also check the missing input type and the indications for late rows and loss. The test reproduced the difference between the inspector and the active graph. It did not test reuse of previous lineage during live operation. |
| 4. Test oracle | The first calculation counted additions and withdrawals. A duplicate followed by one withdrawal could leave the wrong answer outside the original cases. The [updated calculation](evidence/oracle.py) uses the key, rejects a decrease in capture time and checks an exact fractional mean. Its self-test includes a withdrawal before the first addition. The [second result](evidence/evidence-model.json) includes authoritative changes and the gap requirement for each graph. |
| 5. Collector and projection limits | The [additional controls](controls.md#results) separate the full poll from a smaller poll that admits a correction. They check both signs, repeat delivery, conflict, all four source records, filters and shared support. The report identifies the missing resource and time on Signal. |
| 6. CLI and patches | Use [`check --plan`](../../engine/src/Sattle.Cli/Program.cs#L184-L190) to check the engine and adapters. The previous `check` command ignored `--space`. The tests check both threshold files, patch format and profile, and the same causes in both graphs of the original case. The [default checks](controls.md#results) show the effect of the final advance and the batch threshold. |
| 7. References | Corrected the [collector and time references](expected.md#source-and-scope), the [adapter and rules](README.md#from-the-source-to-the-signal) and the [batch reference](README.md#canvas). |

The original expected output still agrees byte for byte with fbe054a.
The new comparison uses the [two late results specified before replay](expected.md#cuts-and-controls).
The coordinator recorded the additional control conditions at facd174 before the seven new engine tests.
These tests use completed offline replays. They do not test changes to rules during operation, continuous delivery or a database restart.

### Check of the corrections at eeaf068

A separate GitHub Copilot check used `--model gemini-4-neon --reasoning-effort medium`.
The usage record identified Gemini 4 Neon. The first attempt did not give the files to the model.
The coordinator supplied the text in the next prompt.
This check used the corrected reports, the scripts, the GKQL files, the start of the recording and parts of the product source code.
It did not execute the tests.
The reviewer confirmed the source checks, independence of the test oracle, rejection check, patch tests and browser checks.
The reviewer identified no additional error in that material.

### Independent check of b924127

The independent reviewer compared the seven items with the new tests and the product source.
Both test oracle outputs agreed with the files in Git.
The reviewer calculated the 19 additional cuts separately and confirmed all seven input digests.
The reviewer confirmed two different health states and two missing gap indications in the original 16 cuts.
This final review did not include another engine or browser test by the reviewer.

## Tests from GitHub

Use the [reproduction commands](README.md#reproduction). The coordinator used a separate checkout.
The coordinator used `git clone --branch main --single-branch https://github.com/abossard/sattle`.
The first checkout was at fbe054a. For each subsequent check, the coordinator used the following commands.

```sh
git fetch origin main
git merge --ff-only origin/main
git rev-parse HEAD
git ls-remote origin refs/heads/main
git status --porcelain
git diff --check 291761e..HEAD
```

| GitHub commit | Result |
| --- | --- |
| 15f4c1b | The build and GKQL check passed. All 16 cuts and three browser tests passed. The expected and measured files each agreed with their copy in Git. |
| eeaf068 | The corrected procedure passed, including the additional controls and the three browser tests. The evidence tree ID was `243201cd6e92f5ccb674310f202bf5c66a414abe`. |
| b924127 | The final procedure passed. The evidence tree ID was `b12ce09d2aadc3f8fb28a1987dc0030f3a55cfd8`. The 16 original and 19 additional cuts, seven Chrome tests, CLI controls and file comparisons passed. |

The coordinator checked the local links, line ranges, glossary entries and `git diff --check`.
The changes since 291761e are in the five project records and `research/phase-3`.
The SHA-256 of the previous changes was `8eece2210346dd7c7eb2900a0e1898529bdc84829f9f933e1462759a7bad695c`.
The coordinator also started the local servers separately and examined the Signal with Chrome.
The inspector gave the mean, threshold, state, rule, operators and one source.
The [Phase 1 check](../phase-1/evidence/observations.py) gave 19 responses and 206 records.
The [27 collector tests](../../lab/collector/test_collect.py) passed.
The [Phase 2 checks](../phase-2/evidence/contracts.py) included 322,560 cuts, 600 cuts for a partial order and 729 policy tests.

The tests used public inputs and local services. No live Azure operation, product change, file move or GitHub issue operation was necessary.
The tests do not establish complete coverage, a correct user outcome, performance or recovery after a restart.
