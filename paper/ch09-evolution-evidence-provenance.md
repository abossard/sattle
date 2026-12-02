# Ch. 9 Changing definitions, evidence and provenance

**Question.** When the definitions change, what does the new output graph contain? For any element of a graph, which inputs and rules explain why it is there? How does the system keep observed events without a graph that grows without bound?

**What you can state at the end.** The system carries out a change of a definition. It evaluates the recorded inputs again under the new definition, and commits the difference as one patch. This is not always the result of an evaluation of the full history from scratch. The chapter says exactly when it is. Every version records the definitions that produced it, so the system can compute every version again. An element is present while its support is positive. For the operators that only combine rows, you can name the inputs that explain a fact, and the system reproduces the fact from them alone. The system can keep observed events as elements of the graph. A retention rule removes them after a fixed span of logical time.

This chapter uses commit records, causes and frontiers (Ch. 3), patches, `net` and signed deltas (Ch. 4), projections (Ch. 5), and the meaning of a projection and replay (Ch. 6).

**Running example.** The master graph of the shop keeps pods. Its first definition keeps the pods whose phase is `Running`. Later the definition changes to keep every pod whose phase is not `Failed`. A pod `p₁` that was reported once in phase `Pending` shows what can and cannot come back. Kubernetes also reports a warning about pod `api-7c9`. The system keeps it as evidence.

## 9.1 Three things change

- **Definitions** change: types, projections, graph spaces. Every version of an output records the definitions that it was computed under. A change of a projection produces the new output by an explicit transition.
- **Inputs** accumulate. The design keeps a bounded history of inputs for each element. It does not keep an archive of all events.
- **Facts** have reasons. Support, contribution and lineage say to which inputs and rules a fact owes its presence.

## 9.2 Definitions

**Definition 9.1 (definitions are pinned).** The frontier `φ_r` of every commit records `cfg`, the version of the catalog graph (Def. 2.1) that was in force (Def. 3.10). The cause of the commit names that version. So every version of an output names the exact definitions that produced it. The system can compute `G_r` again from those definitions and the recorded inputs (Theorem 9.6).

**Definition 9.2 (qualifying input, history of an element).** At commit `c_r` with cause inputs `I_r` and edit set `E_r`, an input in `I_r` *qualifies for element `k`* iff `k` is the key of an effective edit in `E_r`. An input that leaves graph data and structure unchanged qualifies for nothing, also when it changes telemetry. The **history** `H_r(k)` is the last `N` qualifying inputs of `k`, in the order of their processing, among the commits since `k` last appeared. `N` is the `retain` of the projection (Def. 5.1). When `k` disappears (an edit with `a = ⊥`), the system removes its history. A later element with the same key starts with an empty history. Histories belong to a projection. So an entity that two graphs share has a separate history in each. Every cause input of a commit qualifies for every key that the commit edits. So histories, and with them the result of a definition edit (Def. 9.4), depend on how inputs were grouped into commits. The output graph does not depend on this (Theorem 6.2).

*Example:* the warning about `api-7c9` creates an element `WarningEvent` and its relationship `About` to the pod (9.6). The input qualifies for those two keys. It does not qualify for the pod, whose state does not change. A measurement of the calls of the pod changes no graph data and qualifies for nothing.

**Definition 9.3 (retained set).** `R_r` is the union over keys `k` of `H_r(k)`. Each input is in it once, even if it is in several histories. The order of `R_r` is the order in which the system processed the inputs. It is not the order of the times that the sources gave.

**Definition 9.4 (definition edit, edit replay).** A *definition edit* changes the definitions of graph `g` from catalog version `c` to `c'`, and so replaces projection `P` by `P'`. The engine then does these steps:

1. It pauses ordinary processing of `g` and queues newly accepted inputs.
2. It keeps the previous output graph `G = G_h` for the carry and for the difference.
3. It replays `R_h` once, oldest to newest, through `P'`.
4. It lets the **carry policy** decide what happens to elements of `G` whose creating inputs are no longer in `R_h`.
5. It commits **one** patch, the net difference between `G` and the result, with `cfg = c'`. If the result equals `G`, it commits nothing and creates no version.
6. It keeps the existing histories and processes the queued inputs in the order in which it stored them.

**Definition 9.5 (replay result).** Let `Eval(P', R)` be the batch meaning (Def. 6.4) of `P'` on the integrated state of the ordered inputs `R`, starting from the empty state. The replay result is `Replay(P', G, R) = Eval(P', R) ⊕_γ Carry_γ(G, R)`. Here `Carry_γ(G, R)` depends on the carry policy `γ ∈ {keep, drop}` of the changed projection.

- `Carry_keep(G, R)` is the set of elements of `G` that `Eval(P', R)` does not produce, and none of whose *creating inputs* is in `R`. The creating inputs are the cause inputs of the commit at which the element last appeared.
- `Carry_drop(G, R)` is empty.
- `⊕` takes the union under the uniqueness rule, with `Eval` winning on equal keys.

The policy is a parameter of each projection. By default it is `drop`.

**Definition 9.6 (rebuild).** For a projection whose inputs are all graph ports, the **rebuild** of `P'` is `⟦P'⟧(χ(G_in))`: the batch meaning on the integrated state of the input graphs at the pinned frontier. A new projection computes this when it starts from graphs that exist.

**Definition 9.7 (support, contribution, withdrawal).** *Fragments* (Def. 6.4) produce a fact of the output graph. Each has a weight from a *contribution* (Def. 10.3). The contribution is the fragments that one record of a source causes, named by its contribution key. The **support** `σ(k)` is the sum of the weights. An element is present iff `σ(k) > 0` and a create fragment exists. A source can replace or withdraw a contribution (Kubernetes reports an object deleted, a person withdraws an authored row). This is a negative weight for exactly that contribution. The element remains iff other support remains. A withdrawal removes the contribution of the source. It does not remove all evidence for the entity.

A *commutative semiring* is a set with an addition and a multiplication. Each has a neutral element, and both are associative and commutative. Multiplication distributes over addition, and multiplication by 0 gives 0. The natural numbers are one.

**Definition 9.8 (provenance semiring).** Let `(K, +, ·, 0, 1)` be a commutative semiring. The evaluation of the positive operators (`Match`, `Filter`, `Map`, `Join`, `Union`) on inputs annotated with elements of `K` reads a join as `·`. It reads a union or the dropping of columns as `+`. A `Group` is not one of them: the row that it emits changes with the weights (Theorem 9.7(b)). Instances: `ℤ` (the weights of Ch. 4), `ℕ` (counting support, `σ`), `ℕ[X]` (polynomials whose variables are the ids of inputs) and the sets of input ids together with a least element (the lineage semiring of [green2007]). The **lineage** `L(f)` of a fact `f` is the set of input ids that occur in the `ℕ[X]` polynomial of `f`.

*Example:* a dependency `web → api` is the join of a call `c` with the two `Backs` facts `b₁` and `b₂` of its ends. Its polynomial is `c · b₁ · b₂`, and its lineage is `{c, b₁, b₂}`. If a second call `c'` gives the same dependency, the polynomial is `c·b₁·b₂ + c'·b₁·b₂`.

## 9.3 Theorems

**Theorem 9.1 (edit replay).** The result of a definition edit is a deterministic function of `(G, R_h, P', γ)`. The committed patch is `toPatch(χ(Replay(P', G, R_h)) − χ(G), G)`, and it is empty iff `Replay(P', G, R_h) = G`.

*Proof.* `R_h` is a function of the commit history (Theorem 9.4). `Eval` is a function of its ordered inputs (Theorem 6.3). Carry is a function of `G`, `R_h` and `γ`. Step 5 applies Theorem 4.8. Queued inputs enter after the edit, in the order in which the system stored them. They do not affect the replay. ∎

**Theorem 9.2 (an edit is not recomputation from scratch).** In general `Replay(P', G, R_h) ≠ Eval(P', full input history)`.

*Proof.* The running example. `P` keeps pods with `phase = "Running"`, and `P'` keeps pods with `phase ≠ "Failed"`. Input `i₁` is a pod `p₁` in phase `Pending`, and it is the only input of its commit. Under `P` it changes nothing. So it qualifies for no element, and the system does not retain it (Def. 9.2). Recomputation over the full history under `P'` creates `p₁`. `R_h` does not contain `i₁`, so `p₁` is absent after the replay. An input that the system missed does not gain an effect in the past. ∎

*A sufficient condition for equality.* Let `R_h` be a *sufficient subset* for `P'`, that is `Eval(P', R_h) = Eval(P', full history)`. Let the carry set be empty. Then the two are equal by definition. This holds when `R_h` is the full history. It also holds when `P'` keeps no state across inputs that an input that the system did not retain could have contributed to. "Has no effect on its own" is not enough. An input that the system did not retain can be the partner of a later join.

**Theorem 9.3 (rebuild is exact for projections that read graphs).** Take a projection whose inputs are all graph ports and whose operators are functions of the integrated input and the frontier. So it has no `Threshold`, whose state is a fold over the recorded sequence (Theorem 6.1). Then the rebuild of Def. 9.6 equals the output of a fresh projection `P'` started on the same input graphs, for any retention `N`. If `P' = P` (the same digest) and `G = ⟦P⟧(χ(G_in))`, the committed patch is empty.

*Proof.* The input state is the graph itself. It is fully available at a pinned frontier, so no input is missing. The result is the meaning on the integrated state (Def. 6.4, Theorem 6.1, Theorem 6.3). An edit that changes nothing gives the same meaning, so the same graph, so an empty net patch. ∎

*Consequence.* For views that read graphs and have no `Threshold`, rebuild is exact. It does not have the limit of Theorem 9.2. A view with a `Threshold` is different. A rebuild starts every key in `initial` and folds only the windows that the system still retains. So a state that windows behind the retained range entered is lost, even by an edit that changes nothing. The health signals of Ch. 7 (7.4) are such a view. The edit by full replay that the prototype has (9.5) does not have this limit, because it folds the whole recorded sequence. The limit of Theorem 9.2 is real only for ingestion projections whose input rows are no longer available. This paper therefore proposes rebuild for projections that read graphs and have no `Threshold`, and replay for all others. Under replay, an edit that changes nothing is not guaranteed to give an empty patch. A bounded history, or a property aggregated over inputs that the system no longer retains, can make `Eval(P, R_h) ⊕ Carry ≠ G`.

**Theorem 9.4 (evidence is a derived index of the log).** `H_r(k)` and `R_r` are functions of the commit records `c_1 … c_r` alone. One scan of the log can rebuild them. They do not have to be a source of truth.

*Proof.* Def. 9.2 uses only the cause inputs and the edited keys of each commit, both recorded in `c_j` (Def. 3.8), in commit order. Removal is an edit with `a = ⊥`. ∎

The bytes of an input are not part of the evidence. They stay in the log of inputs of the engine, under its own retention, named by the id of the input.

**Theorem 9.5 (support).** After an edit, an element of `G` remains iff its support under `P'` on the replayed inputs is positive and a create fragment exists for it (or the carry policy retains it). Otherwise it is removed. When the replayed inputs hold insertions only, this means: it remains iff at least one replayed input still produces it.

*Proof.* Present iff `σ(k) > 0` and a create fragment exists (Def. 9.7, Def. 6.4). The system evaluates `σ` on `R_h` under `P'`. Two inputs produced `k`, and only one still does. Then the support is `1` and `k` remains. If none does, `σ = 0` and `k` is removed unless the carry keeps it. A start from `G` does not by itself retain `k` (Def. 9.5). ∎

**Theorem 9.6 (definitions are pinned, the past can be computed again).** For every version `r`, `G_r` is a function of the recorded input sequence up to the frontier `φ_r` and of the definitions of the catalog at `φ_r.cfg`.

*Proof.* Theorem 6.3, with the definitions named by Def. 9.1. ∎

**Theorem 9.7 (lineage soundness).** Let `S` be an integrated input state, a family of Z-sets of rows and facts. Let `S|_L` be its restriction to a set `L` of input rows.
- (a) *Plans of positive operators.* Let `Q` be a composition of `Match`, `Filter`, `Map`, `Join` and `Union`. For every output row `f`, `Q(S)(f) = Σ_m c_m · Π_{x ∈ m} S(x)`. This is a sum over multisets `m` of input rows, finite at each `S`. The coefficients `c_m ∈ ℕ` depend on `Q` and `f` only. Let the lineage `L_S(f)` be the set of input rows that occur in a monomial that does not vanish at `S`. Then `Q(S|_L)(f) = Q(S)(f)` for every `L ⊇ L_S(f)`. In particular `f ∈ Q(S)` iff `f ∈ Q(S|_{L_S(f)})`.
- (b) *A per-key operator last.* Let `Q = h ∘ Q₀` with `Q₀` as in (a) and `h` a `Group` with any aggregates or a `Distinct`. Let `S` have no negative weight. For an output row `f` with key `κ`, let `L_S(f)` be the union of `L_S(x)` over the rows `x` of `Q₀(S)` with key `κ`. Then `Q(S|_L)(f) = Q(S)(f)` for every `L ⊇ L_S(f)`.
- (c) *`Threshold`.* The row of a key at a frontier is a function of the closed windows of its current episode (Def. 7.10). When you remove the windows of the key outside that episode, the row stays unchanged.

People have read the proof below. No program has checked it. The polynomial of (a) is the `ℕ[X]` provenance of [green2007]. The proof is direct and does not use a theorem of that paper. The theorem describes the design. The lineage of the prototype is the contributing rows of one step of one projection (9.5). This is (a) or (b) for one step. Nothing in the prototype depends on more.

*Proof.* (a) One application of each operator has the stated form: `Filter(a)(f) = [φ(f)] · a(f)`; `Map(a)(f) = Σ_{x : map(x) = f} a(x)`; `Union(a, b)(f) = a(f) + b(f)`; `Join(a, b)(f) = a(f_left) · b(f_right)` when the join condition holds on `f` and `0` otherwise; a node pattern of `Match` is a `Filter` on entity facts and an edge pattern a `Join` of a relationship fact with its endpoint facts, followed by a `Map` to the binding row (Def. 6.3). Sums of products with coefficients in `ℕ` are closed under substitution, so by induction on the plan `Q` has the form; the sums are finite because `S` has finite support. Let `L ⊇ L_S(f)`. A monomial that does not vanish at `S` has all its rows in `L_S(f) ⊆ L`, where `S|_L` agrees with `S`, so it keeps its value. A monomial that vanishes at `S` holds a row `x` with `S(x) = 0`, and `S|_L(x) = 0`, so it vanishes at `S|_L`. The two sums are equal. (b) Let `a = Q₀(S)` and `a' = Q₀(S|_L)`. The weight `h(a)(f)` depends only on `a` restricted to the rows with key `κ` (the per-key case of Theorem 6.1). For a row `x` of key `κ` with `a(x) ≠ 0`, `L ⊇ L_S(x)` and (a) give `a'(x) = a(x)`. For a row `y` of key `κ` with `a(y) = 0`: `S` and the coefficients are non-negative, so every monomial of `y` vanishes at `S`, hence at `S|_L`, and `a'(y) = 0`. So `a` and `a'` agree on the key, and `h` gives `f` the same weight. (c) By Def. 7.10 the state of a key is the fold over the windows of its current episode from `initial`, and the key has a row iff it has a window in the look-back. The current episode contains the newest window of the key. Removing earlier episodes changes neither the fold nor the newest window, and it opens no gap inside the episode, since an episode is delimited by the gaps between consecutive windows. ∎

*Why the conditions are needed.*

- *A `Group` in the middle.* Rows `r₁ = (k₁)`, `r₂ = (k₂)`, `r₃ = (k₂)`. Plan: `g = S | summarize n = count() by k`; `one = g | where n == 1 | project tag = "x"`; `two = S | where row is r₂ | project tag = "x"`; `f` is the row of `union one, two | summarize m = count() by tag`. On `S`: `g = {(k₁, 1), (k₂, 2)}`, the union has `x` with weight 2, and `f = (x, 2)`. The contributing rows of `f` are `r₁` (through `one`) and `r₂` (through `two`). On `S` restricted to `{r₁, r₂}`: `g = {(k₁, 1), (k₂, 1)}`, the union has weight 3, and the output is `(x, 3)`. So `f` is not in the result on its own lineage. When you restrict the input of a `Group`, you create rows that were not there, and an operator after it sees them. Hence (b) asks for the per-key operator to come last.
- *`Threshold` and the run that decided.* A key enters `high` by three windows at or above `above`. It stays `high` through later windows inside the band, and the three windows have left the look-back. Restricted to those three windows, the key has no window in the look-back and no row. Hence (c) names the episode, not the run.
- *Negative weights in (b).* Rows `x₁` with weight `+1` and `x₂` with weight `−1` map to one row `y` of key `κ`, and `x₃` maps to `z` of key `κ`; `f = (κ, count 1)` and `L_S(f) = {x₃}`. For `L = {x₃, x₁} ⊇ L_S(f)` the count is 2.

**Proposition 9.8 (cost of evidence).** The entries of the histories of a graph number at most `N · |dom G|`. The system does not store provenance polynomials. It answers a question about lineage from the history (the last `N` qualifying inputs for each element). Beyond the history, it replays the log of inputs through the pinned definitions (Theorem 9.6).

*Proof.* The bound is Def. 9.2: at most `N` entries for each key. ∎ Lineage by replay is a design. It is not built and not tested.

## 9.4 Provenance record and the history of an element

**Definition 9.9 (provenance record).** For each emitted fact, the design answers these questions from the commit record and the history:

- Which inputs caused its latest change (the cause)?
- Which rule governs the sink (Ch. 5)?
- Which facts are upstream (graph, key, version), read through `gin` of the frontier?
- What is the lineage of Def. 9.8? The design answers this on demand.

The cause, the rule and the pinned upstream versions show that an element of one graph stands for an element of another. `Correspondence` stays the explicit link of `sync` rules (Ch. 8).

A reader asks for the history of an element with `History(g, k)`. The answer is the ordered `H(k)` with, for each entry, the id of the input, the version of the commit and the rule. It is a function of the log (Theorem 9.4).

## 9.5 Definition edits, releases and preview in the prototype

**Definition 9.10 (release).** Every committed version of the catalog that changes a module creates a release. The digest of the module names it (Def. 2.8), with the digest that it replaces. The engine lists the releases oldest first. The facts of a release never change. The difference of two releases is a patch on the catalog graph. Its before-states come from one release and its after-states from the other. Ids are path ids (Def. 2.3), which contain the name. A rename appears as a changed property only when the text marks it `was <old name>`. Otherwise it appears as a removal and an addition. **Restore** applies a patch to a draft. The patch goes from the current facts of the draft for a module to the facts of a release. It is an ordinary draft patch, and its inverse undoes it (Ch. 4, Prop. 4.10).

**Proposition 9.9 (releases).** (a) A restore of release `ρ` followed by a commit gives a module whose digest equals the digest of `ρ`. (b) The difference of releases `ρ₁, ρ₂` equals, on the facts of the module, `toPatch(χ(ρ₂) − χ(ρ₁), ρ₁)` (Def. 4.9, with `ρ₁` as the base).

A test covers part (a) on one example: the original digest comes back, and the list holds three releases. Part (b) follows from Theorem 4.8 in outline. The test checks one changed property. The proposition counts as tested.

**Definition 9.11 (bounded preview).** `Preview(D, n)` evaluates a draft `D` without committing it. A fresh engine, with stores of its own in memory, replays the first `n` retained input rows in order (by default 500,000, at most 5,000,000) through the definitions of the draft. It returns the messages of the checker, counts for each graph, a digest, and on request the graphs and their measurements. The answer states how much it covered: the rows read, the rows retained, whether the preview is *complete*, and the logical time. It gives the difference against the live output iff `n` covers all retained rows.

**Proposition 9.10 (preview).** (a) `Preview` changes nothing observable on the live engine: the digest of the state, the number of the last event and the heads of the graphs are unchanged. (b) A complete preview computes `Eval(P', R)` for the full retained input `R`, which is the result of the activation that a commit would perform if no input arrives in between (Theorem 6.3). (c) An incomplete preview is not comparable with the live output and carries no difference.

Tests cover parts (a) and (c) on examples. Part (b) holds for the full replay of the prototype (9.5). It does not hold for Def. 9.4 with a carry. It follows from Theorem 6.3 in outline. No test covers it: no test compares the difference that a preview gives with the patch of the commit that follows. The proposition counts as tested.

**What a definition edit does in the prototype.** The prototype replays the full retained log on a fresh engine and takes the difference against the previous output. So it computes `Eval(P', full history)`, which is the sufficient condition of Theorem 9.2. A test checks that the result equals a fresh engine fed the same inputs under the new definition. The gap of Theorem 9.2 does not arise as long as the system retains the whole log. It would arise with a bounded history. The only bound of the prototype is 40 million input rows for each space. Nobody examined what an edit does beyond it. The same replay computes dependent graphs again. So the prototype does not distinguish replay for row inputs from rebuild for graph inputs (Def. 9.6). An edit that changes nothing creates no version.

**Lineage in the prototype.** For an emitted element, the engine answers with the sink, the rule, the chain of operators and its sources.

- For an element emitted row by row from a `Match`, the answer is **complete**. It gives the sources of every row that supports the element, in pages, with the number of distinct sources and of supporting rows. So a lifted edge (Ch. 5, 5.8) names every edge of its fibre, both end nodes and both images, each with its role.
- For an element emitted from a `Group` without windows, the answer is complete also. It names every input row of the group. An edge that `group by` writes names every lower edge and node that it is made of.
- The answer is partial for an element emitted from a windowed `Group`, a `Rollup`, a `Threshold` or a `Series`, and for rows that the system reduced to plain values before the emit. It holds the elements of the group key only and is marked incomplete.
- The projections of the prototype emit nodes and edges row by row and put counts on them by an update. So their nodes and edges are complete.
- The engine answers a reverse question also: of which elements of other graphs an element is a part. It names graphs that read the element through a windowed aggregate, and there the answer is incomplete.

Tests cover these cases:

- A lifted capability edge names the service edge, the services and the capabilities that it is made of.
- A group node names every service.
- An edge that stands for two parallel edges names both, and the pages give the same list.
- A lower element names the higher elements that it is part of.
- An edge emitted from a group names both pod calls of each service dependency. These are the same elements as the row-by-row emit, forward and reverse.
- An unknown element is reported as unknown in both directions.

This is lineage at the sink for one step of one projection. It is not the `ℕ[X]` lineage of Theorem 9.7 across a stack of graphs. A reader follows it level by level.

## 9.6 Evidence elements

The word evidence has three meanings in this paper. The third is a `DependencyEvidence` element of the workload model (Ch. 7, 7.4). It is a derived element that records how the system found a dependency. The other two are these:

- The *history* of Def. 9.2 is an index of retained inputs for each element, inside the engine. It is not built.
- An **evidence element** is a graph element that stands for one observed event and has an edge to what the event concerns. It is built. It is ordinary graph data: it has an identity, a type, properties and versions, and any projection can match it.

**Definition 9.12 (evidence element).** Let `ε` be a source event with a delivery key (Def. 10.2) and a subject element `x` of the master or of a derived graph. An evidence element for `ε` is an entity `e_ε`. Its identity comes from the delivery key (or from a stable id inside the event). Its properties are the fields of the event that a rule keeps. It comes together with a relationship `e_ε → x` (`Concerns`, `About`, `EvidenceFor`). A projection can also keep only the count of such events as telemetry on `x` (Ch. 7). The two forms are independent. The prototype keeps both for Kubernetes warnings and for the log of management actions of Azure.

*Example:* the warning about `api-7c9` becomes an entity `WarningEvent` with the reason and message of the warning. It also gets a relationship `About` to the pod.

**Proposition 9.11 (evidence elements are idempotent and can be withdrawn).** A second delivery of `ε` with the same delivery key leaves the graph unchanged (Theorem 10.1). The withdrawal of the source record withdraws `e_ε` and its edge when no other contribution supports them (Theorem 10.2).

It follows from Theorems 10.1 and 10.2 for ingestion rules. No test delivers one evidence event twice. A test covers withdrawal by age (Proposition 5.9). No test covers withdrawal because a source retracts a record. The proposition counts as tested.

The evidence elements that exist (Ch. 10, 10.6 gives the counts):

- `ActivityEvent`, an action on an Azure resource from the log of management actions. The system reads it both from the interface of Azure for past actions and from its stream of diagnostic records. It has `Concerns` to the resource. The comparison of the id of the resource ignores upper and lower case.
- `WarningEvent`, a Kubernetes event of type `Warning`, with `About` to its pod. The system leaves out events of type `Normal`.
- `AuditEvent`, a completed request to the Kubernetes interface that changes something, as the audit log of the cluster reports it. The rule leaves out renewals of leases. It has no relationship to a subject. So it is an event kept as an element. It is not an evidence element in the sense of Def. 9.12.
- In the workload graph, a `DependencyEvidence` element for each dependency and each way that the system found it. Its lineage names the master facts that it came from (Ch. 7, 7.4).

*Measured.* The two real recordings (Ch. 14) are the 95-minute one and the 17-minute one. In them, events kept as elements are 14,622 of 15,154 and 47,598 of 48,201 entities of the master graph. Of them, 4,135 and 5,354 are evidence elements with a subject (activity events and warnings). The rest are audit events. This follows from the keeping of events as elements. The size of the master graph follows the rate of events, not the size of the estate. The figure of Ch. 11 for the graph held in memory (337 MB for 750,000 entities and 2.5 million relationships) is for a different mix of elements. It says nothing about evidence elements.

**Retention.** Each of the three evidence rules of the definitions of the shop reads its rows through `| where time > ago(24h)`. So an evidence element stays while the logical frontier is less than its event time plus 24 hours. The system then retracts it like any element whose support is gone (Def. 5.15, Proposition 5.9). Nothing in the engine knows about evidence. The age is text in the definition, and the operator is general. The retained state is a function of the frontier, so it does not depend on the size of the batches.

The table shows what the age does to the master graph. It uses the same recording, with only the age replaced in a copy of the definitions. The measurement is on an earlier state of the prototype. In that state, one activity event could get two identities (Ch. 10, 10.6), so its counts of evidence are higher than those above. Also in that state, meters were not elements of the master graph, so its other entities are fewer (456 and 491 against 532 and 603, the difference being the 76 and 112 meters).

| Recording | Age | Entities of the master graph | Evidence elements |
|---|---|---|---|
| 95 minutes (5,679 s) | 24 h | 15,819 | 15,363 |
| | 10 min | 456 | 0 |
| | 2 min | 456 | 0 |
| 17 minutes (1,017 s) | 24 h | 50,154 | 49,663 |
| | 10 min | 503 | 12 |
| | 2 min | 491 | 0 |

At 24 hours the rule removes 958 and 54 `ActivityEvent` elements and nothing else. Almost all evidence of these short recordings is within 24 hours of the frontier. So the master graph is nearly as large as without a rule. The rule bounds the graph at about the rate of events times the age. The second recording holds 42,244 audit events in 1,017 s. Suppose that rate held for 24 hours. Then the system would retain about 3.6 million `AuditEvent` elements. This is more than the 750,000 entities of the memory budget of Ch. 13. This is arithmetic on one short recording under a constant rate. It is not a measurement. The age is a parameter of the definition, and 24 hours is a choice, not a result. The rows for 10 and 2 minutes show the mechanism. They do not show a recommended age.

What retention does not remove:

- the binding set of identities (it only grows, Theorem 1.5, about 100 bytes for each key of an evidence element);
- the table of interned strings;
- the journal of inputs (Ch. 11, 11.3);
- the input rows that a host retains.

So the measurement of the saving here is in entities of the master graph, not in bytes. Nobody measured the saving in bytes.

### Worked example — reviewing a receiver

A source records two spans that name the same parent. A join of each child to that parent yields two directed handoffs. The shared operation pattern has the same key wherever it appears. An aggregate with the same operation names can support a counted pattern transition only if the source grouped by a correlated pair. It supplies no span identities.

At a fixed revision, select receipts by source, role and event time. Suppose two receipts at times 10 and 11 both name `web` as the receiver of `submit-42`. In the interval `[0,20)`, an empty rule table yields one eligible request and one unmapped finding. The finding has a `BasedOn` edge to each receipt. If you withdraw either receipt, the other stays as evidence. Two receipts that name different participants can support two declared memberships for one eligible item. [Coverage examples](../engine/tests/Sattle.Tests/CoverageTests.cs)

Now the owner declares `worker` the sole receiver. That declaration conflicts with the observed `web` ingress. A separate declaration that `worker` participates downstream stays unverified until a receipt supports that role. The `BasedOn` edges of each declaration record how the individual receipts compare with it. The reporting interval of the source determines what you can conclude when a receipt is absent. [Source reporting intervals](ch10-sources-and-adapters.md#reporting-intervals-in-the-coverage-graph)

The change of the receiver to the web app is a definition edit (§9.2). A draft replays the evidence and shows the resulting difference. On publication, the receipts keep their identities and the conflict resolves. The earlier finding remains readable at its retained revision. The viewer and downstream projections consume the same graph (Ch. 12). A metric that crosses its threshold can change operational health (Ch. 7). Completion of this request still requires terminal evidence with its task key.

## 9.7 Changing types and identity

- A change of types is a release with a class of compatibility (Def. 2.9). An incompatible change of the output ontology of a projection needs a migration projection in the same release of the space. This projection commits the edit of the ontology together with the edits of the states (Def. 2.10, Theorem 2.6). The system does not read the past again under the new types.
- A change of an identity domain moves the keys with recorded decisions, so identities survive (Ch. 1, Theorem 1.6). Merge and split only add records (Theorem 1.7, Def. 5.9). A merge makes the smaller id the survivor and records the forwarding. The system resolves references through the chain of forwarding records.

## 9.8 What the prototype does differently

- **Definition edits** are full replay: Def. 9.4 with the whole log retained and the carry policy `drop`. There is no history for each element (the prototype reads `history` in the settings of a projection and does not apply it). There is no carry policy, no separate rebuild, and no withdrawal counted across several sources. Provenance semirings are not built.
- **Lineage** is complete for row-by-row emits and for a `Group` without windows. It holds the group key only for windowed aggregates. It covers one step of one projection. It is not the lineage of Def. 9.8.
- **Evidence elements** are bounded by the operator `Retain` in the rules that emit them (Ch. 5, Def. 5.15), not by a retention declared on an entity type.
- **Restart.** The engine restarts from a journal of recorded inputs kept in the store (Ch. 11, Def. 11.10). A definition edit replays the retained log of inputs. The system does not store drafts.
- **Catalog.** The system loads definitions from text files in the order of their imports. It commits them as one catalog version for each module. The system can write committed edits back to the files.
