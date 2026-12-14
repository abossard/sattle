# One observer installation

[3] These definitions prepare the [discovery test](../README.md).
They give no approval to use a live service.
Before a live test, get approval for the scope, permissions, cost, time, isolation, data, faults and removal.
Keep all private values and results outside Git.

## Offline check

[2] Use Node 26, the .NET 11 SDK, Bicep 0.47.16, Helm 4.3.3, yq 4.54.3 and Chrome.
Use a clean checkout and the previously downloaded packages.
From the Sattle root, run these commands.

```sh
npm ci --prefix canvas --offline --ignore-scripts --no-fund --no-audit
npm ci --prefix lab/capture --offline --ignore-scripts --no-fund --no-audit
npm install --prefix lab/discovery/deploy/.work/browser --offline --ignore-scripts --no-save --no-audit --no-fund playwright@1.65.2
export NODE_PATH="$PWD/lab/discovery/deploy/.work/browser/node_modules"
dotnet build engine/src/Sattle.Cli -c Release -p:NuGetAudit=false
export SATTLE_TEST_CLI="$PWD/engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll"
node --test lab/discovery/deploy/*.test.mjs
```

[2] The [configuration tests](deploy.test.mjs) compile both Bicep files with `--no-restore`.
They render the target permissions and ten observer configurations locally.
They reject missing image digests, a different namespace and a network range in an endpoint field.
[1] One collector received synthetic Log Analytics, blob and Event Hubs responses.
The release engine received one diagnostic record, one flow and two metrics in one graph space.
Each of the two hub partitions supplied one metric.
The test used simulated identities and network requests. It did not use a live token.
The [browser test](live.test.mjs) uses the [converter](../convert.mjs) and the [forwarder](../../capture/eh-forward.mjs) separately.
The forwarder uses `--discovery --stdin` only. The observer image uses the converter.
The test supplies synthetic records, uses a local file for delivery and examines the edge and its sources in Chrome.
It checks that a withdrawal removes the edge and that both HTTP interfaces reject writes.
[1] A separate assisted run shows the Application Insights client and server records.
The client failed after 125.75 ms. The server reported success after 40.5 ms.
The operation disappears when two different server records match the same client.
See `.work/inspection.png` and `.work/application-insights.png` in this directory.

## Configuration and isolation

[3] Use a new run ID of 8 to 16 lower case letters or digits.
Use `sattle-` followed by this ID as the release name and as the name of a new, empty observer namespace.
Use separate clusters for the target and the observer. Keep the evaluator on a separate system.
The [values](chart/values.yaml) have no workload names, image digests or credentials.
For each enabled Azure source, set `identityAddress` to one approved IPv4 address or a list of approved IPv4 addresses.
The network policy permits TCP port 443 at each address. Verify the list and token renewal before use.

* For [Azure Monitor](../monitor/README.md) alone, set `monitor.enabled` to true and leave `apiAddress` empty.
  Use the [Monitor template outputs](../monitor/infra/README.md#collector-identity).
  Set `monitor.workspace` to `workspaceId` and `monitor.clientId` to `readerClientId`.
  Supply the private query address, `monitor.tenantId` and `monitor.identityAddress`.
  Verify access to the workspace and the federation for the collector service account.
  The [reader](../monitor/query.mjs) uses the [Log Analytics endpoint](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/api/access-api).
  It reads three platform tables each minute with five minutes of overlap.
  If a query returns more than 10,000 rows, the reader divides the time interval and repeats the query.
  If the first 10,001 rows have the same time to the millisecond, the reader reports a gap for the interval.
  A late change outside the overlap can be missing. Coverage remains unknown.
  This configuration requires no Kubernetes credentials from the target.
  Leave `metrics.enabled` false unless the separate Event Hubs input is approved.
* To collect virtual network flow logs, also set `monitor.blobAddress` to the private address of the new storage endpoint.
  The storage account name is `sattle` followed by the run ID.
  The reader needs access to blobs in this account only. The engine and Canvas have no storage credentials.
  See [flow collection and limits](../monitor/README.md#virtual-network-flow-logs).
* Use `plane=target` only to prepare the [read permissions](chart/templates/target.yaml).
  The approved group ID in `readerGroup` gets only list and watch access for the specified Kubernetes types.
  The definition adds no application, diagnostic setting, environment variable or workload change.
* Use `plane=observer` for the [collector, engine and Canvas](chart/templates/observer.yaml).
  The engine also needs temporary storage for its [record history](../../../engine/PROTOCOL.md#evidence-in-engine-02).
  The template limits `/tmp` to 128 MiB. Check the size with the full input and include it in the private storage estimate.
  A full temporary database requires replay. Do not deploy if the requested isolation, encryption or capacity is unverified.
  Approve the private storage classes and both capacities. For Kubernetes input, approve the target API address.
  For that input, supply the read configuration as key `config` in the observer Secret `target-reader`.
  Check its server, certificate authority, identity, permissions and expiry.
  Do not use a personal configuration or an executable credential extension.
* For each new run, use a private, immutable Secret in the observer namespace.
  Use the release name followed by `-aliases` for its name.
  The `key` entry must contain 32 random bytes. Keep the same Secret for all restarts of that run.
  Do not put its contents in Git, Helm values, arguments, environment variables, logs or engine storage.
  Only the collector mounts the file. The converter reads file descriptor 3 with `--observer`.
  It uses the release name and key to keep the same opaque IDs during a run.
* The [collector](observe.mjs) reads the selected workspace or the approved target API, or both.
  The converter gets native observations through a pipe. Only converted records go to the shared volume.
  The engine has read access to that volume. It has its own volume for SQLite and replay.
  The engine and Canvas have no collector credentials or permitted network destinations.
  They listen on the loopback interface. Use an approved local connection to the Canvas port 5173.
  The [inspection interface](preview.mjs) permits only GET and HEAD for HTTP requests.
* `relay.enabled` adds Hubble transport observations. Supply the private address, certificate name and observed cluster ID.
  Supply `ca.crt`, `tls.crt` and `tls.key` in the observer Secret `relay-client`.
  No permission to read Secrets from the target cluster is necessary.
  Without this source, this installation cannot give an observed transport edge.
  The [isolated pilot](../pilot/README.md#sample-access) gives the observer no network path to the target API or Hubble.
* `metrics.enabled` adds Azure Monitor metric records from the dedicated event hub.
  The reader uses all partitions. The record key includes the partition ID.
  Use `namespaceName` and `clientId` from [sink.bicep](sink.bicep) for `metrics.namespace` and `metrics.clientId`.
  Supply the private hub address, `metrics.identityAddress` and `metrics.tenantId`.
  Enable both readers in the same chart for one collector.
  Each reader needs its own explicit [identity settings](https://learn.microsoft.com/en-us/javascript/api/%40azure/identity/workloadidentitycredentialoptions?view=azure-node-latest).
  The templates give separate identities the minimum roles for their sources.
  Do not use the same client ID in both settings unless the same identity has both approved grants.
  Only the collector gets the projected token. The engine gets none.
  The [field restrictions](../README.md#meaning-of-the-result) still apply.
  This installation does not read Azure Resource Graph or application logs.

## Local image build

[3] Use one Git revision for all three [image targets](Dockerfile).
The build uses the Linux/amd64 manifests for the [.NET SDK 11.0.101](https://github.com/dotnet/dotnet-docker/blob/main/README.sdk.md),
[ASP.NET Core 11.0.1](https://github.com/dotnet/dotnet-docker/blob/main/README.aspnet.md)
and [Node 26.15.0 Bookworm](https://github.com/nodejs/docker-node/blob/main/26/bookworm/Dockerfile).
The collector uses the same Node image as Canvas.
The build checks the SHA-256 digests of [kubectl 1.36.8](https://dl.k8s.io/release/v1.36.8/bin/linux/amd64/kubectl.sha256)
and [Hubble 1.20.5](https://github.com/cilium/hubble/releases/download/v1.20.5/hubble-linux-amd64.tar.gz.sha256sum).
The package installation uses the public npm registry with the versions and integrity values from each lock file.

[3] Use a local Docker builder for Linux/amd64 with [`ADD --checksum`](https://docs.docker.com/reference/dockerfile/#add---checksum).
The build needs access to the public images, release files, npm and NuGet.
The commands use files from Git and keep the images on the local computer.

```sh
set -euo pipefail
revision=$(git rev-parse HEAD)
for target in engine canvas collector
do
  image="sattle-local/$target:$revision"
  git archive --format=tar "$revision" engine/global.json engine/Directory.Build.props engine/src \
    brainstorm/contracts/schemas canvas/src canvas/scripts/local-evidence.mjs \
    canvas/package.json canvas/package-lock.json canvas/index.html canvas/vite.config.ts \
    canvas/tsconfig.json canvas/connections.json lab/capture/lib lab/capture/package.json \
    lab/capture/package-lock.json lab/fixtures/scrub/opaque.mjs lab/discovery |
    docker buildx build --platform linux/amd64 --load --target "$target" \
      --file lab/discovery/deploy/Dockerfile --tag "$image" -
  docker image inspect "$image" --format '{{.Os}}/{{.Architecture}} {{.Id}}'
done
```

[3] Record each local image ID. The chart needs the registry manifest digests.
Check the actual image and tool versions before a live test. Do not publish images as part of the local check.

## Optional diagnostics and removal

[3] Use the [sink](sink.bicep) only for a new observer resource group.
It needs a private subnet, a private DNS zone and the same authorized observer cluster as the Monitor reader.
Supply `observerClusterGroup` and `observerClusterName`. The template reads the issuer from that cluster.
The namespace has one partition in the metrics hub, 24 hours of retention and no local authentication.
Only the collector service account can use the specified identity.
Its role is Event Hubs Data Receiver on the metrics hub.
The identity has no permission to change diagnostics.

[3] Use a separate setup identity for the [additional diagnostic setting](diagnostics.bicep).
Limit its diagnostic setting read, write and delete permissions to the approved AKS resource.
Limit permission for `Microsoft.EventHub/namespaces/authorizationRules/listKeys/action` to the new namespace rule.
The template references that rule by ID. Do not give its keys to a container.
Do not change an existing setting. Keep a private copy of the complete original inventory.

[3] Use [restoration.mjs](restoration.mjs) with local JSON files.
The original file contains `targetId`, `run`, `ruleId` and `settings`.
Use the sink output for `ruleId`. Each inventory is an array of objects with `id` and `properties`.
Use a new independent inventory before removal and again after removal.

```sh
node lab/discovery/deploy/restoration.mjs "$original"
node lab/discovery/deploy/restoration.mjs "$original" "$beforeRemoval"
node lab/discovery/deploy/restoration.mjs "$original" "$afterRemoval"
```

[3] Require `absent` before setup. Require `present` and the same setting ID before removal.
Stop if other settings changed. Remove only the approved setting. Require `restored` after removal.
The program checks files only. It cannot certify the source inventory or prevent a concurrent change.

[3] After collection stops, preserve the approved evidence. Remove the target role binding and role for this run.
Remove the observer release and the private Secrets for this run, including the alias key.
The chart keeps both storage claims.
After the approved retention interval, verify removal of the claims and their storage.
Verify removal of the observer namespace, identity, role assignment, private endpoint, DNS records and hub resources.
Check the actual inventory and final charges against the original state. Do not remove shared infrastructure.

## Unverified conditions

[2] The local build check used the input files in the Dockerfile, the macOS arm64 host and the local package caches.
The engine publish step, the definition check, the Vite production build and the collector imports passed.
A separate check installed the locked packages for Linux x64 through a package mirror.
It included Rolldown, Lightning CSS and TypeScript. The Docker daemon was unavailable.
This check did not run the Linux binaries or the images.

[3] The local tests do not build or run container images. They do not contact Kubernetes or Azure.
Verify API access, image admission, credential renewal, actual isolation, network policy enforcement, available metric categories,
private delivery, storage behavior, failure recovery, cost and removal in the approved environment.
The single collector writes in delivery order. A partial last line prevents a restart until the file is checked.
A new observer run needs new storage and a new key.

[1] In the local restart test, two processes used the same run and key.
Four subject IDs stayed the same. Each process had its own epoch.
The second process reported `collectorRestart` with unknown loss count.
After the new inventory, the old transport edge was absent.
A different run gave different IDs. The default one-time conversion still uses a new key for each process.
The test does not establish recovery of unobserved events or access control in a live cluster.
