# Health graph with a GQL query

Can a GQL query change Azure observations into a health graph? This experiment uses
[Grafeo 0.6.3](https://github.com/GrafeoDB/grafeo/releases/tag/v0.6.3), a database with the Apache-2.0
license, to test one rule. The rule asks this question: at a selected time, did the readings that had
arrived show high CPU use in an AKS cluster?

To see the result in a browser, use the [GQL replay](../README.md#try-the-gql-replay).

## Run the terminal program

Use Linux or macOS. Put the Python packages in a virtual environment outside the repository.

```sh
repo="$(git rev-parse --show-toplevel)"
python3 -m venv "$HOME/.venvs/sattle-gql"
"$HOME/.venvs/sattle-gql/bin/python" -m pip install -r "$repo/lab/gql/requirements.txt"
```

Replay the public recordings of the collector. This command writes no file.

```sh
"$HOME/.venvs/sattle-gql/bin/python" -B "$repo/lab/gql/app.py" --collector-replay "$repo/lab/collector/recordings"
```

To use your own capture, give a file or a folder of `.ndjson` files.

```sh
"$HOME/.venvs/sattle-gql/bin/python" -B "$repo/lab/gql/app.py" --input /path/to/native-capture
```

| Command in the program | Result |
| --- | --- |
| `timeline` | Shows the times that you can select. |
| `time 2026-01-01T00:00:00Z` or `time latest` | Selects the time for the health graph. |
| `view health` | Shows the health graph at the selected time. |
| `view master` | Shows the full capture. The selected time has no effect here. |
| `use master` or `use health` | Selects the graph for a query. |
| `gql MATCH (n) RETURN n` | Runs a query that only reads. |

The program keeps the database in memory. To write a new database to a file, use `--database`.
The program does not replace an existing database. In the repository, use the folder `lab/gql/.local/`,
which Git ignores. A large capture can use much memory.

## What the query does

1. The program loads the [Azure schema](azure_ontology.gql) and the [health schema](health_ontology.gql).
2. For a native capture, the [collector](../collector/capture.py) changes the records from Azure, Kubernetes, Hubble and VNet flow logs to rows.
3. Each original record becomes a `RawCapture` node. Each update or deletion becomes an `Observation` that points to its source.
4. The [first query](projection.gql) selects the newest visible version of each record. Then it selects the newest reading in each series and joins it to the resource.
5. Python writes the results of the query to the health graph.
6. The [second query](topology.gql) selects the visible links one step from each resource that has a result.

A record is visible if its event time and its arrival time are at or before the selected time.
An update replaces earlier versions of the same key. A deletion stays in the history.
A measured zero is a reading.

The rule uses only `node_cpu_usage_percentage` and `CpuPercentage`. The Azure record must give an `average` in percent.

| Condition | Result |
| --- | --- |
| Below 80% | `HEALTHY` |
| From 80% to below 95% | `DEGRADED` |
| From 95% | `CRITICAL` |
| The reading is more than 300 seconds old. | `UNKNOWN_STALE` |
| The reading is missing or is not a number. | `UNKNOWN_MISSING` |
| The newest visible inventory record deletes the resource. | `UNKNOWN_DELETED` |

A total, or a reading without a unit, also gives an unknown result.

## Limits

- The public recordings have 11 request rows, 91 samples, 24 usage rows and 80 Azure Monitor metric rows.
- The metric rows of the collector have no unit. The path through Event Hubs does not keep the metric dimensions. The program keeps these rows, but it does not use them for the CPU rule.
- The program keeps the Prometheus and Kubernetes readings. It has no rule for them.
- Application Insights request rows are not connected spans. Hubble and VNet flow logs show network traffic. They do not show that an application worked.
- A loss marker shows that data is missing. The absence of a marker does not prove that the capture is complete.
- The experiment does not find application dependencies. It does not give limits for a production system.

## Tests

```sh
"$HOME/.venvs/sattle-gql/bin/python" -B "$repo/lab/gql/test_gql.py"
```
