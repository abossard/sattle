# The six graphs with correction state

[2] A [clean GitHub checkout](https://github.com/abossard/sattle/commit/bd4fbc5fb9af094aa59c7c5d6491f58b40204820) used the
[ten-minute procedure](../1381a4b3/README.md#repeat) with the [current binary and definition hashes](files.sha256).
Use `shasum -a 256 -c research/release/scale/bd4fbc5f/files.sha256` in place of the previous hash check.
The [version record](git.log) gives the revision, engine source tree and definition tree.
The [machine record](machine.log.gz) gives the operating system, processor and load.
Use `gzip -dc` to read each compressed file. The replay kept the adapter state through the final memory measurement.

[2] The 100-node control admitted 1,019 records and had entities in all six graphs.
The [seven input files](../operations/million.sha256) matched by SHA-256.
The [admission log](preflight.log.gz) has 19 matching source counts, 8,966,501 records and as many rows.
No row was skipped, rejected, unbound or late. The [admission process](preflight-time.log.gz) ran separately.

| Worker limit | Process CPU | Peak resident memory through digest | Live managed bytes | First populated close | Next nine, median and maximum |
| --- | --- | --- | --- | --- | --- |
| [1](run-1.log.gz) | 181.79 s, 20.27 μs per record | 9,569 MB | 7,457,380,312 | 33.394 s | 4.386 s, 6.407 s |
| [4](run-4.log.gz) | 176.06 s, 19.64 μs per record | 9,576 MB | 7,457,406,728 | 26.901 s | 3.369 s, 5.787 s |

[2] The [one-worker](run-1-time.log.gz) and [four-worker](run-4-time.log.gz) system reports include startup and digest calculation.
The master had 1,814,696 entities and 2,091,390 relationships.
All six graph counts, head revisions, window counts and the digest matched.
The digest was `sha256:16488e1022d7bdefdc78ab8ec5fa4467f157a9378ab2a57d8c94fd6c539b7da5`.
The 5 s threshold gave warnings for the first populated close and some subsequent closes.
Concurrent load differed. These samples cannot establish a population percentile or the effect of the worker limit.

[3] The [earlier measurement](../1381a4b3/README.md) could release the replay before compaction.
This changes what the memory figure describes. Neither ten-minute test establishes continuous operation.
The [101-minute failure](../1381a4b3/README.md#101-minutes) still limits the claim.

## Minimum storage for two record types

[2] The coordinator read all [seven files](../1381a4b3/input.sha256) from the 101-minute input and compared their hashes.
In two files the record keys were consecutive from `r1`. The [original encoding](https://github.com/abossard/sattle/blob/bd4fbc5fb9af094aa59c7c5d6491f58b40204820/engine/src/Sattle.Runtime/RecordAdapter.cs#L249)
has a tag for each field, one separator between fields and 19 digits for the event time.
Count the text values by UTF-16 code units. Count one digit only for a metric number. Count the capture time separately as eight bytes.

| File | Records | Minimum units for the encoded values in the file |
| --- | --- | --- |
| `hubble/flows.ndjson` | 46,478,685 | 4,617,724,195 |
| `azure-metrics/platform.ndjson` | 22,238,685 | 3,181,201,646 |

[2] These values and times require at least 16,147,590,642 bytes.
The managed heap limit was 12,884,901,888 bytes. This calculation excludes the record keys, dictionary, object overhead and other five files.
The minimum applies to the original representation. It is not a measurement of SQLite capacity.
