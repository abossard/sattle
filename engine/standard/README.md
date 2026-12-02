# Follow a submission and correct its receiver

The trace for `submit-42` shows two calls from `web.submit`. One call goes to `queue.enqueue` and one goes to `audit.write`. The ingress receipt names `web` as the receiver. The project rule names `worker`. You can correct the receiver and check what the evidence says about the expected downstream call.

## Try it in Canvas

Make sure that Python 3, the .NET 11 SDK and Node.js for Canvas are installed. Run these commands from the repository root in separate terminals. The first command puts the standard projections, two project rules and nine synthetic records in a temporary directory. Published edits stay for as long as this example server runs.

```sh
python3 scripts/review-flow.py serve
```

```sh
npm --prefix canvas install
npm --prefix canvas run dev
```

Canvas connects to the submission replay on port 5085. To use a different port, give `--port` to the replay. Set `FLOW_REVIEW_PORT` to the same value when you start Canvas.

| Canvas chapter | Try it | Check the result |
| --- | --- | --- |
| [Follow one submission](http://localhost:5173/#guide=trace-submission) | Select each handoff in the guide. | Both arrows start at `web.submit`. The children are `queue.enqueue` and `audit.write`. The count of four calls, which is separate, has no individual span IDs. |
| [Find what the rules missed](http://localhost:5173/#guide=inspect-coverage) | Inspect **Receiver scope**, then the observed receiver and declared downstream role. | One eligible receiver in a sampled source. The receipt names `web`. The downstream declaration is `unverified`. |
| [Correct the receiver](http://localhost:5173/#guide=review-receiver) | Choose **Inspect receiver conflict → Review rule**. Set **Target** to `web` and choose **Preview change**. | The preview shows `conflict → mapped`. **Publish rule** applies the change. **Discard draft** keeps the published graph. |

From a conflict, follow **Derived from** to the coverage finding. Expand **BasedOn** in Inspector. The receipt at `trace/42/ingress` identifies the receiver. The worker call still needs its own receipt. Write down the current `coverage` revision. After you publish, you can use it to see the finding again.

To get the original finding after publication, open `/graphs/coverage/snapshot?revision=N` at the engine. Replace `N` with the revision that you wrote down. The revision selects the snapshot, also when two edits have the same logical time.

To make an exclusion, select an **observation finding** in `coverage`. Choose **Review rule** and then **Exclude with reason**. Enter the owner and the reason. Preview the eligible, excluded and supported-binding counts. An explicit exclusion can move an ambiguous item to `excluded`. The item stays in the eligible population. **Leave unresolved** closes the form before a draft is created.

**Bind observation** gives a classification. **Declare role** compares the named target with the receipt. To check who accepted the submission, use the receiver declaration.

If the finding shows a source reference, you can paste an assistant suggestion with the same `sourceRef`. When you apply it, it fills the role and target fields. You decide if you preview and publish.

## What a project owner supplies

| Question | Where to make the change | What the reader can inspect |
| --- | --- | --- |
| Which operations gave work to each other? | Send spans for a source, correlated counts or versioned claims to the [flow module](flows/definitions/sattle.flow.module.gkql.json). | Directed occurrences, shared patterns, cited lineage and unresolved parents. |
| What does my ontology explain? | Put the binding, declaration or exclusion of the project in the [rules table](coverage/sattle.coverage.rules.gkql.json). Select the source, the role and the time interval on the [coverage projection](coverage/sattle.coverage.coverage.gkql.json). | Each eligible item, each declaration, disagreements, exclusions and source limits at the selected revision. |
| When should health change? | Bind the metric and edit the [kiln policy](health/workshop.rating.gkql.json). Its [impact policy](health/workshop.impact.gkql.json) selects how each dependency affects its consumer. | The input window and the catalog revision for a transition, and both uses of the same instrument. |
| Did the work finish? | Match the submission and the terminal receipt on the [batch identity](health/workshop.progress.gkql.json). | Submission and completion for each task. |

## Replay coverage with an empty policy

This capture has one ingress receipt and one sampling report. With an empty rules table, expect one eligible receiver, one unmapped item and zero supported bindings. The scope reports `sampled`. The combined walkthrough adds the two declarations of the owner to this same evidence.

To get the counts, run `python3 scripts/review-flow.py empty`. To keep the output graphs, run the CLI directly.

```sh
dotnet run --project engine/src/Sattle.Cli -- replay "$PWD/engine/examples/coverage/capture" \
  --defs "$PWD/engine/standard/coverage" --space coverageReview --out /tmp/sattle-empty-coverage
```

Examine `coverage.final.snapshot.json` in the output directory. Each `BasedOn` edge links a finding to a receipt. Two receipts for the same source, item and role count one time in the eligible population. This is true also if they arrived at different times in the selected interval. In a record row contract, the reserved Text field `$recordKey` reads `payload.key` of the envelope. Coverage stores it as `receiptKey`. Because of this, distinct records can cite the same source reference.

To narrow the query, set parameters on the space binding of the coverage graph. For example, `"scopeSource": {"lit":"requests"}` and `"scopeRole": {"lit":"receiver"}` select ingress observations. The interval runs from `fromTime` (included) to `untilTime` (not included) in Unix milliseconds. Two adjacent complete reports can certify the full interval, also for a population of zero. A gap in the complete reports gives `partial`. An unavailable source or a named scope with no report gives `unknown`. The [source contract](../../paper/ch10-sources-and-adapters.md) defines which of the overlapping reports has precedence.

<a id="replay-the-kiln-health-policy"></a>

## Follow a kiln reading through a health policy

This synthetic capture has 30 local records, one chamber probe and two batches. Start the example on port 5086 from the repository root. It uses a temporary copy of the GKQL definitions.

```sh
python3 scripts/kiln-guide.py serve
```

| Open in Canvas | Try it | Check |
| --- | --- | --- |
| [Change when a reading expires](http://localhost:5173/#guide=kiln-policy) | Open the projection editor → **GKQL**. Change `freshness` from `2m` to `10m`. Choose **Check & store** and then **Preview**. | One rating changes. The latest chamber state is `No reading` in the published graph and `Ready` in the draft. Discard the draft. |
| [Trace one reading to two consumers](http://localhost:5173/#guide=kiln-impact) | At impact revision 2, inspect both `Uses` edges. | Both end at the same `Hot` probe. The firing line is `Hot` and the display is `Ready`. |
| [Prove a batch finished](http://localhost:5173/#guide=kiln-completion) | Compare progress revisions 1 and 2. Follow the `SupportedBy` edges of batch-A. | B finishes first. The completion of A stays `Unknown` until its own `cooled` receipt at 10:05:15 UTC. |

In a second terminal, replay the same readings against two entry policies.

```sh
python3 scripts/kiln-guide.py compare
```

| High windows required | First hot window UTC | Recovery window UTC | First stale window UTC |
| --- | --- | --- | --- |
| 2 | 10:01 | 10:06 | 10:09 |
| 4 | 10:03 | 10:06 | 10:09 |

Each timestamp is the start of the one-minute window that set the new state. Three low windows restore `Ready`. In a rating patch, `changedIn` identifies the evidence window. `cause.configurationVersion` identifies the policy revision. [Recorded input](health/capture/kiln.ndjson) · [Rating](health/workshop.rating.gkql.json) · [Consumer impact](health/workshop.impact.gkql.json) · [Batch completion](health/workshop.progress.gkql.json)

## Where this fits in the paper

The span key comes from canonical identity (Ch. 1). Joins, grouping and signed changes show why a late parent resolves a handoff. They also show why its retraction removes that support (Chs. 4–6). Chapter 9 connects source evidence, declarations of the owner and a retained graph revision in one worked example. The source contract decides what an empty result means (Ch. 10). Canvas reads and edits those definitions through the existing viewer and draft interfaces (Ch. 12). [Worked example](../../paper/ch09-evolution-evidence-provenance.md#worked-example--reviewing-a-receiver) · [Source contracts](../../paper/ch10-sources-and-adapters.md) · [Viewer](../../paper/ch12-outputs-documents-and-canvas.md)

Health belongs at the measurement-to-graph crossing (Ch. 7). A later reading in the same state does not change the crossing window. An admissible correction can move that window. The final state label stays the same. A graph that shows the window then revises its evidence. [Measurements and thresholds](../../paper/ch07-telemetry-plane.md)

## Design and verification plan

The deep-module principle of Ousterhout decides what the owner edits here. One row names a role and a target. The standard projection owns the joins, the counting and the conflict detection. In the terms of Normand, receipts and rules are data. Projection evaluation is a calculation. To receive input or to publish a draft is an action. The Karpathy-inspired coding guidelines gave information for the harness. Each step below has a counterexample that would show a wrong result. [Ousterhout](https://web.stanford.edu/~ouster/cgi-bin/book.php) · [Normand](https://www.manning.com/books/grokking-simplicity) · [Karpathy-inspired coding guidelines](https://github.com/multica-ai/andrej-karpathy-skills/blob/main/CLAUDE.md)

1. Give the owner one durable identity for an operation pattern and separate identities for its executions. Join only on correlation that the source gives. Replay shuffled arrivals, retries, duplicates, withdrawals, aggregates and late parents. Compare directed edges, source references and the closed-window digest. [Flow tests](../tests/Sattle.Tests/FlowDiscoveryTests.cs)
2. Count the scoped population before you apply project rules. Compute findings in both directions. Record the reporting limits of the source. Verify the five-item reconciliation, two sources, conflicting roles and a historical query after correction. [Coverage tests](../tests/Sattle.Tests/CoverageTests.cs)
3. Let the viewer read the findings and edit one small GKQL rule table. Keep evidence ingestion, draft replay and publication at their existing boundaries. Drive the form with an unrelated source. Then use a real engine to preview, to publish and to read the old revision. Compare the new graph with an independent CLI replay. [Form tests](../../canvas/tests/coverage-review.test.tsx) · [Live test](../../canvas/tests/engine/coverage-review.test.ts)
4. Keep project health decisions in definitions. Send the same recorded windows to two policies. Check exactly which transition moves. Verify expiry, dependency impact and terminal evidence by identity. [Health tests](../tests/Sattle.Tests/RatingPolicyTests.cs)

Run the acceptance harness from the repository root.

```sh
dotnet test engine/tests/Sattle.Tests --filter 'FullyQualifiedName~FlowDiscoveryTests|FullyQualifiedName~CoverageTests|FullyQualifiedName~RatingPolicyTests'
npm --prefix canvas test -- --project pure coverage-review.test.tsx engine-source.test.ts
npm --prefix canvas test -- --project engine tests/engine/coverage-review.test.ts
```

To keep published edits after you stop the example server, prepare a directory of your own. Serve its definitions. Run the commands from the repository root.

```sh
review_dir="$(mktemp -d)"
python3 scripts/review-flow.py prepare "$review_dir"
dotnet run --project engine/src/Sattle.Cli -- serve "$review_dir/capture" \
  --defs "$review_dir/definitions" --space flowReview --write-definitions --port 5085
```

The engine saves published rule changes under `$review_dir/definitions`. To read the saved result, give the same capture, definitions and space to `replay`.
