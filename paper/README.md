# Sattle: a reproducible graph model of a cloud estate

This is a white paper. It defines how to build one graph model of everything a company runs in a cloud. The sources are incomplete and they disagree. The same recorded inputs always give the same model. The paper proves the properties that the model needs. It also reports what an early prototype measured on real data.

The reader must know mathematics: sets, relations, graphs, algebra and induction. The reader does not need to know cloud systems. Chapter 0 introduces every term.

## The problem

A company runs programs on rented computers. It must know what exists, what depends on what, how each part is doing, and what changed. Several systems hold this knowledge. Each system sees a part, uses its own names, reports late, and loses some of what it saw. A list that does not mention a thing does not prove that the thing is gone.

The company needs one model that

- is built from all these sources,
- holds structure and measurements together,
- and is **reproducible**: the same recorded inputs give the same model, so that a person can check an answer later.

## The idea

```mermaid
flowchart LR
  S["sources<br/>incomplete, late,<br/>inconsistent"] --> O["observations<br/>evidence, not facts"]
  O --> M["master graph<br/>all that was observed"]
  M --> L1["level 1<br/>services and<br/>their dependencies"]
  L1 --> L2["level 2<br/>a health model"]
  D["definitions<br/>types, naming rules,<br/>projections"] -.-> M
  D -.-> L1
  D -.-> L2
  classDef a fill:#4a3b6b,stroke:#c3b1e1,color:#ffffff
  classDef b fill:#1f4e79,stroke:#9cc3e6,color:#ffffff
  class S,O,D a
  class M,L1,L2 b
```

- **A graph with versions.** The model is a graph of entities and relationships. Every change of its structure makes a new version. You can reconstruct every version.
- **Evidence, not facts.** What a source reports is evidence. Rules decide what the graph holds. The graph keeps a record of what supports each element.
- **Levels of abstraction.** A *projection* computes a graph from the graph below it. It maps several nodes to one and lifts the edges with them. A dependency between two services is the lifted form of the calls between their running copies. A health model is such a level.
- **Two planes.** Structure has versions. Measurements are series over time and make no versions. The value of a measurement can change structure only through a threshold with memory. This limits how often the graph changes. A definition can also make structure depend on whether a measurement exists at all, without a threshold. The separation theorems name that second channel and limit it (Ch. 5, Theorem 5.3; Ch. 7, Theorem 7.1).
- **Definitions are data.** Types, naming rules and projections are graphs over a small fixed core. A new kind of entity or a new view does not need a new program.
- **Determinism.** The result is a function of the recorded inputs and the definitions. A step-by-step computation gives the same result as a computation from scratch, for every way to cut the input into batches.

## What is established

- **Canonical form and identity** (Ch. 1). Every value has one written form. The name of an entity in the model depends only on its key, not on time or state. When two names are for one entity, they merge. The result does not depend on the order of arrival.
- **Versions and changes** (Ch. 3, 4). Changes have inverses and compose. They map into a group of signed differences.
- **A typed definition language** (Ch. 2, 5). Checking is decidable. Measurements can change structure only through the one declared crossing. Lifting edges to a higher level is a quotient. It keeps totals and composes across levels.
- **Step by step equals from scratch** (Ch. 6). Proved for every operator of the language, relative to two theorems from the literature. With it, replay determinism and independence of batching are proved under four stated premises.
- **Bounded change from measurements** (Ch. 7), **laws for editable views** (Ch. 8), **change of definitions and traceable support** (Ch. 9), **loss is never read as deletion** (Ch. 10), **storage laws from five properties of a store** (Ch. 11).

Of the 114 numbered statements, 96 are proved in full, 2 are proved relative to a cited theorem, and 9 are proved under a named premise about a program or an outside system. 7 are properties of the prototype that are tested and not proved. Two were false as first stated, and the paper restates them (Theorems 5.3 and 7.1). No machine checked a proof. The list is in [inventory.md](inventory.md).

## What was measured

All figures are from an early prototype on one laptop-class machine. They are early evidence and not final results (see "What is open").

- **Real data, end to end.** The test replayed two recordings of one small cluster with a demonstration shop. One recording is 95 minutes long with 245,345 records. The other is 17 minutes long with 160,300 records. The second gives a master graph of 48,201 entities and 5,828 relationships. From it the projections compute a health model of 11 components. One of them, a database, crossed a threshold. The model marks it as unhealthy. It also marks the two services that depend on it, and the shop as a whole, as unhealthy. It marks the other 7 as healthy. The program has no knowledge of health. It is all definitions.
- **Reproducibility.** Each recording gives one fingerprint of the whole result. The fingerprint is the same if you replay record by record, in batches of 50, or in batches of 100,000.
- **Against an independent implementation.** A second, simple implementation was written from the definitions of this paper. The test used 149 generated cases in 32 scenarios, with every way of cutting the input and with reordering inside a batch. In all cases, the step-by-step result of the prototype equals the from-scratch result of the simple implementation. The first run of this test found defects in seven behaviors of the prototype. The authors then corrected them.
- **Speed and size, at the scale of the lab.** Each test had ten runs on a machine that was busy with other work. In 99 of 100 cases, the graph shows a record within 1.11 ms in memory and 23.5 ms with a file database. The target is 2 seconds. The system assembles a view of 10,000 elements with their series in 29.5 ms. The target is 100 ms. A restart after 4.1 hours of input takes 7.4 s with a saved snapshot of the state and 17.4 s without. The target is 60 s. The graph structure of 750,000 entities and 2.5 million relationships takes 337 MB.
- **A viewer.** A browser application shows the graphs, the levels, what each element of a level stands for below it, and the health states. A user can also edit definitions in it.

## What is open

Chapter 0 states the status of each of the three goals of Phase 1. Chapter 15 lists every limit with its reason. In short:

- **Expressiveness is not yet stated.** The paper does not say which class of transformations the language can express and which it cannot express.
- **Efficiency at the target scale is not shown.** The paper does not state the budgets for each node, edge and measurement. No one measured at one million nodes.
- **Storage and evidence are narrow.** The tests used two simple stores. A cloud database was tested only on a local emulator. The health model rests on one workload of one cluster that no longer exists.
- **Retention of measurements** is a setting of the running engine. It is not yet a declaration in the definitions.

## How to read

Start with Chapter 1 of the [core paper](core/README.md). It replaces the old chapters 0, 1, 3, 4, 6 and 15.

For a worked example, follow a request through two calls. Compare its ingress receipt with the declared receiver. The example uses separate keys for a call and an operation. It uses a retained graph revision for the original finding. It uses a source report to read the coverage count. [Identity](core/ch02-values-and-identity.md#22-ids) · [Reviewing a receiver](ch09-evolution-evidence-provenance.md#worked-example--reviewing-a-receiver) · [Run the example](../engine/standard/README.md)

| Ch. | Title | In one line |
|---|---|---|
| 0 | [Problem and model, core Ch. 1](core/ch01-problem-and-model.md) | replaced by the core paper |
| 1 | [Values and identity, core Ch. 2](core/ch02-values-and-identity.md) | replaced by the core paper |
| 2 | [Types as graphs](ch02-ontologies-as-type-graphs.md) | definitions are graphs over a small fixed core |
| 3 | [Graphs, type graphs and revisions, core Ch. 3](core/ch03-graphs-type-graphs-revisions.md) | replaced by the core paper |
| 4 | [One change algebra, core Ch. 4](core/ch04-one-change-algebra.md) | replaced by the core paper |
| 5 | [Projection language](ch05-projection-language.md) | how a graph is computed from graphs; levels |
| 6 | [Projections as functions on runs, core Ch. 5](core/ch05-projections-as-functions-on-runs.md); [requirements, core Ch. 7](core/ch07-requirements-on-a-projection-language.md) | replaced by the core paper |
| 7 | [Measurements](ch07-telemetry-plane.md) | series over time; the threshold; the health model |
| 8 | [Editable views](ch08-sync-direction-and-bidirectional-consistency.md) | when an edit of a view may flow back |
| 9 | [Changing definitions, evidence](ch09-evolution-evidence-provenance.md) | replay after a change; what supports an element |
| 10 | [Sources](ch10-sources-and-adapters.md) | what sources promise; loss and coverage |
| 11 | [Storage](ch11-storage-and-scale.md) | what a store must guarantee; restart |
| 12 | [What a person sees](ch12-outputs-documents-and-canvas.md) | views, documents, the viewer |
| 13 | [Efficiency](ch13-performance.md) | targets and cost model |
| 14 | [Experiments](ch14-evaluation.md) | what was measured, and how |
| 15 | [Derived results, limits, related work, core Ch. 8](core/ch08-derived-results-limits-related-work.md) | replaced by the core paper |

- Symbols: [notation.md](notation.md). Terms: [glossary.md](glossary.md). Sources cited: [references.md](references.md).
- Software, and how to repeat the experiments: appendix [Artifact](appendix-artifact.md). It is the only place with names of programs, files and commands.
- Working documents that are not part of the paper: [inventory.md](inventory.md) (every numbered statement with its proof status) and the folder [research/](research/).

**State of the text.** This page and chapter 0 are in their final form. Chapters 1 to 15 hold the same content. They still have working labels, status notes and names of files and tests. The authors rewrite them to the form of chapter 0, one at a time. Until then, the key to their labels is in [research/00-working-status.md](research/00-working-status.md).
