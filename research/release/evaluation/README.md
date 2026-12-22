# Offline scorer

On 13 December 2026, all 18 scoring tests passed.
The [browser check](client/README.md) used the original store front with simulated responses.
The [queue check](queue/README.md) used separate files for the observations and expected results.
The [projection check](projection/README.md) compared the published graphs with independent answers.
These checks supply no live calibration or Azure result.
The [evidence index](../../../EVIDENCE.md#phase-5-decision) gives the level of the scoring tests, the queue check and the [order experiment](paused-order/README.md).

Use Python 3.15. From the Sattle root, run the [tests](test_score.py).

```sh
python3 -B research/release/evaluation/test_score.py -v
```

The [study](../../phase-1/protocol.md) specifies the limits.
Keep the workload, rules and independent records in separate directories.
Use [`ledger.commitment`](ledger.py) to calculate the manifest and digest for each directory.
Compare each result with the independent digest before use.
Keep all private files, digests and output outside Git.

## Missing observations

Thirty schedules with seeds 20261212 through 20261241 and origin 0 contained 486,000 starts.
For seed 20261212, the independent file had an empty roster and no observations or window results.
There were no publications. The first, deadline and final reports all gave zero coverage.
The scorer retained every scheduled item.

| Item | Missing results in this campaign |
| --- | ---: |
| Client objective, completion and latency, each | 16,200 |
| Receiver | 27,000 |
| Acceptance, delivery, settlement, insertion and unique insertion, each | 10,800 |
| Quality and health, each | 1,260 |

For all 10,800 orders, the number of possible transfers and deliveries had no known upper limit.
The scorer gave `linkage_valid=false` and `field_result=null`.

## One campaign

Set `truth` to the path of the independent file.
Set `publications` to the path of the answers from one test condition.
Use the same independent file for each comparison.

```sh
python3 -B research/release/evaluation/score.py "$truth" "$publications"
```

Use JSON. Set `version` to 2. Put the same run ID in `run` in both files.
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
  Give the document ID and the writer for each insertion. Supply `customerId` and the ordered `items` in the observation, transfer and document.
  Compare product IDs, quantities and prices in cents. An absent or different order cannot establish a match.
  Each trial needs a different customer ID. A transfer or document ID cannot occur in two trials.
  Use integer ordinals for the transfer and delivery. A Boolean value cannot identify an ordinal.
  A release on a verified link can be known when the consumer is unknown. See `test_queue`.
  Use `through` for the last time with verified coverage of each operation.
  Use `additional` for an independent upper limit on missing operations. An unknown limit prevents acceptance.
* In the second file, put `publications` in delivery order.
  Give each entry an `id`, `source`, `target`, `value`, `cut`, delivery time `at` and `receipt` or `observed`.
  Use the same ID for revisions. Use null for a withdrawal.
  The value does not apply at or after the optional expiry time `until`.
* Use true or false for a decision, a string for an exact identity and null for an unknown value.
  For latency in seconds and quality, give both limits of the independent value and one number for the answer.

## Matched comparisons

The [scorer](score.py) reports the first definite answer, the active answer at the deadline and the last answer separately.
Use the same independent roster for all arms in a campaign. Supply a `destination` UID for every scored `received` pair.
Give the applicable `class`, `objective`, `phase`, `block`, `actor` and `sources` on the independent rows.
The schedule supplies the class, phase and block for scheduled trials.
Use `sources` to identify the available observation sources.
The scorer reports the supplied groups, including `class/product/treatment/slow` and `class/product/sources/KN/treatment/slow`.
An absent group supplies no measurement. Check `unbounded` for unknown operation counts.

Run [`panel.paired_gain`](panel.py) separately for each target, group and cut.
Key the first argument by campaign ID, then arm name. Supply one target report per arm.
The `roster_digest` must match across arms in that campaign.
The `comparison_key` contains the target, group and cut. It must match across all compared campaigns.
For `health` include `G`, `conventional`, `healthy` and `unhealthy`.
For `received` include `G`, `I`, `N`, `N+K` and `constant/<uid>` for every independent destination.
The report lists those IDs in `constant_receivers` and the IDs consistent with all positive answers in `constant_matches`.
A missing destination prevents comparison.

The `campaign_sensitivity` result compares the lower F1 limit for G with the best upper limit for a constant receiver in each campaign.
It gives the mean difference with equal weight per campaign.
A comparison of the same receiver across campaigns also needs `correspondence`.
Supply the independently verified map from campaign ID to a map from local UID to shared identity.
Each mapping must cover all local receivers exactly once. The shared identity sets must agree.
Without this evidence, the pooled `point`, `interval` and `advantage` are null.
The scorer cannot verify the origin of a supplied map.
Keep the `rosters` result with each comparison. It binds the campaign IDs to the compared roster digests.

## Field prerequisites

Use `panel.study_limits` to identify missing data. Check each campaign against the [registration](../../phase-1/protocol.md).
Supply the complete first and deadline reports with the same targets and groups for every arm.
Keep the [freeze records](../../phase-1/experiment.md#freeze-boundary) outside the inference process.

* In `freeze`, give the lowercase SHA-256 digests for `workload`, `inference`, `evaluation` and the separate live `calibration` record.
* In `calibration`, give `version` 2 and `live_calibration` true only after verification.
  The `workload` and `evidence` digests must match the registered workload and calibration digests.
  The [offline queue check](queue/README.md) cannot supply this evidence.
* In `overhead`, give the measured pair for each class and objective, such as `product/client`.
  Use `panel.overhead` for the matched pairs across campaigns. See [the controls](test_score.py) for the fields.
* In `transitions`, give one `score.lag` report or a list of reports for each of `health`, `feed` and `generation`.
  Measure each subject and condition separately. If a time limit is unknown, the rate decision stays null.
* In `comparison`, give each `paired_gain` result by target (`received`, `health`) and cut (`first`, `deadline`).
  A missing limit or a different roster cannot establish a comparison.

These checks verify the supplied structure and counts. They cannot establish independent observation or authorize a field test.
Apply the registered rate limits separately. Use `panel.uncertainty` with complete campaigns.

A field result needs calibration, independent records, fixed rules, all matched tests and evidence of removal.
