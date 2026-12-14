# A research graph in Sattle

- [Level 1] Sattle kept 27 original contributions, grouped nine proposals and recalculated a report through eight changes.
- [Level 2] Three investigators answered the same six questions. Each had three correct definite answers and three justified unknowns. They tied.
- [Level 3] Check the final store by a unique token first. Five open questions need this type of check. Each case needs its own observation.

[Level 1] The [generality audit](GENERALITY.md) also tested a museum, a trading network and an infrastructure graph.
The same rules worked for those three subjects after renaming.
Two independent citations with the same endpoints and type made one link with two sources.
Give each contribution its own entity if it needs its own identity.

## Run the example

[Level 1] Use the repository root in each terminal. The example uses local files and makes no Azure changes.
The checks used .NET 11, Python 3, Node.js and Chrome.

In the first terminal, prepare the study and start the engine.

```sh
dotnet build engine/src/Sattle.Cli -c Release
python3 -B knowledge-graph/prepare.py
study=.work/knowledge-graph/study
dotnet engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll serve "$study/capture" \
  --defs "$study/definitions" --space research --chunk 1 --lateness 0s --no-flush --port 5280 --read-only
```

In the second terminal, install the Canvas dependencies on the first run. Then start Canvas.

```sh
npm ci --prefix canvas --no-audit --no-fund --prefer-offline
ENGINE_PORT=5280 VITE_CANVAS_EXAMPLES=off npm --prefix canvas run dev -- --host 127.0.0.1 --port 5281 --strictPort
```

Open [Canvas](http://127.0.0.1:5281/). Select `brief` in the **Graph** list.
The [report as Markdown](http://127.0.0.1:5280/graphs/brief/document) has the same results.
To stop, press `Ctrl+C` in each terminal.

## Follow a change

[Level 1] The document shows the last result that the engine published.
Select a graph to inspect the evidence. A click on a table cell does not select its source.

1. Select `support`, **Elements**, then **Threshold**. Use **Start** to go to the first time.
2. Go forward one point. Follow **Recorded · Threshold**, then **Recorded**.
3. Inspect `total`, `samples`, `source`, the rule `readingRecord` and the later withdrawal time.
4. Return to `support` and select **Threshold**. Go forward one point.
5. At the third time, select cut 93. Follow **Control · Threshold**, then **Control**.
6. Go forward one point for the correction. Go forward again for the removal.
7. Select **Recorded**. At the next time, compare cut 100 with cut 101. Select **Latest** to see the restoration.

[Level 2] A cut identifies one point in the input history. One time can have more than one cut.
A receipt can arrive before Sattle publishes the change.
At cut 94 the inspector shows Unknown and the previous properties.

Cut 93 shows the published conflict.
Use the cuts below for this replay. Another batch order can change these numbers.

| Step | Cut | Change | For | Against | Result |
| --- | --- | --- | --- | --- | --- |
| 1 | 87 | No processor reading | 0 | 0 | Unknown |
| 2 | 90 | The recorded reading arrives late | 1 | 0 | Yes |
| 3 | 93 | A control reading disagrees | 1 | 1 | Conflict |
| 4 | 95 | The control reaches the threshold exactly | 2 | 0 | Yes |
| 5 | 98 | The source withdraws the control | 1 | 0 | Yes |
| 6 | 101 | The source withdraws the recording | 0 | 0 | Unknown |
| 7 | 103 | A classification changes | 0 | 0 | Unknown |
| 8 | 106 | The source restores the recording | 1 | 0 | Yes |

[Level 2] The [original sample](../lab/collector/recordings/app-metrics.ndjson#L1) has a total of 2,401,268 for two observations.
The mean is 1,200,634. The [test rule](definitions/research.facts.gkql.json#L27-L43) uses a minimum of 1,200,000.
The artificial control changes from 1,199,999 to 1,200,000.

The replay simulates the clock, changes and withdrawals. The original measurement time stays on the record.
A withdrawal at 10:06 is a later event when you inspect the result at 10:02.

## Read the projections

[Level 2] The [archive](definitions/research.archive.gkql.json) holds the originals, questions, readings, independent reviews and classifications.
The [facts](definitions/research.facts.gkql.json) keep each assignment and observation separate.
The [totals](definitions/research.totals.gkql.json) support the two rankings.
The [brief](definitions/research.brief.gkql.json) reads the graphs to make the document.

[Level 3] These answers use the [classification decisions](classifications.ndjson) at the last step.
The counts apply to this sample. A second copy of a proposal cannot prove a cause.

| Question | Result | Graph to select |
| --- | --- | --- |
| Which failures cross workloads? | Acceptance can precede storage in order processing and replication. Progress can hide a missing write after a request or an event. | [topics](definitions/research.topics.gkql.json) |
| What can work? | Separate message identifiers can keep different orders distinct. A write before a checkpoint can keep the output available. | topics |
| What is difficult to determine? | A failed response can hide a commit. A successful read can hide the route. A checkpoint can hide a missing write. | topics |
| Which symptoms share a cause? | No proposed cause has two distinct symptoms in this sample. Three proposals connect a successful send to message identifier reuse. | topics |
| Which causes can give the same signal? | A connection loss before commit and a gateway policy failure before forwarding can each give a failed request. | topics |
| What do the readings support? | The last step gives two Yes, one No and ten Unknown results. | [support](definitions/research.support.gkql.json) |
| What remains open? | The response, repeated documents and forwarded packet do not prove their claims. The seven operational questions lack observations. | support |
| Which check covers the most questions? | A read by token can distinguish the two order cases, the seat reservation, the gateway write and the event output. | [priorities](definitions/research.priorities.gkql.json) |
| Where do the investigators disagree? | Each common question has three investigators and one answer value. The test with a dissenter gave two values. | [comparison](definitions/research.comparison.gkql.json) |
| Which experiment comes first? | Test a read by token in each applicable case. Keep limits of Azure, observation, GKQL and Sattle separate in the [limit records](limits.ndjson). | brief |

[Level 1] In `topics`, select **Elements**, then **Send succeeded**. Expand **Includes**.
Three proposals ask two distinct questions.
In `priorities`, select **Read the final store by token**. Follow the source in `totals` to the five questions.
In `comparison`, select an investigator for the counts or a question for its original answers.

## Check the evidence

[Level 3] The [protocol](PROTOCOL.md) gives the six fixed questions.
The [queue check](../research/release/evaluation/queue/README.md#local-order-delivery-on-14-december-2026) supplies a complete empty count.
The recovery case uses the unique token match given in the question. The local count alone cannot identify that token.
The comparison uses the fixed answer key even when a reading is absent in the replay.

[Level 3] The [investigators](investigators.ndjson) used separate contexts on one computer.
The instructions limited their inputs. The investigators shared the file system.
The study used the assignment table. Maple shared its two other topics with Cedar or Pine.
There is no measure of general model quality or the prevalence of any failure.

- [Microsoft Service Bus](https://learn.microsoft.com/en-us/azure/service-bus-messaging/duplicate-detection) includes scheduled messages in duplicate detection. A successful send can leave an order absent.
- [Connection resiliency](https://learn.microsoft.com/en-us/ef/core/miscellaneous/connection-resiliency#transaction-commit-failure-and-the-idempotency-issue) shows why a lost connection can leave the commit uncertain.
- [Gateway traces](https://learn.microsoft.com/en-us/azure/api-management/api-management-howto-api-inspector) distinguish the request, backend and response stages. Check the write with a separate read.
- [Storage endpoints](https://learn.microsoft.com/en-us/azure/storage/common/storage-private-endpoints#dns-changes-for-private-endpoints) show how one name can lead to different addresses.
- [Storage replication](https://learn.microsoft.com/en-us/azure/storage/common/last-sync-time-get) leaves later writes uncertain at the secondary.
- [Event processing](https://learn.microsoft.com/en-us/azure/azure-functions/functions-reliable-event-processing) can advance a checkpoint after a completed invocation with an exception.

[Level 3] The sources support the mechanisms. They give no measurements for these nine proposals.
The cases keep the [original words](submissions) and a [separate review](assessment.ndjson).
A review refers to the exact bytes of one original line.
A disputed answer remains in the archive and counts toward disagreement. It gets no credit.

## Verify the results

[Level 2] After the build, run the following commands from the repository root.
The [main check](check.py) starts its own local servers and stops them.
The [separate calculation](expected.py) and [document comparison](brief.py) read the original records without GKQL.

```sh
python3 -B knowledge-graph/generality/check.py
python3 -B knowledge-graph/check.py
```

[Level 1] Keep the two terminals from **Run the example** open for the [Chrome check](canvas.mjs).
Run these commands in another terminal. The pictures stay under `.work/knowledge-graph/browser`.

```sh
npm install --prefix .work/knowledge-graph/browser --no-save --no-package-lock --ignore-scripts --no-audit --no-fund --prefer-offline playwright@1.65.2
NODE_PATH="$PWD/.work/knowledge-graph/browser/node_modules" node knowledge-graph/canvas.mjs
```

[Level 2] The checks compare each original, membership, conclusion, count, rank, source and report row.
They apply the patches and compare snapshots at the same steps.
The final digest must agree after restart, reversal of the first group, a second delivery and a split into two groups.
The check also rejects a false previous value. Refer to the [evidence](../EVIDENCE.md#research-graph) and [design review](REVIEW.md).

## Independent operator exercise

[Level 3] Give a new operator only the running Canvas and these tasks.

- Find the check that covers the most open questions. Identify the five cases.
- Find two causes of one symptom. Identify the observation that could distinguish the outcomes.
- Find the original processor reading, the rule, the conflict and the later withdrawal time.
- Identify the evidence that came from a test condition.

Record the first error, any assistance and the answers.
The [requirements](REQUIREMENTS.md) separate this result from the automated check.
The automated review supplies no result for a new human operator.
