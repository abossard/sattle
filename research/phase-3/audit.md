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
