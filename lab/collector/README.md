# Collector

Turns source data into the one record envelope that the engine reads (`engine/PROTOCOL.md`, keyed records). The engine does not know the sources. The source formats are here.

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
  [--every 60] [--polls N] [--record DIR]
python3 -B lab/collector/collect.py --streams lab/collector/streams.json --out OUT.ndjson --replay lab/collector/recordings
python3 -B lab/collector/test_collect.py
```

Sign in with `az login` first. `kubectl get --raw` reads the metrics API. `lab/capture/eh-consume.mjs` reads a hub (consumer group `sattle-capture`, from the window start to the end that the hub holds).

## Streams

A stream is one query of one plugin and the row type that its records feed (`streams.json`).

| Plugin | Stream fields | One record | Event time | Position |
|---|---|---|---|---|
| `log-analytics` | `table`, `columns`, optional `where`, `key` | one row, the columns as values | the `TimeGenerated` column | ingestion time |
| `prometheus` | `query`, `step`, `labels` | one point: `metric`, `at`, `value`, the listed labels | `at` | sample time |
| `azure-monitor-hub` | `hub` (a diagnostic setting sends `AllMetrics` there; a name in `--resources FILE` maps it to the hub's own name) | one metric record: `resourceId`, `metric`, `at`, `grain` (s), `total`, `average`, `minimum`, `maximum`, `count` | `at` | enqueued time |
| `azure-metrics` | `resource` (a name in `--resources FILE`, which maps it to the ARM id), `namespace`, `metrics`, optional `aggregations` (default Total, Count), `grain`, `settle`, `filter` | one bucket with any aggregate: the values of `azure-monitor-hub` and `resource`, the name that the stream gives it. Compared with the hub, it adds metrics that a diagnostic setting does not export, any grain, and one bucket for each dimension value that a `filter` splits by (the values only in the key). It drops the metrics that are not listed and the aggregates that you did not ask for (`null`, so `average` is `null` by default and the mean is `total / count`) | `at` | bucket time |
| `kubernetes-metrics` | `kind` (`nodes` or `pods`) | one node or pod container: `kind`, `namespace`, `name`, `container`, `at`, `window`, `cpu` (cores), `memory` (bytes) | `at` | scrape time |

Each record has `meta.source` (`plugin:stream`) and `meta.position`. The payload key is the identity of the reading: `_ItemId` or a hash of the row, the label set and time, or the object and scrape time.

## Positions and restart

```mermaid
sequenceDiagram
  participant C as collect.py
  participant S as source
  participant O as output
  C->>O: on start, read back: last position and recent keys per stream
  loop every poll
    C->>S: window from last position minus overlap to now
    S-->>C: readings
    C->>O: readings not written yet, in position order (or a heartbeat)
  end
```

- A poll asks from the last position minus the `overlap` of the stream (default 300 s). So the poll still finds late readings inside the overlap. The collector drops a reading at or behind the overlap. It also drops a reading with a key that it already wrote with the same values. If the values of a reading changed since then, the collector writes the reading again under its key. This is true for a platform metric bucket or a Prometheus point that the source revised. The later `capturedAt` makes the engine replace the first reading. So the overlap must cover how long a source revises a reading. The overlap must also be within the lateness of the input that reads it.
- The first poll reaches back `backfill` (default 900 s).
- The output is the only state. A torn last line from a crash is cut on start. The next poll writes what is missing. A restart writes what one uninterrupted run writes (test).
- A failed read writes nothing. The next poll covers its window.
- A missing reading stays missing. A gap in Prometheus is no record. NaN and infinities are `null`. A Log Analytics null is `null`. A quantity that the metrics API leaves out is `null`. A measured zero stays `0`. Declare such fields `optional` in the row type.
- The poll asks for Prometheus points on a fixed step grid that ends one step before now, so it reads a point when the point has settled. It reads platform metric buckets when they closed `settle` seconds ago (default 60). A bucket without any aggregate is no reading.

## Recordings

`recordings/` holds source responses of live runs (`--record`). `node lab/fixtures/scrub.mjs recording RAW lab/collector/recordings` scrubs them (names in `SCRUB_NAMES`, one for each line). The salt is next to the output (`lab/collector/.scrub-salt`, git-ignored). So recordings of different runs give one resource one alias, and the hub readings and platform readings join. The tests replay the recordings.

## Incomplete reads

A partial Log Analytics result, failed Prometheus query, incomplete Kubernetes metrics list, or explicit error in a hub or platform metric response rejects the poll. The runner logs a sanitized error code to stderr, emits no normal heartbeat and keeps the old position. It preserves the failed lower bound in memory for the retry. If the process restarts before any reading has been written, normal backfill applies. The overlap diagnostic counts returned readings outside the admission horizon. These can include duplicates. Preserve logs with the capture. Absence of output cannot distinguish a failed query from a stopped collector.

## Native Kubernetes and network replay

`capture.py` consumes direct cluster-qualified Kubernetes envelopes and their versions inside the lab's `eventhub:sattle-ingest` stream. The latter uses partition sequence to order inventory updates. It does not import duplicate mirrored streams. A bare list without cluster metadata cannot establish which cluster owns an object.

A completed, unfiltered relist replaces one cluster and kind. Its items take effect at completion. Retire absent UIDs first and update derived selectors once. A failed or unfinished relist cannot delete unseen objects. A watch delete affects only its UID. An authoritative new occupant at the same name retires the previous UID. A restored list tells us current membership, leaving the missing interval open.

Rows preserve physical receipt time in `meta.position`. Where successive Kubernetes changes would reuse a record timestamp or move backwards, the normalized checkpoint advances by one microsecond for adapter ordering. Never use that adjustment to measure latency. Resource versions are opaque. This offline converter keeps version, delivery and retired-UID history for the capture. Its memory use can grow with history.

Reconvert native sources and replay from an empty store when switching from the old name-based tutorial identity. Pod relations now use cluster and UID. A directed tutorial call needs a forwarded explicit non-reply with both name and address bindings present at the event, under ordered, continuous observations and comparable clocks. Missing evidence leaves the association absent. This rule reports a transport observation. It cannot certify application success. Legacy rows lacking UID evidence cannot support a call.

Run from the repository root with no cloud credentials. Set the CLI variable to exercise the actual tutorial graph.

```sh
dotnet build engine/src/Sattle.Cli -c Release
export SATTLE_TEST_CLI="$PWD/engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll"
python3 -B -m unittest discover -s lab/collector -p 'test_*.py'
npm --prefix lab/capture ci --ignore-scripts --no-audit
node --test lab/tests/*.test.mjs
```
