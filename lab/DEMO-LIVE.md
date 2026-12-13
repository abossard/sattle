# Discovery from a stream

[1] Start with the [local browser check](discovery/deploy/README.md#offline-check). The test sends synthetic evidence to the real converter, serves the records through SQLite and inspects the result in Canvas. It checks the effect of withdrawal. It uses no Azure resources.

[3] The [collector](discovery/README.md) supports [Azure Monitor](discovery/monitor/README.md), [network and application observations](discovery/azure/README.md) and Kubernetes input. Use the [separate observer](discovery/deploy/README.md) for the isolated deployment check. The [experiment](../research/phase-1/protocol.md) requires additional independent evidence. The previous [named demonstration](https://github.com/abossard/sattle/blob/28833115d5eb27fa849842e956d37daa88b34127/lab/DEMO-LIVE.md) used a different graph space.

## Existing isolated lab

[3] The [local launcher](../scripts/demo-live.sh) requires explicit live approval. Use only a dedicated subscription and cluster with read access to all included resources. Use an isolated Event Hubs namespace with the hub `sattle-ingest` and consumer group `sattle-engine`. Check the sender and reader permissions separately. The script reads the cluster from `lab/.kube/config`. Keep the configuration and output outside Git. Do not run the named workload hooks for the independent study.

[3] Install the prerequisites in the [lab guide](README.md). Build the lab CLI and install the two sets of packages. Only after approval, set the variables to the approved identifiers and a new private directory. The command sends data and can incur charges.

```sh
dotnet build lab/sattle-lab -c Release
npm --prefix lab/capture ci
npm --prefix canvas ci
./scripts/demo-live.sh --subscription "$subscription" --namespace "$namespace" --state "$private"
```

[3] Check the first observations in `master`. Inspect the source of a transport link in `connections`. Stop with Control+C. The script stops its local processes. It leaves the state, logs and Azure resources in place. Check the approved procedure for removal and restoration. Actual Event Hubs delivery remains unverified.
