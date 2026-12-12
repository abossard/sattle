# From one Azure Monitor record to Canvas

[Phase 3 checklist](../../PLAN.md#phase-3-checklist) · [Independent checks](audit.md) · [Expected results](expected.md) · [Measured results](evidence/results.json) · [Additional controls](controls.md)

**The arithmetic mean was 1,200,634 nanocores.** The test threshold was 1,200,000.
Canvas showed `Unhealthy` for this measurement. The observation gives no evidence that an application failed.

The engine and the test oracle agreed at all 16 cuts for admitted rows.
Two answers differ if all late evidence is valid. At two other cuts, the health graph has no indication of a known gap.
Canvas also lost information about a withdrawal.
A person can check the calculation with the public recording and the rules. Canvas alone cannot supply the full explanation.

## From the source to the signal

1. Open [line 1](../../lab/collector/recordings/app-metrics.ndjson#L1). Find `eventhub:metrics/0/3338`.
   Use the first record for the minute from 09:39 to 09:40 UTC on 25 November 2026.
   The [source check](expected.md#source-and-scope) identifies the four times and the limit of the claim.
2. The [collector](../../lab/collector/collect.py#L99-L111) reads both recorded polls for `app-metrics`.
   Partition 0 has sequence numbers 3338 to 3347 and 3344 to 3349.
   Of 64 records, 16 are duplicates. The collector gives 40 and 8 new records.
   The [test](evidence/inputs.py) selects the first output envelope without changes. It checks its SHA-256 and fields against the source.
3. The [adapter](../../engine/src/Sattle.Runtime/RecordAdapter.cs#L80) reads `records:MetricRow`.
   It uses the payload key for `$recordKey`. The [test module](evidence/definitions/minute.module.gkql.json) requires the total and count.
   It omits the recorded average, minimum, maximum and position from the row.
4. The [first projection](evidence/definitions/minute.ingest.gkql.json) requires a 60 second interval and a positive count.
   The [admission rule](../../engine/src/Sattle.Runtime/Engine.cs#L455) permits 25 minutes of lateness for this port.
   The [retain operator](../../engine/src/Sattle.Runtime/Operators.cs#L2488) removes the row 30 minutes after event time.
5. The [second projection](evidence/definitions/minute.policy.gkql.json) uses the Reading for `UsageNanoCores`.
   It divides the total by the count and compares the result with the threshold.
   The [browser test](evidence/canvas.mjs) follows the connection from Signal to Reading.

### Property sources

| Graph and rule | Identity and property sources |
| --- | --- |
| master · `resourceName` | The lower case resource ID gives the Resource identity and name. This ID identifies a path. A new instance can have the same path. |
| master · `recordReading` | The collector key gives the Reading identity and `receiptKey`. The metric gives the name. The event time gives `at`. The source gives `total` and `count`. |
| master · `connectReading` | Reports connects the Resource to the Reading from the same row. It has no properties. It shows no service call. |
| health · `compareMean` | The Reading key gives the Signal identity. The Reading gives the name and both inputs for `mean`. The rule gives `threshold`. The comparison gives `state`. |

The [lineage results](evidence/results.json) include the four IDs, rules, operators and the reverse connection.
The Signal has one source, the Reading in role `m`. The threshold is a constant in the rule.
The Signal properties give no resource ID or event time. Use the Reading to identify both.
Only Reading has the collector key as a property. The standard [collector module](../../lab/collector/definitions/collector.module.gkql.json) omits this field.
The test oracle uses the property names in the GKQL files.
The [export](../../engine/src/Sattle.Runtime/Export.cs#L37-L42) and Canvas use `minute.name` and `minute.threshold`.
The [kernel](../../engine/src/Sattle.Core/Kernel.cs#L74-L82) uses the same two names. The module name distinguishes them.
The tests require both exact names before comparison.
The [lineage reader](../../engine/src/Sattle.Runtime/LineageReader.cs#L22) gives `complete=true` for each master element.
It gives `MetricRow` and zero source elements. There is no map from each property to its source.
The table above uses the definitions and source records. The test module explicitly keeps the collector key as a property.
This key does not identify the event hub delivery. Use the [recording](expected.md) to get that evidence.

## Changes at each cut

The coordinator published the [expected results](https://github.com/abossard/sattle/commit/fbe054a134e1b0f58cb80de263aa531cb9d0a595) before the first engine test for this case.
The test oracle uses the source and the specified conditions. It calculates each answer again from all inputs through that cut.
The [check](evidence/check.py) starts a new local host for each cut. Each host gets all inputs through that cut.
The [module](evidence/definitions/minute.module.gkql.json) has version 1.0.0 in all tests.
Use the SHA-256 values in [versions](evidence/results.json) to identify each test input and policy.
The two threshold controls change only the constant in the policy file. They use separate runs.
A separate CLI replay of each input sequence gave zero rejected records and the same state digest as the host.
The test script checks the logical time, row count, late rows and loss markers. It starts with empty graphs at revision 0.
For each patch it checks both revisions and each previous value. It applies the edits and checks the result against the snapshot and the test oracle.
A cut without edits must keep the previous graph. The test also checks that previous patches stay the same.

Each revision number below applies separately to both graphs. All times are logical times in UTC.
Revision 1 adds Resource, Reading and Reports to master and Signal to health.
Revision 2 removes all four elements. Revision 0 and revision 2 have no Signal. Interpret this as Unknown.
The [result file](evidence/results.json) gives all cuts, the causes in master and both patch sequences for `withdraw`.

| Test | Time, revision and health state in sequence | First effect and cause |
| --- | --- | --- |
| base | 09:59 · 1 Unhealthy | `metrics#2` adds the row. The mean is 634 above the threshold. |
| equal | 09:59 · 1 Unhealthy | The test starts with the threshold at the mean. Equality meets the condition. |
| above | 09:59 · 1 Healthy | The test starts with the threshold at 1,200,635. The source is identical. |
| limit | 10:04 · 1 Unhealthy | Arrival at the limit passes admission. |
| late | 10:05 · 0 Unknown | At cut 1 the port excludes the row. The late row count is 1. |
| withdraw | 09:59 · 1 Unhealthy → 10:01 · 2 Unknown | At cut 2 the [adapter](../../engine/src/Sattle.Runtime/RecordAdapter.cs#L97) gives the previous row with a negative row weight. `metrics#4` removes the result. |
| late_delete | 09:59 · 1 Unhealthy → 10:05 · 1 Unhealthy → 10:09 · 2 Unknown | At cut 2 the port excludes the withdrawal. The late row count is 1. At cut 3 `advance#5` causes expiry. |
| expiry | 09:59 · 1 Unhealthy → 10:08 · 1 Unhealthy → 10:09 · 2 Unknown | The value stays until cut 3. At the exact limit `advance#4` causes expiry. |
| lost | 09:59 · 0 Unknown | Cut 1 has a loss marker without a measurement. No row enters the engine. |
| marked | 09:59 · 1 Unhealthy → 10:01 · 1 Unhealthy | At cut 2 the marker changes the coverage information. The row stays. |

**Two differences in health state.** The [second calculation](evidence/evidence-model.json) uses all valid changes.
It also requires an indication of each known gap for each affected graph. For a valid late reading the answer at 10:05 in `late` is Unhealthy.
For an authoritative withdrawal at 10:05 in `late_delete` the answer is Unknown.
The port excludes either sign after 10:04. A late row count alone cannot identify which claim needs a correction.
Expiry removes the old result at 10:09. It does not correct the earlier history.
In the original ten cases the [test script](evidence/inputs.py) supplies the control inputs after collection.
The poll procedure does not supply these withdrawal and loss records. A failed poll can give no output.
These controls do not establish that Azure lost or withdrew the recorded observation.

### Loss and the state digest

The [engine](../../engine/src/Sattle.Runtime/Engine.cs#L508-L515) marks a partial window on master only.
At cut 1 of `lost` and cut 2 of `marked`, `/graphs/master/windows` gives one loss for 09:39.
The response from `/graphs/health/windows` gives an empty `partialWindows` list in both cases.
The test requires a gap indication for both graphs under the evidence model.
An empty list does not establish full coverage.

The [state digest](../../engine/src/Sattle.Runtime/Engine.cs#L673-L687) from `/health` covers the graph space.
It includes graph elements and window samples. It excludes the partial window list.
The digest agrees for `base` and `marked`. It also agrees for `late` and `lost`.
The [heartbeat controls](audit.md#additional-expected-results) compare the same clock and graphs with different loss information.

## Canvas

Use the Data graph view and select Elements. The browser uses the local engine and its patches.
The test starts at revision 0, advances to revision 1 and checks the property values and edge direction.
It also compares the two GKQL definitions in the Projection editor with the files.

* [Reading](evidence/screens/base-reading.png). The inspector includes the total, count, time and collector key. The right side of the picture cuts off part of the key. The browser test reads the full text of the property.
* [Signal](evidence/screens/base-signal.png). The inspector gives the mean, threshold, state, `compareMean` and one source. Select the master link to examine the Reading. [Canvas](../../canvas/src/app/workspace.ts#L389) stops the forward lineage check at the master graph.
* [Previous Signal](evidence/screens/withdraw-signal.png) and [removal](evidence/screens/withdraw-removal.png). After withdrawal, the user can select revision 1. The properties are still available. The [request](../../canvas/src/source/engine-protocol.ts#L24) has no revision. The [host](../../engine/src/Sattle.Runtime/LineageReader.cs#L39) checks the current graph and gives HTTP 404, `UnknownElement`. The [inspector](../../canvas/src/ui/Inspector.tsx#L143) reports no correspondence data. This does not show the previous support.
* [Loss marker](evidence/screens/marked-signal.png). The host gives 10:01 as logical time. The Data graph view shows only the last graph revision at 09:59. [Canvas](../../canvas/src/source/engine-protocol.ts#L21) requests [batches](../../engine/src/Sattle.Runtime/Host.cs#L1006-L1010). These are empty in this test. Even a [batch with values](../../engine/src/Sattle.Runtime/Host.cs#L742-L754) has no field for the loss marker.
* [Source link](evidence/screens/base-link.png). After selection, the inspector shows the master Reading. The Graph control, element list and time control stay on health. The [link](../../canvas/src/ui/Inspector.tsx#L22-L25) changes the selection. The [active graph](../../canvas/src/state/reducer.ts#L42-L44) has a separate control.
* [Resource](evidence/screens/base-resource.png). The reverse lineage request succeeds with an empty list. The inspector gives the same message about missing correspondence data as for a failed request. The [inspector](../../canvas/src/ui/Inspector.tsx#L139-L143) does not show the input row type.
* [Late delivery](evidence/screens/late-empty.png) and [lost delivery](evidence/screens/lost-empty.png). Both views show empty graphs at `0 s`, revision 0. The host gives 10:05 with one input row and 09:59 with no input row respectively. Canvas did not request `/health` in the tested views. The browser did not show the late row count. The indication `Rejected: 0` does not verify adapter admission.
* [Late withdrawal](evidence/screens/late_delete-removal.png) and [expiry](evidence/screens/expiry-removal.png). The time control omits the middle cut without a patch. Both removals occur at 10:09. The displayed causes are `advance#5` and `advance#4`. In these two tests and in `withdraw`, the earlier Reading also gives HTTP 404 for [reverse lineage](../../engine/src/Sattle.Runtime/LineageReader.cs#L113).

The [workspace](../../canvas/src/app/workspace.ts#L385-L400) uses graph, kind and element ID for a lineage lookup.
The key has no revision. These tests open a completed replay. They do not establish whether a previous response stays in use during a live change.
The browser checks apply to the specified views in Chrome. They give no evidence of use by a new operator.
The tests identify missing evidence for complete inspection. They do not give approval for product release.

## Reproduction

Use a clean checkout from GitHub. Use Bash at the repository root.
The tests used Python 3.15.3, .NET SDK 11.0.101, Node 26.15.0 and Google Chrome 158.0.8127.109.
The commands use previously downloaded packages. Keep the output outside the repository.

```sh
set -euo pipefail
cd -P .
d=$(mktemp -d)
e=research/phase-3/evidence
test -z "$(git status --porcelain)"
git diff --exit-code 291761e HEAD -- engine canvas lab
python3 -B "$e/oracle.py" | cmp - "$e/expected.json"
dotnet build engine/src/Sattle.Cli -c Release -p:NuGetAudit=false
cli=engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll
dotnet "$cli" check --defs "$e/definitions" --plan
npm ci --prefix canvas --offline --ignore-scripts --no-fund --no-audit
npm install --prefix "$d/browser" --offline --ignore-scripts --no-save --no-audit --no-fund playwright@1.65.2
NODE_PATH="$d/browser/node_modules" python3 -B "$e/check.py" --output "$d/results.json" --pictures "$d/screens"
cmp "$d/results.json" "$e/results.json"
python3 -B "$e/extra.py" "$d/extra.json"
cmp "$d/extra.json" "$e/extra.json"
test -z "$(git status --porcelain)"
```

For a separate inspection, keep the same shell and run these commands.
Use a new directory for each collector replay. The collector uses the previous output as its state.
The diagnostic `outside overlap: 2` applies to the separate `app-platform-metrics` stream.

```sh
python3 -B "$e/inputs.py" "$d"
dotnet "$cli" serve "$d/base/capture" --defs "$d/base/definitions" --space metricTest \
  --chunk 1 --advance-every 60s --lateness 60s --no-flush --port 50631
```

In a second terminal at the repository root, start Canvas. Open the address below.

```sh
cd canvas
VITE_CANVAS_EXAMPLES=off ENGINE_PORT=50631 npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Use `http://127.0.0.1:5173/#source=engine&view=data`.
Select **Elements**, **health** and **Signal**. Examine the source link in the inspector.
Stop each local server with Control+C.

The [replay clock](../../engine/src/Sattle.Runtime/Replay.cs#L301-L319) advances before the adapter reads an envelope.
The CLI option `--lateness` sets the clock difference. The port has its own limit in the GKQL file.
To examine a control, use its name in place of `base` in both paths.
