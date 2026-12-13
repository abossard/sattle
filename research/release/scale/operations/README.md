# Six operations graphs at one million nodes

[2] This working build followed `ddd749071229c81aba3dd7f17bc5ee6f7c411639`. It preceded the last policy conflict correction. Use [binary, definition and generator digests](build.sha256) and [input digests](million.sha256) to distinguish it from the release. The [13-graph version](../report.md) used different inputs and different definitions.

[2] The [machine log](operations-machine.log.gz) gives the software and hardware. The shared computer had an Apple M1 Max with 10 processors and 64 GiB of memory, macOS 27.2.1 and .NET SDK 11.0.101. The load differed between runs. Use `gzip -dc` to read each compressed log.

[2] The [generator](gen-million.log.gz) produced 1,000,006 nominal nodes in 55,046 namespaces with ten minutes of synthetic activity. The [inventory](inventory.log.gz) counted 8,966,501 records in 3,286,883,574 bytes. The [admission check](preflight-million.log.gz) agreed on all 19 source counts with zero skipped, rejected, unbound or late rows. Three sources had expected count zero. All six graphs had entities. The master had 1,814,696 entities and 2,091,390 relationships. Both runs gave `sha256:16488e1022d7bdefdc78ab8ec5fa4467f157a9378ab2a57d8c94fd6c539b7da5`.

| Worker limit | Process time in replay | Maximum resident memory through digest | Live managed bytes | First populated close | Next nine closes, median and maximum |
| --- | --- | --- | --- | --- | --- |
| [1 worker](operations-1.log.gz) | 161.88 s, 18.05 μs per record | 10,202 MB | 3,667,919,936 | 23.415 s | 2.883 s, 4.037 s |
| [4 workers](operations-4.log.gz) | 165.55 s, 18.46 μs per record | 10,100 MB | 3,667,956,536 | 25.338 s | 2.855 s, 4.183 s |

[2] Warning. Both first populated closes exceeded 5 s. Nine subsequent closes do not establish a population percentile. Both runs met the measured processor and memory targets. The operating system totals include startup and measurement work. See [one worker](operations-1-time.log.gz) and [four workers](operations-4-time.log.gz). These tests exclude Canvas, durable publication and cloud costs.

[2] Build the candidate in Release and set `SATTLE_TEST_CLI` as in the [release check](../../README.md). Use a new output directory. Check all source counts before the timed runs.

```sh
lab=lab/sattle-lab/bin/Release/net11.0/sattle-lab.dll
dotnet "$SATTLE_TEST_CLI" check --defs engine/definitions --plan
dotnet "$lab" bench gen-estate --format operations --nodes 1000000 --minutes 10 --out "$d/million"
dotnet "$lab" bench gen-estate --format operations --nodes 1000000 --minutes 10 --preflight "$d/million" --defs engine/definitions
for w in 1 4
do
  DOTNET_gcServer=1 DOTNET_GCHeapHardLimit=0x300000000 /usr/bin/time -l nice -n 8 dotnet "$SATTLE_TEST_CLI" bench phases --defs engine/definitions --timing-only --graph-workers "$w" --capture "$d/million"
done
```
