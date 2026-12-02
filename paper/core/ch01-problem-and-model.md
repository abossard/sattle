# Ch. 1 Problem and model

**In short.**

- Many programs turn graphs into other graphs: summaries, reports, views. When the input changes a little, the output must change a little. The program must not compute everything again.
- The model: a program reads graphs, events and a clock, and gives a graph. Input comes as changes. Output goes out as changes.
- The question: what must a language for such programs guarantee? A program that runs change by change must give the from-scratch result, with work that stays near the change.
- The answer is eight requirements on the meaning of programs. It is not a language. Any language that meets the requirements qualifies. Its programs compose with the programs of any other language that meets the requirements and uses the same id function.
- The chapter named for a claim proves the claim.

```mermaid
flowchart LR
  S["sources<br/>graphs, events, clock"] -->|"changes"| A["program A"]
  A -->|"changes of graph A"| B["program B"]
  S -->|"changes"| B
  B -->|"changes of graph B"| O["readers<br/>add the changes up"]
  L["any language that<br/>meets R1 to R8"] -.-> A
  L -.-> B
```

**Question.** Programs compute graphs from graphs and events. What must be true of them, so that they run change by change, give the result of a full computation, and compose?

**What you can state at the end.** The problem. The model in plain words. The claims of the paper, with the chapter that proves each one. What the paper leaves out.

This chapter defines nothing. It names the concepts that Chapters 2 to 8 define, in the order of their definition.

**Running example.** A registry of software packages. The graph `Registry` has a node for each package. It has an edge `DependsOn` from a package to each package that it needs. Each download of a package is an event. A program computes the graph `Report`, with one node for each package. `Report` answers two questions:

- How many times did users download the package in the last hour?
- Which packages does it need, directly or through others?

## 1.1 The problem

XSLT uses rules to turn a document into another document. This paper asks the same for graphs, with one addition: the input changes all the time, and the output must follow. A package is published. A dependency is added. Ten thousand downloads arrive in a minute. If you compute `Report` from scratch after each of them, you repeat work that the change did not need. If you compute it change by change, you need a reason to believe that the result is the same.

Three things make this hard.

- Changes arrive in an order that must not matter. But a program can depend on the order without a statement of it.
- The output must be a graph again, so that another program can read it.
- Time enters twice: as the time an event happened and as the time it arrived. A total over an hour is only right when the events of that hour that arrive within the lateness are in.

## 1.2 The model

- **Values and ids** (Ch. 2). A value is a text, a number, a truth value, a list or an id. A program computes the id of a thing that it creates from a name and values of the data. So every program that uses the same name and values computes the same id.
- **Graphs** (Ch. 3). A graph is a finite set of facts. A fact is an id with its state. Each id has at most one state. A type graph says which shapes are allowed.
- **Changes** (Ch. 4). A change is a weighted set. It has rows with weight `+1` for what comes and `−1` for what goes. You can add changes in any order. A patch is the checked form of a change.
- **Runs** (Ch. 5). What a program reads at one moment is an input state. The sequence of input states is a run. A program has a meaning if its output depends only on the last input state. A reader adds up the output changes and holds the output.
- **Time** (Ch. 6). The clock is an input. An event carries the time that it happened and the time that it arrived. A row is late if it arrived more than a lateness after it happened. A keyed fold follows each key through windows of time with a small state machine. A policy row sets the numbers of the state machine, and carries the tick from which the policy holds. The fold gives a transition each time the shown state changes. The program reads a late row like any other row, and the late row revises what it reaches. An evaluation holds for each key only the windows within a cutoff. It keeps older windows in a drain. The drain is a store that the evaluation reads back when a row reaches an older window.
- **Requirements** (Ch. 7). A projection language is anything that gives each program an output on each run. The requirements R1 to R8 are statements about that output.

## 1.3 The claims

1. A sum of changes does not depend on order or grouping. Patches compose in order, and their inverses undo them. The map from patches to weighted sets respects application, composition and inverse. Between two graphs there is one patch without idle edits, and its weighted set is their difference (Ch. 4, Theorems 4.1, 4.4 to 4.6).
2. A reader that adds the output changes holds the output. It resumes from its position or from a copy (Ch. 5, Theorem 5.3).
3. Time:
   - From the end of a time range plus the lateness, every row of the range that enters is late. The on-time rows of the range can only be withdrawn. A total over the range, selected from there on, is first shown there, and a late row can replace it. A total over the on-time rows stays the same while no row is withdrawn (Ch. 6, Theorem 6.3, Corollary 6.6).
   - Assume that an event input has infinitely many rows for every pair of event time and arrival time. Then the bound cannot be lowered. At no clock beyond the start of the range plus the lateness is the set of late rows of the range fixed (Proposition 6.4).
   - A keyed fold over ordered windows reads the tick from which a policy holds from the policy row. This fold is a function of the last input state in any order of arrival (Proposition 6.7).
   - Take a run without late or withdrawn rows. Let the windows be made from the events of their range. Let no policy hold from before it enters. Then the fold gives each transition once, at the close of its window (Theorem 6.8).
   - An evaluation holds for each key the windows within a cutoff and puts older windows into a drain. If the drain returns what was put, the evaluation gives the same fold at every state. For windows made from the events of their range, it reads back from the drain only for a late row, a withdrawal or a policy that holds from before it enters (Theorem 6.10).
4. Take a language that meets R1 to R8. Then:
   - The output does not depend on the order of the input (Theorem 7.1).
   - Running change by change gives the from-scratch result (Theorem 7.3).
   - The work for a change reads only the state that the change touches (Theorems 7.4, 7.6).
   - Recursion ends (Theorem 7.5).
   - Programs compose, also programs of different languages (Theorem 7.7).
   - Ids come from rows (Propositions 7.8, 7.9).
5. Derived results:
   - Take a circuit of linear steps, joins and clock selections. An output row keeps its weight when the input is cut down to its lineage. The lineage is the input rows of the products that make the output row. The same holds after one grouping, if each output row reads only one of its groups, with the lineages of all rows of that group (Ch. 8, Theorem 8.2).
   - Lifting a graph along a map of its nodes keeps sums and composes (Proposition 8.5).
   - A program that gives a fact the clock at which it entered does not meet R1 (Proposition 8.8).

## 1.4 What the paper leaves out

- **A language.** The paper states what a language must guarantee. It names no syntax. A conformance note outside the paper shows if a concrete language meets R1 to R8 (Ch. 7, Section 7.6).
- **An engine.** A description outside the paper tells how a runtime stores and moves changes.
- **Measurements.** No statement of the paper rests on a measurement or a test.
- **Several writers of one graph.** Each graph has one program that computes it, or is a source graph that outside data fills.
