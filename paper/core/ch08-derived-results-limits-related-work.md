# Ch. 8 Derived results, limits and related work

**In short.**

- Take a circuit of linear steps, joins and clock selections. An output row depends only on its lineage: the input rows of the products that make it. One grouping is allowed if each output row reads only one of its groups. A merge does this. A count for each package that then gets ids for each package does this also. A grouping that later steps read across groups breaks this.
- Support follows: the lineages of the rows that give an element its id decide if the element is in the output.
- Lifting a graph along a map of its nodes has a presentation of the classes of Ch. 7. Sums over the lifted edges equal sums over the edges below. Lifting twice is lifting once along the composed map.
- A program can be replaced. The output of the new program follows from the input state. It does not have to follow from what the old program kept.
- Counting rule instances does not keep a recursion right when rows are removed. A program that gives a fact the clock at which it entered does not meet R1. Let that tick be a value of the row, given by its source. Then R1 applies to the program as to any other program. Related work: incremental view maintenance, Datalog, graph transformation and XSLT.

```mermaid
flowchart LR
  I["input rows"] -->|"linear, join,<br/>clock selection"| W["rows before the grouping"]
  W -->|"one grouping,<br/>one group per output row"| O["output row"]
  O -.->|"lineage"| I
```

**Question.** What else follows from the requirements? What do they leave out? How does this work relate to earlier work?

**What you can state at the end.** - In a circuit of linear steps, joins and clock selections, every wire is a polynomial in the input weights (Lemma 8.1).
- An output row keeps its weight when the input is cut down to its lineage. This holds also through one grouping if each output row reads one group (Theorem 8.2). This gives support (Corollary 8.3).
- A grouping that later steps read across groups breaks this (Proposition 8.4).
- Lifting along a map of nodes keeps sums and composes. It has a presentation of the classes of Ch. 7 (Proposition 8.5).
- To replace a program, you need the input state. The kept state of the old program does not have to suffice (Proposition 8.6).
- Counting rule instances fails on cycles (Proposition 8.7).
- A program that gives a fact the clock at which it entered does not meet R1 (Proposition 8.8).

This chapter uses these items:

- Weighted sets and restriction (Ch. 4), graphs (Ch. 3), ids (Ch. 2).
- Runs and meanings (Ch. 5).
- Lateness, totals over a time range and the `since` of a policy row (Ch. 6).
- From Ch. 7: the classes of steps, circuits, presentations, R1 to R8 and the step-wise evaluator.

**Running example.** The registry of Ch. 7, with downloads as events and `Report` as output.

## 8.1 Lineage and support

Fix a signature with rows `R₁, …, Rₙ`. A pair `(i, r)` with `r ∈ Rᵢ` is an *input row*. For `x ∈ X`, `x(i, r)` is the weight of `r` in `xᵢ`. A *monomial* is a finite multiset `U` of input rows, with `x^U = Π_{ξ ∈ U} x(ξ)` and `x^∅ = 1`. For a set `Λ` of input rows, `x|Λ` is `x` on the rows of `Λ` and 0 elsewhere. It lies in `X`, but not always in `𝒳`. The steps of the classes (L), (J), (T) and (K) have a value at every argument (Def. 7.3). So a circuit of them has a value at `x|Λ`. The statements below are about circuits. They are not about the meaning of a program. Two presentations of one meaning can have different lineages. For example, on `𝒳` a graph input `z` equals the clock selection with `s = 0` and `u = ∞` applied to `z` and the clock. The second circuit adds the clock row to every lineage.

**Definition 8.1 (polynomial map, lineage).** A map `ψ : X → ℤ^(R')` is *polynomial* if there are a number `ℓ` and integers `γ_o(U)`, for rows `o ∈ R'` and monomials `U` of at most `ℓ` rows. For each `U`, only finitely many `o` must have `γ_o(U) ≠ 0`. Also `ψ(x)(o) = Σ_U γ_o(U)·x^U` must hold for all `x` and `o`. The *lineage* of `o` at `x` is the set `lin_x(o)` of input rows that occur in a monomial `U` with `γ_o(U) ≠ 0` and `x^U ≠ 0`.

The sum is finite at each `x`. `x^U ≠ 0` only if `U` is made of rows of the finite set `supp x`. The coefficients are unique. Suppose two families give the same map. Then their difference `ε_o(U)` gives the zero map. Take a finite set `S` of input rows. The maps `x` with `supp x ⊆ S` turn `Σ_U ε_o(U)·x^U` into a polynomial with integer coefficients in the finitely many variables `x(ξ)`, `ξ ∈ S`. This polynomial is 0 at every integer point. Such a polynomial has only zero coefficients. (Use induction on the number of variables. A non-zero polynomial in one variable has finitely many roots.) Every `U` is made of rows of some finite `S`, so `ε_o(U) = 0`.

**Lemma 8.1 (row by row is polynomial).** In a circuit whose steps are linear (L), joins (J) or clock selections (T), every wire is a polynomial map of the inputs.

*Proof.* An input wire `i` has `γ_o({(i, o)}) = 1` and all other coefficients 0. A constant `z` has `γ_o(∅) = z(o)`. A linear step of `m` inputs satisfies `f(z₁, …, z_m) = Σ_l Σ_r z_l(r)·f(0, …, 1·r, …, 0)`, with `1·r` at place `l`. A (J) or (T) step satisfies `f(a, b) = Σ_{r, s} a(r)·b(s)·f(1·r, 1·s)`, by linearity in each argument. Insert the polynomials of the argument wires, with coefficients `γ^l_r` for the `l`-th argument of a linear step, and `γ_r` for `a` and `γ'_s` for `b`. For (L), the coefficient of `o` at `U` is `Σ_l Σ_r f(0, …, 1·r, …, 0)(o)·γ^l_r(U)`. For (J) and (T) it is `Σ_{U₁ + U₂ = U} Σ_{r, s} f(1·r, 1·s)(o)·γ_r(U₁)·γ'_s(U₂)`. `U` has finitely many splits, for each `U₁` only finitely many `r` have `γ_r(U₁) ≠ 0` (and the same for each `γ^l`), the same for `s`, and each `f(0, …, 1·r, …, 0)` or `f(1·r, 1·s)` mentions finitely many rows. So each coefficient is a finite sum, and each `U` has finitely many `o`. The degree of a step is at most the sum of the degrees of its arguments. ∎

**Theorem 8.2 (an output row depends only on its lineage).**

1. Let `ψ` be polynomial. Then for every `x ∈ X`, every row `o` and every `Λ ⊇ lin_x(o)`, `ψ(x|Λ)(o) = ψ(x)(o)`.
2. Let `χ = η ∘ f ∘ ψ`, with `ψ` polynomial, `f` a keyed step with key function `κ`, and `η` any function. Let `x ∈ X`, `o` a row, `k_o` a key and `S` a set of rows such that `η(b)(o)` depends only on `b|S`, and `f(a|k)(r') = 0` for every `a`, every `r' ∈ S` and every key `k ≠ k_o`. Let `Λ` contain `lin_x(r)` for every row `r` with `κ(r) = k_o`. Then `χ(x|Λ)(o) = χ(x)(o)`.

*Proof.* (1) A term with `x^U ≠ 0` has all its rows in `lin_x(o) ⊆ Λ`, where `x|Λ` equals `x`, so it keeps its value. A term with `x^U = 0` has a row `ξ` with `x(ξ) = 0`, so `(x|Λ)(ξ) = 0` and the term stays 0. (2) By part 1, `ψ(x|Λ)` and `ψ(x)` agree at every row of key `k_o`, so `ψ(x|Λ)|k_o = ψ(x)|k_o`. For every `a` and `r' ∈ S`, `f(a)(r') = Σ_k f(a|k)(r') = f(a|k_o)(r')` by Def. 7.3 (K) and the assumption. So `f(ψ(x|Λ))` and `f(ψ(x))` agree on `S`, and `η` gives `o` the same weight. ∎

Part 2 covers two common shapes.

- `f` is a merge step (Def. 7.4), `η` is the identity, `S = {o}` and `k_o` is the id of `o`. This is a circuit of (L), (J), (T) steps, including construction steps, that ends with a merge.
- `f` is the count of downloads for each package, and its output rows carry their package. `η` is a construction step that gives each row the id `ι(text("Report"), package)`, followed by a merge. `S` is the rows of `f` whose package gives the id of `o`. By injectivity of `ι`, these are the rows of key `k_o`. This is how `Report` gets its counts.

**Corollary 8.3 (support).** Let the output wire be a merge step applied to a polynomial `z` of the inputs, and let `o` be a fact with id `k`. Then for every `Λ` that contains the lineage at `x` of every fact `(k, s')` in `Fact`, whatever its weight at `x`, the output at `x|Λ` has `o` iff the output at `x` has it.

*Proof.* Theorem 8.2 (2) with `f` the merge, `κ` the id, `η` the identity, `S = {o}` and `k_o = k`; a merge gives only facts of the id of their group. ∎

Take Def. 7.4, items 1 and 2, together with this corollary. Assume that every fact of `z` with id `k` that has a positive weight has the same state `s`. Then the output holds `(k, s)` iff one of them has a positive weight. By Corollary 8.3 this does not change when the input is cut down to their lineages.

**Proposition 8.4 (a grouping read across groups).** Theorem 8.2 does not extend to a keyed step whose output later steps read across its groups. Take lineage step by step:

- For a keyed step: the union of the lineages of the rows of the group that an output row comes from.
- For an (L), (J) or (T) step: the union of the lineages of the argument rows of non-zero weight with `f(1·r)(o) ≠ 0`, resp. `f(1·r, 1·s)(o) ≠ 0`.
- For an input row: the row itself.

*Proof.* Let the input hold the downloads `r₁` of `json` and `r₂`, `r₃` of `http`, each with weight 1. A keyed step counts for each package: `(json, 1)`, `(http, 2)`. A linear step maps each row `(p, 1)` to the row `o₁`. Another linear step maps `r₂` to `o₁`. Their sum gives `o₁` the weight 2. A last keyed step counts it: `(o₁, 2)`. Step by step, `o₁` comes from `(json, 1)`, whose group is `{r₁}`, and from `r₂`. On `x|{r₁, r₂}` the count of `http` is 1. The first linear step makes `o₁` from `(http, 1)` also, and the result is `(o₁, 3)`. ∎

When you restrict the input of a grouping, you can create rows that were not there. A later step that reads across groups sees them.

## 8.2 Lifting along a map of nodes

Let `H` be a graph. Let `Q` be the set of its edges for which a condition on the state of the edge holds. The edge `q` has source `q⁻` and target `q⁺`. `ω(q)` is a number computed from the state of the edge. Let `μ` be a partial function from `Id` to `Id`, the *image*. In the example, `μ` maps each package to the organisation in its property `maintainer` (Ch. 3). `Q` holds the `DependsOn` edges, and `ω(q)` is 1.

**Definition 8.2 (lifted edges, fibre).** `Q_μ` is the set of pairs `(μ(q⁻), μ(q⁺))` for `q ∈ Q` with both ends in the domain of `μ` and `μ(q⁻) ≠ μ(q⁺)`. Read a pair `(α, β)` as an edge with source `α` and target `β`. Its *fibre* is `Q(α, β) = {q ∈ Q | μ(q⁻) = α, μ(q⁺) = β}`, and its *lifted number* is `ω_μ(α, β) = Σ_{q ∈ Q(α, β)} ω(q)`.

**Proposition 8.5 (lifting).** Let `Q'` be the edges of `Q` with both ends in the domain of `μ` and different images.

1. Every edge of `Q'` maps to a pair of `Q_μ`, every pair of `Q_μ` has a non-empty fibre, and `Q_μ` is the smallest set of pairs with the first property.
2. The fibres partition `Q'`, so `Σ_{(α, β) ∈ Q_μ} ω_μ(α, β) = Σ_{q ∈ Q'} ω(q)`.
3. For a second image `ν`, a partial function from `Id` to `Id`, lifting `Q_μ` with the numbers `ω_μ` along `ν` gives `Q_{ν∘μ}` with the numbers `ω_{ν∘μ}`.
4. Let the image be a property of the node with an id as value, as `maintainer` in the example. Then the graph with one edge `(ι(text("Lifted"), α, β), (Lifted, α, β, {sum: ω_μ(α, β)}))` for each pair `(α, β) ∈ Q_μ` has this presentation:
   - a linear step that keeps the edges of `Q`;
   - a join, keyed by id, that attaches to each edge the node at its source, and one for the target;
   - a linear step that maps the row to `((α, β), ω(q))` with `α`, `β` the two images, and to 0 if an image is missing or `α = β`;
   - a summarised keyed step with key `(α, β)`, `φ` the pair (sum of weights, sum of weight times `ω`), that gives the row `((α, β), ω_μ(α, β))` while the sum of weights is positive;
   - a construction step that makes the edge above from that row;
   - a merge step.

*Proof.* (1) An edge of `Q'` gives its pair by definition, and a pair is in `Q_μ` only through an edge of its fibre. A set with the first property contains the pair of every edge of `Q'`. (2) Each edge of `Q'` has exactly one pair. (3) An edge `q` reaches `Q_{ν∘μ}` iff both ends are in the domain of `ν ∘ μ` and their images differ, iff its pair under `μ` exists, has both ends in the domain of `ν` and has different images under `ν`. The fibre of `(α', β')` under `ν ∘ μ` is thus the disjoint union of the fibres under `μ` of the pairs in its fibre under `ν`, and a sum over a disjoint union is a sum of sums. (4) A graph has at most one fact per id, so each join attaches at most one node to each end, and none to a dangling end. The second linear step keeps exactly the edges of `Q'`, each with weight 1. The group of `(α, β)` is the fibre, so the kept pair is (number of edges, `ω_μ`). The construction gives one id per pair, so the merge changes nothing. All steps are of the classes of Def. 7.3 and 7.4, with the keys named. ∎

By Theorem 7.4, a new edge reads the stored nodes at its two ends in the joins. It touches one key `(α, β)` of the keyed step. A changed image of a node touches the pairs of the edges at that node. Part 3 says that a stack of levels (packages to organisations to sectors) gives the same sums as lifting once.

## 8.3 Replacing a program

**Proposition 8.6 (a new program needs the input state).** Let `p` and `p'` meet R1, with one signature. Let a run reach `xⁱ`.

1. A reader that holds `⟦p⟧(xⁱ)` and adds `⟦p'⟧(xⁱ) − ⟦p⟧(xⁱ)` holds `⟦p'⟧(xⁱ)`. After it adds the output changes of `p'` for `xⁱ⁺¹, …, xʲ`, it holds `⟦p'⟧(xʲ)`.
2. Let `p` also meet R5 and R8. The state that its step-wise evaluator keeps under Theorem 7.4 (b) does not have to determine `⟦p'⟧(xⁱ)`.

*Proof.* (1) The output changes of `p'` are `⟦p'⟧(xˡ) − ⟦p'⟧(xˡ⁻¹)` (Theorem 5.3 (3)), and the sum telescopes in the group (Theorem 4.1). (2) Let `λ` be a lateness and `b` the end of an hour. Let `p` do these steps: map each on-time download to its hour (linear); count for each hour as a summarised keyed step with `φ` the sum of weights; select the count of each hour from `b + λ` on; end with a construction step and a merge. Its evaluator keeps one number for each hour and all rows (hour, count), because `u = ∞`. The downloads feed only a linear step, and the evaluator does not keep them. Let `p'` sum the sizes of the downloads for each hour. Take two input states with the same counts for each hour and different sums of sizes. They give `p` the same kept state and `p'` different outputs. ∎

So in general you must keep the rows that a new program needs outside the program that runs. Keep them as the input state, or as what the presentation of the new program needs.

## 8.4 Limits

**Proposition 8.7 (counting rule instances fails on cycles).** Keep, for each row that a recursion derives, the number of rule instances whose premises are present. Remove the row when the number reaches 0. Then the removal of an input row can leave rows that you can no longer derive.

*Proof.* A package is *reached* if the root package depends on it, or if a reached package depends on it. Take a registry in which the root depends on `web`, `web` depends on `ui`, and `ui` depends on `web`. Then `web` has two instances (from the root and from `ui`) and `ui` has one (from `web`). Remove the edge from the root to `web`. Then `web` keeps one instance, from `ui`, and `ui` keeps one, from `web`. Both stay, and neither is reached. ∎

[gupta1993] maintain views without recursion by counting. They maintain recursive views by deleting and deriving again. The fixpoint step of Def. 7.3 (F) does not count. Theorem 7.6 solves the equations of the affected keys again from `⊥`, which removes both.

**Proposition 8.8 (a tick taken from the clock).** Let a program read a graph input with a clock. For a fact `o` of it, let the program give as its whole output one fact. This fact has among its values the clock `τ^{i'}` of the least `i'` such that `o` is in every state `xˡ` with `i' ≤ l ≤ t`. Such a program does not meet R1: two of its runs end in the same input state with different outputs. Then it has no meaning. R2 to R8 and Theorems 7.1 and 7.3 are about a meaning, so they say nothing about it.

*Proof.* Let the graph input hold at most the fact `o`. Run A has `o` in `x⁰` and `x¹`, with clocks 0 and 1. Run B has `o` only in `x¹`, with clocks 0 and 1. Both end in the same state. The tick is 0 in A and 1 in B, so the outputs differ. ∎

Suppose the source puts the tick into the fact, or into an event row, as the `since` of a policy row (Ch. 6, Defs. 6.5 and 6.6). Then the program reads it as data, and R1 applies to the program as to any other program.

Not covered by this paper:

- several writers of one graph, and the merge of their changes;
- more than one clock in one program;
- recursion whose equations are not monotone in the order of `V`, such as a recursion with a negation inside (R7 excludes it);
- lineage through a fixpoint step, or through a grouping that is read across groups (Proposition 8.4);
- a total that counts late rows (no clock fixes the set of its rows, Proposition 6.4);
- arithmetic that is not exact.

## 8.5 Related work

- **Incremental view maintenance.** DBSP gives weighted sets (Z-sets). It defines the incremental form of any circuit, gives the rules for linear and bilinear operators, and treats recursion ([budiu2023]). Theorem 7.3 is that idea for a circuit given step by step. This paper states the conditions as requirements on the meaning of any language. It adds clock selection as a step class, with the finality of totals over time (Theorem 6.3). It solves fixpoints for each affected key (Theorem 7.6). [gupta1993] maintain views by counting and by deleting and deriving again (Proposition 8.7). Differential dataflow maintains recursion under removal with versions that are only partially ordered ([mcsherry2013]).
- **Datalog.** A positive Datalog program over a finite domain has a least fixpoint, which iteration reaches ([abiteboul1995]). Monotone aggregation extends this to values that other relations than inclusion order ([ross1992]). Theorem 7.5 is that argument for equations for each key over any order of finite height.
- **Event time.** The Dataflow model separates event time from processing time. It lets windows wait for late data ([akidau2015]). Here the clock is an input of the run. Lateness is a property of a row that decides when a total is first shown. A late row can replace the total (Corollary 6.6). Theorem 6.3 says when a total over the on-time rows is final. The allowed lateness of the Dataflow model drops the state of a window after a bound. Here a cutoff moves it into a drain, and a late row reads it back (Theorem 6.10).
- **Provenance.** The provenance polynomials of [green2007] have natural coefficients. Definition 8.1 uses integer coefficients. Theorem 8.2 is proved here directly.
- **Graph transformation.** Triple graph grammars use rules to relate a source and a target graph. They keep a correspondence graph, from which they derive translations in both directions ([anjorin2016], [hermann2013]). Incremental graph queries keep the matches of graph patterns up to date as a model changes ([bergmann2010]). Here a program works in one direction. Its output is again a graph. The link from an output element to its input is its id (Proposition 7.8) and its lineage (Theorem 8.2).
- **XSLT.** XSLT uses rules over the tree of a document to transform it into a document ([xslt3]). This paper asks the same for graphs. It adds what XSLT does not define: the output under a change of the input.
