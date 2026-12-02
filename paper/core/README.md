# Core paper

This is the reset of the paper (#2). It has eight chapters on a domain-neutral engine. The engine projects graphs to graphs, change by change. All eight chapters are written. The old chapters 0, 1, 3, 4, 6 and 15 are removed. The other old chapters in the parent folder stay.

## Aim

- Describe the concepts: a graph as data, input as changes, a projection from graphs and events to a graph, and output as changes.
- Use mathematics to state what a projection language must guarantee. Do not describe a language.
- Prove each statement in place, or cite it with its exact form.

```mermaid
flowchart LR
  S["Sources<br/>graphs, events, clock"] -->|changes| A["Program A"]
  A -->|"changes of graph A"| B["Program B"]
  S -->|changes| B
  B -->|"changes of graph B"| O["Readers<br/>add the changes up"]
  L["Any language that<br/>meets R1 to R8"] -.-> A
  L -.-> B
```

## Chapters

| # | Chapter | Contains | Replaces in the old text |
|---|---|---|---|
| 1 | [Problem and model](ch01-problem-and-model.md) | The question. Graph in, graph out, changes in, changes out. The claims, each with the result that proves it. | Old Ch. 0. |
| 2 | [Values and identity](ch02-values-and-identity.md) | Values, canonical form, a total order of values. The injective id function `ι`. Links and representatives. | Old Ch. 1. |
| 3 | [Graphs, type graphs and revisions](ch03-graphs-type-graphs-revisions.md) | A graph as a finite set of facts. Type graph and conformance, checked at the change. Log and revisions. Acyclic arrangements. | Old Ch. 3; old Ch. 2, Defs. 2.4 to 2.6 and Theorem 2.1. |
| 4 | [One change algebra](ch04-one-change-algebra.md) | Weighted sets and restriction. When a weighted set is a graph. Patches, and the map from patches to weighted sets. | Old Ch. 4. |
| 5 | [Projections as functions on runs](ch05-projections-as-functions-on-runs.md) | Input state, run, change. Meaning and from-scratch output. Output as changes, readers and how they resume. | Old Ch. 6, Defs. 6.1 to 6.5. |
| 6 | [Time](ch06-time.md) | Event time, arrival time, the clock as an input. Lateness per event input. Selection by the clock. When a total over a time range stops changing. A keyed fold over ordered windows, when its transitions appear, and an evaluation with a cutoff and a drain. | Old Ch. 6, Defs. 6.6 to 6.8; old Ch. 7, Defs. 7.5 and 7.6. |
| 7 | [Requirements on a projection language](ch07-requirements-on-a-projection-language.md) | R1 to R8, the theorems they give, the conformance note. | Old Ch. 5 and Ch. 6 as far as they define the language and its evaluation. |
| 8 | [Derived results, limits, related work](ch08-derived-results-limits-related-work.md) | Lineage and support. Lifting along a map of nodes. Replacing a program. Limits. Relation to incremental view maintenance, Datalog, graph transformation and XSLT. | Old Ch. 5, Props. 5.10 to 5.12; old Ch. 9, Theorems 9.1 to 9.7; old Ch. 15.1. |

## Rules for the text

- **Neutral.** Do not use health, cloud or cluster words. There is one running example: the package registry of Ch. 7.
- **Language-free.** Do not use syntax or a named operator. Name a step only by its class.
- **Solid.** Define a term before you use it. Do not use forward references. Use one representation of change. Prove a theorem in place, or cite it with its exact statement. A check, a test or a measurement is not a proof. Do not call it a theorem.
- **Plain.** Define each term once, in words that a reader without an engineering background can follow. Do not use file names, commits or measurements.

## Outside the paper

- **Conformance notes**, one for each language, in the form of Ch. 7 Section 7.6. The first is for gkql.
- **Engine note.** How the batches that the runtime moves map to the weighted sets of Ch. 4 (#155).
- **Use case reports.** A use case can need a concept that the paper does not have. Then extend the paper first, then the engine, then the use case.
- **Measurements.** Evidence of performance and scale.

## Defects of the old text to fix on reuse

- "Projection" is defined only through 18 named operators.
- Thm 6.1 is stated in a form that the text restricts for two operators.
- Prop 1.8 and Thm 6.2 cite each other.
- There are four representations of change, with no map between them.
- Thm 5.1, Def 5.19 and Def 6.9 still use a removed operator.
- There are two vocabularies for measurements, two for the late policy, and six symbols that each have two meanings.
