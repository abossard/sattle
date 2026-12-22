# Core paper

This is the appendix of the [paper](../README.md). It gives the definitions and the proofs for a program that calculates a graph from graphs and events, change by change.

The paper says rule. The core paper says projection or program. Its example is a registry of software packages. It does not describe one language. It states what each language for such programs must guarantee.

| # | Chapter | Contents |
| --- | --- | --- |
| 1 | [Problem and model](ch01-problem-and-model.md) | The question. Graph in, graph out, changes in, changes out. The claims, each with the result that proves it. |
| 2 | [Values and identity](ch02-values-and-identity.md) | Values, canonical form and a total order of values. The function `ι` that gives each item its ID. Links and representatives. |
| 3 | [Graphs, type graphs and revisions](ch03-graphs-type-graphs-revisions.md) | A graph as a finite set of facts. Type graph and conformance. Log and revisions. Arrangements of programs without a loop. |
| 4 | [One change algebra](ch04-one-change-algebra.md) | Weighted sets. When a weighted set is a graph. Patches, and the map from patches to weighted sets. |
| 5 | [Projections as functions on runs](ch05-projections-as-functions-on-runs.md) | Input state, run and change. The output from a full calculation. The output as changes, and readers that continue after a stop. |
| 6 | [Time](ch06-time.md) | Event time, arrival time and the clock as an input. Lateness. When a total over a time range stops changing. A fold over ordered windows, and an evaluation with a cutoff and a drain. |
| 7 | [Requirements on a projection language](ch07-requirements-on-a-projection-language.md) | R1 to R8 and the theorems that they give. The form of a conformance note. |
| 8 | [Derived results, limits, related work](ch08-derived-results-limits-related-work.md) | Lineage and support. Lifting along a map of nodes. The replacement of a program. Limits. Related work. |

- The [references](../references.md) explain the keys in brackets.
- The [conformance note](../../docs/gkql-conformance.md) compares GKQL with the requirements R1 to R8.
- The engine does not have the cutoff and the drain of chapter 6.
