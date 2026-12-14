# Sattle

**Which services depend on each other, and what evidence shows that they work?**

[Level 3] Sattle turns platform observations into a graph of an Azure workload. Static rules in GKQL calculate service links, readiness and reports. Each change can update the graph. In [Canvas](canvas/README.md), you can inspect a result, its rule and the available source records.

## Follow one change

[Level 1] The [public replay](canvas/public/demo/estate/readiness.patches.ndjson) shows two workloads in `shop`. They are named `web` and `api`. Select the `readiness` graph to follow the changes.

| Revision | What changed | What the rule shows |
| --- | --- | --- |
| 2 | The graph adds `api` with zero ready instances. | `NotReady` |
| 3 | The [first instance](engine/tests/Sattle.Tests/fixtures/estate/records/records.ndjson#L144) of `api` reports that it is ready. | `Ready` |
| 4 | A [network record](engine/tests/Sattle.Tests/fixtures/estate/records/records.ndjson#L190) shows traffic from `web` to `api`. | `Talks` |
| 5 | A [second instance](engine/tests/Sattle.Tests/fixtures/estate/records/records.ndjson#L760) of `api` reports that it is ready. | The [report](canvas/public/demo/estate/readinessReport.document.md) shows two ready instances. |

[Level 3] The [input rule](engine/definitions/acme.ops.ingest.gkql.json#L74) links the two instances. The [readiness rules](engine/definitions/acme.readiness.readiness.gkql.json#L19-L27) count ready instances and show traffic between their workloads. The network record alone cannot establish whether `web` needs `api`, whether `api` received the request or whether a customer got a correct response.

## Run the playground

[Level 1] The saved example uses synthetic data. You can open it locally without an Azure account. The checks used Node.js 26.15.0. Run these commands from the repository root.

```sh
npm --prefix canvas ci --ignore-scripts
npm --prefix canvas run dev -- --host 127.0.0.1 --port 5178 --strictPort
```

1. Open [Data graph](http://127.0.0.1:5178/#source=demo&view=data). In **Graph**, select `readinessReport`.
2. Check that the report shows two ready instances for `api` and three for `web`.
3. Select `readiness`, open **Elements** and select `api`. Find `readyInstances` and the `Talks` link.
4. Use the time control to inspect the earlier revisions. Use **Latest** to return.

To watch the engine apply the changes, stop the first server with Control+C. Use the .NET 11 development kit and the same packages.

```sh
dotnet build engine/src/Sattle.Cli -c Release
./scripts/demo-replay.sh --canvas-port 5178 --speed 5
```

Open the [live graph](http://localhost:5178/#source=engine&view=data) and select `readinessReport`. Use **Projection editor** to inspect the rules. Control+C stops both processes.

## What the evidence supports

- [Level 1] **One recorded Azure measurement.** [Follow the calculation](paper/README.md#one-recorded-minute) from a recorded total and count to a health threshold. [See what changes](EVIDENCE.md#phase-4-browser-checks) when the input arrives late or the source withdraws it.
- [Level 2] **Scale.** A [synthetic replay](EVIDENCE.md#phase-4-scale-result) processed 74,320,054 records. The 99th percentile for window closes was 4.369 seconds. The first populated window took 22.642 seconds.
- [Level 1] **Order delivery.** In the [local order check](research/release/evaluation/queue/README.md#local-order-delivery-on-14-december-2026), the order service returned `201` while the consumer was paused. The database was still empty. A document appeared after the consumer resumed.
- [Level 2] **Azure field study.** The [registered comparison](research/phase-1/protocol.md#before-field-measurement) is blocked. The available records cannot link each delivery to its database commit and acknowledgement. The [local observer](lab/discovery/README.md) has no verified field score.

## Explore Sattle

- [White paper](paper/README.md) · [Proof inventory](paper/inventory.md) · [Evidence](EVIDENCE.md)
- [Engine](engine/README.md) · [Canvas](canvas/README.md) · [17 rule challenges](engine/examples/rattle/README.md)
- [Recorded walkthroughs](docs/learn/README.md) · [Azure lab](lab/README.md) · [Glossary](GLOSSARY.md)
- [Charter](CHARTER.md) · [Plan](PLAN.md) · [Decisions](DECISIONS.md) · [Status](STATUS.md)

## Architecture review dashboard

[Level 3] The [dashboard](architecture-review/README.md) and the [earlier guide](https://github.com/abossard/sattle/blob/28833115d5eb27fa849842e956d37daa88b34127/README.md#architecture-review-dashboard) describe the previous review process. Current project decisions are in Git.
