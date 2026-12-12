# Which journeys work?

A newcomer can start a real engine on public synthetic records and inspect its graph. The default static source, the regenerating script, the recorded guide and the live engine do not describe a single release. A test of one cannot certify the others.

## Clean runs at 5ea2db8

Use an isolated clone checked out at the [baseline](baseline.md) with history. The learn packaging step also needs fcf7725. Tests used Node 26.15.0, .NET 11.0.101 and headless Chrome 158.0.8127.109 on macOS. All observations were automated. No human usability session took place.

```sh
dotnet build engine/src/Sattle.Cli -c Release
npm --prefix canvas ci --no-audit
npm --prefix canvas run build
npm --prefix canvas test
FLOW_REVIEW_PORT=50585 KILN_ENGINE_PORT=50586 scripts/demo-replay.sh --port 50580 --canvas-port 50573 --speed 200
```

* Build and 1,107 tests in 56 files passed. At localhost port 50573 in fresh browser contexts, `#view=space` showed 13 graphs. `#source=engine&view=space` showed six. `#source=engine&view=editor` listed six GKQL choices. [The launcher](../../scripts/demo-replay.sh) still advertises old workload views and KQL.
* Run `npm --prefix canvas run demo` in that disposable clone. [The writer](../../canvas/scripts/make-demo.mjs#L19) refuses the missing deploymentHealth, workloadStructure, workload, treeStructure, treeRollup and healthTree. The [committed static files](../../canvas/public/demo/estate/) can therefore outlive the ability to regenerate them. Compare [static tests](../../canvas/tests/static-source.test.ts), [demo tests](../../canvas/tests/make-demo.test.ts) and the [live replay](runtime.md).
* [Graph-space screenshot](../../docs/screenshots/graph-space.png) and [document screenshot](../../docs/screenshots/report-document.png) from the older generation show 13 graphs, master 73/67, authored 14/5 and Deployment health. Today's replay gives master 73/69, authored 4/5, readiness 2/1, readinessReport 6/0, serviceTree 4/4 and capabilities 4/3 (entities/relationships). See history at fb38948 and static data at 6c4acdb. The screenshots remain useful records of their version.
* [Tutorial](../../scripts/tutorial.sh) prepare, serve and verify require a local capture on a clean clone. Independently, `node scripts/compare-tutorial-health.mjs /nonexistent engine/tutorial /nonexistent /tmp/unused 4` fails reading enterAfter before accessing the capture. [The signals definition](../../engine/tutorial/tutorial.signals.gkql.json#L50) now uses a policy, fold and summarize. These are two distinct obstacles.

The tutorial live path fails earlier than the separate [lab live path](observations.md#capture-provenance). [tutorial.sh](../../scripts/tutorial.sh#L75) passes an Event Hubs namespace to [the core CLI](../../engine/src/Sattle.Cli/Program.cs#L38). With no extension, [Live.cs](../../engine/src/Sattle.Cli/Live.cs#L22) requires a file. In the scratch clone, `cp -R engine/tutorial scratch-defs` then `dotnet engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll serve --live --defs scratch-defs --space azureTutorial --write-definitions --port 50889 --eh-namespace example.invalid --group sattle-engine --from latest --live-out scratch-live --seconds 3` briefly listened locally and exited 1 with `pass --follow FILE`. There was no Azure source to call. This was an isolated host check, not an end-to-end execution of the script.

The original intent survives in [137](../../archive/github/issues/137.json) and [138](../../archive/github/issues/138.json) for one workload and a generated document, [139](../../archive/github/issues/139.json) and [140](../../archive/github/issues/140.json) for editor reuse and guided lessons. [199](../../archive/github/issues/199.json) and [200](../../archive/github/issues/200.json) already report the graph-space and evidence drift. The tests above independently confirm parts of those reports.

## Two actual editing exercises

In separate terminals run `python3 scripts/review-flow.py serve --port 50585` and `python3 scripts/kiln-guide.py serve --port 50586` with the launcher above. Use the corresponding localhost fragments. Previews were discarded.

| Browser journey | Observation | Implication |
| --- | --- | --- |
| `#guide=review-receiver` → Inspect receiver conflict → Review rule → Target web → Preview change | submit-42 changed from worker conflict to mapped. One eligible observation, supported count 0 → 1. | Keep this example. It teaches an authored mapping against a fixed observation. It establishes neither automatic business discovery nor publication durability. |
| `#guide=kiln-policy` → Open projection editor → freshness 2m → 10m → Check & store → Preview | 40/40 input rows. Zero rating additions, removals or changes. | [Lesson](../../canvas/examples/developer-guide/kiln-lessons.ts#L7) and [standard narrative](../../engine/standard/README.md#follow-a-kiln-reading-through-a-health-policy) need a release check. `python3 scripts/kiln-guide.py compare` also raises StopIteration at [line 28](../../scripts/kiln-guide.py#L28). |

Reproduce outside the browser with three copies of the modules matched by `engine/examples/kiln/*.gkql.json`. Keep one unchanged. In [workshop.rating](../../engine/examples/kiln/workshop.rating.gkql.json#L25), change only series.freshness to 10m in the second and only crossingPolicy.columns.enterAfter.lit to 4 in the third. For each run `dotnet engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll replay engine/examples/kiln/capture --defs "$copy" --space kiln --lateness 0s --out "$out"`.

All three final digests were `caf2e6db07f7b297e8d8a85d9ab19d184aa20b02037fd6103438a8ae0cc47195`. SHA-256 of rating.patches.ndjson was `a4667b9bf1f51823cbbcc40d9c6b0726a6e2f87407f35f3987a387534e2a8a02` for baseline and freshness. With four entering windows it changed to `d165eaaf0f0e358f6090d422e13f9849be9b37c2c3994a854e133da006499dcd`. The first Hot window moved from 10:01 to 10:03. Both recovered at 10:06 and showed No reading at 10:08. The prose gives 10:09. This is a strong reason to score an exercise over its intermediate states.

## Recorded instruction versus live execution

[Panels](../../docs/learn/graph/panels.py#L13) read rows from the checked-in deployment fixture and a result from the [recorded example](../../docs/learn/foundry/gkql-example.js#L15). X12 is historical. The older relationship `r:gnc2kjt3w53om2asbqftm5g4rg` and Healthy → Unhealthy captions are not current replay outputs. The [guide](../../docs/learn/README.md) usefully qualifies what network evidence can mean.

Replay `engine/tests/Sattle.Tests/fixtures/deploy-health` by substituting it for estate in the [CLI command](runtime.md#checks-on-clean-inputs). In readiness.patches.ndjson, revision 3 → 4 of Talks `r:d5da66huwvsqpfiuyypffxrors` changes Ready → NotReady as the ready database count falls 1 → 0 at 10:03. See [tombstone and replacement](../../engine/tests/Sattle.Tests/fixtures/deploy-health/records/records.ndjson#L46). Ready returns at revision 8. The head lineage has complete=false, no sources and zero contributions for this edge despite the operator list. A screen recording cannot fill that gap.

* `python3 -B docs/learn/tests/test_walkthroughs.py` passed. From brainstorm, `node --test tests/atlas.test.cjs tests/content-projection.test.cjs ../docs/learn/tests/graph-journey.test.cjs` passed 21 tests. These check prepared material including the historical recording, not equality to current patches.
* [The Pages build](../../.github/workflows/pages.yml) pins the prior walkthrough commit for packaging. [Run 47879597230](https://github.com/abossard/sattle/actions/runs/47879597230) at 5ea2db8 explicitly passed the packaged Grafeo replay test and published the site. Local packaging remained unverified after a dependency mirror 404 and PyPI timeout. [The separate GQL replay](../../docs/learn/tests/gql-replay.test.mjs) tests missing, critical, recovered and stale synthetic values. It does not exercise the GKQL engine.
* The [early contract checks](../../brainstorm/contracts/docs/VERIFICATION.md) address a finite model. [The Archify source](../../.archify/explainer-sattle-dataflow-20261207-114618/candidate.archify.md) pins d2b772f. The cited engine, Canvas and lab paths still match at baseline. The [packager](../../scripts/package-learn.py) copies the HTML. Keep source, generation command, version and artifact distinct.

## Recover the game without losing its test

[Issue 6](../../archive/github/issues/6.json), especially comment 6902686935, and [research note 13](../../paper/research/13-rattle-in-sattle.md) preserve a visual-first proposal with 17 cases and changing inputs. No working case runner surfaced. KQL was superseded. Retain one question, an executable GKQL submission, optional hints, independent expected graphs, a changed input and a report of the first divergent logical cut with supporting rows. A digest of the final graph alone accepts both kiln histories. Screen-reader, non-Chrome, large-graph performance, recovery of drafts across source changes and newcomer comprehension remain unverified.
