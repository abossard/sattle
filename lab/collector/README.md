# Collector

The collector changes source data to [keyed records](../CAPTURE-FORMAT.md#keyed-records-for-local-replays). The [protocol](../../engine/PROTOCOL.md) gives the rules for these records. The engine has no code for the sources. This folder has the formats of the sources.

```mermaid
flowchart LR
  LA[Log Analytics<br/>raw table rows] --> C
  P[Prometheus<br/>range query points] --> C
  K[Kubernetes metrics API<br/>node and pod usage] --> C
  H[Event Hubs<br/>Azure Monitor AllMetrics] --> C
  C[collect.py<br/>one poll per stream] -->|records:RowType<br/>appended| O[(output ndjson)]
  O -->|read back on start| C
  O -->|serve --live --follow<br/>or replay| E[engine]
```

## Run

```sh
python3 -B lab/collector/collect.py --streams lab/collector/streams.json --out OUT.ndjson \
  --workspace WORKSPACE_ID --prometheus QUERY_ENDPOINT --eventhubs NAMESPACE [--context KUBE_CONTEXT] \
  [--resources FILE] [--every 60] [--polls N] [--record DIR]
python3 -B lab/collector/collect.py --streams lab/collector/streams.json --out OUT.ndjson --replay lab/collector/recordings
python3 -B lab/collector/test_collect.py
```

- Sign in with `az login` first.
- `--resources FILE` names a JSON file. The file maps the name of a resource or a hub to its Azure ID or its real name.
- The collector reads the metrics API with `kubectl get --raw`.
- The collector reads a hub with [eh-consume.mjs](../capture/eh-consume.mjs) and the consumer group `sattle-capture`. It reads from the start of the window to the end that the hub holds.

## Streams

A stream is one query of one plugin. The file [streams.json](streams.json) gives the row type for the records of each stream.

| Plugin | Stream fields | One record | Event time | Position |
|---|---|---|---|---|
| `log-analytics` | `table`, `columns`, optional `where`, `key` | one row, with the columns as values | the column `TimeGenerated` | ingestion time |
| `prometheus` | `query`, `step`, `labels` | one point: `metric`, `at`, `value` and the listed labels | `at` | sample time |
| `azure-monitor-hub` | `hub` | one metric record: `resourceId`, `metric`, `at`, `grain` (s), `total`, `average`, `minimum`, `maximum`, `count` | `at` | enqueued time |
| `azure-metrics` | `resource`, `namespace`, `metrics`, optional `aggregations`, `grain`, `settle`, `filter` | one bucket: the values of `azure-monitor-hub` and the name `resource` | `at` | bucket time |
| `kubernetes-metrics` | `kind` (`nodes` or `pods`) | one node or one container of a pod: `kind`, `namespace`, `name`, `container`, `at`, `window`, `cpu` (cores), `memory` (bytes) | `at` | scrape time |

- The position is a time in the source. The collector uses it to continue after a stop.
- Each record has `meta.source` (`plugin:stream`) and `meta.position`.
- The record key starts with the name of the stream. The other part identifies the reading:
  - A Log Analytics row uses the columns in `key`, such as `_ItemId`. Without `key`, it uses a hash of the row.
  - A Prometheus point uses its labels and its time.
  - An Azure metric uses the resource, the metric and the time.
  - A Kubernetes reading uses the object and the scrape time.

For `azure-monitor-hub`, a diagnostic setting must send `AllMetrics` to the hub.

The plugin `azure-metrics` is different from `azure-monitor-hub` in these points:

- It can read metrics that a diagnostic setting does not export.
- It can use a different `grain`.
- A `filter` can divide a metric by a dimension. Each dimension value then gives one bucket. The value is only in the key.
- It reads only the listed metrics.
- An aggregate that the stream does not request is `null`. The default for `aggregations` is `Total` and `Count`. Thus `average` is `null` by default, and the mean is `total / count`.

## Positions and restart

```mermaid
sequenceDiagram
  participant C as collect.py
  participant S as source
  participant O as output
  C->>O: on start, read the last position and the recent keys of each stream
  loop every poll
    C->>S: window from the last position minus the overlap to now
    S-->>C: readings
    C->>O: gap records and new readings, or a heartbeat
  end
```

- The first poll starts `backfill` seconds before the present time. The default is 900 s.
- Each later poll starts at the last position minus the `overlap` of the stream. The default is 300 s.
- If a reading in the overlap is new, the collector writes it.
- If the source changed a reading in the overlap, the collector writes it again with the same key. The later `capturedAt` makes the engine replace the first reading.
- If a reading in the overlap did not change, the collector does not write it again.
- If a poll finds nothing to write, the collector writes a heartbeat.
- The overlap must include the full time in which a source can change a reading. It must not be longer than the lateness of the input that reads it.
- The collector requests Prometheus points on a fixed grid of steps. The grid ends one step before the present time.
- It reads a bucket of `azure-metrics` when the bucket closed `settle` seconds ago. The default is 60 s.

The output is the only state:

- If a crash cut the last line, the collector removes that line at the start. The next poll writes the missing records.
- A run with a restart writes the same output as a run without one. The [test](test_collect.py) compares the two files.

### Gap records

A gap record has `"lost": 0`, `countKnown: false`, the start and the end. The field `reason` gives one of these causes:

| `reason` | Cause | What the collector does |
|---|---|---|
| `pollFailed` | A read failed. | The next poll reads the window of the failed poll again. |
| `outsideOverlap` | The source sent a reading that is as old as the start of the overlap, or older. | It does not write the reading. It writes the number of these readings to stderr. |
| `recordConflict` | One poll gave two different values for the same key and position. | It writes no value for the key. |

- After a restart, the collector reads the start of a failed poll from the output (`meta.retryFrom`).
- For `outsideOverlap`, the collector does not compare the values. Thus the gap can also refer to a reading that did not change.

### Missing values

- A missing reading stays missing. A gap in Prometheus gives no record.
- These values become `null`: NaN, an infinity, a null of Log Analytics and a quantity that the metrics API does not give.
- A measured zero stays `0`.
- A bucket without a value gives no reading.
- Declare fields that can be `null` as `optional` in the row type.

## Recordings

The folder [recordings](recordings) has source responses of live runs with `--record`. The tests replay them.

- Each subscription ID, resource name and node name in these files is an alias. An alias of a subscription ID looks like a real ID.
- The names of the lab are not aliases, such as the namespace `sattle-demo` and its pods.
- This command makes the aliases: `node lab/fixtures/scrub.mjs recording RAW lab/collector/recordings`. The variable `SCRUB_NAMES` gives one private name on each line.
- The secret for the aliases is in `lab/collector/.scrub-salt`. Git ignores this file.
- All recordings use the same secret. Thus one resource has one alias, and the hub readings join with the platform readings.

The [capture format](../CAPTURE-FORMAT.md#scrubbed-records) gives the form of each alias.

## Incomplete reads

The collector refuses the full poll in these cases:

- Log Analytics gives a partial result.
- A Prometheus query fails.
- The list of the Kubernetes metrics API is not complete.
- A response of a hub or of the platform metrics contains an error.
- The structure of a response is not valid.

Then the collector does these things:

- It writes a gap record with the reason `pollFailed`. It writes no heartbeat.
- It keeps the last position. The other streams continue.
- It writes an error code to stderr. It never writes the text of the source.

The gap record does not contain the error code. Keep the log together with the capture.

## Native Kubernetes and network replay

The converter [capture.py](capture.py) changes [native records](../CAPTURE-FORMAT.md#envelope-of-a-native-record) to the keyed records of the tutorial. It works offline.

### What it reads

- It reads the native records of Kubernetes, Hubble, Azure Resource Graph and Azure Monitor metrics.
- If a Kubernetes record does not name its cluster, the converter gives no row for it.
- From the stream `eventhub:sattle-ingest`, it reads the Kubernetes records and the markers. The sequence number in the partition gives their order.
- It ignores the copies of the other records in that stream.
- It keeps the versions, the deliveries and the removed UIDs of the full capture. Thus its memory use can grow with the capture.

### Lists and watches

- A complete list between `relist-start` and `relist-end` replaces all objects of one kind in one cluster. The list must have no filter.
- The change occurs at `relist-end`. The converter first removes the objects that are not in the list. Then it calculates the links from selectors one time.
- A list that fails or does not end removes no object.
- A delete event of a watch removes only the object with that UID.
- If a new object uses the name of an old object, the converter removes the old object.
- A list after a gap shows the present objects. It does not show what occurred in the gap.
- The converter compares resource versions only in one cluster and one kind.

### Time

- `meta.position` keeps the capture time of the native record.
- Two changes can have the same capture time, or a time that goes back. Then the converter adds one microsecond to the time of the last change and writes it in `capturedAt`.
- Do not use this `capturedAt` to measure a delay.

### Calls between pods

A link of a pod uses the cluster and the UID. The tutorial shows a call between two pods only if all these conditions are true:

- Hubble reports the flow with the verdict `FORWARDED`.
- The flow is not a reply. Its field `is_reply` is `false`.
- At the time of the flow, the inventory has the name and the IP address of both pods.
- The inventory has no gap at that time, and the order of the records is known.

The clocks of the cluster and of the collector must agree. If evidence is missing, the graph shows no call.

Such a call is a transport observation. It does not show that the application succeeded.

### Checks

Run these commands from the repository root. They need no cloud credentials. The variable `SATTLE_TEST_CLI` adds the test with the graph of the tutorial.

```sh
dotnet build engine/src/Sattle.Cli -c Release
export SATTLE_TEST_CLI="$PWD/engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll"
python3 -B -m unittest discover -s lab/collector -p 'test_*.py'
npm --prefix lab/capture ci --ignore-scripts --no-audit
node --test lab/tests/*.test.mjs
```
