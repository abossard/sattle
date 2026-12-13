# Isolated Azure pilot

[3] This is an offline configuration for the [registered test](../../../research/phase-1/protocol.md).
It creates no sample manifest. It gives no approval to deploy.
Keep all private inputs, inventory records and output outside Git.
Get approval for the exact scope, costs, time, access, isolation, data, faults and removal before any live operation.

## Local checks

[2] With Bicep 0.47.16 and Node 26, run these commands from the repository root.

```sh
cd lab/discovery/pilot
bicep build --no-restore --stdout main.bicep > /dev/null
node --test pilot.test.mjs
```

[2] The [tests](pilot.test.mjs) inspect the compiled group scopes, roles, identity bindings, network rules and capacity inputs.
The network check compares five source classes and nine ports before and after the access grant.
It also checks UDP. Only the evaluator and health probe cases pass the external TCP check.
These tests examine rules and synthetic records. They do not send packets to Azure.

[3] Use the [private file check](check.mjs) to produce a disabled parameter file.
The [main template](main.bicep) defaults to `step=off` and `activate=false`.
A missing time limit gives a warning. It cannot establish cost or allocation.

```sh
node check.mjs "$private/input.json" > "$private/parameters.json"
```

## Private input

[3] Give the file a `step`, `request`, `evidence`, `index`, `site`, `baseline` and `current`.

* Use the [capacity and cost inputs](../monitor/infra/README.md#offline-capacity-and-cost-check).
  The zero-based `index` selects the approved option. Include every simultaneous instance in `sizes`.
  Include surge capacity, outgoing traffic, private endpoints, addresses, measurement, logs, storage and removal in the estimate.
  A quota check cannot establish allocation.
* Set `site.kubernetesVersion` and `site.firstBlock` from the approved profile.
  Reserve nine consecutive private IPv4 /16 blocks starting at `10.firstBlock.0.0/16`.
  Use an integer from 1 to 247. Check for overlap with existing networks, routes and reserved ranges.
  Each network gets separate address space for nodes, pods and services.
* Supply `site.pools.observer` with `sku` and `count`. Supply `target` and `evaluator` pools for the workload test.
  Omit those two pools for the network and monitor setup only.
  Set `site.createWatcher` explicitly. A new watcher needs independent confirmation of regional availability.
* Each inventory has `scope`, `complete`, `groups`, `outsideDigest` and, when applicable, `watcherAvailable`.
  Use the same private account reference and a complete independent inventory.
  The digest must cover the original external resources, permissions, deployments, DNS and routes.
  Give each existing group its name and a nonempty digest of its contents.
  A missing digest, an error, a partial response or a continuation prevents acceptance of the inventory.
  No run group can exist in the baseline.
  Give each new group its `name`, `region`, `plane`, `run` and verified `empty` state.
  Give managed node groups the name of the owning cluster in `managedBy`.

## Resource boundaries

[3] Use a new run ID as specified by the [monitor planner](../monitor/infra/README.md#private-inputs).
Let `P` be `sattle-` followed by the run ID. Each step requires an independent check of the preceding state.
Use incremental mode only. The [create-only condition](https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/resource-declaration#onlyifnotexists)
can skip an existing resource. Do not treat a skipped resource as proof of ownership.

| Step | Intended effect after approval |
| --- | --- |
| `groups` | Create only four new groups, `P-target`, `P-observer`, `P-evaluator` and `P-monitor`. Reserve the names of the three possible managed node groups with suffix `-nodes`. |
| `networks` | Require four empty groups with the run and plane tags. Create the [private networks](plane.bicep), optional watcher and requested private clusters. Keep `P-monitor` empty. |
| `monitor` | Use the actual inventory and approved category list with the [existing Monitor template](../monitor/infra/main.bicep). Use `P-monitor` as its observer group and `P-observer` as its network group, DNS group and observer network. Use subnet `endpoints`. For network recording, use the new watcher `P-watcher` and network `P-target` in `P-target`. |
| `access` | Require both workload test pools and independent access evidence. Add [private peering and two restricted rules](access.bicep) for the target and evaluator only. |
| `restored` | Compare the current inventory with the baseline. No parameter file or removal action is necessary for this comparison. |

[3] Each cluster control identity gets [Network Contributor](https://learn.microsoft.com/en-us/azure/role-based-access-control/built-in-roles/networking#network-contributor)
only on its own new network. The cluster API is private and the nodes have no public addresses.
Each cluster network has a [NAT gateway for outgoing connections](https://learn.microsoft.com/en-us/azure/aks/egress-outboundtype).
It uses a public address. This configuration does not restrict all outgoing traffic.

[3] The new observer cluster enables the [OIDC issuer and workload identity](https://learn.microsoft.com/en-us/azure/aks/workload-identity-overview)
at creation. The [pilot module](monitor.bicep) supplies `P-observer` as both the name and group of the cluster.
The [Monitor template](../monitor/infra/README.md#collector-identity) creates one credential with the subject `system:serviceaccount:P:collector`.
The pilot rejects a different cluster and has no input for an issuer URL.
The monitor step returns `workspaceId`, `readerClientId` and `readerPrincipalId` for private verification.
Only the collector in the new namespace uses the new reader identity.
The [reader permissions](../monitor/infra/README.md#scope-and-limits) apply to the new workspace and optional private flow storage.
Use the [observer chart](../deploy/README.md#configuration-and-isolation) with Azure Monitor input.
No existing cluster needs an identity change. Keep Application Insights and OpenTelemetry in separate assisted tests.
The optional Event Hubs configuration and target cluster read group are unnecessary for this path.
If separate Event Hubs metrics are approved, select both identities explicitly in the same observer chart.

## Sample access

[3] Keep the [full manifest](../../../research/phase-1/sample.md#two-pins-for-one-candidate) unchanged.
It requests two LoadBalancer services. Public frontends can still exist.
The node subnet rules allow internal cluster traffic and deny other inbound traffic before the access step.
The deny rule precedes the [default network rules](https://learn.microsoft.com/en-us/azure/virtual-network/network-security-groups-overview).
Verify this boundary before using the sample. Stop if the authorized environment cannot contain it unchanged.

[3] Repeat the [capacity, cost and permission check](../monitor/infra/README.md#offline-capacity-and-cost-check) for `access`.
Use the original pre-monitor inventory in `data.inventory` and current evidence in `data.isolation`.
Here `data` is the selected account, region and zone entry in `evidence`.
For `monitor` and `access`, supply matching allocation receipts for all requested instances.
After setup of any setting or flow log, supply a new independent inventory in `data.installed`.
Changed grants, an unverified allocation or an excess charge prevent the access plan.
Missing time limits give warnings only. The output remains disabled.

[3] Give `current.ingress` the `run`, `target`, `evaluator`, `publicDenied` and two `services`.
Each proposed service needs `uid`, `protocol=Tcp`, `nodePort`, `probePort`, `receipt` and `probeReceipt`.
Compare these fields with the independently obtained `data.ingressReceipts`.

* Give the receipt inventory the same `scope`, `region`, `zone`, `run`, `target` and `evaluator`.
  Supply `complete=true`, `publicDenied=true`, a separate `denialReceipt` and the current `asOf` and `until` minutes.
* Supply two verified `services`. Each has a unique `uid`, `type=LoadBalancer`, `protocol=Tcp`, `nodePort` and `receipt`.
  The nested [health probe](https://learn.microsoft.com/en-us/azure/load-balancer/load-balancer-custom-probe-overview)
  entry `probe` has the same `uid`, `protocol=Tcp`, its actual `port` and an independent `receipt`.
  Check all five receipt references against the original evidence. Do not reuse a receipt.
* This profile permits two distinct node ports and two distinct probe ports from 30000 through 32767.
  A probe can use its own service port. A shared probe or a port outside this range needs a separate review.
  Do not change the sample to meet the check.

[3] Only the evaluator node subnet gets TCP access to the target node subnet on those node ports.
Only `AzureLoadBalancer` gets the probe ports. Use the private node addresses.
There is no observer peering, gateway transit or forwarded traffic grant.

[3] Recheck actual public and private access after every change.
Verify denial from an unrelated source and the observer. Verify allowed access from the evaluator and only the necessary probes.
Check the actual source address after network translation. No template check proves these results.

## Restoration and unverified work

[3] Stop the test clients. Remove the new access rules and peering.
Check the [monitor removal evidence](../monitor/infra/README.md#restoration-evidence) and [observer removal evidence](../deploy/README.md#optional-diagnostics-and-removal).
After the approved retention interval, verify removal of the new identities, grants, clusters, managed node groups, storage,
addresses, networks, watcher and run groups. Use independent inventories and final charges.
Do not remove a resource on the basis of its name alone.

[3] No live allocation, cost, token exchange, permission propagation, image admission, DNS resolution, network isolation,
sample operation, fault, independent measurement or removal has been verified.
The operator still needs authorized private administration access, verified images, the unchanged sample installation,
the independent client and measurement setup and the specified approvals.
