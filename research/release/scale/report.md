# One million generated items

[2] Historical measurement on 13 December 2026. Use the [original reports](../../phase-0/evidence/scale/) and the [limits](../rules.md#acceptance-limits). The table gives the number of workers requested. Each run has its own process. The computer also ran other work.

| Worker limit | Live managed GB | Peak resident MB during replay | Process μs per record | First populated close in s | Median of next nine in s | Maximum of next nine in s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [1](full.log.gz) | 7.670 | 12,326 | 43.31 | 59.320 | 3.946 | 4.444 |
| [4](w4.log.gz) | 7.670 | 12,522 | 47.12 | 51.383 | 10.775 | 13.913 |

[2] Both runs exceeded the 37 μs and 12 GB limits. Both were below the 8 GB live managed memory limit. Use decimal GB and MB. The limit on the managed heap was 12 GiB. The older program counts time from the start of replay through the last advance. The process measurements for [one worker](time.log) and [four workers](w4-time.log) include startup, the digest and shutdown. There were two closes before the first populated close. The nine later closes cannot establish a population percentile. The one-minute load average rose from 16.05 to 97.92 during the second run. The difference between the runs cannot establish the effect of worker count. Use the [hashes](hashes) to check the two files after decompression.

[2] The pinned revision is `54bbb6213d28801f41338061319f47a6b7d4b909`. It includes the timing option and the original native adapters. The earlier November reports give no binary hashes. The test checks equality of generated input counts and reported graph results. It cannot demonstrate that the binary was the same as in November. It gives no measurement of the current six-graph release.

## Reproduction

[2] Use a full Git checkout, Bash, the .NET 11 SDK, the required packages and an empty disposable folder. See [hardware and versions](machine.log), [binary hashes](binaries) and [input hashes](input.sha256). The commands use macOS. Keep the source revision fixed for the second build.

```sh
set -euo pipefail
root=$(pwd -P)
e="$root/research/release/scale"
d=$(mktemp -d)
rev=54bbb6213d28801f41338061319f47a6b7d4b909
git archive "$rev" engine | tar -xf - -C "$d"
cp -R "$e/admission" "$d/"
cd -P "$d"
export DOTNET_PROCESSOR_COUNT=2
dotnet build engine/src/Sattle.Cli -c Release -m:1 -p:NuGetAudit=false -p:SourceRevisionId="$rev"
cli=engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll
shasum -a 256 "$cli" engine/src/Sattle.Cli/bin/Release/net11.0/Sattle.Runtime.dll >binaries
dotnet "$cli" check --defs engine/definitions --plan
dotnet "$cli" bench gen-estate --nodes 100 --minutes 10 --out small
dotnet "$cli" replay small --defs engine/definitions >replay.log
dotnet "$cli" bench phases --timing-only --capture small --graph-workers 1 >run.log
test "$(grep -c '^graph [^:]*: revision [0-9]*, [1-9][0-9]* entities' replay.log)" -eq 13
test "$(grep '^state digest sha256' replay.log)" = "$(grep '^state digest sha256' run.log)"
dotnet build admission -c Release -m:1 -p:NuGetAudit=false -p:SourceRevisionId="$rev"
dotnet admission/bin/Release/net11.0/Validate.dll small 971 1029
unset DOTNET_PROCESSOR_COUNT
nice -n 10 dotnet "$cli" bench gen-estate --nodes 1000000 --minutes 10 --out n1m
shasum -a 256 -c "$e/input.sha256"
DOTNET_PROCESSOR_COUNT=2 nice -n 8 dotnet admission/bin/Release/net11.0/Validate.dll n1m 8159533 8966511
for workers in 1 4
do
  shasum -a 256 -c binaries
  DOTNET_gcServer=1 DOTNET_GCHeapHardLimit=0x300000000 /usr/bin/time -l nice -n 6 \
    dotnet "$cli" bench phases --defs engine/definitions --timing-only --graph-workers "$workers" \
    --capture n1m >"run-$workers.log" 2>"time-$workers.log"
  diff -u <(tail -15 "$root/research/phase-0/evidence/scale/20261119-prep119-n1m-build3-w1.txt") <(tail -15 "run-$workers.log")
done
```

[2] The [input check](admission/Program.cs) uses the historical adapters and counts their rows without running projections. The [small input](admission-small.log) gave 971 records, 1,029 rows and nonempty results in all 13 graphs. The [large input](admission-full.log) gave 8,159,533 records and 8,966,511 rows. Both had zero skipped, rejected and unbound inputs. The [generator](gen.log) counted 275,230 pods, 165,138 services and 559,638 Azure resources. The master had 1,814,696 entities. A comparison of the last 15 lines checks every graph count, revision and the digest.
