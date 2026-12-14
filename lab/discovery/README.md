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
npm --prefix lab/capture ci --ignore-scripts
node --test lab/discovery/discovery.test.mjs lab/discovery/activity.test.mjs lab/discovery/azure/convert.test.mjs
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
A new run uses new IDs. An observer restart with the same run key keeps the subject IDs.
It changes the epoch, removes old support and records a gap. The collector needs the start and all subsequent changes in order.
The first packet supplies two addresses. The collector withholds the link until a complete pod list starts after the packet arrives.
The addresses must each map to one pod in the same cluster. The pod IDs, addresses and owner bindings must stay consistent. A change to readiness alone does not end a binding.
Keep the versions at packet observation separately from later versions. A packet that arrives during a list needs another complete list.
A missing or changed binding prevents the claim. The observer requests a fresh list after a 15 s pod watch.
An incomplete interval cannot establish that there was no traffic.

[3] The [connection rules](definitions/discovery.connections.gkql.json) require two current pod generations and their direct controller UIDs.
A forwarded TCP SYN at the source with negative reply and ACK flags supports a transport attempt for 60 seconds.
The [activity rules](definitions/discovery.activity.gkql.json) use the direct controller or its parent.
For example, they follow a `ReplicaSet` to its `Deployment` and a `Job` to its `CronJob`.
If the parent is specified but its binding is missing, the rules show no activity for that path.
Recent packets can support activity after an earlier attempt expires.
An ACK alone cannot establish a new initiation.
An address, a grant or a readiness state alone cannot support this edge.
Receipt of an application operation, user outcome, quality and latency stay unknown.

[3] The collector accepts a subset of the [permitted data](../../research/phase-1/experiment.md#permitted-rule-inputs).
It uses Kubernetes list and watch records, Hubble, Azure Resource Graph, selected Azure metrics and activity records.
It uses an opaque ID for the ordered set of dimension names and values. It withholds metrics with missing or repeated dimensions.
It does not use application logs, raw AKS audit records or Prometheus responses.
A Service Bus measurement gives evidence only for its aggregate. The first workload uses RabbitMQ.
The optional `families` setting selects sources. The `owners` setting can remove owner references.
Use a new collector and empty state for each test.

[3] The address check needs complete, ordered observations of pod changes and comparable clocks.
A loss indication can withdraw support. Silence cannot establish complete coverage.
An ID for an Azure resource path cannot establish continuity after replacement.
The tests do not verify access control, clock calibration, independent receipt of messages, live isolation or the [field study](../../research/phase-1/protocol.md).

[3] The [signals graph](definitions/discovery.signals.gkql.json) separates pod readiness, control plane operations,
diagnostic operations and measurements. Inspect the basis, subject, event time, receipt, value, aggregate, unit and interval.
A resource measurement does not specify a user objective. A server duration does not measure the time to a client result.

[1] The [independent comparison](../../research/release/evaluation/projection/README.md) reads published cuts from a running host.
The [browser check](deploy/README.md#offline-check) follows the sources of a transport attempt and an assisted operation.
The endpoint checks use synthetic records. The CPU totals come from a [recorded response](../collector/recordings/app-metrics.ndjson).

## Reported operations in one minute

[1] In the [signals graph](definitions/discovery.signals.gkql.json), select a `DiagnosticMinute` and inspect its sources.
Use UTC. A report covers the same resource, operation and category from the start of the minute up to the next minute.
It counts the available records, known outcomes, successes and reported durations. Unknown outcomes stay out of the success fraction.
A zero duration counts. An absent duration stays out of the mean. A zero denominator gives no value.

[3] The rule `reportedResults` gives **Failure observed** if any known result failed.
With no failure and at least one unknown result, it gives **Incomplete**.
Otherwise it gives **Reported success**. Collection coverage stays unknown.
The result concerns the diagnostic records. It cannot establish user health or prove complete delivery.

[2] The [correction test](discovery.test.mjs) starts with three records, two reported outcomes and two durations.
The success fraction is 0.5. The mean of 0 and 32.5 ms is 16.25 ms.
A correction changes the mean to 20 ms and the fraction to 1.
The result is still Incomplete until withdrawal of the record with the unknown outcome.
