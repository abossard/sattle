# From a discovery graph to the scorer

[1] Build the release CLI as specified in the [discovery check](../../../../lab/discovery/README.md#offline-test).
From the Sattle root, run the [offline test](test_projection.py).

```sh
python3 -B research/release/evaluation/projection/test_projection.py
```

[1] The test uses synthetic native records, the public converter and the release host.
It reads each published revision and its sources at the corresponding evidence cut.
The [scorer](../score.py) gets an independent roster and the [projected answers](project.py) in separate files.
The collector receives no roster, receiver label or evaluator binding.

| Input | Correct inventory items | Observed transport | First correct receiver | Correct receiver at deadline |
| --- | ---: | ---: | ---: | ---: |
| Kubernetes inventory and VNet record | 4 | 0 | 0 | 0 |
| Same inputs and Hubble packet | 4 | 1 | 0 | 0 |
| Same inputs and Application Insights | 4 | 1 | 1 | 0 |
| Same inputs and OpenTelemetry | 4 | 1 | 1 | 0 |

[1] Zero receiver answers in the first two tests mean abstention.
The packet supports a transport edge only. In each assisted test the server record supplies a receiver.
A subsequent withdrawal removes that answer. Changing only the independent receiver label gives one wrong answer.
An absent, expired or ambiguous binding cannot supply a receiver.
All four tests leave client latency, quality, health and the user outcome unknown.

## Read a local run

[3] Use a local read-only host with the [discovery definitions](../../../../lab/discovery/definitions).
Set `port` to its port number and `digest` to the module digest from `check --plan`.
Keep the output and all independent records in a private directory.
For the generic run, use these commands from the Sattle root.

```sh
python3 -B research/release/evaluation/projection/project.py "$port" "$digest" > "$private/answers.json"
python3 -B research/release/evaluation/score.py "$private/truth.json" "$private/answers.json"
```

[3] Use `--assisted "$private/parties.json"` only for the separate application telemetry comparison.
Give the file `version` 2, the host `run` ID and a `parties` array.
An entry gives the observed `party` ID, the independent instance `uid`, its `controller`, and the binding times `start` and `end` in UTC nanoseconds.
Exclude the end time. The initiating instance and client span ID identify the receiver trial.
The predicted receiver cannot select a trial.
The independent roster must use the same authorized IDs as the publication.
The fixed alias key in the test applies only to synthetic data.

[3] The reader uses protocol 3 and requires a complete history from one run and release.
An identity claim applies to the minute of its observation. A controller transport claim needs packet lineage.
A received operation needs two matched application records, their versions and separate valid identity bindings.
The [registered study](../../../phase-1/protocol.md) requires additional independent checks.

[2] This test reads a completed local replay. It records the time the reader obtained each answer.
It cannot recover an earlier delivery time from a graph revision or source timestamp.
There is no field result, proof of coverage, or evidence of live detection delay.
