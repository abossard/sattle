# Sattle research charter

**Can we discover how an Azure workload works and how well it works from the evidence the platform exposes, using static rules alone?**

Reorganize Sattle around that question. Work as a principal investigator in distributed systems, incremental graph computation and observability with responsibility for the usability of the product. Preserve the ambition. Test it hard enough to find its limits. Prefer depth, simplicity and one convincing end-to-end example over more features.

This charter defines the project. The [plan](PLAN.md) sets the order of work. Check [status](STATUS.md) for the current scope before making changes.

## The experience we want

An operator deploys Sattle once into an existing Azure environment. Sattle discovers available sources, enables appropriate platform diagnostics and presents a continuously updated graph of resources, service dependencies, health, quality and latency. The operator can inspect how Sattle reached any conclusion and see what changes when an observation or a rule changes.

The applications have no knowledge of Sattle. Initial discovery and health evaluation require no application changes, Sattle-specific application instrumentation, manually drawn topology, workload-specific discovery rules, manual tuning or AI. The deployment may require a target scope, permissions and compatible infrastructure. Make those prerequisites and their costs explicit. Keep optional customization separate from the initial result.

Treat this experience as a hypothesis to evaluate. If it fails, identify precisely which conclusions remain possible, what information is missing and whether a generic deployment could collect it.

## The computational model

Sattle organizes observations into a graph. A projection is a rule that computes another graph. It can traverse relationships, resolve identities, correlate events, aggregate facts and lift relationships from individual instances to services. Its result can feed further projections.

Follow a change all the way through the system. A platform event changes the input, the engine incrementally updates affected graphs and consumers receive graph differences. An operator must be able to trace each result through the intermediate graphs, rule versions, time windows and source records that support it. Show what happens when supporting evidence expires, arrives late or is withdrawn.

The engine is intended for large, rapidly changing graphs. Measure that claim. Explain the general model independently of Azure, then use the Azure workload to demonstrate its value.

## The central scientific test

For each proposed conclusion, ask whether two different underlying workloads could produce the same available observations while the correct answers differ. Construct such pairs wherever possible. If they are indistinguishable, no deterministic rule over those observations can always choose correctly.

| Available evidence | Question still to resolve |
| --- | --- |
| An identity can access a database | Did it use that access during this interval? |
| Hubble observed a forwarded connection | Did the application respond successfully? |
| A producer and consumer use the same queue | Did this consumer process this particular message? |
| A pod is ready | Is the service delivering correct results to users? |
| Observations stopped arriving | Did traffic stop, did collection fail, or was evidence lost? |
| A network round trip was measured | What was the end-to-end latency experienced by the user? |

For each answer, identify the minimum evidence, assumptions, time resolution, rule, counterexample and conditions for retracting the result. Define quality and health in terms of explicit measurable outcomes and policies. Identify any business objective or threshold that requires human judgment.

Keep observations, deterministic derivations, plausible inferences, authored knowledge and unknowns distinguishable in the data and interface. Preserve the granularity of the source. Aggregate counts cannot establish the path of a particular request. Make gaps and conflicting evidence inspectable.

## Four ways into Sattle

### 1. The pitch

**Data + rules = an explainable view of your Azure workload.**

A newcomer should understand the problem, what Sattle discovers, why the evidence exists and what one generic deployment achieves within a minute. Use one concrete observation to show the path from an event to a dependency, a health change and its explanation.

Rewrite the README and public entry points around that story. Evaluate the existing narrative website, diagrams and walkthroughs. Keep the strongest material and give each concept one authoritative explanation. Let readers move from an example to the implementation and scientific qualifications when they need them.

### 2. The white paper

Write a rigorous, reproducible paper. Position the contribution against incremental view maintenance, [DBSP](https://arxiv.org/abs/2203.16684), differential computation, graph transformations, database provenance, temporal reasoning, dependency discovery and cloud observability. Cite primary research and identify exactly what Sattle contributes.

Define observations, identity, graph revisions, composable projections, traversals, aggregation, changes, provenance and event time. State assumptions for determinism, late data, corrections, retractions and equivalence to recomputation. Explain what can be proved about a transformation and what must be measured about the real workload.

Inspect the independence of the [reference evaluator](engine/tests/Sattle.Reference/) and [differential tests](engine/tests/Sattle.Differential/). Where they share the behavior under test, add an independent oracle. Use generated cases, metamorphic tests and adversarial sequences. Compare incremental execution with full recomputation at equivalent logical times under admissible reordering, duplicate delivery, different batch boundaries, recovery and window changes. Apply emitted differences to the prior graph and compare the result to the expected next graph. Preserve minimal failing cases.

Reconcile the proof inventory and benchmark claims against original artifacts. Reproduce relevant large-graph runs, including the million-node memory, CPU and window-close measurements. Publish the workload, versions, hardware, commands, run data and limits of the sample size. Distinguish proofs, measurements, conjectures, refutations and open questions in the [evidence index](EVIDENCE.md).

### 3. The playground

Make the real Sattle implementation production-ready and approachable. Canvas, tutorials, editor, dashboards and demonstrations must run against the same engine, graph definitions, execution semantics and protocols. Provide a local introduction that works from a clean checkout without Azure credentials or private captures.

Support visual exploration of source records, graphs, topology, health, performance and change over time. Let the user inspect lineage, author projections visually or through GKQL, validate edits, preview differences, tune policies, compare revisions and recover a previous definition.

Recover [Rattle in Sattle](paper/research/13-rattle-in-sattle.md) and the intent behind issue #6. Adapt the detective game to the current implementation. One case asks one concrete question. The learner submits an executable projection. Check the resulting graph against an independently established answer, then change the inputs. When the solution fails, show the first divergent revision and the evidence that explains it. Provide optional hints and teach genuine Sattle capabilities through each investigation.

Define measurable release criteria for correctness, recovery, performance, operational reliability, security, accessibility and ease of use. Report the criteria that remain unmet.

### 4. The demo

Deploy a complex, independently developed Azure sample unchanged. Evaluate the full [AKS Store Demo](https://github.com/Azure-Samples/aks-store-demo) first. Its order queue makes it possible to investigate whether accepting an order and processing it can be distinguished. Choose another sample only if it gives a materially better experiment.

Deploy Sattle separately through one generic deployment. Build on the existing [Azure lab](lab/README.md), azd, Bicep and collectors. Verify the actual capabilities and limits of Azure Resource Graph, Azure Monitor, Kubernetes, managed Prometheus, [AKS network observability and Hubble](https://learn.microsoft.com/en-us/azure/aks/container-network-observability-guide) and [Service Bus monitoring](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-metrics-azure-monitor) where applicable. Identify which signals already exist and which the deployment must enable.

Show the first usable graph and dashboard before customization. Record prerequisites, access, cost, time to first result and how to undo changes to the environment. Exclude hardcoded sample names, hidden mappings and application knowledge from the initial inference.

## Evaluate the demo independently

1. Pin the workload version. Establish ground truth separately using its source, manifests, controlled traffic, external probes and a timed record of faults and recovery. Keep these answers out of Sattle's input and rules.
2. Before evaluation, define the units, denominators, thresholds and success criteria. Freeze and hash the rule set and collection configuration. Keep later tuning in a separate run.
3. Exercise a slow or unavailable service, an idle permission, a stopped consumer while producers continue, resource replacement, lost observations and recovery. Record both expected outcomes and what actually happened.
4. Measure dependency precision and recall, health classification errors, detection and recovery delay, latency and quality errors where measurable, coverage, unknowns, traceability and collection and computation overhead. Report abstentions so that returning fewer answers cannot inflate apparent success.
5. Compare inventory alone, network observations alone and conventional resource health with the combined graph. Remove one observation source at a time and measure what changes.
6. Preserve failures, limitations and reproducible experiment instructions. A third party should be able to rerun the experiment and check the conclusions without relying on our interpretation.

## Verify approachability

Test whether a newcomer can explain Sattle, locate the research evidence, start the playground, solve a case, trace one conclusion, change a projection, deploy the demo and distinguish established results from open questions.

Check instructions from a clean checkout. Use executable examples, browser tests and observed usability sessions where available. Record which checks were automated and which involved actual newcomers. Derive examples, diagrams and walkthroughs from the same versioned inputs where practical.

**Success means an independent operator can discover something useful about an unfamiliar workload and inspect exactly why Sattle believes it, including what the evidence cannot establish.**
