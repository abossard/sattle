# The scale logs of 19 November 2026

This report explains the [original logs](evidence/scale/) of a replay with one million synthetic items. It also gives two smaller checks of commit [5ea2db8](https://github.com/abossard/sattle/commit/5ea2db8).
Later runs used 74,320,054 records and six graphs. See the [evidence record](../../EVIDENCE.md).

## Scale evidence

We found the logs in an ignored output folder and kept each byte. To check them, run this command in [the folder](evidence/scale/).

```sh
shasum -a 256 -c SHA256SUMS
```

There are five full reports and three short reports. Each full report has these properties:

* 8,159,533 synthetic records, 12 clock advances and 13 graphs.
* The state digest `5b266957eeef0dd0b0e14291b30bd01bbbd60105653c7c52375c88ce8f8477f5`.
* 1,814,696 entities in the master graph. The [generator](https://github.com/abossard/sattle/blob/5ea2db8/lab/sattle-lab/GenEstate.cs#L281) counts only pods, services and cloud resources, and gives 1,000,006. Name the count that you use.

| Full report | Live memory, GB | Peak during replay, MB | Processor time per record, µs | First full window, s | Slowest of the next nine, s | Of the nine, more than 5 s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [timing](evidence/scale/20261119-n1m-timing-only.txt) | 7.691 | 9,215 | 43.72 | 69.819 | 4.531 | 0 |
| [baseline](evidence/scale/20261119-prep119-n1m-baseline.txt) | 7.691 | 11,479 | 47.79 | 106.060 | 8.828 | 4 |
| [build 2, one worker](evidence/scale/20261119-prep119-n1m-build2-w1.txt) | 7.670 | 10,886 | 45.73 | 87.974 | 10.073 | 9 |
| [build 3, one worker](evidence/scale/20261119-prep119-n1m-build3-w1.txt) | 7.670 | 11,445 | 43.88 | 62.071 | 5.170 | 1 |
| [build 3, four workers](evidence/scale/20261119-prep119-n1m-build3-w4.txt) | 7.670 | 11,497 | 47.54 | 64.295 | 6.491 | 9 |

You can find each column in the logs:

* The line `live managed bytes after forced compaction` gives the live memory.
* The line `cpu:` gives the processor time of the process and the peak during the replay. A later line gives the peak through the state digest. It is higher in the timing report only: 10,415 megabytes.
* The lines `close 0` to `close 11` give the time to close each window. Closes 0 and 1 have no series. Close 2 is the first full window. Closes 3 to 11 are the next nine.

The memory limits for this workload were 8 gigabytes live and 12 gigabytes peak. The time limits were 37 microseconds per record and 5 seconds at the 99th percentile for window closes.
All five runs met the two memory limits. None met the limit for processor time. The last two columns give the results for window closes.

**Limits**

* The three reports with `prefix` in the name use four advances and fewer rows. Do not compare them with the full reports.
* The 99th percentile of nine closes is only the slowest close.
* The runs do not repeat one configuration. The load of the computer was different.
* The logs do not identify the program files. An [earlier performance record](https://github.com/abossard/sattle/blob/e202100/engine/PERF.md#first-populated-window-and-steady-closes-on-the-scale-ladder-2026-11-19) names 6a7108c and a new benchmark for the timing report. That commit does not have the option `timing-only`.

## A trace with a known stopping point

We followed one record of the [test data](https://github.com/abossard/sattle/blob/5ea2db8/engine/tests/Sattle.Tests/fixtures/estate/records/records.ndjson#L190) through three graphs. The record has the key `r57`. It reports forwarded traffic from pod `web-7d4-1` to pod `api-5c9-1`.

| Graph | Result |
| --- | --- |
| `master` | Revision 44 creates the relationship `Calls`. |
| `serviceTree` | Revision 8 shows that `web` depends on `api`. Three pairs of pods supply 30 observations and no drop. Revision 9 adds the state `ok`. |
| `capabilities` | Revision 8 shows that Storefront depends on Ordering. |

At 5ea2db8, the lineage stopped at the row type and did not name the record. This is corrected: an explanation can now give the available records. See the test `Forward_lineage_follows_the_record_key_through_a_projection` in the [lineage tests](../../engine/tests/Sattle.Tests/LineageTests.cs).

## Checks on clean inputs

We replayed 2,831 test records with 26 advances and three batch thresholds: 1, 50 and 100000.

* All three replays gave the same state digest. No record was rejected or late.
* The master graph ended at revision 69, 44 and 44. Thus the intermediate revisions can be different when the last graphs are the same.
* A [separate script](https://github.com/abossard/sattle/blob/e202100/research/phase-0/evidence/check-edits.py) applied the 245 published patches with 601 edits. It gave the same entities and relationships as all 18 exported graphs.

The check does not include references, the history of time series, lineage or the correct meaning of a result.
The [original report](https://github.com/abossard/sattle/blob/e202100/research/phase-0/runtime.md#checks-on-clean-inputs) gives the commands.
