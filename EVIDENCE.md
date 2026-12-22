# Evidence

This page gives the check for each public claim of the [README](README.md), the [paper](paper/README.md) and the [site](https://abossard.github.io/sattle/). It also gives the result and the limit of each check.

A level shows how strong the evidence is:

- **Level 1:** a repeatable test does what a user does, from the start to the end.
- **Level 2:** a recorded output, a picture or a repeatable test shows a part.
- **Level 3:** we read the code or the argument and give clear reasons.
- **Level 4:** the owner of the project approved it. This is not a proof.

All dates are in December 2026. Start each command at the repository root. Many checks need the engine, so build it first: `dotnet build engine -c Release`. Use the .NET 11 SDK, Node.js 24 and Python 3.

## The calculation

| Claim | Check | Result | Date and level | Limit |
| --- | --- | --- | --- | --- |
| The engine and a separate evaluator give the same graphs for 72 small systems. | `cd engine && dotnet test -c Release` | 979 passed, 2 skipped, 0 failed. The [comparison suite](engine/tests/Sattle.Differential/DifferentialTests.cs) passed 866 of 866. | 22, Level 2 | Both programs use the same parser and the same rule checker. Not all of the 866 tests compare the two programs. The two skipped tests need a Cosmos DB emulator. |
| Sattle and SQLite give the same graphs for six rules. | [`node engine/tests/outside/sqlite.mjs 1`](engine/tests/outside/sqlite.mjs), then with 2 and 3 | 5,742 of 5,742 results are equal. | 22, Level 1 | Three random histories with 41 steps each. SQLite uses no code of Sattle. |
| The engine and the evaluator had the same fault. They kept a pair of rows after the withdrawal of one row. The example now gives the correct result. | `cd engine && dotnet test tests/Sattle.Differential -c Release --filter FullyQualifiedName~A_change_of_either_input_revises_the_join` | The [report](research/phase-2/runtime.md#a-window-keyed-by-one-side-of-a-join) shows the fault. The test now passes for 8 cases. | 12 and 22, Level 2 | The correct result needs a window that the engine still keeps. The default is 48 hours. |
| The engine recovers after a sudden stop. | `cd engine && dotnet test tests/Sattle.Tests -c Release --settings tests/all.runsettings --filter FullyQualifiedName~.ProcessKillTests.` | 4 of 4 [restarts](engine/tests/Sattle.Tests/ProcessKillTests.cs) gave the state of a run without a stop. | 22, Level 1 | Four random positions in the journal. Use the same build before and after the stop. |
| The time for one change does not grow with the graph. | `dotnet run --project engine/tests/outside/join-speed -c Release -- 1000 4000 16000 64000` | For 1,000, 4,000, 16,000 and 64,000 packages, one change took 0.084, 0.067, 0.045 and 0.053 ms. Before the [correction](engine/PERF.md#one-change-in-a-growing-graph), it took 3,341 ms at 16,000 packages. | 22, Level 2 | One type of join on a busy computer. Each value is the median of 40 changes. Such a join needs about 1.4 times the memory, but this command does not measure the memory. After a [failed step](engine/README.md#a-step-that-fails), the next step copies the state again. |
| The engine calculates only the items that a change can reach. | `cd engine && dotnet test tests/Sattle.Differential -c Release --filter FullyQualifiedName~A_change_evaluates_only_the_nodes_that_reach_it` | The [test](engine/tests/Sattle.Differential/DifferentialTests.cs) counts the calculated items and passes. | 22, Level 2 | The test uses the verb `fixpoint` on two chains. No check covers each verb. |
| A record merges two names. The withdrawal of this record splits them again. | `cd engine && dotnet test tests/Sattle.Tests -c Release --filter FullyQualifiedName~A_withdrawn_link_splits_a_class` | The [tests](engine/tests/Sattle.Tests/IdentityMergeTests.cs) pass. | 22, Level 2 | Small synthetic inputs. |
| A result stays while one support stays. A circle is not a support. | [`node --test site/tests/rules.test.mjs`](site/tests/rules.test.mjs) and [`node site/tests/engine-agreement.mjs`](site/tests/engine-agreement.mjs) | Both checks pass. | 22, Level 2 | The rule of the example. |
| Plain CSV files are an input. | `cd engine && dotnet test tests/Sattle.Tests -c Release --filter FullyQualifiedName~A_corrected_and_a_withdrawn_plain_row` | The [test](engine/tests/Sattle.Tests/RecordEnvelopeTests.cs) passes for CSV and for JSON lines. | 22, Level 2 | Synthetic rows. |
| Another program can use the engine through six calls. | `cd engine && dotnet test tests/Sattle.Tests -c Release --filter FullyQualifiedName~GraphSpaceTests` | The [tests](engine/tests/Sattle.Tests/GraphSpaceTests.cs) pass. They use only this class. | 22, Level 2 | There is no published package. |
| The core paper has the definitions and the proofs. | Read the [core paper](paper/core/README.md). | It has 42 theorems, propositions, lemmas and corollaries, and 42 proofs. | 22, Level 3 | A proof is about the model. It is not a test of the engine. |
| The engine has no cutoff and no drain for old windows. The core paper has both. | Read the [comparison](docs/gkql-conformance.md#differences-between-the-engine-and-the-core-paper). | The engine still does not have them. | 22, Level 3 | A late row for a window that left the memory does not change the result. |

<a id="phase-4-scale-result"></a>

## A graph with 1.9 million nodes

A replay of 74,320,054 synthetic records made a graph with 1,914,879 nodes and 2,191,573 links (13 December, Level 2). The input represents 101 minutes. The first run did not meet two of the four limits. The second run met all four limits, and its graphs were the same.

| Measurement | Limit | Reason for the limit | First run | Second run |
| --- | --- | --- | --- | --- |
| Memory in use after a collection | 8.0 GB | Half of the computer. The other half is for files and for a short peak. | 8.07 GB | 5.92 GB |
| Largest memory of the process | 12.0 GB | Three quarters of the computer. | 10.91 GB | 7.82 GB |
| Processor time for one record | 37 µs | An earlier ten minute input had about 13,600 records in one second. It can use half of one processor core. | 13.76 µs | 12.50 µs |
| Time to close a window, 99th percentile | 5 s | A user then sees the result as live. | 7.43 s | 4.37 s |

- The limits are for a computer with 8 cores and 16 GB. The test used an Apple M1 Max with 10 cores and 68.7 GB, macOS 27.2.1 and .NET 11.0.101.
- In the second run, the first window with data took 22.6 seconds. This is the largest of the 103 values. The 99th percentile is the second largest value, so it does not show the first window.
- The computer also did other work. Its load was 86.80 at the start of the first run and 9.63 at the start of the second. Thus the two runs do not show how much the software change helped.
- Between the runs, the engine started to store equal values of consecutive windows one time. For 742,927 records, the memory decreased from 112 to 91 megabytes with the same results.
- The [records of both runs](research/release/scale) include the counts, the graphs, the times and the digests.

To do the test again, use Bash on macOS and a clean copy of the repository. The input needs about 27 gigabytes.

```sh
set -euo pipefail
export DOTNET_PROCESSOR_COUNT=2 DOTNET_gcServer=1 DOTNET_GCHeapHardLimit=0x300000000
d=$(mktemp -d)
export TMPDIR="$d"
dotnet build engine -c Release
dotnet build lab/sattle-lab -c Release
lab=lab/sattle-lab/bin/Release/net11.0/sattle-lab.dll
cli=engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll
nice -n 9 dotnet "$lab" bench gen-estate --format operations --nodes 1000000 --minutes 101 --out "$d/million"
(cd "$d" && shasum -a 256 million/*/*.ndjson > input.sha256 && shasum -a 256 input.sha256)
nice -n 9 dotnet "$lab" bench gen-estate --format operations --nodes 1000000 --minutes 101 --preflight "$d/million" --defs engine/definitions | tee "$d/admission.log"
grep -Fx 'records 74320054 rows 74320054 skipped 0 rejected 0 unbound 0 late 0' "$d/admission.log"
/usr/bin/time -l nice -n 9 dotnet "$cli" bench phases --defs engine/definitions --timing-only --graph-workers 4 --capture "$d/million"
```

At commit [a3de1c4](https://github.com/abossard/sattle/commit/a3de1c439ce80da87c8fbb4f2ca451aac0bfa211), the digest of `input.sha256` is `f443546714f0e0753ca3bd58998a068b6ba7e3e576b0ff3632b6fbd47dabe6ab`. The digest of the graphs is `sha256:27401a328a07f5b35716d24e63886e60db3b42d63f3eac7036e18eee97bb9c20`.

## The site and the paper

| Claim | Check | Result | Date and level | Limit |
| --- | --- | --- | --- | --- |
| The incremental calculation of the site agrees with a recalculation. If you add a fault, most histories give an incorrect result. | [`node --test site/tests/rules.test.mjs`](site/tests/rules.test.mjs) | 22 of 22 tests passed. In 2,000 random histories there was no difference. With the fault, more than 1,000 histories were incorrect. | 22, Level 2 | This checks the small engine of the page. |
| The site and the Sattle engine give the same results for the rule of the example. | [`node site/tests/engine-agreement.mjs`](site/tests/engine-agreement.mjs) | 61 of 61 recorded times agree. | 22, Level 1 | One random history. |
| One plug in a city of 1,000 homes reaches five things. The page reads 15 rows, and a recalculation reads 36,998. For the main cable, the incremental calculation reads more. | The same `rules.test.mjs`, test "cost" | 15 against 36,998 rows for one plug. 35,002 against 24,002 rows for the main cable. | 22, Level 2 | The homes are copies of one home. The count does not include the list of all connections. |
| Two worlds can give the same records while their correct answers are different. Then each definite answer is wrong in one of them. | Read the [exact statement](paper/README.md). Then run [`python3 -B research/phase-1/evidence/pairs.py`](research/phase-1/pairs.md). | 10 pairs of cloud systems give the same records, and the correct answers are different. | 22, Level 3 | The pairs are synthetic. They do not show how frequently this occurs. |
| The site, its workspace and its seven games operate in the browser without installation. | [`node site/tests/visitor.mjs ADDRESS`](site/tests/visitor.mjs) | The script solved all seven games and did the check with 2,000 histories. There were no page errors, also at the size of a phone. | 22, Level 1 | An automated visitor in Chrome. It does not show that a person learns. |
| The paper has six formulas, and each has a figure that calculates. | [`node site/tests/paper.mjs ADDRESS`](site/tests/paper.mjs) | All six figures gave the expected values. There were no page errors. | 22, Level 1 | An automated reader in Chrome. |
| Canvas opens a saved example with one question, without an engine. | [`node canvas/scripts/question-cdp.mjs ADDRESS FOLDER`](canvas/scripts/question-cdp.mjs) | 4 of 4 first visits passed: desktop and phone, light and dark. | 22, Level 1 | An automated visitor. No new user tried it. |

For the browser checks, serve the site or Canvas and give its address. They need Chrome. The two site checks also need Playwright.

<a id="phase-4-browser-checks"></a>

## Late changes, gaps and Unknown

| Claim | Result | Limit |
| --- | --- | --- |
| A late correction or withdrawal shows Unknown until the engine calculates again. | The inspector showed `Unhealthy`, `Unknown`, `Healthy`, `Unknown` and then a removal. The old value was under **Previous properties**. | The engine must still keep the window. |
| If a source reports a gap, a rule can give Unknown. | Each affected graph showed the gap. The result stayed `Unhealthy` while a reading supported it. Without a reading it was `Unknown`. | The source must report the gap. |
| An earlier revision keeps its reading and its rule. | The inspector showed the original reading, the rule and the time of the later withdrawal. | The time is the capture time. |

The check uses one recorded Azure Monitor measurement at 35 times, a local engine and Chrome (13 December, Level 1). The part without the browser passed again on 22 December. Use Bash and the tools of the [earlier report](research/phase-3/README.md#reproduction).

```sh
d=$(mktemp -d)
npm ci --prefix canvas --ignore-scripts
npm install --prefix "$d/browser" --ignore-scripts --no-save playwright@1.65.2
NODE_PATH="$d/browser/node_modules" python3 -B research/release/measurement.py --pictures "$d/screens"
```

## Records from Azure and from a network

| Claim | Check | Result | Date and level | Limit |
| --- | --- | --- | --- | --- |
| Sattle gives the same health states as Azure when the rules are an input. | The [three steps](lab/health-model/README.md) for `cp1` and `cp4` | 47 of 47 signals, 29 entities and 27 edges are equal at both times. Three added faults each gave a difference (commands `mutate` and `verify` of [checkpoint.py](lab/health-model/checkpoint.py)). | 22, Level 1 | The states are the same at both times, and 38 signals are Healthy. The check does not include the Resource Health signals. It does not test if Sattle can find the rules. |
| A network reported traffic as forwarded, and also as dropped. | [`python3 -B research/phase-0/evidence/flow-counts.py`](research/phase-0/evidence/flow-counts.py) | 209 of 209 [selected reports](research/phase-0/observations.md#one-network-event-has-several-observers) had a dropped report within 10 ms. | 22, Level 2 | The two recordings are private, so a reader cannot repeat this. All reports are from one test client that a network rule blocks. Two reports can describe different packets. |

<a id="phase-5-decision"></a>

## The order and the blocked field study

| Claim | Check | Result | Date and level | Limit |
| --- | --- | --- | --- | --- |
| A shop accepted an order that was not in the database. | The [six steps](research/release/evaluation/queue/README.md#local-order-delivery-on-14-december-2026) | The shop answered 201. The queue had 0 waiting messages and 1 message without a receipt. The database had 0 orders. After the consumer resumed, the database had 1 order. | 14, Level 2 | One run and one order on one computer. The run used four public images. |
| The order experiment is a kit. Its graph agrees with the recorded table. | [`python3 -B research/release/evaluation/paused-order/test_paused_order.py`](research/release/evaluation/paused-order/README.md) | 14 of 14 tests passed. The graph has 0 differences from the recorded table at 4 moments. | 22, Level 2 | The tests use a program that gives the answers of Docker. The new script did not run with real containers. |
| No record connects a delivery to the stored document. Thus we stopped the study of an unfamiliar system before its first measurement. | [`python3 -B research/release/evaluation/queue/test_calibrate.py`](research/release/evaluation/queue/README.md#two-possible-insertion-histories) | 5 of 5 tests passed. Two different histories give the same records of the queue and the same documents. | 22, Level 2 | Synthetic records. There was no deployment and there is no score. |
| The score program for the study is ready. | [`python3 -B research/release/evaluation/test_score.py`](research/release/evaluation/README.md) | 18 of 18 tests passed. If evidence is missing, the program gives no result. | 22, Level 2 | It has no field data. |

The [protocol](research/phase-1/protocol.md#before-field-measurement) requires an instrument that can separate the two histories. We do not know if such an instrument exists for the unchanged sample.

## Canvas and the games

| Claim | Check | Result | Date and level | Limit |
| --- | --- | --- | --- | --- |
| The town archive accepts the correct rule and rejects an incorrect rule in each case. | The [archive check](engine/examples/rattle/README.md#check-the-town-archive) | 17 of 17 cases. In Chrome, all 38 activities passed in a clean copy of the files. | 15 and 22, Level 1 | We used known answers. No new player took part. |
| The original 17 cases operated on 15 December. | The [check of the original cases](engine/examples/rattle/README.md#check-the-original-cases) | 17 of 17 corrected rules passed at seven revisions each. | 15, Level 1 | We used known answers. The engine changed after this check. |
| The 3D pond shows which food an animal needs. | The [pond check](engine/examples/rattle/README.md#check-stillwater) | The food links agree with a separate calculation, also for a path of nine links. | 15, Level 1 | The pond is a simulation. No real pond supplied its values. |
| Canvas has a visual editor, a step debugger, the history and the records behind a link. | `npm --prefix canvas test` | 1,235 of 1,235 tests passed in 57 files. | 22, Level 2 | The number changes when a part of Canvas changes. |
| The views of Canvas are accessible. | `node canvas/scripts/a11y-cdp.mjs` | 0 violations in 45 checks. The keyboard checks passed. | 22, Level 2 | An automated check does not replace a person. |

<a id="research-graph"></a>

## Graphs that are not about cloud systems

| Claim | Check | Result | Date and level | Limit |
| --- | --- | --- | --- | --- |
| A new name for the subject does not change the result. | `python3 -B knowledge-graph/generality/check.py` | The same rules gave the same graph for [three subjects](knowledge-graph/GENERALITY.md). | 14, Level 1 | Two equal links between the same items become one link with two sources. |
| Each result keeps a connection to its records, also in a graph of our own research. | The [checks of the study](knowledge-graph/README.md#verify-the-results) | A separate calculation agreed with 3,971 elements and their sources in eight steps. A restart, a different sequence, a duplicate and a split group gave the same digest. The program for 19 more fault controls is not in Git. | 14, Level 2 | Three AI models answered as investigators on one computer. No new operator did the [exercise](knowledge-graph/README.md#independent-operator-exercise). |

## What has no result

- **Learning.** We do not know if a person learns from the games. One player could not find the first task in an earlier lesson, and we changed the lesson after that. Two automated visitors answered five questions correctly. They are not people.
- **An unfamiliar system.** We did not measure how well Sattle explains one.
- **The nearest systems.** We did not compare Sattle with them. The paper cites them.
- **Independent work.** No independent team has tested Sattle.

The checks do not show that Sattle is secure, that it is fast on a live system, or that an application gave a correct result.

## Reports and older records

- Research of 12 and 13 December: [the platform](research/phase-0/observations.md) and [the first engine](research/phase-0/runtime.md), [what a static rule can discover](research/phase-1/README.md), [one model and its faults](research/phase-2/README.md), and [one record from Azure Monitor to Canvas](research/phase-3/README.md)
- [The issue archive](archive/github/README.md): 214 issues and 663 comments. `python3 -B archive/github/verify.py` checks 219 files.
- [The evidence log of 15 December](https://github.com/abossard/sattle/blob/e202100/EVIDENCE.md): each older check with its details
