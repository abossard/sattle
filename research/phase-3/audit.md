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
