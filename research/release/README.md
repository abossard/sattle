# Release checks

[3] Start from a clean Git checkout of the candidate commit. Use a new output directory. Use the [release rules](rules.md) to decide whether each result is satisfactory. The [original studies](baseline.md) test previous versions. Some of those tests require a defect to occur.

## Build and compare

[2] Use the .NET 11 SDK, Node 26, Python 3.13 or later and Google Chrome. The first package installation needs a registry or a populated cache. Use Bash from the repository root.

```sh
set -euo pipefail
git rev-parse HEAD HEAD:engine/src HEAD:engine/definitions HEAD:engine/PROTOCOL.md HEAD:canvas HEAD:lab
test -z "$(git status --porcelain)"
unset SATTLE_COSMOS_EMULATOR
d=$(mktemp -d)
dotnet build engine -c Release
export SATTLE_TEST_CLI="$PWD/engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll"
shasum -a 256 "$SATTLE_TEST_CLI" "$(dirname "$SATTLE_TEST_CLI")"/Sattle.*.dll
for defs in engine/definitions engine/tutorial engine/examples/kiln engine/standard/coverage engine/standard/flows/definitions lab/collector/definitions lab/discovery/definitions lab/health-{mirror,model,policy}/definitions research/{phase-3/evidence,release}/definitions
do
  dotnet "$SATTLE_TEST_CLI" check --defs "$defs" --plan
done
npm --prefix lab/capture ci --ignore-scripts
npm --prefix canvas ci --ignore-scripts
npm install --prefix "$d/browser" --ignore-scripts --no-save playwright@1.65.2
export NODE_PATH="$d/browser/node_modules"
python3 -B research/release/measurement.py --pictures "$d/screens" >"$d/measurement.log"
python3 -B research/release/evaluation/test_score.py -v
python3 -B research/release/evaluation/projection/test_projection.py
python3 -B -m unittest discover -s lab/collector
python3 -B research/release/evaluation/queue/test_calibrate.py -v
python3 -B research/release/evaluation/queue/calibrate.py
python3 -B lab/discovery/monitor/test_collect_monitor.py
node --test lab/tests/*.test.mjs
node --test --test-concurrency=1 lab/discovery/discovery.test.mjs lab/discovery/activity.test.mjs lab/discovery/azure/*.test.mjs lab/discovery/deploy/*.test.mjs lab/discovery/monitor/infra/*.test.mjs lab/discovery/pilot/*.test.mjs
(cd engine && dotnet test -c Release --no-build)
(cd engine && dotnet test tests/Sattle.Tests -c Release --no-build --settings tests/all.runsettings --filter 'FullyQualifiedName~.RestartTests.|FullyQualifiedName~.SourceProgressTests.|FullyQualifiedName~LiveResumeTests|FullyQualifiedName~.SealTests.|FullyQualifiedName~.DraftTests.')
(cd engine && dotnet test -c Release --no-build -m:1 --settings tests/slow.runsettings)
npm --prefix canvas run demo
git diff --exit-code -- canvas/public/demo/estate
npm --prefix canvas run build
npm --prefix canvas test
git status --short
```

[3] The [measurement check](measurement.py) compares all 17 input files with their previous SHA-256 values before engine replay. Read each output line with the case name, cut, active measurements, time, row count, late count, input digest and graph digest. The [browser check](canvas.mjs) records the displayed state and selection. These results apply to the tested cuts. A successful measurement check gives no result for the full study.

[3] Use the [game instructions](../../engine/examples/rattle/README.md) to test changing inputs and the [observer check](../../lab/discovery/deploy/README.md) to test the separate discovery process. Use the [scorer](evaluation/README.md) with an independent roster. Check the [traffic client](evaluation/client/README.md) against the pinned application and the [isolated pilot](../../lab/discovery/pilot/README.md) with synthetic configuration. Do not count a local simulation as a field campaign. The [scale report](scale/report.md) uses a separate historical commit. The [six-graph tests](scale/operations/README.md) use a different generator and admission check. The [retained state measurement](scale/bd4fbc5f/README.md) includes the adapter.

## Learning guides

[2] Use a disposable clone for the generators. Use the [pinned GQL packages](../../lab/gql/requirements.txt).
The four recorded outputs use the historical revision that the [Pages workflow](../../.github/workflows/pages.yml) fetches.
These commands build and check local files only.

```sh
set -euo pipefail
d=$(mktemp -d)
python3 -m venv "$d/gql"
"$d/gql/bin/python" -m pip install -r lab/gql/requirements.txt
npm --prefix docs/learn/gql ci --ignore-scripts
"$d/gql/bin/python" -B lab/gql/test_gql.py
PATH="$d/gql/bin:$PATH" node --test docs/learn/tests/*.test.*
python3 -B brainstorm/tools/package-design.py
python3 -B brainstorm/tools/build-atlas.py
node --test brainstorm/tests/atlas.test.cjs brainstorm/tests/content-projection.test.cjs docs/learn/tests/graph-journey.test.cjs
python3 -B docs/learn/tests/test_walkthroughs.py
"$d/gql/bin/python" -B scripts/package-learn.py brainstorm/dist "https://github.com/abossard/sattle/blob/$(git rev-parse HEAD)/"
node --test docs/learn/tests/gql-replay.test.mjs
git diff --exit-code -- brainstorm/dist/adrs.json
```

## Version map

[2] The public entry points now lead to the following records. Keep earlier versions available through Git. No issue or pull request is a current checklist.

| Previous material | Current entry | Preservation and check |
| --- | --- | --- |
| Root description, architecture writer and older examples | [Pitch and four entry points](../../README.md) | [Previous README](https://github.com/abossard/sattle/blob/28833115d5eb27fa849842e956d37daa88b34127/README.md). The dashboard has no current feedback writer. |
| Previous paper introduction | [White paper](../../paper/README.md) | [Earlier text](https://github.com/abossard/sattle/blob/28833115d5eb27fa849842e956d37daa88b34127/paper/README.md), [statements](../phase-0/evidence/claims.csv) and source revisions. |
| 13 graphs in `canvas/public/demo/estate` | Six current graphs at the same path | `git archive 28833115d5eb27fa849842e956d37daa88b34127 canvas/public/demo/estate` restores all 136 historical files. The [test fixture](../../canvas/tests/fixtures/workload/) retains the previous rollup input. |
| Named lab and previous live commands | [Generic collector](../../lab/discovery/README.md) and [observer definitions](../../lab/discovery/deploy/README.md) | The named lab remains separate. See the [earlier live instructions](https://github.com/abossard/sattle/blob/28833115d5eb27fa849842e956d37daa88b34127/lab/DEMO-LIVE.md). |
| Decision records, old studies and public archive | [Decisions](../../DECISIONS.md) and [evidence](../../EVIDENCE.md) | The [unique decision record](../../brainstorm/dist/adrs.json), original studies, archive and license stay at their original paths. See [PR overlap](baseline.md). |

## Independent checks

[2] Read each review with its checks. The [status](../../STATUS.md) gives the next action.

| Revision | Review | Coordinator checks |
| --- | --- | --- |
| 28833115 | [Report](reviews/28833115.md) | [12 findings](reviews/verification.md) |
| ddd74907 | [Report](reviews/ddd74907.md) | [11 findings](reviews/verification-ddd74907.md) |
| c278dd19 | [Report](reviews/c278dd19.md) | [13 findings](reviews/verification-c278dd19.md) |
| 1381a4b3 | [Report](reviews/1381a4b3.md) | [11 findings](reviews/verification-1381a4b3.md) and [scale results](scale/1381a4b3/README.md) |
| bd4fbc5f | [Report](reviews/bd4fbc5f.md) | [11 findings](reviews/verification-bd4fbc5f.md) and [scale results](scale/bd4fbc5f/README.md) |
