# Discover flows and show what the ontology missed

The local submission example follows two handoffs. It checks the receiver against a rule of the owner. The kiln example follows a temperature change through its consumers. It checks completion for the same batch. [Run the examples and tests](../engine/standard/README.md)

| Checked in the local checkout | Result |
| --- | --- |
| [Discover flows](http://localhost:5173/#guide=trace-submission) | Two parent–child handoffs for one submission. The count of four that is reported separately stays an aggregate. |
| [Inspect coverage](http://localhost:5173/#guide=inspect-coverage) | If you remove the rules, the receipt still gives one eligible receiver, one unmapped item and zero supported bindings. The source is sampled. |
| [Correct a receiver](http://localhost:5173/#guide=review-receiver) | If you publish the correction, the result is the same as an independent CLI replay. The old revision still shows the conflict. |
| [Edit health policy](http://localhost:5173/#guide=kiln-policy) | If you change the entry streak from two windows to four, the first hot window moves from 10:01 to 10:03 UTC. |

**The Azure capture has a different scope.** The projections of the project found two apps and four authored flows. Ten of twelve steps had a measurement. All four flow states were `Unknown`. When the flow declarations were removed, the two apps stayed and there were zero named flows. Its Kusto query filters and groups dependencies before import. The standard trace and role-coverage projections run in the separate submission exercise. [Azure flow projection](../lab/health-mirror/definitions/mirror.workloadFlows.gkql.json) · [Captured dependency query](../lab/health-mirror/projects/ahm-model-demo/request-dependencies.kql)

**Why endpoint scoring fails.** In a local replay, four authored flows matched four of five reference flow-to-app links. The required app class for *Submit a task* changed from web to MCP. This raised the score to five of five. The observed ingress was still web. “Requires” does not specify the receiving role and the downstream roles. [Example comparison](../lab/health-mirror/compare-discovery.py) · [Current gap projection](../lab/health-mirror/definitions/mirror.ontologyGaps.gkql.json)

| Question in Canvas | Evidence that answers it |
| --- | --- |
| Who received this submission? | The ingress identity of the request resolves to web. |
| Did web then call the tool server? | A linked call identifies the caller and the callee. If both apps appear in one journey, that call is not proved. |
| Did the task finish? | A completion event or a verified postcondition for the same task. An accepted submission proves only acceptance. |

## 1. Discover operations before anyone names the journey

The flow projection joins child spans to parents in the same source and trace. Each invocation has an occurrence ID for its source when the source supplies one. Recurring operation patterns have separate stable IDs. A pattern transition records the origin of its evidence. The origin is a correlated count, an inference rule or a declaration of the owner. [Flow discovery #148](https://github.com/abossard/sattle/issues/148) · [Discovery projection](../engine/standard/flows/definitions/sattle.flow.discover.gkql.json)

**Acceptance**

- For a parent span with two children, emit both directed parent–child edges. Siblings do not get an edge from their timestamps. Keep shared steps and branches visible.
- Two unrelated operations with matching names, timestamps or service classes must give zero observed handoffs. A suggested link identifies its rule and evidence. When the owner accepts it, the engine records the assertion of the owner.
- Keep the grain of the input. A counted operation stays a counted operation. An aggregate that is grouped by an explicitly correlated parent and child can support a pattern edge with a count. Neither result creates individual executions.
- Replay the same facts and rule version to the same closed event-time window. Shuffle admissible arrivals, deliver an event again or disable AI. The semantic IDs, edges and counts stay the same. Two distinct retry attempts stay distinct where the source identifies them.
- A missing parent gives an unresolved observation. A later admissible parent or a retraction updates that result and its lineage. The configured late-data policy handles events outside the window.

## 2. Make ontology coverage a native graph

Select a graph revision and a source, a role and an event-time window, such as receivers of requests in `[0,20)`. The projection selects receipts first. It counts each distinct `(source, item, role)` one time. Two receipt keys with times 10 and 11 give one eligible request and two receipts that you can examine. Canvas, the CLI and downstream projections read the same findings. [Ontology coverage #149](https://github.com/abossard/sattle/issues/149) · [Coverage fixtures](../engine/tests/Sattle.Tests/CoverageTests.cs)

**Acceptance**

- Inject a new operation into the adapter input with an empty project ontology. Its normalized observation must reach the master graph and appear as **unmapped**. Do the same with a new entity and a new relationship. A collector that is limited to known operation names fails this test. Report the limits of upstream sampling and filtering.
- Count each eligible item one time for each role. A fixture with two mapped, one unmapped, one ambiguous and one explicitly excluded item must show all five. Distinct targets for a single-valued role are ambiguous. Two rules that agree on one target are valid. Multiple memberships are valid where they are allowed.
- Show the reason, the owner and the effective rule revision for an exclusion. If you exclude an unmapped or ambiguous item, it moves into the excluded count. Its place in the eligible population and its zero supported bindings stay the same.
- Also check the reverse direction. A declared step without qualifying evidence is **unverified**. A declared receiver and an observed, incompatible receiver for the same step and scope are **in conflict**. A receiver and a downstream participant can both be correct.
- Report input completeness separately. Adjacent or overlapping complete reports for the same source and role can cover a whole window. A gap in those reports gives `partial`. A missing report or an unavailable source gives `unknown` for a named scope. Overlapping filtered or sampled reports keep those limits. A complete window with zero eligible items is known empty. [Source reporting intervals](../paper/ch10-sources-and-adapters.md#reporting-intervals-in-the-coverage-graph)
- Follow the `BasedOn` edges of a finding to its receipts, with each available source reference. Each declaration records how its target compares with each receipt. Multiple participants can have distinct supported bindings for the same eligible item. After a correction, you can still examine the earlier finding at its retained revision.

## 3. Review and correct a flow in Canvas

In the Inspector, open **Review rule** on a finding. The owner can do one of these actions:

- Leave the finding unresolved.
- Bind it.
- Correct its role or target.
- Record an exclusion with a reason.

**Preview change** compares a private draft with the published graph. Follow the finding to its receipt. Then publish or discard the draft from the open review. [Canvas review #150](https://github.com/abossard/sattle/issues/150) · [Review tests](../canvas/tests/coverage-review.test.tsx)

**Acceptance**

- Reproduce the *Submit a task* mutation. If you change a generic required class, the observed receiver coverage stays the same. If you declare MCP as the only receiver, it conflicts with the observed web ingress for that invocation. If you declare MCP as a downstream participant, both roles are allowed.
- If you correct the receiver, the conflict goes away and the source observation stays. If the evidence is only for web ingress, a proposed downstream MCP call stays unverified.
- An optional assistant suggestion gives a role, a target and a matching `sourceRef`. When you accept the suggestion, it fills the form. The owner previews the versioned rule and chooses **Publish rule**. The same review works with AI disabled.
- A preview stays open while the owner follows a receipt. After the owner publishes, the owner can close the Inspector. The publication then finishes. If you bind the rules input again, it updates the file that Canvas uses for the next review. After publication, Canvas and a new CLI replay agree on the findings and their evidence. [Live replay test](../canvas/tests/engine/coverage-review.test.ts)

## 4. Configure how evidence affects health

The kiln policy binds a metric series, entry and recovery thresholds, consecutive-window counts and a freshness limit. Its impact projection applies each dependency role to its consumer. Its progress projection compares terminal evidence with the batch identity. [Health policies #151](https://github.com/abossard/sattle/issues/151) · [Kiln policies](../engine/examples/kiln)

**Acceptance**

- For four consecutive breaching windows, if you change the entry count from two to four, the transition moves from the second window to the fourth. Recovery needs its own configured streak. Silence past the configured freshness limit gives the declared missing-data state. [Existing hysteresis replay](../scripts/compare-tutorial-health.mjs)
- A required and an optional dependency can reference the same app. A degraded app affects each consumer as its impact rule says. Both refer to the same observed metric.
- A successful request can satisfy the submission step. Completion needs terminal evidence for the same task. If another task finishes, the outcome of the first task stays unknown.
- Each state change identifies its input window and policy revision. Set the clock to 10:10. After silence, deliver admissible readings for 10:08 and 10:09. In either arrival order, `Ready` returns with `changedIn` at 10:08. [Health policy tests](../engine/tests/Sattle.Tests/HealthPolicyTests.cs)

## Where it belongs

| Layer | Responsibility |
| --- | --- |
| Adapter | Keep the source identity, the correlation, the event time, the aggregation grain and the available completeness information. |
| Engine and standard GKQL | Compute the versioned flow and coverage graphs, identities, retractions and lineage. Use the existing graph matching, set difference, drafts and hysteresis again. |
| Project ontology and rules | Name journeys, bind roles, declare legitimate exceptions, define success and choose impact policies. |
| Canvas | Examine and edit the results of the engine. A tree is an optional navigation view of the graph. |

The printshop fixture sends press tickets through its own adapter contract. It uses the same coverage projection and rules again. The coverage graph keeps each receipt together with the rule that reviewed it. The owner edits that rule through the draft interface of the engine. [Printshop fixture](../engine/tests/Sattle.Tests/CoverageTests.cs) · [Receiver example in the white paper](../paper/ch09-evolution-evidence-provenance.md#worked-example--reviewing-a-receiver) · [Draft interface](../engine/src/Sattle.Runtime/Drafts.cs)

## How to test the 80% ambition

Freeze the discovery rules before you open a new workload. Compare the first draft and the graph that the owner corrected with **typed transitions** that a person reviewed independently. The typed transitions include direction, role and supporting evidence. Report precision, recall, missed critical edges, unknown outcomes and the time to correct the draft. Score observed operations and named business flows separately.

For the captured demo, if you assign web to every named journey, four of five endpoint pairs already match. An 80% claim needs a stated denominator. It also needs a result that is better than that simple baseline on the same task. Test health policies separately on incident windows and recovery windows.
