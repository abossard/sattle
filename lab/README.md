# Sattle Azure lab

The lab collects records from Azure and Kubernetes. It also compares results from Sattle with other results. The field study has no live result. The [evaluation procedure](../research/phase-1/experiment.md) keeps the workload and the test answers separate.

The converters of the lab change the records of a source to [keyed records](CAPTURE-FORMAT.md#keyed-records-for-local-replays). The engine also reads [plain rows](../engine/README.md#rows-without-an-envelope).

## Parts of the lab

Run the commands from the repository root. The first four parts do not need an Azure account for these commands.

| Part | Purpose | First command | Limit |
| --- | --- | --- | --- |
| [Health model](health-model/README.md) | Compare health states from Sattle with states from Azure. | `python3 -B lab/health-model/test_signals.py` | The rules are an input. There are two recorded times. |
| [Collector](collector/README.md) | Change source readings to keyed records. | `python3 -B lab/collector/test_collect.py` | A missing reading can have more than one cause. |
| [Discovery](discovery/README.md) | Find connections in platform records. | `python3 -B lab/discovery/monitor/test_collect_monitor.py` | The field study is blocked. |
| [GQL](gql/README.md) | Calculate a health graph with a GQL query in a different database. | See [Try the GQL replay](#try-the-gql-replay). | It has one example rule for CPU use. |
| [Capture](#capture-and-replay) | Record one time interval of a cluster. | `lab/capture/capture.sh 420` | It needs the Azure resources in this guide. |
| [Lab program](sattle-lab/Program.cs) | Add Azure Cosmos DB, Event Hubs and synthetic load tests to the commands of `sattle`. | `dotnet run --project lab/sattle-lab -c Release -- --help` | The load tests use synthetic records. |

The [observer](discovery/deploy/README.md) and the [pilot](discovery/pilot/README.md) are separate from the Azure resources in this guide. The resources in this guide include a workload and change an existing cluster. Do not use them for the field study.

## Try the GQL replay

Open the [replay in the browser](https://abossard.github.io/sattle/docs/learn/gql/). Select **Before delivery** and then **Late reading arrives**. The state changes from `HEALTHY` to `CRITICAL` when the 97% reading arrives at 10:03.

The page runs the [query of the lab](gql/projection.gql) in Grafeo with [synthetic data](gql/replay/scenario.json). To see the query, open **Show the GQL that ran in your browser**.

To run the page on your computer, use Python 3, Node.js and npm. Run these commands from the repository root.

```sh
python3 -m venv "$HOME/.venvs/sattle-gql"
"$HOME/.venvs/sattle-gql/bin/python" -m pip install -r lab/gql/requirements.txt
npm --prefix lab/gql/replay ci --ignore-scripts
"$HOME/.venvs/sattle-gql/bin/python" -B scripts/package-learn.py out/site
node --test lab/gql/replay/replay.test.mjs
python3 -m http.server 8398 --bind 127.0.0.1 --directory out/site
```

Open the [local replay](http://127.0.0.1:8398/docs/learn/gql/).

## Prerequisites for Azure

- Use an account with the Owner role on the subscription. Sign in with `az login` and `azd auth login`.
- Install the `az` extensions `aks-preview` and `resource-graph`.
- Install `kubectl`, `hubble`, `jq` and Node 24.
- Run `npm --prefix lab/capture install`.
- Use an AKS cluster with Azure CNI powered by Cilium and with managed Prometheus.

The script [source-cluster.sh](source-cluster.sh) creates such a cluster. The cluster has its own resource group, one Standard_D4ds_v5 node, a free control plane and an Azure Monitor workspace. `azd down` does not delete this cluster.

## Deploy and tear down (azd)

Run these commands in `lab/`, which is the root of the azd project.

1. Create the azd environment and set the names of the cluster.

   ```sh
   azd env new sattle --subscription <subscription id> --location <region>
   azd env set SATTLE_AKS_RG <aks-resource-group>
   azd env set SATTLE_AKS_NAME <aks-name>
   ```

2. If the cluster does not exist, run `./source-cluster.sh`.
3. To see the changes before the deployment, run `azd provision --preview`.
4. Run `azd up`. This takes about 3 minutes.
5. When you are done, run `azd down`. Make sure that the list shows only the resource group of the lab. Do not use `--force` or `--purge`.

- `azd up` runs [preprovision.sh](hooks/preprovision.sh), which finds the network of the cluster. Then it deploys [main.bicep](infra/main.bicep) and runs [postprovision.sh](hooks/postprovision.sh).
- Bicep owns only the resource group of the lab, because `azd down` deletes each resource group of the deployment.
- `postprovision.sh` changes existing resources. [postdown.sh](hooks/postdown.sh) removes these changes.
- If a necessary name is missing, a script stops and gives the name of the value.
- Use one lab for each subscription. `preprovision.sh` stops if the resource group belongs to a different azd environment. It also stops if a different lab uses the Activity Log setting.
- The scripts use `lab/.kube/config`. They do not change your current Kubernetes context.
- After `azd down`, some items can stay: deployment records, a deleted storage account that Azure keeps for a time, and ACNS certificates in `kube-system`.

## What the lab creates

- The resource group `rg-sattle-lab` with the tags `project=sattle` and `azd-env-name`.
- One Event Hubs namespace (Standard, 1 throughput unit). It accepts Microsoft Entra identities only.
- The hubs `sattle-activity`, `sattle-aks`, `sattle-hubble` and `sattle-ingest`. Each hub has the consumer groups `sattle-capture` and `sattle-engine`.
- One storage account for VNet flow logs, with a private endpoint and a private DNS zone. It keeps data for 3 days.
- Roles for the signed-in user: Event Hubs Data Sender, Event Hubs Data Receiver and Storage Blob Data Reader.

The hooks add these items:

- Diagnostic settings that send the Activity Log and the AKS categories `kube-audit-admin` and `cluster-autoscaler` to their hubs.
- The VNet flow log `fl-sattle-aks-vnet` in `NetworkWatcherRG` (format version 2, 3 days of retention).
- ACNS observability on the cluster, which runs Hubble Relay. `postdown.sh` stops ACNS only if the lab started it.
- The namespace `sattle-demo` with `frontend`, `api`, `db`, `loadgen` and an intruder. A network policy denies the traffic of the intruder. The variable `BACKUP_URL` of `db` names the storage account of the lab.

## Capture and replay

1. Record 420 seconds. Run this command from the repository root.

   ```sh
   lab/capture/capture.sh 420
   ```

2. Convert the records to [keyed records](CAPTURE-FORMAT.md#keyed-records-for-local-replays). Use the folder name from the first step.

   ```sh
   python3 -B lab/collector/capture.py lab/captures/<timestamp> lab/captures/<timestamp>-records
   ```

3. Build the engine. Then replay the records with the rules of the tutorial.

   ```sh
   dotnet build engine/src/Sattle.Cli -c Release
   dotnet engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll replay lab/captures/<timestamp>-records \
     --defs engine/tutorial --space azureTutorial --lateness 0s
   ```

- `capture.sh` writes `lab/captures/<timestamp>/<source>/*.ndjson` and `SUMMARY.json` with the record counts. If a stream stops early, the exit status is not 0.
- `capture.sh` reads the metrics at the end. The rules do not use a metric reading that is more than 3 minutes late, so the replay can show no CPU state.
- To record one source only, run `lab/capture/sources/<name>.sh <output folder>`.
- The [capture format](CAPTURE-FORMAT.md) gives the format of each record. It also compares the file capture with the live stream.
- To send live records to the engine, see [Live stream](discovery/README.md#live-stream).
- To test the scripts without Azure, run `npm --prefix lab/capture test`. This command also builds the engine.

These files stay on your computer. Git ignores them. Do not commit them.

- `lab/captures/` contains the real names, addresses and identifiers.
- `lab/captures/.scrub-salt` and `lab/collector/.scrub-salt` are the secrets for the aliases.
- `lab/.azure/` and `lab/.kube/config` give access to your resources.

## Cost

These items cost money while they exist. Check the prices for your region before you start.

- The source cluster: one node, a load balancer, a public address and managed Prometheus. To delete it, run `az group delete -n <aks-resource-group>`.
- ACNS on each node, while it is on.
- The Event Hubs namespace. The Activity Log and the AKS audit logs add incoming data.
- The storage account and the flow logs.

## Flow log blobs

- The storage account has no public access and no shared keys. Thus your computer cannot read the blobs directly.
- [flow-reader.bicep](infra/modules/flow-reader.bicep) adds a private endpoint in the AKS subnet and a private DNS zone.
- `lab/capture/sources/flowlogs.sh` starts a temporary pod with the name `flowlog-reader`. The pod reads the blobs with your Microsoft Entra token. The script gets the blobs through `kubectl exec` and then deletes the pod.
- The script adds no identity and no role to the cluster.
- The private endpoint adds a network interface to the AKS subnet. `azd down` removes it.
