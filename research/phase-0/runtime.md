# Current data path and the scale evidence

Use [5ea2db8](baseline.md) throughout unless a different snapshot is named. The tests used physical paths in disposable macOS copies, SDK 11.0.101. An initial build under the /tmp symlink could not find outputs. A fresh physical directory worked. No change was made to product files.

## Follow a change

| Stage | Implementation and observation |
| --- | --- |
| Capture and normalization | [Capture contract](../../lab/CAPTURE-FORMAT.md) → [collector](../../lab/collector/capture.py) → [record adapter](../../engine/src/Sattle.Runtime/RecordAdapter.cs#L11). Native cloud payloads and record envelopes are distinct. The adapter checks fields and handles key-based redelivery. Projection-visible record keys are opt-in. [Replay](../../engine/src/Sattle.Runtime/Replay.cs#L295) can skip unrecognized envelopes. |
| Definitions | [CLI](../../engine/src/Sattle.Cli/Program.cs#L33) registers GKQL. [Modules](../../engine/src/Sattle.Gkql/Module.cs), [lowering](../../engine/src/Sattle.Gkql/GkqlSource.cs#L89), [catalog](../../engine/src/Sattle.Language/Catalog.cs) and [checker](../../engine/src/Sattle.Language/Checker.cs) lead to a typed program. The [operations space](../../engine/definitions/acme.space.module.gkql.json) binds records to ingest, authored knowledge and four derived views. |
| Execution | [Engine](../../engine/src/Sattle.Runtime/Engine.cs#L455) updates input batches and logical time. [Identity](../../engine/src/Sattle.Runtime/Identity.cs), [match](../../engine/src/Sattle.Runtime/Match.cs), [operators](../../engine/src/Sattle.Runtime/Operators.cs), [window support](../../engine/src/Sattle.Runtime/WindowSupport.cs) and [output](../../engine/src/Sattle.Runtime/Output.cs) maintain keyed results, element contributions, conflicts and histories. Admission and late-data rules precede downstream reasoning. |
| Publication and recovery | [SpaceHost](../../engine/src/Sattle.Runtime/Host.cs#L220) coordinates revisions, journals, seals and activation. [Journal](../../engine/src/Sattle.Runtime/Journal.cs), [stores](../../engine/src/Sattle.Runtime/Stores.cs), [drafts](../../engine/src/Sattle.Runtime/Drafts.cs) and [lineage reader](../../engine/src/Sattle.Runtime/LineageReader.cs#L22) implement distinct parts of recovery and inspection. A changed program may require full retained input replay. The [v3 contract](../../engine/PROTOCOL.md#version-3-editor-drafts-push-and-caching) separates connection sequence from graph revision. |
| Presentation | [Engine source](../../canvas/src/source/engine.ts) and [stream state](../../canvas/src/source/engine-stream.ts#L149) receive snapshots, edits and stream status, with reconnect and catch-up effects. [Static](../../canvas/src/source/static.ts) and [simulated](../../canvas/src/source/simulated.ts) paths can show different releases. [Journey checks](experience.md) distinguish them. |

### A trace with a known stopping point

Use chunk 1 below. [Estate record 190](../../engine/tests/Sattle.Tests/fixtures/estate/records/records.ndjson#L190), key r57, reports a forwarded observation from web-7d4-1 to api-5c9-1. It is one of ten first-minute observations for that pod pair. In the exported patches find:

| Graph | Result |
| --- | --- |
| [master](../../engine/definitions/acme.ops.ingest.gkql.json) | Revision 44 creates Calls `r:s4aomf5uzsef62cq5yvtwzmq6l`. |
| [serviceTree](../../engine/definitions/acme.svc.serviceDeps.gkql.json#L24) | Revision 8 shows web → api DependsOn `r:7z7aida6by3yhn2qlbsr5pm653`. Three call pairs contribute 30 observations and zero drops. Revision 9 adds ok under the drop policy. |
| [capabilities](../../engine/definitions/acme.biz.capabilityView.gkql.json) | Revision 8 lifts the dependency to Storefront → Ordering through [authored relationships](../../engine/definitions/acme.ops.authored.gkql.json). |

The [wire contract](../../engine/PROTOCOL.md#lineage) explicitly distinguishes input types on the master from upstream graph elements. This is a gap against the charter even when the implementation honors that contract. The service lineage record (line 6) has 15 role/element references including three Calls. Master lineage (line 126) reports complete, lists FlowRow and gives no individual source keys. This trace uses the known fixture and rule inspection. The interface alone cannot recover r57 from that answer. The adapter [supports a record key](../../engine/src/Sattle.Runtime/RecordAdapter.cs#L80) but these definitions do not expose it. The observed green result establishes the policy outcome only. Compare the [real blocked traffic](observations.md).

### Protocol version drift

[Issue 200](../../archive/github/issues/200.json) combines real discrepancies and cases where a later section overrides an earlier one. The [conventions](../../engine/PROTOCOL.md#conventions) still describe a wildcard response, while [Server](../../engine/src/Sattle.Cli/Server.cs#L115) checks named or loopback origins and returns the accepted origin. The [v3 stream section](../../engine/PROTOCOL.md#v3-one-ordered-event-stream) gives 100,000 retained events. Line 307 of the same document, [CLI defaults](../../engine/src/Sattle.Cli/Program.cs#L312) and [host](../../engine/src/Sattle.Runtime/Host.cs#L42) use 20,000, with [batched pruning](../../engine/src/Sattle.Runtime/Host.cs#L769). The [handler](../../engine/src/Sattle.Cli/Server.cs#L218) replaces a subscription on the same socket and accepts a graphs array or a single-graph fallback. Old examples do not establish parallel per-graph subscriptions. Protocol lines 283 and 678–683 disagree on late-horizon options. Version 3.68 removes the host option in favor of declarations. The root guide's line 305 still points to telemetry where the protocol heading is [Windows](../../engine/PROTOCOL.md#windows). These are source comparisons. The public text was left unchanged.

## Checks on clean inputs

```sh
e="$PWD/research/phase-0/evidence"
d=$(mktemp -d)
git archive 5ea2db8 | tar -x -C "$d"
cd -P "$d/engine"
dotnet test --logger trx
cli=src/Sattle.Cli/bin/Debug/net11.0/sattle.dll
dotnet "$cli" check --defs definitions --plan
cp -R definitions ../resolved
dotnet "$cli" check --defs ../resolved --update-pins
dotnet "$cli" check --defs ../resolved --plan
for n in 1 50 100000
do
  dotnet "$cli" replay tests/Sattle.Tests/fixtures/estate --chunk "$n" --out "../render$n"
done
python3 "$e/check-edits.py" ../render1 ../render50 ../render100000
```

* Default tests passed 852 in Sattle.Tests and 659 in Sattle.Differential, zero failures. Two Cosmos cases skipped. Slow and capture suites excluded. The [oracle limitations](science.md#three-executable-challenges) qualify what green means.
* The first strict check exits 1, with six ImportPinMissing, ten UnknownImport and four UnreadFile diagnostics. Repair in the temporary copy fills 24 pins across six files. The new check succeeds on 13 modules, six projections and one space. [Replay loads with pin updates in memory](../../engine/src/Sattle.Cli/Program.cs#L225). Success there does not establish strict reproducibility of the checked-in release.
* Estate consumed 2,831 records and 26 advances with zero rejections, no late rows and two skipped emits. All cuts ended at digest `6c2a7fe00712e7c9a7b1b85a5fd5937616e62a53e14d9fd8e7835af33da1c1f1`. Master ended at revision 69, 44 and 44 respectively. [Independent dictionary application](evidence/check-edits.py) checked from/to revisions and before-values, then compared final entities and relationships for all 18 graph exports. Counts were 111/205, 67/198 and 67/198 patches/edits. The check excludes reference metadata, time-series history, lineage and semantic truth. Equal endpoints allow different intermediate revisions.
* The [group-count mismatch](science.md) challenges the reference. For recovery, [HostTests](../../engine/tests/Sattle.Tests/HostTests.cs#L239) include full replica checks beyond key-only samples. These tests do not establish reliability of a deployed, long-lived host or every failure path.

## Scale evidence

[Gate 1c](../../paper/ch13-performance.md#131-the-target-of-gate-1c-and-what-the-hypotheses-are) names 8 GB live, 12 GB peak resident, 37 µs process CPU per record and a five-second p99 window close. The [paper overview](../../archive/paper/platform-observations.md#what-is-open) says no one measured a million nodes. The dated reports below refute that historical claim. The earlier [evaluation](../../paper/ch14-evaluation.md#140-results-by-gate) calls memory above target. [PERF](../../engine/PERF.md#the-run-at-106-49-2026-11-17) reports 19,955 MB at f9e3121 and [9,035 MB](../../engine/PERF.md#the-second-run-at-106-after-efficiency-stage-2-115-2026-11-18) at fd42618. The original tmp/orchestrator reports were missing. CPU totals 746 and 711 seconds over 8,159,533 records imply about 91 and 87 µs, inconsistent with treating 72 as those whole-process figures. Both CPU totals are from f9e3121. The later fd42618 table gives 67 and 65 µs.

The [original November 19 reports](evidence/scale/) were recovered from ignored engine/out and preserved verbatim, including padding of empty timing columns. Verify bytes by running `shasum -a 256 -c SHA256SUMS` in [the scale directory](evidence/scale/). These are synthetic measurements. The five full reports have 8,159,533 records, 12 advances, **13 graphs** and identical state digest `5b266957eeef0dd0b0e14291b30bd01bbbd60105653c7c52375c88ce8f8477f5`. The [generator denominator](../../lab/sattle-lab/GenEstate.cs#L281) counts pods, services and cloud resources, 1,000,006 in the study. The master actually reports 1,814,696 entities. State which denominator is in use.

| Full report | Live GB after forced compaction | Replay peak MB as reported | Process µs/record | First populated s | Next nine max s | Over 5 s of nine |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [timing](evidence/scale/20261119-n1m-timing-only.txt) | 7.691 | 9,215 | 43.72 | 69.819 | 4.531 | 0 |
| [baseline](evidence/scale/20261119-prep119-n1m-baseline.txt) | 7.691 | 11,479 | 47.79 | 106.060 | 8.828 | 4 |
| [build 2, one worker](evidence/scale/20261119-prep119-n1m-build2-w1.txt) | 7.670 | 10,886 | 45.73 | 87.974 | 10.073 | 9 |
| [build 3, one worker](evidence/scale/20261119-prep119-n1m-build3-w1.txt) | 7.670 | 11,445 | 43.88 | 62.071 | 5.170 | 1 |
| [build 3, four workers](evidence/scale/20261119-prep119-n1m-build3-w4.txt) | 7.670 | 11,497 | 47.54 | 64.295 | 6.491 | 9 |

Recompute from the cpu, live managed and close lines. Indices 0–1 have no series, 2 is first population, 3–11 are the subsequent sample. Three prefix runs use four advances, fewer rows and a different digest. Exclude them from the full comparison. Managed memory fell below the nominal limit on the later runs. Replay peak, through-digest peak, live bytes and the cap are different quantities. All five full CPU figures exceed budget. The sample p99 is just the maximum of nine later closes. These are neither independent repeats of one configuration nor sufficient to estimate a tail reliably. Load differed. [PERF](../../engine/PERF.md#first-populated-window-and-steady-closes-on-the-scale-ladder-2026-11-19) attributes the first timing study to a shared M1 Max, server GC, 12 GiB cap, SDK 11.0.100 and 6a7108c plus the new benchmark. The reports lack binary identifiers. `git grep timing-only 6a7108c -- engine/src/Sattle.Cli` finds no such option. The benchmark code and input must be pinned separately.

The older [H1–H14 register](../../paper/ch13-performance.md#134-hypotheses) identifies partial H1/2/4/6/9/12, missing real Cosmos evidence H3/7, unmeasured H11/14 and inapplicable H13. H5 and H8 have narrower historical ten-run evidence. H5 excludes windows. The largest reported committing-record p99 values in head6 were [2.813 ms in memory](../../paper/evidence/perf-h5-memory-head6-paper.txt) and [25.9 ms on SQLite](../../paper/evidence/perf-h5-sqlite-head6-paper.txt). The [H8 maximum](../../paper/evidence/perf-h8-head6-paper.txt) was 41.1 ms for 10,000 elements, four series and 60 windows. For H10 run `rg -c '^restart [0-9]' paper/evidence/*h10*head6*`. Each sealed duration has ten trials. Each unsealed duration has only three, failing the [ten-run support rule](../../paper/ch14-evaluation.md#141-method-and-evidence). Do not pool them.

### Can the old workload be rerun today?

From the temporary repository root after building the CLI, build `dotnet build lab/sattle-lab` and run these commands independently. The direct benchmark is expected to fail.

```sh
cli=engine/src/Sattle.Cli/bin/Debug/net11.0/sattle.dll
dotnet lab/sattle-lab/bin/Debug/net11.0/sattle-lab.dll bench gen-estate --nodes 100 --out newgen
dotnet "$cli" bench phases --timing-only --capture newgen
python3 -B lab/collector/capture.py newgen converted
dotnet "$cli" replay converted
dotnet "$cli" replay converted --defs engine/tutorial
```

At 112 nominal nodes all 971 native envelopes were skipped. The converter supplied 914 rows. The default schema rejected 510 FlowRows lacking site and 90 undeclared AzureNetworkRows. A converted benchmark can exit successfully with empty derived views. Tutorial contracts admitted the records but yielded zero pod rows and ten empty derived graphs. Compare [generator metadata](../../lab/sattle-lab/GenEstate.cs#L86) with [collector requirements](../../lab/collector/capture.py#L93). The tracked estate benchmark does run. No new million-scale measurement was attempted against a different graph and broken input path.
