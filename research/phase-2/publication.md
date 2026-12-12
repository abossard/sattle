# Which history can a reader recover?

2.4 · 12 December 2026 · 69ddfcd · [Host probe](evidence/publication/Program.cs) · [Canvas probe](evidence/publication/publication.test.ts)

**A correct patch can coexist with an explanation that was never true at any cut.** Replacing two contributing items left the summary and its revision unchanged. A reader requesting two pages of support across the replacement got a complete-looking set matching neither state. Pinning the summary revision alone could not have prevented this.

## An independent support oracle

The [fixture](evidence/publication/Program.cs#L7) uses a synthetic checked GKQL space. Each signed input (key,receipt) creates the Item for key. Each Item creates the same Summary. By inspection the expected Item set consists of keys with at least one surviving receipt, Summary exists iff that set is nonempty and its supporting Items are exactly that set. A1 means receipt A for key 1. This test starts at host row ingestion, bypassing capture conversion and adapter deduplication.

| Step | Left history | Right history | What the reader can distinguish |
| --- | --- | --- | --- |
| One input batch | +A1,+A2 | +A1,+A2 | Both publish Items 1 and 2, one Summary, sequence 2. |
| Add a second witness | +B1 | +B2 | Same sequence and digest, space metadata, subscription snapshots and retained events, forward and reverse exports. Master complete=true names ItemRow with no receipt IDs. |
| Same suffix | −A1 | −A1 | Left retains {1,2}, sequence 2. Right retains {2}, sequence 3. Both summaries stay at revision 1. |
| Remove final witness on left | −B1 after restart | — | Left now retains {2}, sequence 3, as required. |

This is a [continuation counterexample](model.md#5-delivery-and-restart) for the **tested public observations**. It does not assert equal journals, private state or every diagnostic API. The [protocol](../../engine/PROTOCOL.md#L78) and its [updates](../../engine/PROTOCOL.md#L330) cover graph bindings and input types. [LineageLayer](../../engine/src/Sattle.Runtime/LineageLayer.cs#L78) and [LineageReader](../../engine/src/Sattle.Runtime/LineageReader.cs#L22) cannot supply an individual master receipt here. The missing distinction arises when the projection presents only the key and the exposed explanation omits the alternative witnesses. The engine still has enough state for the correct withdrawal.

### The source of a property

The [host test](evidence/publication/Program.cs#L285) uses two input graphs. The creation rule uses `master` to make the entity `Summary`. An extension rule uses `mirror` to give the property `detail` the value `2`. A withdrawal from `mirror` removes the property.

The three lineage results are the same. Each gives `complete=true` and identifies only `master`. The [engine](../../engine/src/Sattle.Runtime/LineageLayer.cs#L82) does not include the extension rule in this calculation. The [lineage result](../../engine/src/Sattle.Runtime/LineageReader.cs#L26) can show the source of an entity without the source of a property.

The [service projection](../../engine/definitions/acme.svc.serviceDeps.gkql.json#L34) uses an extension rule for the property `status` of `DependsOn`. [Its input](../../engine/definitions/acme.svc.serviceDeps.gkql.json#L74) comes from the health calculation. This is a source code check. The test used `Summary`. It did not measure the health of a service. Give the user the sources of each property and the applicable rule version.

## Two pages, one impossible answer

Order four IDs by their actual cursor order and call their ranks 0–3. At one cut the supporting Items are {1,2}. Read the first page of size one. In **one batch**, remove 1 and 2 and insert 0 and 3. The next page after 1 contains 3. The combined {1,3} has the expected cardinality and distinct IDs. Neither published cut contains it. Reading both pages before the edit gives the right set.

[The check](evidence/publication/Program.cs#L112) also runs at limit 500 with 501 supports, replacing two extreme members. In both cases the master advances 1 → 2. The probe applies that patch independently to a dictionary, checking old and new values and revisions. The summary snapshot is identical, head 1. Stream sequence 2 → 3 carries the master patch only. A summary-only resume has no event. The [commit condition](../../engine/src/Sattle.Runtime/Engine.cs#L649) covers patches, changed windows and conflicts. A support-only difference need not trigger it.

Each [host read](../../engine/src/Sattle.Runtime/Host.cs#L1043) is protected individually. The [cursor](../../engine/src/Sattle.Runtime/LineageReader.cs#L74) contains role and element. The [route](../../engine/src/Sattle.Cli/Server.cs#L171) takes no snapshot token. With these host pages, real [EngineSource.lineage](../../canvas/src/source/engine.ts#L364) over simulated fetch returned **501 distinct of 501, complete true, next null**. This happened on page two, well below the 20-page cap. Require a consistent support cut or reject a stale cursor and restart. Key explanation caches by that cut and keep truncation visible. Include versioned receipt roles and updates even when the value is constant.

### A second failure without concurrent change

Pinning the cut is necessary here and still insufficient. A fresh reviewer added [two ingest graphs](evidence/publication/Program.cs#L229). One Item in master and one in mirror share the same ID and role i, and each supports the Summary. There are two sources when read together. Limit 1 returns one, then zero. The [reader](../../engine/src/Sattle.Runtime/LineageReader.cs#L26) distinguishes sources by graph as well, while [the cursor and comparison](../../engine/src/Sattle.Runtime/LineageReader.cs#L59) use only role and element. The second source ties the cursor and fails the strict greater-than test.

At limit 500 put that tie on the last master Item. No updates occur between requests. One unpaged response has 501 sources. The [Canvas client](evidence/publication/publication.test.ts#L63) with both host pages returns 500, sourceCount 501, complete true and next null. Use a cursor ordering that separates all distinct source tuples, including graph and kind, and verify counts. Counting alone still misses the mixed-cut example above.

The [set of sources](../../engine/src/Sattle.Runtime/LineageLayer.cs#L129) has no specified sequence for a pair with the same role and ID. The [sort](../../engine/src/Sattle.Runtime/LineageReader.cs#L26) does not use the graph ID. The test shows that one source is missing. It does not show that the missing source changes between test runs.

### A third failure at the client limit

A [client-only control](evidence/publication/publication.test.ts#L76) supplies synthetic, uniquely ordered sources with valid next cursors. At 10,001 sources, [EngineSource](../../canvas/src/source/engine.ts#L364) reads 20 pages of 500, returns 10,000 with sourceCount 10,001, complete true and next null. This tests a client cap independently of host page generation. A bounded display should preserve a continuation or explicit truncation. No measured production cardinality follows.

The [other client tests](evidence/publication/publication.test.ts#L101) use synthetic pages. [Reverse lineage](../../canvas/src/source/engine.ts#L380) stops after 20 pages of 500. The client gives 10,000 of 10,001 items and `next=null`. [References](../../canvas/src/source/engine.ts#L396) stop after 100 pages of 1,000. The client gives 100,000 of 100,001 items. The result has no cursor field.

If page 2 gives HTTP 500, each of the three client functions gives a rejection indication and keeps page 1. The first lineage page keeps `complete=true` and its cursor. Reverse lineage also keeps its cursor. The reference result contains only the items. Keep the cursor and show the missing data after an error or a limit.

## Restart, retention and reconnect

* **Normal restart passed.** On an in-memory durable store and a closed and reopened SQLite file, seal the left prefix before −A1. Restart after −A1. Both the normal seal plus one journal entry and full verification replaying three entries matched the uninterrupted public observations. The additional −B1 distinguished retained support from a snapshot-only reconstruction. [Host open](../../engine/src/Sattle.Runtime/Host.cs#L399) separates those paths.
* **Injected mismatch.** In [disposable memory](evidence/publication/Program.cs#L200) the two distinct prefixes ending in B1 and B2 produced identical seal metadata at the same position, with different serialized state. Deliberately pair the second valid seal with the first journal. Full journal replay reports SealChecked. A separate normal reopen accepts the substituted seal. The current observations match until −A1 gives {2} instead of {1,2}. [Seal metadata and load](../../engine/src/Sattle.Runtime/Host.cs#L537), [verification](../../engine/src/Sattle.Runtime/Host.cs#L660) and [journal commit comparison](../../engine/src/Sattle.Runtime/Journal.cs#L298) check observable digest and/or edit history. The verification run computes from the journal, it does not use the wrong state to compute its answer. This bounds what the comparison proves under a wrong-prefix fault. No spontaneous mixing of stores observed. Bind serialized state and release to the journal prefix and validate future behavior after support changes.
* **Retained history passed.** With [one retained event and patch](evidence/publication/Program.cs#L185), after sequence 2 the host reports a gap and a snapshot at 4. After sequence 3 it returns just the last patch. After master revision 1 the patch API raises 410 Gap. After revision 2 it returns the last patch. [Subscribe](../../engine/src/Sattle.Runtime/Host.cs#L786) registers and reads under one lock. A fresh snapshot repairs current structure, without reconstructing the missing delivery history.
* **Different run behind one endpoint.** Two stores expose equal [space information](../../engine/src/Sattle.Runtime/Host.cs#L816), sequence 2 and master revision 1 for different sole Items. The second returns no events after 2 and no patches after 1. The [Canvas test](evidence/publication/publication.test.ts#L28) reopens the fake socket with the real client's [resume logic](../../canvas/src/source/engine.ts#L329). It reports live with no resync and only the original Item delivered. A new no-cursor host subscription returned the correct second snapshot. This is a run change, outside a same-history restart guarantee. Require evidence of the same durable history and prefix for resume, otherwise reset from a verified snapshot. An endpoint name or bare sequence cannot provide that evidence.

These probes exercise the real host and source classes. No real socket, browser, physical power failure, cross-machine atomic commit or deployed store was tested. The output fixture is generated in scratch. The tests do not turn the synthetic Item into a workload evaluation.

### Journal check and seal data

The [new test](evidence/publication/Program.cs#L316) keeps the correct journal position and seal metadata. It replaces all seal data with one byte, `0xff`. With `VerifyJournal=true`, [the host](../../engine/src/Sattle.Runtime/Host.cs#L426) reads the digest from the metadata. It compares that digest with the [result of journal replay](../../engine/src/Sattle.Runtime/Host.cs#L658). It does not examine the seal data.

The result is `SealChecked=true`. A normal restart [opens the seal data](../../engine/src/Sattle.Runtime/Host.cs#L570), rejects the incorrect byte and uses the journal. The two procedures give the correct graph. Use different checks for the journal result, the seal data and the connection between the seal and the journal history. A check of the bytes cannot by itself detect a correct seal from a different history.

## Reproduction

From a full Git checkout with SDK 11.0.101, Node 26.15.0 and cached locked dependencies, run in Bash. Remove `--offline` for npm if public registry access is needed. Only the scratch export is built. The host checks above passed, then 128 Canvas tests passed. These tests include the previous source and stream controls.

```sh
set -euo pipefail
d=$(mktemp -d)
git archive 69ddfcd engine canvas brainstorm/contracts | tar -xf - -C "$d"
p=research/phase-2/evidence/publication
mkdir "$d/engine/probe"
cp "$p/Program.cs" "$p/probe.csproj" "$d/engine/probe/"
cp "$p/publication.test.ts" "$d/canvas/tests/"
(cd -P "$d/engine/probe" && dotnet run -c Release -p:NuGetAudit=false -- ../../pages.json)
(cd -P "$d/canvas" && npm ci --offline --ignore-scripts --no-audit --no-fund &&
 npm test -- --project pure tests/publication.test.ts tests/engine-source.test.ts tests/engine-stream.test.ts)
```

**Additional regression controls.** From a separate export, 40 fast host and identity tests, 123 differential checks and 35 restart and resume checks passed. The explicit settings override matters because the ordinary configuration filters out slow tests. The collector discovery run executed 51 tests, 50 passed including the 16 CLI subcases, one private fixture skipped. No emulator.

```sh
set -euo pipefail
unset SATTLE_COSMOS_EMULATOR
d=$(mktemp -d)
git archive 69ddfcd engine lab | tar -xf - -C "$d"
cd -P "$d/engine"
dotnet test tests/Sattle.Tests -c Release -p:NuGetAudit=false --filter 'FullyQualifiedName~RestartTests|FullyQualifiedName~LiveResumeTests|FullyQualifiedName~IdentityMergeTests|FullyQualifiedName~HostTests'
dotnet test tests/Sattle.Differential -c Release -p:NuGetAudit=false --filter 'FullyQualifiedName~SealRestoreTests|FullyQualifiedName~FoldLookBackTests|FullyQualifiedName~RefactoringTests'
dotnet test tests/Sattle.Tests -c Release --no-build --settings tests/all.runsettings --filter 'FullyQualifiedName~.RestartTests.|FullyQualifiedName~LiveResumeTests.A_live_run_killed|FullyQualifiedName~LiveResumeTests.An_envelope_delivered_again|FullyQualifiedName~LiveResumeTests.A_failed_flush'
export SATTLE_TEST_CLI="$PWD/src/Sattle.Cli/bin/Release/net11.0/sattle.dll"
cd ../lab/collector
python3 -B -m unittest discover
```
