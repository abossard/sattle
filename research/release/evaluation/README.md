# Offline scorer

[2] Use Python 3.15. From the Sattle root, run the [tests](test_score.py).

```sh
python3 -B research/release/evaluation/test_score.py -v
```

[3] The [study](../../phase-1/protocol.md) specifies the limits.
Keep the workload, rules and independent records in separate directories.
Use [`ledger.commitment`](ledger.py) to calculate the manifest and digest for each directory.
Compare each result with the independent digest before use.
Keep all private files, digests and output outside Git.

## One campaign

[3] Set `truth` to the path of the independent file.
Set `publications` to the path of the answers from one test condition.
Use the same independent file for each comparison.

```sh
python3 -B research/release/evaluation/score.py "$truth" "$publications"
```

[3] Use JSON. Set `version` to 2. Put the same run ID in `run` in both files.
Give times in integer nanoseconds. Use a different ID for each run.

* In the independent file, put all items in `roster`. Include other traffic before you match the answers.
  Use `ledger.graph_roster` for inventory and ordered controller pairs.
  Give each item an `id`, `target`, `source`, `start` and `value`.
  Give the `reason` for each missing value. Supply a shared `receipt` or an observed start time in `observed`.
  Give the fixed clock error limit in `skew`. Do not use the predicted receiver to select a trial.
* Use `roles` in the independent file to give the role of each receiver ID.
  Use `front`, `product`, `order` and `consumer` for the four roles in the study.
  A correct role with an incorrect UID is an error.
* To add the scheduled trials, supply `schedule` with a private `seed` and an `origin`.
  The origin is the UTC minute at the start of the initial 10 minutes.
  Supply `observations` by trial ID and `windows` by minute, class and objective. See `test_scheduled_ledger`.
  Give the time of the client result in `result` only after the independent checks of the response and displayed content.
* Use the [independent queue records](../../phase-1/experiment.md#independent-truth-ledger).
  Identify a transfer by producer and ordinal number. Identify a delivery by transfer, link and ordinal number.
  Give the document ID and the writer for each insertion. See `test_queue`.
  Use `through` for the last time with verified coverage of each operation.
  Use `additional` for an independent upper limit on missing operations. An unknown limit prevents acceptance.
* In the second file, put `publications` in delivery order.
  Give each entry an `id`, `source`, `target`, `value`, `cut`, delivery time `at` and `receipt` or `observed`.
  Use the same ID for revisions. Use null for a withdrawal.
  The value does not apply at or after the optional expiry time `until`.
* Use true or false for a decision, a string for an exact identity and null for an unknown value.
  For latency in seconds and quality, give both limits of the independent value and one number for the answer.

## Limits

[3] The [scorer](score.py) shows the first definite answer, the active answer at the deadline and the last answer separately.
Examine each class, objective and treatment. Examine `unbounded` for missing information about the number of operations.
Compare `roster_digest` only at the same cut, target and group.
Use `score.lag` for one subject and one condition at a time.

[3] Use [`panel.paired_gain`](panel.py) for matching campaign results at each cut.
Use `panel.uncertainty` to repeat a calculation with complete campaigns.
Use `panel.overhead` for each class and objective separately.
Use `panel.study_limits` to identify missing data. It checks the supplied structure and counts.
It cannot establish that an independent person measured or verified the data.

[2] The tests use synthetic data. They supply no Azure measurements.
A single run gives null for `field_result`.
A field result needs calibration, independent records, fixed rules, all matched tests and evidence of removal.
