# Capture format

This guide gives the format of the records that the lab writes. It is for people who write a converter or read a capture.

- **Keyed records** are the records that the engine reads from a capture. The engine can also read [plain rows](../engine/README.md#rows-without-an-envelope).
- **Native records** are the original records of a source, such as Azure Resource Graph. The capture scripts do not change them. The engine cannot read them.
- Two converters change native records to keyed records: [capture.py](collector/capture.py) for the tutorial and [convert.mjs](discovery/convert.mjs) for the [discovery rules](discovery/README.md).

A capture is `captures/<UTC timestamp>/<source folder>/*.ndjson`. Each line is one JSON object with one record.

## Keyed records for local replays

```json
{"v":1,"source":"records:RoleObservation","capturedAt":"2026-01-01T12:00:00Z","seq":1,"key":"requests/submit-42/receiver",
 "payload":{"key":"requests/submit-42/receiver","values":{"source":"requests","item":"submit-42","role":"receiver",
 "kind":"operation","observedTarget":"web","sourceRef":"trace/42/ingress","at":1767268800000}}}
```

This record is on one line in the [example file](../engine/examples/coverage/capture/evidence.ndjson). The [coverage replay](../engine/standard/README.md#replay-coverage-with-an-empty-policy) uses that file.

- `source` is `records:<RowType>`. The definitions of the graph space declare the row type.
- `payload.key` is the identity of the row. It must not be empty.
- `payload.values` has the fields of the row. The fields must agree with the declaration of the row type.
- A later record with the same `source` and the same payload key replaces the row.
- A payload with a key and `"deleted": true` removes the row.
- If the row type declares the Text field `$recordKey`, that field gets the payload key.

Two payloads have no key and give no row:

- `{}` is a heartbeat. It shows progress of the sources that use this row type.
- `{"lost": n}` shows that the source lost `n` records. Use `0` if the number is not known. The loss applies at the capture time, or at `time` if the payload has it. The optional field `reason` names the cause. The default is `sourceLoss`.

## Envelope of a native record

```json
{"v":1,"source":"hubble","capturedAt":"2026-11-10T10:41:53.120Z","seq":17,"key":"hubble/<uuid>","meta":{},"payload":{}}
```

- `v`: the version of the envelope, 1.
- `source`: the producer. See the table below.
- `capturedAt`: the UTC wall clock when the capture process received the record. It is not the event time. The event time is in the payload.
- `seq`: the number of the record. Each process starts at 0 and numbers its records in arrival order. A new process can start at 0 in the same file (`kubernetes/watch.*`).
- `key`: `<source>/<natural id>`. The same record gives the same key again. The table below gives the natural id of each source. If the record has no natural id, the key is `<source>/sha256:<hash of payload and meta.hashSalt>`.
- `meta`: optional data about the capture, such as the query, the page or the resource version. The source did not supply it.
- `payload`: the native record.
- In a file capture, a line that is not JSON becomes `{"text": "..."}`.

## Sources

| `source` | Directory and files | One record is | Native shape | Natural key |
|---|---|---|---|---|
| `arg` | `arg/resources.ndjson`, `arg/resourcecontainers.ndjson` | one row | Azure Resource Graph, API `2022-10-01`, `resultFormat=objectArray`: `id`, `name`, `type` (lowercase), `location`, `resourceGroup`, `subscriptionId`, `tags`, `properties`, ... | `<meta.query>/<id>` |
| `arg-page` | `arg/pages.ndjson` | one page boundary | `{request, response}`: the request body and the response without `data` (`count`, `totalRecords`, `$skipToken`, `resultTruncated`) | hash |
| `kubernetes-list` | `kubernetes/list.ndjson` | one object from a list call | The Kubernetes object that `kubectl get --raw <path>` returns. Items in lists have no `kind` and `apiVersion`, so they are in `meta.list.kind` (for example `PodList`) and `meta.list.apiVersion`. `meta.list.resourceVersion` is the consistent snapshot of the list. | `<list kind>/<uid>/<resourceVersion>` |
| `kubernetes-watch` | `kubernetes/watch.<resource>.ndjson` | one watch event | Kubernetes `WatchEvent`: `{type: ADDED\|MODIFIED\|DELETED\|BOOKMARK, object}`. `meta.startResourceVersion` is the version from which the watch started. | `<type>/<kind>/<uid>/<resourceVersion>` |
| `hubble` | `hubble/flows.ndjson` | one response of `GetFlows` | Hubble `observe -o jsonpb`: `{flow, node_name, time}`, or `{lost_events, node_name, time}` | `flow.uuid`, `lost:<node>:<time>` |
| `prometheus` | `prometheus/range.ndjson` | one range query | Prometheus HTTP API `/api/v1/query_range` response of the Azure Monitor workspace: `{status, data:{resultType:"matrix", result:[{metric, values:[[ts, "v"]...]}]}}`. `meta` has `name`, `query`, `start`, `end` (unix seconds), `step`. | hash of payload and name |
| `azure-metrics` | `azure-metrics/{aks,loadbalancer,eventhubs}.ndjson` | one Azure Monitor response for up to 20 metrics | `az monitor metrics list` JSON: `{cost, interval, namespace, resourceregion, timespan, value:[{name, unit, timeseries:[{data:[{timeStamp, average, total, maximum}]}]}]}`. `meta` has `resource`, `resourceId`, `interval`, `start`, `end`, `metrics`. | hash. In the live stream, one envelope has one datapoint with the key `<resourceId>/<metric>/<series dimension values>/<timeStamp>` |
| `activity-log` | `activity-log/backfill.ndjson` | one Activity Log event | Management API `EventData` as printed by `az monitor activity-log list`: camelCase, `operationName.value`, `status.value`, `caller`, `claims`, `eventDataId`, `eventTimestamp`, `submissionTimestamp` | `eventDataId` |
| `vnet-flow-log` | `vnet-flow-logs/records.ndjson` | one element of `records` of a `PT1H.json` blob | Network Watcher VNet flow log, see the section below. `meta.blob` is the blob path. | hash of the record |
| `eventhub:<hub>` | `eventhub/<hub>.ndjson` | one Event Hubs event | `payload` is the event body parsed as JSON. See below. | `eventhub:<hub>/<partition>/<sequenceNumber>` |

## File capture and live stream

The lab reads a cluster in two ways. The two ways do not read the same records. Thus a replay of a file capture can give a different result than a live run in the same minutes.

| Input | File capture (`capture/capture.sh`) | Live stream (`capture/eh-forward.mjs`) |
|---|---|---|
| Kubernetes | a list of 23 kinds, then one watch for each kind. No second list after an error. | a list and a watch of 12 kinds, with a new list after an expired version and with markers |
| Hubble flows | during the capture | continuous. After a stop, the forwarder reads the missed flows again. |
| Prometheus | range queries after the capture | every 60 s, for the last 120 s. Not with `--discovery`. |
| Azure Monitor metrics | after the capture, with the `az` CLI | every 60 s, for the last 300 s |
| Resource Graph | all rows before the capture | all rows at the start, then the changes every 60 s |
| Activity Log | the hub `sattle-activity` and up to 5,000 earlier events | the hub `sattle-activity` |
| AKS control plane logs | the hub `sattle-aks` | the hub `sattle-aks`. Not with `--discovery`. |
| VNet flow logs | blobs after the capture | none |

The [Azure Monitor reader](discovery/monitor/README.md#virtual-network-flow-logs) of the discovery example can read VNet flow logs during a run.

## Live stream (Event Hubs)

Run this command in `lab/capture`. It needs `kubectl`, `hubble` and a signed-in `az`.

```sh
node eh-forward.mjs --namespace <Event Hubs namespace> --kubeconfig ../.kube/config
```

- The forwarder runs until it gets `SIGTERM`. It can run at the same time as `capture.sh`.
- It writes native records. With `--discovery --subscription <id>`, it writes keyed records for the [discovery rules](discovery/README.md#live-stream). The engine can read only this output directly.
- Options: `--mirror-hubble`, `--no-hubble`, `--no-metrics`. Environment variables: `HUBBLE_FILTER`, `PROM_POLL_SECONDS`, `AZURE_POLL_SECONDS`, `QUEUE_MAX_MB`.

| Hub | Written by | Partitions | Body |
|---|---|---|---|
| `sattle-ingest` | `eh-forward.mjs` | 1 | one envelope for each event: its UTF-8 JSON text, which the Node SDK encodes as a JSON string (a reader parses the body, then the string) |
| `sattle-hubble` | `eh-forward.mjs --mirror-hubble` | 2 (only partition 0 is used) | the `hubble` envelopes of `sattle-ingest`. Without `--mirror-hubble`, the hub is empty. |
| `sattle-activity` | Azure diagnostic setting; `eh-forward.mjs` routes each event into `sattle-ingest` | 2 | `{"records":[...]}`, Activity Log in diagnostic-settings schema (`category`, `operationName` string, `time`, `resultType`, `identity`, `properties`, `correlationId`, `callerIpAddress`, `resourceId`). This differs from the camelCase management API `EventData` in `activity-log/`. One event has several records. |
| `sattle-aks` | Azure diagnostic setting; routed the same way | 2 | `{"records":[...]}`, categories `kube-audit-admin` and `cluster-autoscaler`. `properties.log` is the Kubernetes audit event as a JSON string. Delivery is minutes behind the cluster. |

- **Namespace.** The name is `evhns-sattle-*` in `rg-sattle-lab`. It is a Standard namespace with 1 throughput unit: about 1 MB/s in and 2 MB/s out. The retention is 24 h. The hubs that Azure writes can show 7 days.
- **Access.** The namespace accepts Microsoft Entra identities only, with the roles Azure Event Hubs Data Receiver and Data Sender.
- **Consumer groups.** `eh-consume.mjs` uses `sattle-capture`. `sattle-engine` has two readers: `eh-forward.mjs` reads `sattle-activity` and `sattle-aks`, and the lab program reads `sattle-ingest`. For each group, use one reader for each hub.
- **Order.** `sattle-ingest` has one partition. Thus `meta.sequenceNumber` gives the order of all records from the forwarder. The `seq` in the body gives the same order, but it starts at 0 for each forwarder process. The hubs that Azure writes keep the order in each partition only.
- **Delivery.** A record can arrive more than one time, because the forwarder sends a failed batch again. Remove duplicates with `key`. A Resource Graph row keeps its key when the resource changes, so compare the content too.
- **Time.** `enqueuedTimeUtc` is the time of the broker. `capturedAt` is the time when the forwarder received the record. The event time is in the payload, such as `flow.time`. Do not use `capturedAt` to order events.

Measured capacity, with 1 throughput unit and one sender for each hub:

- The envelope of a Hubble flow is about 4.4 KB.
- Two runs were clean, with an almost empty queue: 86 flows/s for 14 min, and 62 flows/s for 8 min with `--mirror-hubble`.
- With `--mirror-hubble` and 107 flows/s, the forwarder dropped 36,000 events in one hour. About 9% of the events were duplicates.
- With `--mirror-hubble` and 286 flows/s, it dropped 16,000 events in 5 min.
- Under too much load, the delivered rate stays near 125 events/s, or about 0.55 MB/s. Do not plan for more than 125 events/s in total.
- Above that rate, the forwarder fills its queue. Then it drops the oldest events and writes a `dropped` marker. The count in the marker is a minimum.

For a higher rate, do these steps in this order:

1. Do not use `--mirror-hubble`.
2. Add throughput units. Each unit adds 1 MB/s.
3. Use `HUBBLE_FILTER` to read fewer flows, such as `--verdict DROPPED` or one namespace.
4. If the order is not important, send more than one batch at the same time. The forwarder does not have this function.

### What the forwarder puts in the stream

| `source` in the envelope | Payload | Notes |
|---|---|---|
| `hubble` | `{flow, node_name, time}` or `{lost_events, ...}` | Only namespaces `sattle-demo` and `demo` (`HUBBLE_FILTER` overrides this). |
| `kubernetes-list` | one object, no `kind` in items | `meta.list.{kind,apiVersion,resourceVersion}`, `meta.relist` is `start`, `expired` or `confirm`. Always between `relist-start` and `relist-end` markers for the same `meta.path`. |
| `kubernetes-watch` | `{type, object}` | Kinds: namespaces, nodes, pods, services, events, deployments, replicasets, statefulsets, daemonsets, jobs, cronjobs, endpointslices. `meta.path`, `meta.startResourceVersion`. |
| `prometheus` | range query response | Polled every 60 s over the last 120 s, step 30 s. Overlapping windows are normal. `meta` is as in the table above. |
| `azure-metrics` | metrics response | One envelope for each datapoint with a value. See [Azure Monitor metrics](#azure-monitor-metrics). |
| `arg` | one Resource Graph row, or one change record of a delete | See [Resource Graph](#resource-graph). |
| `eventhub:sattle-activity`, `eventhub:sattle-aks` | the event body, `{"records":[...]}` | Each event of the two hubs that Azure writes, in the same envelope that `eh-consume.mjs` writes (`meta.partitionId`, `sequenceNumber`, `offset`, `enqueuedTimeUtc`, `properties`). The events arrive some minutes after their time. |
| `sattle-forwarder` | marker `{at, event, ...}` | See [Markers](#markers-source-sattle-forwarder). |

This table applies without `--discovery`.

### Resource Graph

- At the start, the forwarder sends each row of `Resources` and `ResourceContainers`. `meta.query` is `resources` or `resourcecontainers`, as in the file capture.
- Then it reads the change records of `resourcechanges` and `resourcecontainerchanges` every 60 s (`AZURE_POLL_SECONDS`).
- Each poll starts 30 minutes before the latest known change, because a change record becomes visible some minutes after its time.
- A deleted resource gives its change record. `meta.query` is then `resourcechanges` or `resourcecontainerchanges`.
- A created or changed resource gives its current row.
- The rules for a new try are the same as for Azure Monitor metrics.
- A failed poll gives the marker `poll-failed {poll: "resource-graph"}`.

### Azure Monitor metrics

- The forwarder reads the Azure Monitor REST API every 60 s (`AZURE_POLL_SECONDS`) for the last 300 s. The resources are the AKS cluster, its load balancer and the Event Hubs namespace.
- Each datapoint has the key `<resourceId>/<metric>/<series dimension values>/<timeStamp>`.
- The first poll that has a value for a datapoint sends it. A late value is still sent. A poll without new values sends nothing.
- After a restart, the forwarder sends the datapoints of the last 300 s again with the same keys.
- After the status 429 or 5xx, the forwarder sends the request again. It waits for `Retry-After`, or for 1, 2 and 4 s.
- After the status 401, it gets a new token and tries one more time.
- The status 400 shows that the metrics cannot be in one request. The forwarder then asks for each metric alone. It omits a metric that gets 400 alone.
- After a failed poll, the forwarder doubles the time to the next poll, up to 15 minutes.
- Delay measured on 16 November 2026, with one-minute datapoints: the median for the node CPU was 16 s and the maximum was 28 s after the end of the minute. For Event Hubs messages, the median was 13 s and the maximum was 29 s. The load balancer reported no `VipAvailability` datapoints.

### Start and stop

- At the start, the forwarder writes the marker `start`. Then it lists each kind and starts the watches.
- A reader that begins at `latest` does not have the current state. To get the complete state, read from a `start` marker or from the beginning of the stream.
- After `SIGTERM` or `SIGINT`, the forwarder sends the events in its queues for up to 15 s and writes a `stop` marker. If events remain, it reports them and the exit status is 1.
- The forwarder keeps no state. After a restart, it lists everything again. It reads the hubs that Azure writes from 10 minutes before the start. Thus some records arrive again with the same keys.
- If the forwarder was off for more than 10 minutes, the events of those hubs are missing for that time.

### Markers (`source: sattle-forwarder`)

| Marker | Meaning |
|---|---|
| `start` | The process began. |
| `stop {reason, counts}` | The process ended correctly. If there is no `stop` after a `start`, the process failed. The state can be out of date until the next `start`. |
| `relist-start {path, reason}`, `relist-end {path, reason, resourceVersion, count}` | The records between these markers are the full list of one kind. An object that is not in the list no longer exists. The reason is `start`, `expired` or `confirm`. |
| `relist-failed {path, reason, error}` | The list failed. The forwarder tries again. |
| `watch-expired {path, lastResourceVersion}` | The server does not have the version (HTTP 410). A new list follows. It gives the current objects, but the events between the last event and the list are lost. |
| `watch-error {path, code, stderr}` | A watch stopped with an error. The forwarder continues from the last version. No events are lost. |
| `hubble-reconnect {exitCode, ranSeconds, retryInMs}` | The connection to Hubble stopped. The forwarder starts it again and reads the missed flows that Hubble Relay still has. Duplicates are possible, and older flows are lost. |
| `poll-failed {poll, ...}` | A poll failed. The next poll tries again. |
| `dropped {count, reason, from, to}` | Events are missing. See below. |
| `stats {uptimeSeconds, ingest, hubble, counts, rssMB}` | The counts of the process, every 60 s. |

- With `--discovery`, the forwarder lists the pods again after each watch of 15 s. The reason is `confirm`.
- `dropped` with the reason `queue-full`: the queue was full, because Event Hubs did not accept events for too long. Each hub has a queue of 64 MB (`QUEUE_MAX_MB`). The forwarder removed the oldest events and put the marker in their place. `from` and `to` are the times of the oldest and the newest event that it removed.
- `dropped` with the reason `non-json`: the forwarder ignored `count` lines, because they were not JSON.
- Each hub gets its own `dropped` marker. After a `dropped` marker, the state can be out of date until the next list.
- Hubble reports flows that a node lost as `lost_events` records.
- After a failure, the forwarder waits before it tries again. The wait starts at 1 s and doubles, up to 30 s.

## VNet flow logs

### Blobs

- The storage container is `insights-logs-flowlogflowevent`. It has one blob for each hour and each network interface (NIC).
- The name of a blob has this form. The resource names are in upper case.

  `flowLogResourceID=/<SUBSCRIPTION ID>_NETWORKWATCHERRG/<WATCHER>_<FLOW LOG NAME>/y=YYYY/m=MM/d=DD/h=HH/m=00/macAddress=<12 hex>/PT1H.json`
- Each blob is `{"records":[...]}`. The capture writes one envelope for each element of `records`.

### Records

`{time, flowLogGUID, macAddress, category:"FlowLogFlowEvent", flowLogResourceID, targetResourceID, flowLogVersion, operationName:"FlowLogFlowEvent", flowRecords:{flows:[{aclID, flowGroups:[{rule, flowTuples:["..."]}]}]}}`

- `flowLogVersion` is 4 in the records. The flow log itself has the format version 2.
- `aclID` is the resource ID of the network security group. For a platform rule, it is a GUID.
- `rule` is `DefaultRule_*`, `UserRule_*` or `PlatformRule`.
- `targetResourceID` is the virtual network.
- `macAddress` is the NIC that recorded the traffic, with 12 hexadecimal digits.

### Tuples

A tuple is a string with 13 fields. Commas separate the fields. An example is `1794306078061,10.1.2.3,10.43.245.105,35119,53,17,I,E,NX,1,177,1,270`.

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

### Order, delay and duplicates

- The records in one blob are in the order of `time`.
- The tuples in a record are not in the order of time. Sort them by field 0.
- The tuples of one connection are not together. Join `B`, `C` and `E` by source, destination, ports and protocol.
- `time` is the time when the platform wrote the record. In one capture, this was 3 to 19 s after the newest tuple in the record. The median was 4 s.
- A record covers about one minute. An older tuple can come in a later record.
- The newest record is usually 1 to 2 minutes old.
- The platform adds records to a blob for the full hour. Thus a later capture has the same records again. To remove duplicates, compare `meta.blob` and `payload.time`.
- `key` is a hash of the content. Two equal records have the same `key`.

### Addresses

- Most addresses are pod IP addresses from the overlay network. Node addresses and public addresses can also occur.
- To find the pod of an address, use `status.podIP` in the Kubernetes list or use Hubble.

## Ordering and loss

### Hubble

- Hubble Relay merges the flows of all nodes. The result is not strictly in the order of time.
- The flows of one node are in the order of its ring buffer.
- The capture starts with the last 3000 flows of each node. Then it follows the new flows.
- The ring buffer has a limited size. Hubble reports flows that a node lost as `lost_events` records.
- Each flow event has its own `uuid`.

### Kubernetes

- Each watch starts from the `resourceVersion` of its list. Thus no change is missing between the list and the watch.
- You can compare two `resourceVersion` values only if they are of the same resource kind.
- An event `BOOKMARK` has only a `resourceVersion`.
- The watches end when the capture window ends. If the server ends a watch earlier, the capture continues from the last `resourceVersion` that it got. `meta.startResourceVersion` gives the start of each part.
- If a watch fails or its version is too old, the capture reports this. Its exit status is then not zero. The file capture makes no second list, so the records of that kind have a gap.
- The capture also has the Kubernetes objects of the kind `Event`.

### Other sources

- **Activity Log.** The file starts with the newest event. `ACTIVITY_MAX` limits the number of events. The default is 5000. If a subscription has more events, the oldest ones are missing.
- **Prometheus.** A series has one value each `step` seconds. If the series did not report, it has a gap. The metrics of Hubble start only after the first scrape.
- **Event Hubs.** `eh-consume.mjs` reads each partition to the end that it had when the capture window closed. Thus a forwarder that still sends does not keep it active. If it cannot reach that end, it stops after 10 s without an event, or after 2 minutes.

## Versions

The first capture of the lab was on 10 November 2026. It used these versions:

- Kubernetes 1.34
- the Cilium version of AKS with Advanced Container Networking Services, which gives Hubble Relay with mutual TLS
- the Resource Graph API `2022-10-01`

The present scripts use version 6 of `@azure/event-hubs` and the `hubble` program from Homebrew.

## Scrubbed records

A scrub replaces private values with aliases. [build-tutorial.sh](fixtures/build-tutorial.sh) does the scrub for the tutorial data in `lab/tutorial-fixtures/`.

- The scrub reads the parsed JSON and has a rule for each field ([rules.mjs](fixtures/scrub/rules.mjs)). It changes values only. It does not change JSON keys or public words, such as resource types, operation names and metric names.
- The aliases come from a secret in `captures/.scrub-salt`. The same real value gets the same alias in each source. Thus the references between records stay correct.
- An alias keeps the form of its value:
  - A GUID gives a GUID. A private IPv4 address gives `10.x.y.z` and a public one gives an address in `198.18.0.0/15`. An IPv6 address gives an address in `fd00::/16`. A MAC address gives `02:...`.
  - An email address gives `user-<hash>@example.com`. Token claims, tag values and custom role names give `redacted-<hash>`. Public words and identifiers in claims are exceptions.
  - A resource name gives `res-<hash>` and an AKS node resource group gives `mc_<hash>`. The name of an AKS API server gives `<hash>.hcp.<region>.azmk8s.io`.
- The scrub takes the names from the capture: resource identifiers, Resource Graph names, node names, the Cilium cluster name, claims and callers. It also finds a name with an escape such as `:2F`.
- If a name is also an ordinary word, the scrub replaces it only in a resource identifier or a name field.
- These values do not change: loopback and link-local addresses, the Azure address `168.63.129.16`, regions, general names such as `default`, and the names of the lab.
- The scrub does not calculate a `key` again if it is a hash of the content.
- After the scrub, `scrub.mjs verify` makes its own list of private values from the capture. The build stops if one of these values is in the output. The program shows counts only.

A scrub rule can miss a new field. Do not publish scrubbed data from your own capture.
