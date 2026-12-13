# From a discovery graph to the scorer

[Level 1] Build the release CLI as specified in the [discovery check](../../../../lab/discovery/README.md#offline-test).
From the Sattle root, run the [offline test](test_projection.py).

```sh
python3 -B research/release/evaluation/projection/test_projection.py
```

[Level 1] The test uses synthetic native records, the public converter and the release host.
It reads each published revision and its sources at the corresponding evidence cut.
The [scorer](../score.py) gets an independent roster and the [projected answers](project.py) in separate files.
The collector receives no roster, receiver label or evaluator binding.

| Input | Correct inventory items | Observed transport | First correct receiver | Correct receiver at deadline |
| --- | ---: | ---: | ---: | ---: |
| Kubernetes inventory and VNet record | 4 | 0 | 0 | 0 |
| Same inputs and Hubble packet | 4 | 1 | 0 | 0 |
| Same inputs and Application Insights | 4 | 1 | 1 | 0 |
| Same inputs and OpenTelemetry | 4 | 1 | 1 | 0 |

[Level 1] Zero receiver answers in the first two tests mean abstention.
The packet supports a transport edge only. In each assisted test the server record supplies a receiver.
A subsequent withdrawal removes that answer. Changing only the independent receiver label gives one wrong answer.
An absent, expired or ambiguous binding cannot supply a receiver.
All four tests leave client latency, quality, health and the user outcome unknown.

[Level 2] The content check uses a fixed publication time and keeps the original order of the cuts.
The test scores the actual reader times separately. It checks that both final answers agree.
With an additional 240 s on the reader clock, the original test failed in the VNet, Application Insights and OpenTelemetry cases.
The corrected test gives a warning. It retains the missed deadlines in the measured scores.

## Alternate receivers

[Level 1] The [receiver challenge](../../../phase-1/protocol.md#denominators-and-decisions) used 200 synthetic client records.
The test shuffled two identities and the trial order with seed 20261212.
There were 50 receiver records for each identity. The evaluator had 100 additional records of nonreceipt.
Only the evaluator had the complete list of actual results.
The converter received Application Insights records in the assisted condition.
The test changed 25 assignments in each direction and kept the operation IDs and input times.
The first removal omitted the parent span. The operation IDs still permitted 100 matches.
The next removal also replaced the server operation IDs and record IDs, and shuffled the server rows.
The input bytes were identical for the two assignments. The labels differed for 50 requests.
The check compares every published receiver with the independent receipt. A later correction cannot erase an earlier error.

| Assisted input | Correct positive answers | Answers for nonreceipt | Coverage |
| --- | --- | --- | --- |
| Original assignment | 100 of 100 | 0 of 100 | 50% |
| 50 changed assignments | 100 of 100 | 0 of 100 | 50% |
| Missing parent span | 0 of 100 | 0 of 100 | 0% |
| No common link, both assignments | 0 of 100 | 0 of 100 | 0% |

[Level 2] These are the final results. The matched spans support the positive answers.
The independent list of nonreceipts cannot serve as an input to the rules.
Neither assisted run meets the coverage criterion.
This control does not verify a live census, a generic deployment or independent selection of an unfamiliar workload.

## Remove one source at a time

[Level 1] The [source selection](conditions.mjs) starts a new converter and host for each replay.
The comparison uses the same roster and input stream. The first two rows below are controls.
The inventory column gives the number of correct identities out of four.
The transport and receipt columns give correct positive answers out of one each.
These are final answers on synthetic input. Use live reader times for deadline measurements.

| Selection | Inventory | Transport | Receipt |
| --- | ---: | ---: | ---: |
| Inventory and permissions only | 4 | 0 | 0 |
| Network only | 0 | 0 | 0 |
| Combined | 4 | 1 | 0 |
| Without Kubernetes | 0 | 0 | 0 |
| Without network, Hubble or owner links, each tested separately | 4 | 0 | 0 |
| Without VNet | 4 | 1 | 0 |
| Without declarations or with stricter removal | 4 | 1 | 0 |
| Network and Kubernetes, with transport as a proxy for receipt | 4 | 1 | 1 |

[Level 2] The last rule also predicts receipt when the independent label changes to false. That gives one false positive.
Use `--transport-proxy` only for this comparison. It cannot be combined with application evidence.
The input has no separate Azure resource inventory, role assignment, metric, platform log or managed queue record.
Removing each of these five sources gave the same result as the combined test.
This test gives no estimate of their value when available.

[Level 2] The [constant controls](controls.py) calculate the unknown, negative, healthy, unhealthy, all-pairs and fixed-receiver answers.
They use receipt keys and eligibility, never the truth values. A missing link stays unanswered.
The two-controller control has one positive and one negative direction.
One constant receiver gives both correct answers. The other gives one false positive and one missed positive.
A comparison must include both. These controls give no evidence about live publication.

## Read a local run

[Level 3] Use a local read-only host with the [discovery definitions](../../../../lab/discovery/definitions).
Set `port` to its port number and `digest` to the module digest from `check --plan`.
Keep the output and all independent records in a private directory.
For the generic run, use these commands from the Sattle root.

```sh
python3 -B research/release/evaluation/projection/project.py "$port" "$digest" > "$private/answers.json"
python3 -B research/release/evaluation/score.py "$private/truth.json" "$private/answers.json"
```

[Level 3] Use `--assisted "$private/parties.json"` only for the separate application telemetry comparison.
Give the file `version` 2, the host `run` ID and a `parties` array.
An entry gives the observed `party` ID, the independent instance `uid`, its `controller`, and the binding times `start` and `end` in UTC nanoseconds.
Exclude the end time. The initiating instance and client span ID identify the receiver trial.
The predicted receiver cannot select a trial.
The independent roster must use the same authorized IDs as the publication.
The fixed alias key in the test applies only to synthetic data.

[Level 3] The reader uses protocol 3 and requires a complete history from one run and release.
An identity claim applies to the minute of its observation. A controller transport claim needs packet lineage.
A received operation needs two matched application records, their versions and separate valid identity bindings.
The [registered study](../../../phase-1/protocol.md) requires additional independent checks.

[Level 2] This test reads a completed local replay. It records the time the reader obtained each answer.
It cannot recover an earlier delivery time from a graph revision or source timestamp.
There is no field result, proof of coverage, or evidence of live detection delay.
