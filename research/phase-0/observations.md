# What the platform actually revealed

The lab contains real measurements, synthetic teaching data and a reconstruction of a supplied model. These answer different questions. At [5ea2db8](baseline.md) the strongest evidence for an observable relationship comes from packets that were blocked.

## One network event has several observers

The [demo](../../lab/demo/sattle-demo.yaml#L113) permits only selected callers to two nginx services. A client explicitly attempts disallowed calls. In both existing capture directories we parsed every direct Hubble envelope and selected non-reply TCP traffic in the demo namespace, from that client's pod prefix to api or db on 8080. The selector uses manifest knowledge **for this audit**. No workload-independent discovery result is claimed.

| Recording in chronological order | Envelopes | Forwarded egress | Dropped ingress | Egress rows with a nearby matching drop |
| --- | ---: | ---: | ---: | ---: |
| Earlier | 235,858 | 129 | 512 | 129 |
| Later | 146,759 | 80 | 322 | 80 |

Run `python3 -B research/phase-0/evidence/flow-counts.py` locally with the two retained captures. [The counter](evidence/flow-counts.py) prints aggregates only. All selected rows have SYN set. Matching requires the same ordered addresses and ports within a strict one-second interval in one recording. The predicate permits many-to-many matches. In these files, each of the 129 and 80 selected keys respectively had one forward and multiple drops within a second. All 209 also matched at the tighter 10 ms threshold using recorded timestamps at microsecond precision. Retries and different observation points make the 209 observations unsuitable as a count of requests or a unique packet join. Neither capture had L7 records. Of 382,617 envelopes, one in the second contained text in place of a flow. The observations are compatible with forwarding at one point and denial at another. There is no basis here for reporting application success or treating a transport timing as user latency.

[Flow conversion](../../lab/collector/capture.py#L394) reorients replies and retains verdict, endpoints and time while losing ports and direction of observation. [Tutorial ingest](../../engine/tutorial/tutorial.ingest.gkql.json#L928) uses forwarded observations and named pods for PodCalls. [Lift](../../engine/tutorial/tutorial.workloads.gkql.json#L87) projects those to higher levels. The [fixture builder](../../lab/fixtures/scrub/tutorial-kubernetes.mjs#L80) injects cluster, remaps time and samples by pair and verdict. In the retained tutorial, 67 rows described 64 directed pairs. All three with drops also had forwards. An operator needs the measurement point and coverage at the original granularity to interpret such an edge.

### Capture provenance

* The [hook](../../lab/hooks/postprovision.sh#L7) enables diagnostics, flow logs and network observability, applies an authored workload and injects a backup URL. The [database stand-in](../../lab/demo/sattle-demo.yaml#L78) serves a constant response. Neither earlier pod list had the injected variable. The [collector](../../lab/collector/capture.py#L93) requires cluster metadata missing on those native Kubernetes envelopes. Historical screenshots are evidence of their runs only.
* For each recording we parsed SUMMARY.json, counted each listed NDJSON file and independently walked all NDJSON paths. Totals of 318,663 and 202,702 across 37 and 38 listed files include duplicate channels. The first summary omits 522 VNet rows (175,265 tuples), while the second includes 1,148 (382,527 tuples). [Format](../../lab/CAPTURE-FORMAT.md#vnet-flow-logs). The mirror and ingest hubs have identical Hubble UUID sets within each recording (36,097 and 20,209). They cannot corroborate one another independently.
* Count nonempty Prometheus responses (13 of 16 each), Activity backfill rows (5,000 each, a configured cap), numeric VipAvailability averages (60 each) and list kinds (17 of 23 attempted). An empty poll elsewhere cannot establish permanent absence. [Capture orchestration](../../lab/capture/capture.sh#L15) can finish despite post-window failures. Local older replay summaries include 243,979 rows with zero rejections and 160,300 with one. This is consistent with excluding duplicate hubs and the text-only record. Their exact binaries and uninterrupted delivery were not verified.
* [Live script](../../scripts/demo-live.sh#L77) and [Event Hubs source](../../lab/sattle-lab/EventHubsSource.cs#L33) still feed native payloads. Compare [the live caveat](../../lab/DEMO-LIVE.md#live-demo-the-canvas-follows-the-aks-cluster), [adapters](../../engine/src/Sattle.Runtime/Adapters.cs#L53) and the [failed native benchmark](runtime.md#can-the-old-workload-be-rerun-today). Old kill/resume examples and a retained reconnect log are not proof the documented live path works today.

## Three different health experiments

| Scope | Established locally | Limits |
| --- | --- | --- |
| [Private mirror](../../lab/health-mirror/verify.py#L232) | Cached definitions matched all 11 tracked definitions. Five model exports had 30 entities and 28 relationships. 48 bindings = 26 metrics, 21 KQL and one Resource Health. 499 structural checks and 283 checks per checkpoint at two evaluation cycles passed. All six corruptions were detected. | [Model configuration](../../lab/health-mirror/export-model.py#L158) and reported evaluation times are supplied. [Collector](../../lab/health-mirror/collect-observations.py#L107) uses a blob-child fallback for eight scoped metric failures. Of 96 observations, 82 had values and 14 had no data. Neither reference checkpoint exercised degraded or unhealthy states. |
| [Scrubbed checkpoint study](../../lab/health-model/checkpoint.py#L18) | 29 entities, 27 edges and 47 signals excluding Resource Health. cp1 and cp4 matched stored results. Dropped binding, reversed edge and threshold changes gave 2/2/6 mismatches. p95 covers four signals. Empty average, ratio and server errors are handmade cases. | Evaluation cuts depend on ingestion times, metric ends, reported times and settled state. [Replay script](../../lab/health-model/replay-cuts.sh#L8) overwrites its log per cut. Matching retained results is weaker than regenerating them from a new checkout. |
| [Historical analysis](../../lab/health-mirror/ANALYSIS.md#results-24-h-to-2026-11-24-1310-utc) | Reports 28/26, 1,701 of 1,706 metric values, 3,113 of 3,120 log values and 81 of 81 transitions. | Uses Azure signal states in the transition experiment. Cited original scripts or outputs for that run were missing. Neither reproduced nor pooled with the other two. |

[Seven collector recordings](../../lab/collector/recordings/) give 19 source responses. Replaying [replay_ticks and poll](../../lab/collector/collect.py#L99) in memory gives 206 readings, comprising 11 requests, 91 samples, 24 usage rows and 80 metrics. Four health-model signal tests and one [health-policy test](../../lab/health-policy/test_cases.py) passed. These are finite input checks.

## Why four out of five is misleading

The retained [project comparison](../../lab/health-mirror/compare-discovery.py#L105) has two apps, eight platform links, four authored flows and 12 steps, ten measured. The combined replay matches four of five reference flow/app pairs, with zero extras. Removing flow declarations in the saved control leaves both apps and **zero named flows**. Assigning web everywhere also scores four. Changing only the required receiver for submission to MCP scores five despite web-only ingress in the grouped submission evidence. Thus the set metric rewards matching the policy, even when the observed receiver is unchanged. A successful default command checks isolation and controls. Exact parity requires the separate flag.

* [Flow declarations](../../lab/health-mirror/projects/ahm-model-demo/flows.json) and [curation](../../lab/health-mirror/curate-flows.py#L146) supply tags, suffixes, operations, routes, role mappings and SDK expectations. [Network collection](../../lab/health-mirror/collect-network.py#L47) scopes endpoints with the model. Its mapped destinations feed the target allowlist. Replay-time exclusion of CloudHealthRow cannot remove knowledge already used in selection.
* [Project queries](../../lab/health-mirror/projects/ahm-model-demo/) depend on existing application telemetry. Across 25 request and 84 dependency groups, 44 dependency groups were direct-child, 31 same-trace and nine unresolved. No individual span IDs survived. Fourteen groups reached projected step evidence. Three projected diagnostic metrics matched zero official metric windows. Aggregate associations cannot identify one completed task.
* [Flow state](../../lab/health-mirror/definitions/mirror.workloadFlows.gkql.json#L680) explicitly reports Unknown for all four where Azure reports Healthy. A separate inferredState has two Healthy and two Unknown. [CPU and memory thresholds](../../lab/health-mirror/definitions/mirror.projectHealth.gkql.json#L7) are illustrative. Resource health, readiness, an attributed request, business success and service objectives must remain separate.

**Fresh public replays.** In the baseline clone after a Release CLI build, run the following from the repository root. The 103 cuts across six checked-in cases regenerated successfully and the six comparisons reported zero mismatches. cp1 and cp4 have 48 cuts each, p95 has four and each handmade case has one. Mutation results above used retained mutant outputs separately.

```sh
for c in p95 ratio empty-average server-errors cp1 cp4
do
  p="lab/health-model/checkpoints/$c"
  bash lab/health-model/replay-cuts.sh "$p" && python3 -B lab/health-model/checkpoint.py compare "$p"
done
```

**Additional local checks.** The checkpoint mutation checks require retained mutant replay cuts. The mirror commands require the ignored fixture and state directories. Inspect `verify_workloads.verify_project` and call `score` in compare-discovery.py on state/replay, model, reference and inventory as at lines 115–118. Compare to the retained discovery-comparison.json. No new cloud collection or fresh private model replay was performed.

```sh
python3 -B lab/health-model/test_signals.py
python3 -B lab/health-policy/test_cases.py
for c in cp1 cp4
do
  python3 -B lab/health-model/checkpoint.py verify "lab/health-model/checkpoints/$c"
done
for c in p95 empty-average ratio server-errors
do
  python3 -B lab/health-model/checkpoint.py compare "lab/health-model/checkpoints/$c"
done
python3 -B lab/health-mirror/verify.py --fixture lab/health-mirror/fixture --work lab/health-mirror/state --scope all --negative-controls
python3 -B lab/health-mirror/verify_telemetry.py --fixture lab/health-mirror/fixture --replay lab/health-mirror/state/replay
```

[148](../../archive/github/issues/148.json), [149](../../archive/github/issues/149.json), [150](../../archive/github/issues/150.json) and [208](../../archive/github/issues/208.json) describe further discovery, coverage, receiver review and scenarios. No completed experiment using the unchanged AKS Store and withheld order-processing truth was found. Deployment time, cost, permissions, collection loss, detection delays, false classifications, availability and independent queue outcomes remain open.
