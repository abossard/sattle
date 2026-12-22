# A research graph in Sattle

This example makes graphs from our own research notes. Three AI models wrote the answers and the proposals in these notes.

- The three AI models answered as investigators. Their names here are Cedar, Maple and Pine. The [list of investigators](investigators.ndjson) gives each model.
- Sattle kept all 27 contributions, grouped nine proposals and calculated a report again in eight steps.
- Each investigator answered the same six questions. Each gave three correct definite answers and three justified Unknown answers. The three investigators have the same rank.
- Five open questions need the same check first: read the final store by a unique token. Each case needs its own observation.
- No new operator did the [exercise](#independent-operator-exercise).

The [evidence index](../EVIDENCE.md#research-graph) gives the level of the evidence and its limits. A [different check](GENERALITY.md) uses the same rules for a museum, a trading network and an infrastructure graph.

## Words in this example

- **Investigator:** an AI model that answered the questions.
- **Contribution:** one line that an investigator wrote. It is an answer or a proposal.
- **Proposal:** a possible failure of a system, with its symptom, its cause and a check.
- **Classification:** a decision that puts a proposal in a group and connects it to a question.
- **Reading:** a value for or against a claim.

## Run the example

Use the root of the repository in each terminal. The example uses local files and does not change Azure.
The checks used .NET 11, Python 3, Node.js and Chrome.

In the first terminal, prepare the study and start the engine.

```sh
dotnet build engine/src/Sattle.Cli -c Release
python3 -B knowledge-graph/prepare.py
study=.work/knowledge-graph/study
dotnet engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll serve "$study/capture" \
  --defs "$study/definitions" --space research --chunk 1 --lateness 0s --no-flush --port 5280 --read-only
```

In the second terminal, install the packages of Canvas one time. Then start Canvas.

```sh
npm ci --prefix canvas --no-audit --no-fund --prefer-offline
ENGINE_PORT=5280 VITE_CANVAS_EXAMPLES=off npm --prefix canvas run dev -- --host 127.0.0.1 --port 5281 --strictPort
```

Open [Canvas](http://127.0.0.1:5281/). Select `brief` in the **Graph** list.
The [report as Markdown](http://127.0.0.1:5280/graphs/brief/document) has the same results.
To stop, press `Ctrl+C` in each terminal.

## Follow a change

The document shows the last result of the engine. Select a graph to see the evidence. A click on a table cell does not select its source.

1. Select `support`, **Elements**, then **Threshold**. Use **Start** to go to the first time.
2. Go forward one point. Follow **Recorded · Threshold**, then **Recorded**.
3. Find `total`, `samples`, `source`, the rule `readingRecord` and the time of the later withdrawal.
4. Go back to `support` and select **Threshold**. Go forward one point.
5. At the third time, select cut 93. Follow **Control · Threshold**, then **Control**.
6. Go forward one point for the correction. Go forward again for the withdrawal.
7. Select **Recorded**. At the next time, compare cut 100 with cut 101. Select **Latest** to see the record again.

A cut identifies one point in the history of the inputs. One time can have more than one cut.
A record can arrive before Sattle publishes the change. At cut 94 the Inspector shows Unknown and the previous properties.

The cuts below apply to this replay. A different sequence of batches can change these numbers.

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

- The [original sample](../lab/collector/recordings/app-metrics.ndjson#L1) has a total of 2,401,268 for two observations. The mean is 1,200,634.
- The [test rule](definitions/research.facts.gkql.json#L27-L43) uses a minimum of 1,200,000.
- The control reading is not a real measurement. Its mean changes from 1,199,999 to 1,200,000.
- The replay simulates the clock, the changes and the withdrawals. The record keeps the time of the real measurement.
- A withdrawal at 10:06 is a later event when you look at the result at 10:02.

## Read the projections

Each graph has one projection in [definitions](definitions).

| Graph | Reads | Contents |
| --- | --- | --- |
| [archive](definitions/research.archive.gkql.json) | The records | The contributions, questions, readings, reviews and classifications |
| [facts](definitions/research.facts.gkql.json) | archive | One node for each observation and each assignment to a group |
| [support](definitions/research.support.gkql.json) | facts | The number of readings for and against each claim, and the result |
| [topics](definitions/research.topics.gkql.json) | archive, facts | The groups by pattern, cause, symptom, protection, difficulty and workload |
| [totals](definitions/research.totals.gkql.json) | facts, support | The counts for the two rankings |
| [comparison](definitions/research.comparison.gkql.json) | archive, totals | The rank of each investigator |
| [priorities](definitions/research.priorities.gkql.json) | totals | The rank of each type of check |
| [brief](definitions/research.brief.gkql.json) | All graphs except totals | The report |

These answers use the [classifications](classifications.ndjson) at the last step.
The counts apply to this sample only. A second copy of a proposal does not prove a cause.

| Question | Result | Graph to select |
| --- | --- | --- |
| Which failures occur in different workloads? | A system can accept a message before it stores the data. This occurs in order processing and in replication. A progress value can hide a missing write after a request or an event. | topics |
| What can work? | Different message identifiers can keep two orders apart. A write before a checkpoint can keep the output available. | topics |
| What is difficult to find? | A failed response can hide a commit. A successful read can hide the route. A checkpoint can hide a missing write. | topics |
| Which symptoms have a common cause? | No proposed cause has two different symptoms in this sample. Three proposals connect a successful send to a second use of a message identifier. | topics |
| Which causes can give the same signal? | Each of two causes can give a failed request. One is a lost connection before the commit. The other is a failed gateway policy before the forwarding. | topics |
| What do the readings support? | The last step gives two Yes, one No and ten Unknown results. | support |
| What remains open? | The response, the repeated documents and the forwarded packet do not prove their claims. The seven operational questions have no observations. | support |
| Which check applies to the most questions? | A read of the final store by token. It applies to the two order cases, the seat reservation, the gateway write and the event output. | priorities |
| Where do the investigators disagree? | They agree on each of the six questions. A test with one different answer gave two values. | comparison |
| Which experiment comes first? | Read the final store by token in each of the five cases. The [limit records](limits.ndjson) separate the limits of Azure, the observation, GKQL and Sattle. | brief |

To see the sources in Canvas:

- In `topics`, select **Elements**, then **Send succeeded**. Expand **Includes**. Three proposals ask two different questions.
- In `priorities`, select **Read the final store by token**. Follow the source in `totals` to the five questions.
- In `comparison`, select an investigator for the counts, or a question for its original answers.

## Decisions in this design

- **Keep the original text.** We tested four lines with the same key and different spelling, spaces or order of fields. The archive kept all four lines. Sorted fields without the text kept one.
- **Keep each reading as a separate record.** We added a reading for a claim and a reading against it. Then we withdrew both. Separate records gave the four correct states. A design that kept only the last decision gave two.
- **Keep the classification separate from the proposal.** Without one classification, the archive kept all 27 contributions and all nine proposals. The six answers and their scores did not change. The number of classified proposals of that investigator changed from three to two.
- **A classification is not evidence.** An answer of an investigator is also not evidence. A question without a current reading stays open.
- **The answer key does not change.** Later evidence can change a finding. It cannot change the question that each investigator received.
- **Count a question one time.** The score uses one answer for each investigator and question. The priorities count the different open questions for each type of check.
- **Put the facts in nodes before you count them.** An earlier rule first made one set from different types of rows. Its counts were correct, but the results had no links to their sources.

The [classifications](classifications.ndjson) connect the nine proposals to seven [operational questions](investigations.ndjson). These decisions can change.
The earlier [design](https://github.com/abossard/sattle/blob/e202100/knowledge-graph/DESIGN.md) and its [review](https://github.com/abossard/sattle/blob/e202100/knowledge-graph/REVIEW.md) give the details.

## Check the evidence

- The [protocol](PROTOCOL.md) gives the six common questions.
- The [queue check](../research/release/evaluation/queue/README.md#local-order-delivery-on-14-december-2026) supplies a complete count of zero documents.
- The recovery case uses the unique token of the question. The local count alone cannot identify that token.
- The comparison uses the answer key also when a step of the replay has no reading.
- The [submissions](submissions) keep the original words. A separate [review](assessment.ndjson) refers to the exact bytes of one line.
- If an investigator gives two different answers, the archive keeps both. The answers count as a disagreement and get no credit.

These public sources support the mechanisms in the proposals. They give no measurements for the nine proposals.

- [Microsoft Service Bus](https://learn.microsoft.com/en-us/azure/service-bus-messaging/duplicate-detection) includes scheduled messages in duplicate detection. A successful send can leave an order absent.
- [Connection resiliency](https://learn.microsoft.com/en-us/ef/core/miscellaneous/connection-resiliency#transaction-commit-failure-and-the-idempotency-issue) shows why the commit is uncertain after the loss of a connection.
- [Gateway traces](https://learn.microsoft.com/en-us/azure/api-management/api-management-howto-api-inspector) show the request, the backend and the response as different stages. Use a separate read to check the write.
- [Storage endpoints](https://learn.microsoft.com/en-us/azure/storage/common/storage-private-endpoints#dns-changes-for-private-endpoints) show how one name can lead to different addresses.
- [Storage replication](https://learn.microsoft.com/en-us/azure/storage/common/last-sync-time-get) leaves later writes uncertain at the secondary copy.
- [Event processing](https://learn.microsoft.com/en-us/azure/azure-functions/functions-reliable-event-processing) can move a checkpoint forward after an invocation that ends with an exception.

## Limits

- Each AI model had its own context on one computer. Only the instructions limited its inputs. The three models used the same file system.
- Maple shared its two other topics with Cedar or Pine.
- The study does not measure the general quality of a model. It does not show how frequently a failure occurs.
- The checks apply to this input format and to the eight steps.
- If an input file is damaged or missing, the preparation can stop.
- The checks do not include each possible change to the language or a live system in Azure.

## Verify the results

After the build, run these commands from the root of the repository.
The [main check](check.py) starts its own local servers and stops them.
The [separate calculation](expected.py) and the [document comparison](brief.py) read the original records without GKQL.

```sh
python3 -B knowledge-graph/generality/check.py
python3 -B knowledge-graph/check.py
```

For the [Chrome check](canvas.mjs), keep the two terminals of [Run the example](#run-the-example) open.
Run these commands in a third terminal. The pictures stay in `.work/knowledge-graph/browser`.

```sh
npm install --prefix .work/knowledge-graph/browser --no-save --no-package-lock --ignore-scripts --no-audit --no-fund --prefer-offline playwright@1.65.2
NODE_PATH="$PWD/.work/knowledge-graph/browser/node_modules" node knowledge-graph/canvas.mjs
```

- The main check compares each original, group, conclusion, count, rank, source and row of the report.
- It applies the patches and compares the snapshots at the same steps.
- The final digest must be the same after a restart, the opposite sequence, a second delivery and a split into two groups.
- The check must also find a patch with an incorrect previous value.
- A review included 19 control tests with faults in copies of the study. All 19 passed after a correction. The program for these tests is not in Git.

## Independent operator exercise

An automated check does not replace a person. Give a new operator only the open Canvas and these tasks.

1. Find the check that applies to the most open questions. Identify the five cases.
2. Find two causes of one symptom. Identify the observation that can show the difference.
3. Find the original processor reading, the rule, the conflict and the time of the later withdrawal.
4. Identify the evidence that comes from a control reading.

Record the first error, each time that you helped and the answers. Keep this result separate from the automated check.
