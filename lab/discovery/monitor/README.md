# Azure Monitor input

[3] Use the [offline infrastructure check](infra/README.md) first. The [reader](collect.py) accepts a private file or queries one authorized Log Analytics workspace for one UTC interval. Use the [network and application converters](../azure/README.md) for Network Watcher flow logs and OpenTelemetry. No application change is necessary for replay.

| Table | Evidence | Limit |
| --- | --- | --- |
| [AzureDiagnostics](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/azurediagnostics) | Resource, operation, category, time, result and available duration in milliseconds | An operation result applies to that operation. Resource-specific tables need separate queries. |
| [AzureActivity](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/azureactivity) | Resource and control plane operation ID, time and status | A successful change does not establish that a user request succeeded. |
| [AzureMetrics](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/azuremetrics) | Resource, approved metric, interval, unit and separate aggregate values | A count has unit count. A missing value is unknown. Export can remove dimensions. |
| [AppDependencies](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/appdependencies) and [AppRequests](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/apprequests) | Optional comparison with existing telemetry | Use `--assisted` in a separate run. Keep the server and client evidence separate. |

[2] Run these checks from the repository root. The tests use a local substitute for the query service. No account is necessary.

```sh
python3 -B lab/discovery/monitor/test_collect_monitor.py
node --test lab/discovery/monitor/infra/infra.test.mjs lab/discovery/azure/convert.test.mjs
```

[3] To repeat a conversion, give `--replay` the path to a private NDJSON file of version 1 envelopes. Use the table name for `source` and the query response for `payload`. Use a new private directory for output. Discard partial output if the process fails.

```sh
python3 -B lab/discovery/monitor/collect.py --replay "$native" > "$records/input.ndjson"
```

[3] For an approved live read, replace `--replay "$native"` with `--workspace "$workspace" --start "$start" --end "$end"`. Use the approved reader identity. Give the workspace ID and the UTC times. The interval includes the start and excludes the end. A failed query, partial result, duplicate column or result above 10,000 rows gives a gap. Reduce the interval before a new read. Do not combine the IDs of separate processes.

[3] The converter requires a source ID, a resource ID and an event time for each platform row. It replaces private IDs and diagnostic operation names with opaque values. It does not query request bodies, addresses or application properties. Check the [diagnostic settings](https://learn.microsoft.com/en-us/azure/azure-monitor/platform/diagnostic-settings), the actual table schemas, privileges, delivery delay and coverage independently. An empty table cannot establish complete delivery. No live result is available.

## Virtual network flow logs

[3] Enable the [flow log](infra/flow.bicep) only for the isolated test network.
The [reader](flows.mjs) uses the same collector identity as the workspace reader.
It follows [every list marker](https://learn.microsoft.com/en-us/rest/api/storageservices/list-blobs).
Each [conditional read](https://learn.microsoft.com/en-us/rest/api/storageservices/get-blob) uses the previous ETag of that blob.
An unchanged file needs no conversion. The reader checks all returned records of a changed file.
A failed request, repeated marker or incomplete list gives a gap with unknown loss count.
Absence of a blob does not prove that no traffic occurred.

[2] The [offline check](../azure/convert.test.mjs) uses two pages, two storage names with reserved characters,
unchanged reads, a repeated marker, a failed second page and an invalid response.
Run `node --test lab/discovery/azure/convert.test.mjs lab/discovery/deploy/deploy.test.mjs`.
The network graph reports the tuple direction and its counters.
A tuple alone cannot establish a controller, operation receipt or a user result.
Live delivery, storage growth, traffic volume and retrieval cost remain unverified.
