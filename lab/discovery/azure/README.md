# Azure network and application records

[3] The [converter](convert.mjs) reads one [lab envelope](../../CAPTURE-FORMAT.md) per line.
Use version 1 and a UTC `capturedAt` value. Keep the delivery order.
Give the native data in `payload`. Use a separate process and a new output directory for each run.

| Source | Input | Limit |
| --- | --- | --- |
| `vnet-flow-log` | One [Network Watcher record](https://learn.microsoft.com/en-us/azure/network-watcher/vnet-flow-logs-overview#sample-log-record) or its `records` array in a JSON object. Use 13 fields for `flowLogVersion` 2 or 4 and 16 for 5. | The tuple gives direction at one network interface. The counters apply since the previous update. A flow can have more than one observer. A flow cannot show which application received a request. |
| `app-dependencies` and `app-requests` | One [AppDependencies](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/appdependencies) or [AppRequests](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/apprequests) row. A [Log Analytics response](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/api/response-format) must have one `PrimaryResult` table. | Use `_ResourceId`, `AppRoleName` and, if available, `AppRoleInstance` for each party. Keep `TimeGenerated`, `_ItemId`, `OperationId`, `Id`, `ParentId`, `ItemCount`, `Success` and `DurationMs`. A query error gives a gap. |
| `otlp-traces` | An [OTLP JSON](https://opentelemetry.io/docs/specs/otlp/#json-protobuf-encoding) export with `resourceSpans[].scopeSpans[].spans[]`. Use [service attributes](https://opentelemetry.io/docs/specs/semconv/resource/service/) and the [span fields](https://github.com/open-telemetry/opentelemetry-proto/blob/main/opentelemetry/proto/trace/v1/trace.proto). | Supply `service.name` and any available `service.namespace` and `service.instance.id`. Use hexadecimal IDs, numeric span kinds and decimal strings for nanosecond times. Durations must fit a JavaScript safe integer. |

[3] The default run includes network evidence. Use `--assisted` only for a separate run with existing application telemetry.
The [study](../../../research/phase-1/experiment.md#permitted-rule-inputs) excludes it from the primary test.
The converter replaces identifiers with opaque values. It excludes request content, paths and span names.

[3] An operation needs one client span and one direct server span in the same trace and source system.
The server parent ID must equal the client span ID. A second possible receiver prevents the link.
A group of calls or an Application Insights sample with `ItemCount` above one cannot supply this link.
A missing item count or sampling flag gives no evidence of complete coverage.
Inspect the two durations and states separately. Neither gives the user outcome.
The converter assumes unique trace and span IDs in each source system and one scope per run.

[3] To correct a record, supply its new values with the same identity and a later capture time.
For a withdrawal, repeat the record with a later capture time and `meta.deleted` set to `true`.
A repeated poll at the same time as a different reading cannot determine which value to use.
Withhold the disputed value. Keep the gap in a separate receipt so that it survives a refusal of the update.
A later authoritative reading can restore the value. The gap remains in the history.
This control applies to the entire envelope. For known loss, supply `lost` and the event `time` in the payload.
A gap cannot establish that traffic stopped. The converter keeps the record keys and versions in memory for the run.

[3] The VNet reader accepts a 13-digit Unix time in milliseconds.
A timestamp in seconds gives `invalidFlowTuple`. See the [field order](../../CAPTURE-FORMAT.md) and the [Network Watcher example](https://learn.microsoft.com/en-us/azure/network-watcher/vnet-flow-logs-overview#sample-log-record).

## Offline check

[1] From the repository root, run the [tests](convert.test.mjs).

```sh
dotnet build engine/src/Sattle.Cli -c Release
npm --prefix lab/capture ci --ignore-scripts
node --test lab/discovery/azure/convert.test.mjs
```

[2] The [public request recording](../../collector/recordings/app-requests.ndjson) has 18 rows and 11 distinct record IDs.
It lacks trace IDs. The [OpenTelemetry example](../../../brainstorm/contracts/examples/otel.json) gives one server span.
Neither input supplies a pair. The paired records and network tuples in the tests are synthetic.

[3] For an assisted replay, set `native` to the path of a private NDJSON file.
Keep the input, the converted records and all output outside Git.

```sh
work=$(mktemp -d)
mkdir "$work/input"
node lab/discovery/convert.mjs --assisted < "$native" > "$work/input/data.ndjson" &&
dotnet engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll replay "$work/input" \
  --defs lab/discovery/definitions --space discovery --chunk 1 --no-flush --lateness 0s --out "$work/results"
```

[3] Inspect `network.final.snapshot.json` and `operations.final.snapshot.json` in the results directory.
Compare `operations.lineage.ndjson` with `master.lineage.reverse.ndjson`.
A withdrawal of either required record removes the operation from both results.

## Recorded requests

[1] The [offline test](convert.test.mjs) reads all three [recorded responses](../../collector/recordings/app-requests.ndjson).
The responses contain 18 rows with 11 distinct item IDs. The server reported success and durations of 1 ms for ten items and 6 ms for one.
None supplies a trace ID and parent span ID that can connect a request to a matching client operation.
The master graph contains 11 unlinked observations. The operations graph has no links.
These records cannot establish which other service sent the request or what the user saw.
