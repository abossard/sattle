# Which history can a reader recover?

12 December 2026 · [Host test](evidence/publication/Program.cs) · [Canvas test](evidence/publication/publication.test.ts)

This report describes tests of commit [69ddfcd](https://github.com/abossard/sattle/commit/69ddfcd3a942d6b71f576aaf36e5589b995f58e7). The source links use that commit. **Later work corrected all the faults in this report.** The first table gives the present tests.

**A correct graph can have an explanation that was never correct.** One change replaced two items that support a summary. The summary did not change. A reader asked for one page before the change and one page after it. The two pages together gave a set of items that never existed.

## Present state

| Finding | State | Present test |
| --- | --- | --- |
| [The lineage does not name a record](#an-independent-support-oracle) | Corrected | `Forward_lineage_follows_the_record_key_through_a_projection` in the [lineage tests](../../engine/tests/Sattle.Tests/LineageTests.cs) |
| [The source of a property is missing](#the-source-of-a-property) | Corrected | `A_property_names_only_the_rules_that_supply_its_value` in the same file |
| [Two pages use different cuts](#two-pages-one-impossible-answer) | Corrected | `Every_page_includes_the_sources_of_one_cut` in the same file |
| [The cursor does not identify the graph](#a-second-failure-without-concurrent-change) | Corrected | The same test has the same ID in two graphs. |
| [The client stops at a limit](#a-third-failure-at-the-client-limit) | Corrected | `reads all the pages or rejects the result` in the [Canvas tests](../../canvas/tests/engine-source.test.ts) |
| [A different run looks the same](#restart-retention-and-reconnect) | Corrected | `A_socket_resumes_only_a_retained_prefix_of_the_same_run` in the [lineage tests](../../engine/tests/Sattle.Tests/LineageTests.cs) |
| [The host accepts incorrect seal data](#journal-check-and-seal-data) | Corrected | `A_seal_must_match_the_journal_before_the_next_withdrawal` in the same file |

The [protocol](../../engine/PROTOCOL.md) gives the present rules for a run, a cut, a cursor and a seal.

## An independent support oracle

The [test](evidence/publication/Program.cs#L7) has one simple rule. Each input row has a key and a receipt. A key with one or more receipts makes one item. All the items support one summary. The table shows two histories.

| Step | Left history | Right history | What a reader can see |
| --- | --- | --- | --- |
| Add receipt A for keys 1 and 2 | Items 1 and 2 | Items 1 and 2 | Two items and one summary |
| Add receipt B | For key 1 | For key 2 | No difference between the histories |
| Remove receipt A for key 1 | Items 1 and 2 | Item 2 | The two histories are now different. |
| Remove receipt B for key 1 after a restart | Item 2 | No step | The left history now has only item 2. |

After the second step, the two graphs and all the public explanations were the same. The same withdrawal then gave different graphs. The [lineage](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Runtime/LineageLayer.cs#L78) named only the row type. The engine had sufficient data for the correct result, but the reader did not. See the [model](model.md#5-delivery-and-restart).

### The source of a property

In the [host test](evidence/publication/Program.cs#L285), a rule uses the graph `master` to make the entity `Summary`. A second rule uses the graph `mirror` to give the property `detail`. A withdrawal from `mirror` removes the property.

The lineage gave `complete=true` and named only `master`. The [calculation](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Runtime/LineageLayer.cs#L82) did not include the second rule. Thus the source of an entity can be different from the source of its property.

## Two pages, one impossible answer

Use four items with the ranks 0 to 3. At first, items 1 and 2 support the summary.

1. Read the first page with one item. It contains item 1.
2. In one batch, remove items 1 and 2 and add items 0 and 3.
3. Read the next page. It contains item 3.

The reader now has items 1 and 3. No cut had this set. The [test](evidence/publication/Program.cs#L112) gave the same result with a page of 500 items and 501 sources. The summary stayed at revision 1, so its revision did not show the change.

The [cursor](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Runtime/LineageReader.cs#L74) contained only the role and the item. Canvas reported 501 different items of 501 and `complete=true`.

### A second failure without concurrent change

One cut for all the pages is necessary, but it is not sufficient. In [this test](evidence/publication/Program.cs#L229), one item in `master` and one item in `mirror` have the same ID and the same role. The [cursor](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Runtime/LineageReader.cs#L59) used only the role and the ID.

With a page of one item, the second page was empty. With a page of 500 items, Canvas gave 500 of 501 sources and `complete=true`. No change occurred between the requests.

### A third failure at the client limit

The [client tests](evidence/publication/publication.test.ts#L76) use synthetic pages with correct cursors.

| Request | Limit of the client | Result |
| --- | --- | --- |
| Lineage | 20 pages of 500 | 10,000 of 10,001 sources, `complete=true`, no cursor |
| Reverse lineage | 20 pages of 500 | 10,000 of 10,001 items, no cursor |
| References | 100 pages of 1,000 | 100,000 of 100,001 items, no cursor |

If the second page gave HTTP 500, the client kept the first page and reported an error.

## Restart, retention and reconnect

* **A usual restart was correct.** The test used memory and an SQLite file. After the restart, the next withdrawal gave the correct graph.
* **A seal from a different history passed the check.** Two histories gave seals with the same position and the same metadata, but with different state. A restart accepted the incorrect seal. The next withdrawal gave an incorrect graph. The test put this fault in the store intentionally.
* **The kept history was correct.** The host reported a gap when a client asked for a removed event. A new snapshot gave the current graph.
* **A different run looked the same.** Two stores had the same sequence number and the same revision, but different items. The client connected again and reported `live`. It showed the item of the first run.

These tests used no real browser, no power failure and no deployed store.

### Journal check and seal data

The [test](evidence/publication/Program.cs#L316) replaced all the seal data with one byte and kept the correct metadata. The [host](https://github.com/abossard/sattle/blob/69ddfcd/engine/src/Sattle.Runtime/Host.cs#L426) compared only the digest in the metadata with the replay of the journal. It reported `SealChecked=true`.

A usual restart opened the data, rejected the byte and used the journal. Both procedures gave the correct graph. But the first check did not examine the data.

## Reproduction

From a full clone, use .NET SDK 11.0.101, Node 26.15.0 and Bash. The commands use packages that npm has in its cache. If it does not have them, remove `--offline`. Only the temporary copy changes.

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

The host tests passed, then 128 Canvas tests passed. **Some of these tests pass only if the old product gives the specified incorrect result.**
