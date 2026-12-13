# Release scale check at 1381a4b3

[2] A clean GitHub clone at `1381a4b33c97fc6dcb160c15bae96cb11f751aef` passed the strict plan.
The [version record](git.log) and [binary, source and definition hashes](files.sha256) apply to both durations.
The machine had an Apple M1 Max, 10 CPUs and 64 GiB of memory. It ran macOS 27.2.1 and .NET SDK 11.0.101.
Other work affected the load. Use `gzip -dc` to inspect each compressed log.

## Ten minutes

[2] The small control admitted all 1,019 records. All six graphs had entities. For the large test, the [seven file hashes](../operations/million.sha256) matched the original ten-minute input.
The [admission check](scale10-preflight.log.gz) matched all 19 counts. There were 8,966,501 records and rows, with zero skipped, rejected, unbound or late.
See [preparation time](scale10-preflight-time.log.gz) and [machine log](scale10-machine.log.gz).

| Worker limit | Processor time | Resident memory through digest | Live managed bytes | First populated close | Next nine, median and maximum |
| --- | --- | --- | --- | --- | --- |
| [1](scale10-run-1.log.gz) | 162.80 s, 18.16 μs per record | 10,007 MB | 3,668,470,368 | 24.172 s | 2.952 s, 4.058 s |
| [4](scale10-run-4.log.gz) | 151.98 s, 16.95 μs per record | 10,207 MB | 3,668,493,504 | 22.075 s | 2.959 s, 3.938 s |

[2] Both replay digests were `sha256:16488e1022d7bdefdc78ab8ec5fa4467f157a9378ab2a57d8c94fd6c539b7da5`.
All six graph counts matched the [earlier measurement](../operations/README.md).
The master had 1,814,696 entities and 2,091,390 relationships.
The [one-worker](scale10-run-1-time.log.gz) and [four-worker](scale10-run-4-time.log.gz) operating system totals include startup and measurement work.
Both first populated closes exceeded 5 s. This is a warning. Nine further samples cannot establish a population percentile.

## 101 minutes

[2] The same generator gave 74,320,054 records in 26,968,018,632 bytes.
The [admission check](scale101-preflight-time.log.gz) stopped with `System.OutOfMemoryException` in `RecordAdapter.Encode`.
The maximum resident size was 12,923,305,984 bytes. The managed heap limit was 12 GiB.
No complete admission count, graph digest or timing result is available for this duration.
See the [machine](scale101-machine.log.gz), [generator](scale101-gen.log.gz), [generator resources](scale101-gen-time.log.gz), [inventory](scale101-inventory.log.gz) and [input hashes](input.sha256).
The exception trace uses `$CHECKOUT` in place of the local directory.

[3] The keyed adapter retains the last encoded value and time of every record key.
The generator gives new keys to successive measurements and packets. Expiry of a graph element does not remove the adapter state.
The stack identifies the allocation that failed. It does not attribute all memory to that allocation.
Do not infer continuous operation at this scale from the ten-minute result.

## Repeat

[2] Use the [build instructions](../../README.md) on the exact commit. Run the commands below from the root in Bash.
Set `d` to a fresh output directory. For `m=101`, allow at least 27 GB for input data alone.
Keep the memory limit. Stop if the admission check fails.

```sh
set -euo pipefail
export DOTNET_PROCESSOR_COUNT=2 DOTNET_gcServer=1 DOTNET_GCHeapHardLimit=0x300000000
lab=lab/sattle-lab/bin/Release/net11.0/sattle-lab.dll
dotnet "$SATTLE_TEST_CLI" check --defs engine/definitions --plan
shasum -a 256 -c research/release/scale/1381a4b3/files.sha256
m=10
/usr/bin/time -l nice -n 9 dotnet "$lab" bench gen-estate --format operations --nodes 1000000 --minutes "$m" --out "$d/million"
shasum -a 256 "$d"/million/*/*.ndjson
wc -lc "$d"/million/*/*.ndjson
/usr/bin/time -l nice -n 9 dotnet "$lab" bench gen-estate --format operations --nodes 1000000 --minutes "$m" --preflight "$d/million" --defs engine/definitions
for workers in 1 4
do
  /usr/bin/time -l nice -n 9 dotnet "$SATTLE_TEST_CLI" bench phases --defs engine/definitions --timing-only --graph-workers "$workers" --capture "$d/million"
done
```

[2] The long admission attempt used `m=101` and `nice -n 11`.
The benchmark excludes the Canvas export, live subscriptions and durable stores.
