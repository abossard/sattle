# Capture format

For adapter authors. A capture is `captures/<UTC timestamp>/<source dir>/*.ndjson`: one JSON object on each line, one envelope for each record. Payloads are the own JSON of the source, unchanged. The capture tooling does not parse or rename anything here.

## Envelope
```json
{"v":1,"source":"hubble","capturedAt":"2026-11-10T10:41:53.120Z","seq":17,"key":"hubble/<uuid>","meta":{},"payload":{}}
```
- `v`: envelope version, 1.
- `source`: producer, see the table below.
- `capturedAt`: the UTC wall clock when the capture process received the record. It is not the event time. The event time is in the payload.
- `seq`: Correction: The capture code uses one sequence for each wrapper process, not one sequence for each file. Each process starts at 0 and numbers its records in arrival order. A new process can start at 0 in the same file (`kubernetes/watch.*`).
- `key`: stable delivery key, `<source>/<natural id>`. The same record, delivered twice, gives the same key. The natural ids are in the list for each source. If the record has no natural id, the key is `<source>/sha256:<hash of payload and meta.hashSalt>`.
- `meta`: capture-side context (query, page, resource version). It is not there when there is no context. It is never part of the data of the source.
- `payload`: the native record.
- Records that are not JSON become `{"text": "..."}`.

## Sources
| `source` | Directory and files | One record is | Native shape | Natural key |
|---|---|---|---|---|
| `arg` | `arg/resources.ndjson`, `arg/resourcecontainers.ndjson` | one row | Azure Resource Graph, API `2022-10-01`, `resultFormat=objectArray`: `id`, `name`, `type` (lowercase), `location`, `resourceGroup`, `subscriptionId`, `tags`, `properties`, ... | `<meta.query>/<id>` |
| `arg-page` | `arg/pages.ndjson` | one page boundary | `{request, response}`: the request body and the response without `data` (`count`, `totalRecords`, `$skipToken`, `resultTruncated`) | hash |
| `kubernetes-list` | `kubernetes/list.ndjson` | one object from a list call | The Kubernetes object as returned by `kubectl get --raw <path>`. Items in lists have no `kind` and `apiVersion`, so they are in `meta.list.kind` (for example `PodList`) and `meta.list.apiVersion`. `meta.list.resourceVersion` is the consistent snapshot of the list. | `<list kind>/<uid>/<resourceVersion>` |
| `kubernetes-watch` | `kubernetes/watch.<resource>.ndjson` | one watch event | Kubernetes `WatchEvent`: `{type: ADDED\|MODIFIED\|DELETED\|BOOKMARK, object}`. `meta.startResourceVersion` is the list version the watch resumed from. | `<type>/<kind>/<uid>/<resourceVersion>` |
| `hubble` | `hubble/flows.ndjson` | one response of `GetFlows` | Hubble `observe -o jsonpb`: `{flow, node_name, time}`, or `{lost_events, node_name, time}` | `flow.uuid`, `lost:<node>:<time>` |
| `prometheus` | `prometheus/range.ndjson` | one range query | Prometheus HTTP API `/api/v1/query_range` response of the Azure Monitor workspace: `{status, data:{resultType:"matrix", result:[{metric, values:[[ts, "v"]...]}]}}`. `meta` has `name`, `query`, `start`, `end` (unix seconds), `step`. | hash of payload and name |
| `azure-metrics` | `azure-metrics/{aks,loadbalancer,eventhubs}.ndjson` | one Azure Monitor metrics response for up to 20 metrics | `az monitor metrics list` JSON: `{cost, interval, namespace, resourceregion, timespan, value:[{name, unit, timeseries:[{data:[{timeStamp, average, total, maximum}]}]}]}`. `meta` has `resource`, `resourceId`, `interval`, `start`, `end`, `metrics`. | hash; from the live forwarder one datapoint per envelope, key `<resourceId>/<metric>/<series dimension values>/<timeStamp>` |
| `activity-log` | `activity-log/backfill.ndjson` | one Activity Log event | Management API `EventData` as printed by `az monitor activity-log list`: camelCase, `operationName.value`, `status.value`, `caller`, `claims`, `eventDataId`, `eventTimestamp`, `submissionTimestamp` | `eventDataId` |
| `vnet-flow-log` | `vnet-flow-logs/records.ndjson` | one element of `records` of a `PT1H.json` blob | Network Watcher VNet flow log, see the section below. `meta.blob` is the blob path. | hash of the record |
| `eventhub:<hub>` | `eventhub/<hub>.ndjson` | one Event Hubs event | `payload` is the event body parsed as JSON. See below. | `eventhub:<hub>/<partition>/<sequenceNumber>` |

## Keyed records for local replays

The submission and kiln examples feed the engine through the `record` adapter. Their source names use `records:<RowType>`. A payload gives a `key` that is not empty and a `values` object that matches the row contract. A later record with the same source and payload key can correct the row. A payload with that key and `"deleted": true` withdraws the row. A row type that declares the Text field `$recordKey` receives the payload key in that column.

A payload without `key` has no row. `{}` is a heartbeat. It is progress of the sources that bind the row type, and nothing else. `{"lost": n}` is a loss mark (Def. 10.4) of `n` records. `n` is `0` when the number is not known. The mark is at the capture time, or at `time` when given. It can have an optional `reason` (default `sourceLoss`). The envelope of a row type is progress of the sources that bind that row type only.

In the coverage example, `requests/submit-42/receiver` is the receipt key, `submit-42` is the item, and `trace/42/ingress` cites the original trace. Several receipts can describe the same item. [Example envelopes](../engine/examples/coverage/capture/evidence.ndjson) · [Coverage replay](../engine/standard/README.md#replay-coverage-with-an-empty-policy)

## Live stream (Event Hubs)
Run `capture/eh-forward.mjs` (it needs `kubectl`, `hubble` and a logged in `az`; Entra only). It runs unattended and writes to the hubs below.

| Hub | Written by | Partitions | Body |
|---|---|---|---|
| `sattle-ingest` | `eh-forward.mjs` | 1 | one envelope for each event: its UTF-8 JSON text, which the Node SDK encodes as a JSON string (a reader parses the body, then the string) |
| `sattle-hubble` | `eh-forward.mjs --mirror-hubble` | 2 (only partition 0 is used) | the `hubble` envelopes of `sattle-ingest`, nothing else. Empty, unless the forwarder runs with `--mirror-hubble`. |
| `sattle-activity` | Azure diagnostic setting; `eh-forward.mjs` routes each event into `sattle-ingest` | 2 | `{"records":[...]}`, Activity Log in diagnostic-settings schema (`category`, `operationName` string, `time`, `resultType`, `identity`, `properties`, `correlationId`, `callerIpAddress`, `resourceId`). This differs from the camelCase management API `EventData` in `activity-log/`. One event has several records. |
| `sattle-aks` | Azure diagnostic setting; routed the same way | 2 | `{"records":[...]}`, categories `kube-audit-admin` and `cluster-autoscaler`. `properties.log` is the Kubernetes audit event as a JSON string. Delivery is minutes behind the cluster. |

- Namespace `evhns-sattle-*` in `rg-sattle-lab`, Standard, 1 TU (about 1 MB/s in, 2 MB/s out), retention 24 h on `sattle-ingest` (the platform may report 7 days on the hubs that Azure writes). Entra auth only: roles Azure Event Hubs Data Receiver and Sender.
- Consumer groups for each hub: `$Default`, `sattle-capture` (`eh-consume.mjs` uses it), `sattle-engine` (`eh-forward.mjs` reads `sattle-activity` and `sattle-aks` with it, and the engine reads `sattle-ingest` with it). Use one reader for each group. Event Hubs allows 5 readers for each group and partition, and an engine should own its group.
- Ordering: `sattle-ingest` has one partition, so `meta.sequenceNumber` is a total order over everything that the forwarder routed: Hubble flows, Kubernetes list and watch records, metrics polls, Resource Graph rows, the events of the two hubs that Azure writes, and forwarder markers. The envelope `seq` in the body is the same order (global for each forwarder process, restarts at 0). The hubs that Azure writes are ordered for each partition only.
- Delivery: at least once. The forwarder retries a failed batch as a whole, so a record can appear twice. Deduplicate on `key` (Hubble `flow.uuid`, Kubernetes `<type>/<kind>/<uid>/<resourceVersion>`, Resource Graph `<query>/<id>`, hubs that Azure writes `<hub>/<partition>/<sequence number>`). A Resource Graph row keeps its key when the resource changes. The engine takes a row again under a key that it saw, when the row is different from the row that it has. Do not use `capturedAt` to order events. Use `meta.sequenceNumber` and, for the event time, the payload.
- Capacity (measured, 1 TU, one sequential sender for each hub): a Hubble flow envelope is about 4.4 KB.
  - Clean runs: 86 flows/s unmirrored for 14 min with a relay restart (RSS at most 101 MB, queue near 0), and 62 flows/s mirrored for 8 min.
  - Saturated: 107 flows/s mirrored (hour-long run, 36k events dropped, retries duplicated about 9 % of events) and 286 flows/s mirrored (5 min, 16k dropped events reported, RSS 244 MB, queue held at 64 MB).
  - In saturation the delivered rate stays near 125 events/s, about 0.55 MB/s. This is well under the nominal 1 MB/s.
  - Plan for 125 events/s in total across hubs: about 125 flows/s unmirrored or 60 flows/s mirrored.
  - Above that rate the forwarder queues the events. Then it drops them with a `dropped` marker (the marker count is a lower bound while the hub is overloaded).
- Higher rates, recommendation only:
  - Keep mirroring off.
  - Raise the throughput units before you do anything else (auto-inflate, each TU adds 1 MB/s).
  - Pipeline several concurrent sends only if you do not need ordering (the single partition needs one in-flight send).
  - Filter at the source with `HUBBLE_FILTER` (for example `--verdict DROPPED`, one namespace, or `--not --protocol udp`).
  - Aggregate flows for each connection and interval in the edge of the engine as a derived source. Do not do this in this forwarder, which keeps records native.
- Event Hubs `enqueuedTimeUtc` is the clock of the broker. `capturedAt` is the receive time of the forwarder. Hubble `flow.time` and the Kubernetes `metadata` timestamps are the event times.

### What the forwarder puts in the stream
| `source` in the envelope | Payload | Notes |
|---|---|---|
| `hubble` | `{flow, node_name, time}` or `{lost_events, ...}` | Only namespaces `sattle-demo` and `demo` (`HUBBLE_FILTER` overrides this). |
| `kubernetes-list` | one object, no `kind` in items | `meta.list.{kind,apiVersion,resourceVersion}`, `meta.relist` is `start` or `expired`. Always between `relist-start` and `relist-end` markers for the same `meta.path`. |
| `kubernetes-watch` | `{type, object}` | Kinds: namespaces, nodes, pods, services, events, deployments, replicasets, endpointslices. `meta.path`, `meta.startResourceVersion`. |
| `prometheus` | range query response | Polled every 60 s over the last 120 s, step 30 s. Overlapping windows are normal. `meta` is as in the table above. |
| `azure-metrics` | metrics response | Read from the Azure Monitor REST API with the Entra token of the user (`lib/azure-metrics-poll.mjs`, the same envelope as `sources/azure-metrics.sh`), every 60 s (`AZURE_POLL_SECONDS`) over the last 300 s, for the AKS cluster, its load balancer and the Event Hubs namespace. Each datapoint with a value is an envelope of its own (one metric, one series, one point). Its key is resource, metric, series and time. The first poll that has a value for the datapoint sends it. A value that arrives after a newer minute is still sent. A poll with nothing new sends nothing. After a restart the forwarder polls the last 300 s again. It sends those datapoints under the keys that they had, so the engine drops them as delivered (within its last 20,000 keys). The forwarder retries a throttled (429) or failing (5xx) request after `Retry-After` or 1, 2, 4 s. A 401 gets a new token and one more try. Only a 400 (metrics that cannot be asked together) splits a request into single metrics. A metric that gets 400 alone is left out. A failed poll keeps each metric and doubles the wait before the next poll, up to 15 minutes. Latency measured on 2026-11-16 (one-minute datapoints, polled every 20 s for 15 to 20 minutes): node CPU of the cluster median 16 s, at most 28 s after the minute ended. Event Hubs messages median 13 s, at most 29 s. The load balancer reported no `VipAvailability` datapoints. An engine with a late horizon of 3 windows of 60 s accepts a minute while latency plus poll interval stays under about 240 s. The old poll (every 300 s through the az CLI, about 2 minutes for each pass) did not meet that for most minutes. Live check on 2026-11-16, 7 minutes: each datapoint once, each new minute in the stream 30 to 47 s after it ended. |
| `arg` | one Resource Graph row, or one change record of a delete | `lib/arg-poll.mjs`. At start, each row of `Resources` and `ResourceContainers` (`meta.query` `resources` or `resourcecontainers`, as `sources/arg.sh`). Then, every 60 s (`AZURE_POLL_SECONDS`), the change records of `resourcechanges` and `resourcecontainerchanges` from 30 minutes before the latest change seen (they become visible minutes after their time). A delete is sent as its record (`meta.query` `resourcechanges` or `resourcecontainerchanges`). A created or changed resource is sent as its current row. Retries and backoff are as for Azure metrics. A failed poll is `poll-failed {poll: "resource-graph"}`. |
| `eventhub:sattle-activity`, `eventhub:sattle-aks` | the event body, `{"records":[...]}` | Each event of the two hubs that Azure writes, in the same envelope that `eh-consume.mjs` writes (`meta.partitionId`, `sequenceNumber`, `offset`, `enqueuedTimeUtc`, `properties`). Measured on capture 20261110T140542Z: `sattle-aks` 13.6 events for each minute, 121 KB mean and 164 KB at most (an event of `sattle-ingest` may have 1 MB), 27 KB/s. Records reach the hub 68 s after their time (median). `sattle-activity` about 7 events for each minute, 3.3 MB for each hour, 11 minutes late (median). |
| `sattle-forwarder` | marker `{at, event, ...}` | See below. |

Startup is a relist of each kind (`relist-start`, items, `relist-end`), then watches. Path markers carry the cluster in `meta.cluster` when available. The process start precedes the first relists. A consumer that begins to read at `latest` has no state. To get a complete picture, it must read from the `start` marker of a relist, or from the beginning of the retained stream.

### Markers (`source: sattle-forwarder`)
- `start`, `stop {reason, counts}`: the process began or ended cleanly (`SIGINT`, `SIGTERM` or duration). If there is no `stop` after a `start`, this means a crash. Treat all state as possibly stale and expect a fresh `start` with relists.
- `relist-start {path, reason}` and `relist-end {path, reason, resourceVersion, count}`: a full list of one kind follows between them. `reason` is `start` or `expired`. Objects of that kind that are not seen between them no longer exist.
- `watch-expired {path, lastResourceVersion}`: the server dropped the resourceVersion (HTTP 410). A relist follows. Watch events between the last event and the relist are lost. The complete relist can repair current membership. The missing event history remains unknown.
- `watch-error {path, code, stderr}`: a watch died. The forwarder retries it from its last resourceVersion with backoff. No events are lost.
- `hubble-reconnect {exitCode, ranSeconds, retryInMs}`: the relay port-forward or CLI died. After it reconnects, the forwarder replays what the relay still holds from the start of the gap (`--since`). So duplicates are possible (deduplicate on `key`) and flows older than the ring buffer of the relay are lost. Hubble reports flow loss on the node side as `lost_events` records.
- `poll-failed {poll, code}` (Prometheus) or `poll-failed {poll, failures, error}` (Azure metrics, `failures` in a row): a metrics poll failed. The next interval retries. For Azure metrics the interval doubles for each failure, up to 15 minutes.
- `dropped {count, reason, from, to}`: `reason` is `queue-full` or `non-json`.
  - For `queue-full`, Event Hubs was unreachable for so long that the bounded queue (64 MB of event text for each hub, `QUEUE_MAX_MB`) overflowed. The forwarder dropped the oldest `count` events.
  - The marker stands in the stream where those events would have been. `from` and `to` are the times of the oldest and the newest dropped event, so the windows that it marks incomplete are the right ones.
  - Each hub gets its own marker (a loss on `sattle-hubble` is marked on that hub).
  - Treat state as stale. Wait for the next relist (`start` of a new process) or restart the forwarder.
  - For `non-json`, `count` lines from a child process were not JSON. The forwarder skipped them.
- `stats {uptimeSeconds, ingest:{sent,queued,dropped}, hubble:{...}, counts, rssMB}`, every 60 s.

### Failure behaviour
- Hubble relay or CLI dies: the forwarder restarts it with backoff, from 1 s and doubling to 30 s. It writes the marker `hubble-reconnect` and replays from the gap.
- A watch ends (a server timeout every 5 min is normal) or has errors: the forwarder resumes it from the last seen `resourceVersion`. On expiry: `watch-expired`, relist.
- An Event Hubs send fails: the forwarder retries it in order (it does not send again the events that a partly failed send already delivered). The queue has a limit. The forwarder drops the oldest events with a `dropped` marker at their place.
- `SIGTERM`/`SIGINT`: the forwarder stops the children, drains the queues for up to 15 s, writes a `stop` marker and closes the clients. It reports events that are still queued at exit, and the exit status is 1.
- The forwarder does not persist state. A restart starts a new run with relists, the Resource Graph snapshot, and the hubs that Azure writes, read again from 10 minutes before the start. The engine drops what it has, by key. A forwarder that was down for more than 10 minutes misses the events of the gap on those hubs.

## VNet flow logs
- Storage: container `insights-logs-flowlogflowevent`, one blob for each hour and NIC: `flowLogResourceID=/<SUBSCRIPTION ID>_NETWORKWATCHERRG/<WATCHER>_<FLOW LOG NAME>/y=YYYY/m=MM/d=DD/h=HH/m=00/macAddress=<12 hex>/PT1H.json` (upper case). Each blob is `{"records":[...]}`. The capture writes one envelope for each element.
- Record: `{time, flowLogGUID, macAddress, category:"FlowLogFlowEvent", flowLogResourceID, targetResourceID, flowLogVersion, operationName:"FlowLogFlowEvent", flowRecords:{flows:[{aclID, flowGroups:[{rule, flowTuples:["..."]}]}]}}`.
  - `flowLogVersion` is 4 in the records (the flow log has format version 2, the state-aware format).
  - `aclID`: the NSG resource id, or a GUID for platform rules. `rule`: `DefaultRule_*`, `UserRule_*` or `PlatformRule`.
  - `targetResourceID`: the VNet. `macAddress`: the NIC where the record was captured (12 bare hex digits).
- Tuple: a string with 13 fields that commas separate, for example `1794306078061,10.1.2.3,10.43.245.105,35119,53,17,I,E,NX,1,177,1,270`.

| # | Field | Values |
|---|---|---|
| 0 | timestamp | Unix epoch milliseconds, event time |
| 1, 2 | source IP, destination IP | IPv4 |
| 3, 4 | source port, destination port | |
| 5 | protocol | IANA number: `6` TCP, `17` UDP |
| 6 | direction | `I` inbound, `O` outbound (relative to the NIC) |
| 7 | flow state | `B` begin, `C` continue (periodic), `E` end, `D` denied by a rule |
| 8 | encryption | `NX` not encrypted, `NX_LOCAL_DST`, others for VNet encryption |
| 9, 10 | packets and bytes, source to destination | `0` for `B` and `D` |
| 11, 12 | packets and bytes, destination to source | `0` for `B` and `D` |

- Observed in the first capture (a lab cluster, 2 h 11 min): 522 records, 175,265 tuples, from 10:19:47Z to 12:30:48Z; 85,491 `B`, 85,476 `E`, 4,170 `C`, 128 `D`; 130k UDP (DNS), 45k TCP; `NX_LOCAL_DST` in 6 tuples. The records come from 2 NICs (the 2 nodes).
- Ordering: records in one blob are in increasing `time`. Tuples in a record are not sorted by timestamp. Sort them by field 0. Flows are not grouped by connection. Join `B`, `C` and `E` on the 5-tuple (source, destination, ports, protocol) yourself.
- Delay: `record.time` is the time when the platform wrote the record, a median of 4 s (3 to 19 s) after the newest tuple in it. A record covers about one minute. Tuples that are older than that can still appear in a later record. The newest record is typically 1 to 2 minutes behind the wall clock.
- Re-reading: the platform appends to a blob for the whole hour, so a later capture has the same records again. Deduplicate on `meta.blob` plus `payload.time`. `key` is a content hash and is equal for identical records.
- Addresses: pod IPs (the overlay pod CIDR, most tuples) and node IPs both appear as source or destination, plus some public addresses. For pod identity, join with the Kubernetes list (`status.podIP`) or Hubble.
- Fixture: `fixtures/vnet-flow-logs/records.ndjson`, records cut to 3 flows, 3 groups and 5 tuples, denied tuples first.

## Ordering and loss
- `hubble`: ordered by the merge of Hubble Relay across nodes, not strictly by time. In a node, the order is the ring buffer order. The capture starts with `--last 3000` for each node (history), then follows. The ring buffer is finite. Hubble reports events that the node dropped as `lost_events` records (none seen in the first capture). Flow `uuid` is unique for each flow event.
- `kubernetes-list` then `kubernetes-watch`: the watch starts from the `resourceVersion` of each list, so nothing is missed between them. `resourceVersion` is opaque. You can compare it only for each resource kind. `BOOKMARK` events have only a `resourceVersion`. Watches end after the capture window. A watch that the server ends earlier resumes from the last `resourceVersion` that it delivered (`meta.startResourceVersion` says where each stretch started). The capture reports a watch that fails or whose version has expired, and exits with a non-zero status. The file capture has no relist, so that kind has a hole. The capture records Kubernetes `Event` objects as kind `events`.
- `activity-log` backfill: newest first, limited by `ACTIVITY_MAX` (5000), so a busy subscription is truncated at the old end.
- `prometheus`: values every `step` seconds, with gaps where a series did not report. Metric names of Hubble appear only after the scrape started.
- Event Hubs: see the live stream section. `eh-consume.mjs` reads to the point that each partition had reached when the window closed. Then it stops (so a forwarder that runs next to it does not keep it alive). The fallbacks are 10 s of quiet and a cap of 2 minutes.
- `vnet-flow-log`: see the VNet flow logs section.

## Versions
- Kubernetes 1.34. Cilium as AKS ships it with ACNS observability (Hubble relay, mTLS). Hubble CLI `hubble` from Homebrew. Azure Resource Graph API `2022-10-01`. Event Hubs data plane through `@azure/event-hubs` 6.

## Fixtures
- `fixtures/<same layout>`: a small sample for each source (a few records for each kind of record), which `fixtures/scrub.mjs` scrubs. It has the same envelope. The scrub drops `managedFields` from Kubernetes objects and cuts Prometheus results to 3 series.
- The scrub is a walk over parsed JSON with a rule for each field (`fixtures/scrub/rules.mjs`). It never touches keys. It also never touches vocabularies (resource types, operation names, metric names, kinds). Only values change.
- Scrubbing is deterministic under a secret salt kept in `captures/.scrub-salt`. The same real value gets the same alias in each source and in each spelling (aliases are lower case), so references still join. An alias keeps the shape of its value:
  - GUIDs map to GUIDs. The same 32 digits without dashes map to the same alias without dashes (role assignment ids, internal ids, machine ids, principal ids). IPv4 maps to `10.x.y.z` (private) or `198.18.0.0/15` (public). IPv6 maps to `fd00::/16`. MACs map to `02:...`.
  - Emails map to `user-<hash>@example.com`. Token claims map to `redacted-<hash>`, unless they are public vocabulary or an id (those keep the shape of their value). Tag values and custom role names map to `redacted-<hash>`.
  - Resource group and resource names map to `res-<hash>`, in resource ids, in name fields and in free text, as whole words. Nothing of the real name is kept. `mc_<hash>` marks an AKS node resource group. The names come from the capture itself: the name positions of the resource ids in it, Resource Graph names, node names, the cluster name as Cilium writes it on flows, and the people behind claims and callers. The scrub also finds a name after an escape such as `:2F` (Activity Log job ids write `/`, `.` and `-` as `:2F`, `:2E`, `:2D`). A name that is also an ordinary word (a VM called `memory`) is replaced where it stands as a name in a resource id or a name field, and nowhere else. AKS API server host names map to `<hash>.hcp.<region>.azmk8s.io`.
  - Unchanged: loopback and link-local addresses, the Azure wire server `168.63.129.16`, regions, generic names such as `kubernetes` and `default`, and the own names of the lab (`sattle-*` hubs, `sattle-demo`).
  - The scrub does not recompute `key` fields that are content hashes. They are opaque.
- `fixtures/space-arguments.json` (written by the build, git-ignored): one JSON object with the arguments of the space of the engine for this data. The arguments are `workloadNamespace` (namespace of the Service in the Kubernetes list), `clusterLabel` (cluster name on the Hubble flows), `aksName` (name of the managed cluster resource), `nodeResourceGroup` (the `mc_...` group in the resource ids) and `hubResourceGroup` (group of the Event Hubs namespace). Each value is the alias as the fixture files carry it. An argument that the capture does not show is left out.
- `fixtures/build.sh <capture dir> [output dir]` rebuilds and then runs `scrub.mjs verify`. Verify is independent of the scrub. It builds its own list from the capture (each id, address and e-mail written anywhere, resource names, people, tag and claim values). It fails when any item of the list is in the fixtures. It prints counts only, never the values. `node --test lab/tests/*.test.mjs` runs the tests of the scrubber, the hooks and the capture tooling.
