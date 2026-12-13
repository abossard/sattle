# Discovery from platform records

[3] The collector in [convert.mjs](convert.mjs) reads native envelopes from the [lab](../capture/lib/envelope.mjs).
It gives the engine only records for the [discovery graph space](definitions/discovery.module.gkql.json).
Use separate processes and files for collection, inference and evaluation.
Keep the raw inputs and all private results outside Git.

[3] Start with [Azure Monitor](monitor/README.md) and [network observations](azure/README.md). Use existing Application Insights and OpenTelemetry data only for a separate comparison. See the [isolated observer](deploy/README.md) for deployment checks.

## Offline test

[2] From the repository root, build the CLI. Check the definitions before replay.

```sh
dotnet build engine/src/Sattle.Cli -c Release
export SATTLE_TEST_CLI="$PWD/engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll"
dotnet "$SATTLE_TEST_CLI" check --plan --defs lab/discovery/definitions --space discovery
node --test lab/discovery/discovery.test.mjs
```

[2] The [test](discovery.test.mjs) uses the envelope writer, a local test destination for the sender and the release CLI.
It changes names and labels, changes the order of a list, removes input sources and changes a controller.
It checks loss, withdrawal, restart and the difference between an address and a receiver.
No Azure service is necessary.

[3] For a separate offline replay, set `native` to the path of a native NDJSON file.
Use new, empty, private directories for `records` and `output`.
Keep the input and its original order. Keep the converted files to repeat a run.
Discard the output of a failed conversion.

```sh
node lab/discovery/convert.mjs < "$native" > "$records/input.ndjson" &&
dotnet "$SATTLE_TEST_CLI" replay "$records" --defs lab/discovery/definitions --space discovery \
  --chunk 1 --no-flush --lateness 0s --out "$output"
```

## Meaning of the result

[3] The [input rules](definitions/discovery.ingest.gkql.json) show evidence for the active run.
A new run uses new IDs. The collector must receive the start and all subsequent changes in delivery order.
A current pod needs one address binding in the cluster at the event time.
The [connection rules](definitions/discovery.connections.gkql.json) require two current pod generations and their controller UIDs.
A forwarded TCP SYN at the source with explicit negative reply and ACK flags supports the transport edge for 60 seconds.
An address, a grant or a readiness state alone cannot support this edge.
Receipt of an application operation, user outcome, quality and latency stay unknown.

[3] The collector accepts a subset of the [permitted data](../../research/phase-1/experiment.md#permitted-rule-inputs).
It uses Kubernetes list and watch records, Hubble, Azure Resource Graph, selected Azure metrics and activity records.
It withholds metrics with unresolved dimensions. It does not use application logs, raw AKS audit records or Prometheus responses.
A Service Bus measurement gives evidence only for its aggregate. The first workload uses RabbitMQ.
The optional `families` setting selects sources. The `owners` setting can remove owner references.
Use a new collector and empty state for each test.

[3] The address check needs complete, ordered observations of pod changes and comparable clocks.
A loss indication can withdraw support. Silence cannot establish complete coverage.
An ID for an Azure resource path cannot establish continuity after replacement.
The tests do not verify access control, clock calibration, independent receipt of messages, live isolation or the [field study](../../research/phase-1/protocol.md).
