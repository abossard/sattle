# Build the demo health graph in Sattle

[Trace a project flow in Canvas](http://localhost:5173/#guide=core-portable-flows) · [Open the CORE health mirror](http://localhost:5173/#guide=core-health) · [Inspect ontology gaps](http://localhost:5173/#guide=core-ontology-gaps)

## Listen for metrics

```sh
./scripts/health-mirror.sh curate-flows --offline
./scripts/health-mirror.sh prepare-project
./scripts/health-mirror.sh listen-diagnostics "$EH_NAMESPACE" "$METRIC_HUB"
```

Azure Monitor publishes `AllMetrics` from each demo Container App to the regional hub. The listener records the partition and sequence. Then it sends each selected metric to the running graph. The UTC window of the metric comes from the `time` and `timeGrain` of the event.

To trace live graph values to receipt files, run `./scripts/health-mirror.sh verify-diagnostics` in a second terminal. [Open the live readings in Canvas](http://localhost:5173/#guide=core-app-telemetry).

Provision new apps with the [diagnostic setting](projects/ahm-model-demo/container-app-diagnostics.bicep). After the inventory refresh, the naming rules assign the app to a class. Apps without a class appear in `ontologyGaps`.

To replay saved deliveries offline, use `./scripts/health-mirror.sh serve-project` after `prepare-project`.

Start Canvas in a second terminal.

```sh
npm --prefix canvas ci
npm --prefix canvas run dev
```

## Compare with the captured Azure Health Model

```sh
./scripts/health-mirror.sh prepare
./scripts/health-mirror.sh verify all
./scripts/health-mirror.sh verify-rules --draft
./scripts/health-mirror.sh compare-discovery
```

| Check | What to look for |
| --- | --- |
| `verify all` | Entity states, links and signal readings at each Azure checkpoint |
| `verify-rules --draft` | Names that are not mapped and names that are ambiguous, after you edit a rule in a temporary draft |
| `compare-discovery` | Each authored flow and its deployed apps, compared with the Azure model after the replay |

## Model a user flow

1. Open [the project ontology](projects/ahm-model-demo/flows.json). Find **Run a Task**.
2. Follow a step to its necessary app class. The naming rules map the names of deployed apps to classes.
3. Apply the file to the local inventory and rebuild the graph.

```sh
./scripts/health-mirror.sh curate-flows --offline
./scripts/health-mirror.sh prepare-project
./scripts/health-mirror.sh compare-discovery
```

Restart the project listener. In Canvas, open **Model user flows in the ontology**. Select a step to see its evidence.

## Read metrics and Kusto results

| Source | Measurement | Canvas graph |
| --- | --- | --- |
| Event Hubs diagnostic metrics | CPU, memory, response time and restarts in the interval that Azure emitted | `appTelemetry` |
| Log Analytics | HTTP outcomes for each route and dependency spans in a request | `workloadFlows`, `appTelemetry` |
| Deployed signal definitions | Configured metric and KQL values, thresholds and states that were evaluated | `signals` |

```sh
./scripts/health-mirror.sh curate-flows --print-kql routes
./scripts/health-mirror.sh curate-flows --hours 72
./scripts/health-mirror.sh prepare-project
```

Edit [metric settings](projects/ahm-model-demo/metrics.json), the [request query](projects/ahm-model-demo/request-routes.kql) or the [dependency query](projects/ahm-model-demo/request-dependencies.kql). The collector fills in the [resource and time filters](projects/ahm-model-demo/request-scope.kql) from the local deployment inventory. A fresh capture needs an authenticated Azure CLI.

## Capture this deployment again

Set `MODEL_ID` to the resource ID from the Azure overview of the health model.

```sh
export MODEL_ID="$(jq -r .model.sourceId lab/health-mirror/fixture/model.json)"
export RESOURCE_GROUP_ID="${MODEL_ID%/providers/*}"
./scripts/health-mirror.sh capture "$MODEL_ID"
./scripts/health-mirror.sh inventory "$RESOURCE_GROUP_ID"
```

Capture again after Azure evaluates the signals. If the model configuration changes, use a new `MIRROR_FIXTURE` and `MIRROR_WORK` directory for that version.

```sh
./scripts/health-mirror.sh capture-network "$RAW_CHECKPOINT_DIR" 72
./scripts/health-mirror.sh import-flows "$VNET_ID" "$FLOW_BLOB"
```

`RAW_CHECKPOINT_DIR` is a directory under the `raw/` of the fixture. Flow imports need a downloaded Network Watcher blob from the same VNet. The shell aliases its addresses before publication.

## Replay an archived capture through a separate hub

Set `EH_NAMESPACE` and `EH_HUB` to a dedicated single-partition hub. Stop the local replay server before you use its port for the listener.

```sh
npm --prefix lab/capture ci
./scripts/health-mirror.sh listen "$EH_NAMESPACE" "$EH_HUB"
```

After the listener prints `from latest`, run these commands in a second terminal.

```sh
./scripts/health-mirror.sh publish "$EH_NAMESPACE" "$EH_HUB"
./scripts/health-mirror.sh verify-stream
./scripts/health-mirror.sh watch "$MODEL_ID" "$EH_NAMESPACE" "$EH_HUB"
```

The inventory watcher refreshes the resource metadata every five minutes. Platform metrics enter through the dedicated diagnostic listener.

## Edit the model

| Artifact | What it controls |
| --- | --- |
| `definitions/mirror.module.gkql.json` | Types, identities, labels and graph inputs |
| `definitions/mirror.health.gkql.json` | Archived Azure configuration and child-state rollups |
| `definitions/mirror.projectHealth.gkql.json` | Editable CPU and memory thresholds for the independent project |
| `definitions/mirror.workloadFlows.gkql.json` | Flow, component and app relationships |
| `projects/ahm-model-demo/flows.json` | Project vocabulary, user flows, steps and required app classes |
| `fixture/flow-ontology.json` | Project ontology applied to the captured resource group |
| `definitions/mirror.ontologyGaps.gkql.json` | Apps that are not mapped and apps that are ambiguous |

The user-flow projection uses deployment facts and the project ontology. The separate health mirror uses the configured signal and rollup rules of Azure. The verifier reads the evaluations of Azure from `reference.json`. Captures, reports and edited drafts stay local.
