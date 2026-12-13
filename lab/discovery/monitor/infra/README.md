# Azure Monitor resources for one resource group

[3] These files prepare an offline test. They do not give approval for a live operation.
Use one authorized target resource group, an empty observer resource group and a private network for the observer.
Use the same subscription for the groups. Keep the workload and the evaluator out of the observer group.
Keep inventories, names, generated files, private DNS data and results outside Git.

## Offline check

[2] Use Node 26 and Bicep 0.47.16. From the repository root, run these commands.

```sh
cd lab/discovery/monitor/infra
bicep build --no-restore --stdout main.bicep > /dev/null
bicep build --no-restore --stdout flow.bicep > /dev/null
node --test infra.test.mjs
```

[2] The [tests](infra.test.mjs) use synthetic data and the local compiler.
They check the compiled conditions, permissions, diagnostic categories, network scope and retention.
They check the installed state and restoration against separate expected records.
No test makes a service request.

## Private inputs

[3] The [planner](plan.mjs) reads two JSON files. Give the authorized group name separately on the command line.
Use an independent inventory of the complete group. Keep failed reads and missing pages as failures.

* The inventory has `group`, `complete`, `resources` and `observer`. For flow logs, include `watcher`.
  Set `complete` to true only after all pages and permissions have been checked.
* Give each resource its `type`, `name`, `categories` and `settings`. Include `region` for the virtual network.
  Use group-relative names. For a child resource, give the parent and child names in order with `/` between them.
  Each category has `name` and `categoryType` (`Logs` or `Metrics`). Use the individual categories from the
  [resource category list](https://learn.microsoft.com/en-us/azure/azure-monitor/data-collection/diagnostic-settings).
  Use an empty list for a verified absence.
* Keep the name and an independent digest of each previous setting.
  Include all properties in that digest. Use the same procedure for each subsequent inventory.
  For the new setting, supply `name`, `workspaceGroup`, `workspace`, `logs` and `metrics`.
  Compare the exact destination, the enabled categories and all other destinations before conversion.
  Do not discard an unexpected destination or a changed property. Mark the inventory incomplete.
* The observer inventory has `group`, `complete`, `resources` and `grants`.
  Supply each top-level resource as `type`, `name` and `run`.
  Supply each grant as `principal`, `role` and `scope`. Verify the identities before using their names.
  Before the run, both lists must be empty.
* The watcher inventory has `group`, `name`, `region`, `complete` and `flows`.
  Give each previous flow log a `name`, `targetGroup`, `virtualNetwork` and a digest of all its properties.
  Include the parent virtual network for subnet and interface logs.
  For the new log, use the fields in the [independent test](infra.test.mjs).

[3] The policy has a `run` of 8 to 16 lower case letters or digits.
Use a new ID. Supply `targetGroup`, `observerGroup`, `region`, `networkGroup`, `observerNetwork`, `subnet`, `dnsGroup`,
`workspaceDays` and `dailyQuotaGb`. Use a separate network group.
The quota is an input for the workspace. It cannot limit all charges.

* `allow` is an array of rules with `type`, `logs` and `metrics`.
  The last two fields are lists of exact category names. Use platform data only.
  No rule gives no new diagnostic setting.
  The output lists excluded resources and unavailable categories.
* Omit `flow` for a run without network recording.
  For a flow log, supply `flow.watcherGroup`, `flow.watcherName`, `flow.virtualNetwork` and `flow.days`.
  The network must be in the target group. The watcher must already exist in the same region.
  A previous log for the network prevents setup.

```sh
node plan.mjs plan "$group" "$before" "$policy" > "$private/plan.json"
node plan.mjs parameters "$group" "$before" "$policy" > "$private/parameters.json"
```

## Collector identity

[3] For the [observer chart](../../deploy/README.md#configuration-and-isolation), give the policy a `collectorCluster` object.
Supply only `group` and `name` for a separate authorized AKS cluster.
Check that [workload identity and the OIDC issuer](https://learn.microsoft.com/en-us/azure/aks/workload-identity-overview) are available.
The [template](main.bicep) reads the issuer from the named cluster.
It does not change that cluster or take an issuer URL from the operator.
Omit `collectorCluster` for a workspace without a federated credential.

[3] For the [pilot](../../pilot/README.md#resource-boundaries), the newly created observer cluster supplies the group and name.
Both paths use the same credential definition.
Its audience is `api://AzureADTokenExchange`. Its subject is `system:serviceaccount:sattle-<run>:collector`.
The outputs `workspaceId`, `readerClientId` and `readerPrincipalId` are empty when the template is inactive.
When active, use the first two for the chart. Compare the principal ID with the actual role assignments.
Keep all three values private.

[3] When federation is enabled, record `observer.federation` in the installed inventory.
Give the reader name in `principal`, the cluster reference in `cluster`, the `audience` and the `subject`.
Set `issuerVerified` to true only after an independent comparison with the actual cluster issuer.
A missing credential or a different subject prevents acceptance. Verify removal with the identity.
The file comparison cannot establish token exchange or runtime access.

## Offline capacity and cost check

[2] The [preflight](preflight.mjs) compares private files only.
Use the same working directory as for the offline check.
Keep the request, evidence and report outside Git.

```sh
node preflight.mjs "$private/request.json" "$private/evidence.json" > "$private/comparison.json"
```

[3] The request has a private account reference `scope`, the `run` ID and an ordered array of `options`.
Each option gives the `region`, `zone`, the monitoring `policy`, the approved `expectedBindings` and `sizes`.
Give each size the `sku` and the maximum simultaneous instance `count`.
Include both measurement conditions and all test infrastructure.
Record all permitted locations in the private file. The report identifies each option by its zero-based index.

* Give `start` and `stop` in whole UTC minutes since the Unix epoch.
  Bound `setupMinutes`, `executionMinutes` and `teardownMinutes` separately.
  The stop time includes removal. For `campaign: true`, include the [registered observation intervals](../../../../research/phase-1/protocol.md#population-and-timing).
* Use integer millionths of a US dollar for `dailyLimitMicros` and all amounts.
  Set the limit only in the private request. Use `totalLimitMicros` for an additional total cap.
  A matched pilot with `matched: true` needs at least 560 minutes for the two sequential conditions.
  Add time for calibration, setup, all resets and removal. Include all retention costs in the total.
  A [budget alert](https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/tutorial-acm-create-budgets)
  cannot stop consumption. A [workspace cap](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/daily-cap)
  can interrupt measurements and can permit excess charges.

[3] Supply an evidence array. Each entry has the matching `scope`, `region`, `zone`, a `complete` flag,
the observation minute `asOf` and the last applicable minute `until`.
Use the [synthetic control](infra.test.mjs) for the field structure.

* `skus` gives `sku`, `cores`, `family`, `hourlyMicros`, `advertised` and the applicable
  [restrictions](https://learn.microsoft.com/en-us/rest/api/compute/resource-skus/list?view=rest-compute-2025-04-01).
  `quota` gives `used` and `limit` for `regionalCores`, `machines` and each lower case family key under `families`.
  The check adds the cores for all requested sizes in each family.
  [Quota and capacity](https://learn.microsoft.com/en-us/azure/virtual-machines/quotas) require different evidence.
* Supply separate `reservations` and `allocations`.
  Each receipt needs the same scope, location, zone and size, a verified `count`, `state` and `receipt` reference.
  For a [capacity reservation](https://learn.microsoft.com/en-us/azure/virtual-machines/capacity-reservation-overview),
  use `kind=capacity`, the number of available instances and the expiry minute `until`.
  A price discount gives no capacity evidence.
  Only an allocation with `kind=allocation`, the same `run` and `state=Succeeded` gives `allocated=true`.
  For each size the successful receipts must be distinct and their counts must sum to the requested count.
  One failed allocation for this run and size prevents acceptance, even for fewer instances.
  The check establishes only the reported allocation. No receipt means unverified capacity.
  For subsequent steps, set `quota.includesRun` to true only if current usage includes these allocations.
  Give the original inventory as `inventory` and the installed configuration as `installed`.
  Recheck the selected assignments, observation time, available budget and cost evidence at each step.
* Supply `inventory` in the format above. Add the run of origin and the configuration digest as `run` and `digest` for each target resource.
  Use independent records of origin. Do not add tags to the workload.
  Give `inventory.deployments` for all affected groups. Each entry has `group`, `name`, `run` and `digest`.
  The check rejects an occupied observer group, a different target run and a conflict with a proposed deployment name.
  The installation and restoration checks compare the original digests again.
* `isolation` gives `complete`, `scope`, `run`, `evaluatorGroup`, `evaluatorPrincipal`, `workloadPrincipal` and observed `bindings`.
  Independently verify the setup identity and all effective assignments.
  Each assignment in both lists has a `principal`, `role` and group-relative `scope` starting with the group name.
  The two lists must agree exactly. Do not use inherited assignments for this check.
  Verify the new reader grants separately after installation.

[3] Give `costs` a dated rate reference `source`, `currency=USD`, and `asOf` and `until` minutes through retention.
Use gross upper estimates before discounts. Include all [logging charges](https://learn.microsoft.com/en-us/azure/azure-monitor/fundamentals/cost-usage).
Supply each amount even when a verified cost is zero.

| Input | Amounts |
| --- | --- |
| `committedPeakMicros` | Other commitments in the most expensive 24 hours |
| `fixed` | `setup`, `teardown` |
| `hourly` | `network`, `observer`, `measurement`, `reservation`, `other`. Exclude machines already in `skus`. |
| `daily` | `ingestion`, `queries`, `export`, `egress`, `flowLogs`, `other` |
| `retained` | Daily `logRetention` and `storage` |

[3] The estimate charges the full approved interval, with partial hours and days rounded up.
The peak estimate includes both fixed amounts, up to 24 hours of rates, all daily amounts, retention and other commitments.
The total estimate excludes other commitments and includes the longer retention period after removal.
Missing time limits give a warning. Missing bounds, rates or spend leave the comparison unverified.
A `checked` result applies only to the supplied evidence. It does not authorize deployment or prove a final charge.

## Scope and limits

[3] The generated `activate` value and all activation defaults are false.
The [main template](main.bicep) has resource-group scope. Use incremental mode only.
Before an authorized run, check the private plan, requested categories, region, private network, names and cost.
Compare a fresh inventory with the original. Stop on a name conflict or a change.
Do not use unreviewed parameter changes.

* [3] The [diagnostic setting](setting.json) adds one run-specific setting to each selected resource.
  It gives only the exact permitted categories present in the inventory.
  Use the [Azure Monitor destination rules](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/resource-logs)
  to check which resources can supply `AzureDiagnostics` and which use separate tables.
  Check `AzureMetrics` separately. Do not report full coverage from an empty result.
* [3] This group-scoped configuration does not set up a subscription export for `AzureActivity`.
  It does not configure Application Insights components, application logs or OpenTelemetry.
  Use separately approved, pre-existing application telemetry only in the assisted comparison.
  Do not copy application records or evaluation labels into the generic input.
* [3] The reader identity has [Log Analytics Data Reader](https://learn.microsoft.com/en-us/azure/role-based-access-control/built-in-roles/monitor#log-analytics-data-reader)
  on the new workspace. The template disables local authentication and public access.
  Supply the five [private DNS zones](https://learn.microsoft.com/en-us/azure/azure-monitor/fundamentals/private-link-configure)
  for a separate observer network. Check existing DNS links first.
  Do not change a shared application DNS zone.
* [3] The optional [flow log](flow.bicep) uses an existing Network Watcher and an existing virtual network.
  The destination is a separate private standard storage account. The reader gets
  [Storage Blob Data Reader](https://learn.microsoft.com/en-us/azure/role-based-access-control/built-in-roles/storage#storage-blob-data-reader)
  on that account only. Check the [flow log limits](https://learn.microsoft.com/en-us/azure/network-watcher/vnet-flow-logs-overview)
  and the [format and retention settings](https://learn.microsoft.com/en-us/azure/network-watcher/vnet-flow-logs-template).
  Verify actual delivery with public access and shared keys disabled. Stop if the configuration prevents delivery.

## Restoration evidence

[3] After a separately authorized installation, use a new independent inventory.
Compare again before removal. An unexpected change prevents automatic acceptance.

```sh
node plan.mjs installed "$group" "$before" "$policy" "$current"
node plan.mjs restored "$group" "$before" "$policy" "$afterRemoval"
```

[3] The commands only compare files. Remove only the additional settings and the exact flow log for the run.
Keep the original network and watcher. After the approved retention interval, verify removal of the observer resources,
role assignments, private endpoints, network interfaces and added DNS records.
Verify unchanged previous settings and final charges.
The comparison checks normalized resource names, grants, settings and flow logs.
It cannot establish capture completeness, absence of a concurrent change, DNS restoration or service behavior.
Actual permission assignment, reader identity attachment, delivery, isolation, cost and removal remain unverified.
