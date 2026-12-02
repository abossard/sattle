# Live demo: the canvas follows the AKS cluster

Not runnable since #144. The engine reads record envelopes only, and the forwarder writes Kubernetes, Hubble and Azure envelopes. It runs again when the collectors of #147 turn them into records.

One command, `scripts/demo-live.sh`, runs steps 1 to 3 and prints a checkpoint after each step (Ctrl-C stops all three). To run the steps by hand, use one terminal for each block, from the repository root. You need `az login`, the azd env in `lab/` and the local space binding `lab/captures/space-overlay.sattle` (gitignored: the namespace and cluster of the lab workload).

```mermaid
sequenceDiagram
    participant K as Kubernetes API
    participant H as Hubble Relay
    participant M as Prometheus and<br/>Azure Monitor
    participant F as eh-forward.mjs
    participant EH as Event Hub sattle-ingest<br/>partition 0
    participant L as LiveInput.Run
    participant S as SpaceHost<br/>(journal, dedup)
    participant E as Engine<br/>(adapters, windows)
    participant C as Canvas<br/>(EngineSource)
    C->>S: /ws subscribe graphs, after seq
    F->>F: --authoring: signal rules as<br/>authoring envelopes, once per start
    K->>F: watchKind: list between relist markers,<br/>then watch from its resourceVersion
    H->>F: hubble-follow.sh, one flow per line
    M->>F: poller every 60 s<br/>(Prometheus last 120 s, Azure REST last 300 s)
    F->>EH: sink: createBatch(partition 0), sendBatch<br/>(envelope text, encoded by the SDK as a JSON string)
    L->>EH: PartitionReceiver.ReceiveBatchAsync(500, 0.5 s)
    EH-->>L: events, last enqueued sequence number (lag)
    L->>L: EnvelopeText(body)
    L->>S: LiveEnvelope(source, envelope, position)
    alt key among the last 20,000
        S->>S: journal Entry.Skipped(position)
    else new key
        S->>S: journal Entry.Envelope with position (sqlite),<br/>then append to live/stream.ndjson
        S->>E: Replay.Process: adapters turn the envelope into rows
    end
    L->>S: LiveFlush when a batch is empty or every 2 s
    S->>E: journal Entry.Flush, FlushPending: one chunk<br/>(rows for windows older than 3 widths dropped as late)
    E-->>S: OnCommit: one revision per changed graph
    S-->>C: /ws type patch, graph, patch
```

## 1. Engine, first

```bash
NS=$(cd lab && azd env get-value SATTLE_EVENTHUB_NAMESPACE)
```

```bash
lab/sattle-lab/bin/Release/net11.0/sattle-lab serve --live --eh-namespace "$NS" --group sattle-engine --from latest --overlay lab/captures/acme.space.module.gkql.json --store sqlite=tmp/live-stream/demo/space.db --live-out tmp/live-stream/demo --port 5080
```

- There is no state until the forwarder starts (step 2). Its relist is the whole cluster.
- The forwarder reads the name of the cluster as Hubble gives it (`cluster-name` of Cilium). It puts the name on each Kubernetes and Prometheus record. So the pods that a flow names are the pods that the Kubernetes rows describe. `--cluster NAME` is necessary only for a cluster without Cilium.
- Use the same command again. It resumes from the journaled position and catches up in seconds.
- Ctrl-C, SIGTERM or `--seconds` print why the input stopped, its counts and the state digest. `sattle replay tmp/live-stream/demo --no-flush --overlay lab/captures/acme.space.module.gkql.json` gives the same digest.
- `curl -s localhost:5080/space | jq .input.lag`: the events and seconds that the engine is behind the hub.
- Do not use `--from earliest`. The hub keeps 24 h and one throughput unit reads about 1.6 MB/s. This is too slow to catch up.

## 2. Forwarder, with the signal rules

```bash
pkill -TERM -f eh-forward.mjs
```

```bash
cd lab/capture && node eh-forward.mjs --namespace "$(cd .. && azd env get-value SATTLE_EVENTHUB_NAMESPACE)" --kubeconfig ../.kube/config --authoring ../demo/signal-rules.ndjson
```

- `lab/demo/signal-rules.ndjson`: pod warnings, dropped calls of a pod, node CPU and node drop rate. Without these rules each state in `workload` is Unknown.
- A restart of the forwarder sends the rules again. If you edited a rule in the canvas since then, the send replaces it when the last 20,000 keys of the engine no longer hold the first send. On such a restart, leave `--authoring` out.
- The states settle after one to two minutes (60 s windows).

## 3. Canvas

```bash
npm --prefix canvas run dev -- --port 5173 --strictPort
```

- `http://localhost:5173/#source=engine&view=data`.
- Graph `workload`, tab Tree, switch "Only where something is wrong": the cause path from the workload down to the component that is wrong.
- Graph `deploymentHealth`: each deployment of the cluster with its ready pods.

## 4. Change the cluster

A pod that cannot start (the old db pod continues to serve):

```bash
KUBECONFIG=lab/.kube/config kubectl -n sattle-demo set image deploy/db nginx=nginxinc/nginx-unprivileged:does-not-exist
```

- About 90 s later the new db pod is Unhealthy because of its warning events. The Tree shows workload, db service, db deployment, pod.

```bash
KUBECONFIG=lab/.kube/config kubectl -n sattle-demo rollout undo deploy/db
```

- It is Healthy again in a few seconds.

The intruder backs no Service. It calls db and api, and the network policies drop the calls. It is in the workload under its deployment. Its dropped calls are its own signal (`pod-drops`):

- Tree, "Only where something is wrong": workload, intruder deployment, intruder pod. The victims db and api stay Healthy.

```bash
KUBECONFIG=lab/.kube/config kubectl -n sattle-demo scale deploy/intruder --replicas=0
```

- It is Healthy when the pod has gone (about 30 s). With `--replicas=1` the new pod is Unhealthy about 80 s after it is ready.

A workload with no ready pod:

```bash
KUBECONFIG=lab/.kube/config kubectl -n sattle-demo scale deploy/intruder --replicas=0
```

- `deploymentHealth`: `intruder` becomes Unhealthy when its pod has gone (about 30 s). Use `--replicas=1` to bring it back.
