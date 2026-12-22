# gkql conformance note

This is the conformance note of gkql. It has the form of Section 7.6 of the requirements chapter (`paper/core/ch07-requirements-on-a-projection-language.md`). The classes, keys and requirements (R1 to R8) are those of Ch. 7, Def. 7.3 and 7.4. Issue: #159.

```mermaid
flowchart LR
  P["program graph<br/>(JSON)"] -->|"check ⊢ p"| C["checked program"]
  C -->|"lowering"| K["kernel graph<br/>= presentation"]
  K --> S["steps<br/>L, J, K, T, F"]
  S --> B["construction<br/>(nodes, edges)"]
  B --> M["merge<br/>per id"]
  M --> G["output graph"]
```

## The language

| For | gkql |
|---|---|
| `⟦p⟧` (R1) | A program is a finite acyclic graph of verbs. Wires carry weighted rows with named columns. `⟦p⟧` is the composition of the functions of its verbs along the wires. The engine refuses a loop in the wires: recursion is the `fixpoint` verb. Every expression has a value on every row. A failing expression (division by zero, overflow, a missing property) is absent. Absent propagates. A filter drops a row if its predicate is absent. Only `coalesce` and `isPresent` take an optional argument. |
| `⊢ p` (R3) | Lowering refuses a malformed program. Then the checker types the schema of every step, checks the wiring and checks the sinks against the output ontology. These are the checks: declared, non abstract types and properties, required properties, edge endpoint types, one rule for each property or relationship type where a rule is editable, and window keys no finer than the identity. The engine does not run a program that has an error. |
| presentation (R6) | The lowering writes the kernel graph (one kernel operator for each step, with its ports and wires) from the program alone. The engine compiles the kernel graph to one physical operator for each step. The key functions below come from the fields of the verb. |
| values | Decimals are numbers: 2.5 and 2.50 are one value and one key. An operator that keeps one of several equal decimals keeps the number without trailing zeros (G5, which is #161). |
| scalars | A scalar is a function of the values of its arguments. `round(x, digits)`: `x` an Integer or a Decimal, `digits` an Integer from 0 to 28; the Decimal that is the multiple of 10^−`digits` nearest to `x`, and of two equally near the one farther from zero, as KQL `round` rounds: `round(100.0 * 2 / 3, 2)` is 66.67, `round(2.5, 0)` is 3, `round(-2.5, 0)` is −3. Any other `digits` gives no value. `toint(t)`: `t` a Text; the Integer that `t` spells if `t` is a sign `+` or `-` or none, then one or more of the digits 0 to 9 and nothing else, and the number lies in the 64 bit Integer range; any other text gives no value, as KQL `toint` gives none for a text that is not an integer: "503" is 503, "5" is 5, "abc", "", " 5" and "5.0" have no value. KQL `toint` gives a 32 bit integer while `toint` here reads the 64 bit range, so a text such as "3000000000" has a value here. |
| time (R8) | The clock is the only "now". A program declares a lateness where it reads events (Def. 6.1). A rows input declares its `time` column and its `lateness`. A `series` that a `fold` reads declares its `lateness`. The lateness decides when the engine first shows a result over a window (Cor. 6.6). With #186 it leaves no row out (see "Late rows, rule start and memory"). |

## Verbs

Each verb has one row. "Fails" is the requirement that fails if the row is wrong.

| Verb | Steps and class | Keys, or `s` and `u` | Stores | Fails |
|---|---|---|---|---|
| `values` | a constant wire (Def. 7.2) | none | nothing | R1 |
| `rows` | an input wire | none | nothing | R1 |
| `graph-match` | L (a type filter per pattern node and edge), then a chain of J | edge `u → w`: `κ₁ = id(n_u)`, `κ₂ = source(e)`; then `κ₁ = target(e)`, `κ₂ = id(n_w)`. A reference node binds by id alone. | nothing; the input graph's adjacency is the arrangement | R5, R6 |
| `where` | L: `f(1·r) = 1·r` if the condition is true, else 0 | none | nothing | R5 |
| `project` | L: a function of each row, weight kept; the named columns only | none | nothing | R5 |
| `extend` | L: a function of each row, weight kept; the input columns and the named ones | none | nothing | R5 |
| `union` | L: the sum of its wires | none | nothing | R5 |
| `distinct` | K, not summarised | `κ(r) = r` | net weight per row | R1, R6 |
| `join` | J (inner; at least one equality) | `κ₁` = the left `on` columns, `κ₂` = the right `on` columns; a key with an absent part joins nothing | each side arranged by key | R5, R6 |
| `summarize` | K; per aggregate below | `κ` = the `by` columns; a row with an absent key is dropped | per key the state of each aggregate | R1, R6 |
| `window` | L: a row goes to every window of `period`, one every `hop`, that holds `time(e)` | none | nothing | R8 |
| `summarize` after `window` | K, then T | `κ` = (`by`, window start); `s` = window end, `u = ∞` | per key and window | R6, R8 |
| `series` | J of element rows and windows, then T; with `fill`: K, J, L, T (see time) | `κ₁` = the element column, `κ₂` = the window's element; `s = −∞`, `u` = window start + `lookback` | per element its rows and `since` | R1 without `freshness`, with it only as under time (G12); R6, R8 |
| `fold` | K over two inputs, then T: per key a state over its windows in order, silent ones too (Ch. 6, Def. 6.5); the window rows are a `series`, a summary of its windows, or a `summarize` keyed by `windowStart` that nothing else reads, which gives the fold its windows before their end (#172 D2, #173 D1); another reader of the same rows takes a `summarize` of its own | `κ` = the `by` columns of the window rows and, by name, of the policy rows; `s` = the window's close (end + λ of the windows upstream), `u = ∞` | today: per key a seed, its policy rows, and its windows in the look-back, nothing of a key with no policy row and no window there when the clock moves (#173, #180). With #186: per key its policy rows, one state and the window rows of the windows within its cutoff; older window rows and checkpoints in the drain (Def. 6.7). An advance is a step of its own with no rows, on every ingest path | today R1 only as under time (G10, G11); with #186 R1 (Prop. 6.7 (3), Thm 6.10 (1)); R6, R8 |
| `retain` | T | `s = −∞`, `u = time(e) + age`, against the clock | the rows by time | R8 |
| `traverse` | J unrolled at most `max` times, then K | J: rows keyed by start, edges keyed by the frontier id; K: (start, reached id), keeping the least depth; `0 ≤ min ≤ max ≤ 64` and `max ≥ 1`, else refused | rows by start; depth per (start, id), both ways | R5, R6 |
| `fixpoint` | F, the least solution (cycles allowed), then J with the node rows | `κ_F`: a node row names its key, an edge row its `from`; J: the keys with an own row of positive weight and a value above `⊥` | per node its rows, its edges both ways, its value | R7 |
| `link` | L (weights summed per pair of ids), then the classes of the present links | the pair of own ids | weight per pair; classes; a sparse own-id table in the sinks | R1, R4 |
| `nodes` | construction step, then merge | ids: see elements; merge keyed by id | per element its fragments | R2, R4 |
| `edges` | construction step, then merge | ids: see elements; merge keyed by id | per edge its fragments | R2, R4 |

### Aggregates of `summarize`

| Aggregate | Summarised | `φ` and `d`, or the state per group | Result |
|---|---|---|---|
| `count` | yes | `d = 1`, `Σ w` | a row only if `Σ w > 0` |
| `countif` | yes | `d = 1`, `Σ w·[c]` | |
| `sum` | yes | `d = 1`, `Σ w·v`, exact: 128 bit integers, 256 bit decimals at scale 28 | absent and counted under `overflow` outside the type |
| `avg` | yes | `d = 2`, (`Σ w·v`, `Σ w`) exact | `g = s / n`; absent at `n = 0` or overflow |
| `min`, `max` | no | the multiset of values | absent with no value |
| `count_distinct` | no | the multiset of values | |
| `arg_max`, `arg_min` | no | the multiset of rows (order, values) | the greatest order, ties broken by the values |
| `percentile(v, p)` | no | the multiset of values (Theorem 7.4 b) | nearest rank `max(1, ⌈p·n/100⌉)` over the rows of positive weight, each counted as often as its weight: `n` is the sum of their weights |

Over windows, you can use only `count`, `sum`, `min`, `max` and `avg`.

## Elements (R4, R2)

| Construct | Ids |
|---|---|
| `graph-match`, `traverse`, `fixpoint` | copy the id of an input element into a column; no new id |
| `nodes` | a copied element column, or `identity(domain, values)`: `ι(domain, canonical values)`, a 130 bit hash of the tenant, the domain and the canonical components, the same for all programs of a tenant; the canonical form (lower case, trimmed, canonical addresses; a number, instant or boolean component as its normal-form text) is part of `v_j`; the id written is the representative of its class under the present links (Ch. 2, Prop. 2.3) |
| `edges` | `ι(c, source, target)` with the constant `c` = (program, edge key); the type is not part of the id |
| other functions | none returns an id: `id(e)` reads an element as text; `identity` is allowed only in `nodes`, `edges` and `link` |

Merge (Def. 7.4) works for each graph (one program writes a graph). Fragments of positive weight count. If creates disagree on type or endpoints, the element is absent (case 0). If one property has two values, the engine drops that property and keeps the rest (case `s′`). If several edges claim one (source, target, type), the smallest id is present. The engine records each conflict.

## Recursion (R7)

| Construct | Order `V`, `⊥` | Monotone | `V_a`, `ht_a` |
|---|---|---|---|
| `fixpoint` | `{⊥}` and the closed list `order`, least first; a value outside the list at run time is `⊥` and counted. Refused: an empty order, a repeated value, a value of another type than the value column, a value column that is not Text, Integer, Decimal or Boolean | `h_{a,k}` = the greatest of the node's own values and of the images of its dependencies' values; cycles allowed, the result is the least solution. Refused: an image list without one entry per value of the order, an entry outside the order, a list that goes down, a list chooser that is not a Text column of the edge rows | `V_a = V`, a chain; `ht_a = |order|` |
| `traverse` | not F: a bounded J and K, at most 64 rounds | | |

`traverse` stays (D26 in #122). Fixpoint can express reach only if it keys on (start, node), with one edge row for each start for each edge. Its work then grows with starts times edges. `traverse` walks only the starts that a change reaches. An added edge lowers depths from its far end on. A lost edge walks again each start whose walk visited an end of it. There is no `rollup` verb. A roll-up over windows is `summarize`. A roll-up over a tree is `fixpoint`.

The checker also refuses a `fixpoint` (R3) in these cases:

- Its inputs are not data rows, or they are windowed.
- It names a key, value, `from` or `to` column that its inputs do not have.
- Its key is a list, a null or a relationship.
- Its `from` and `to` are not of the type of the key.

After a change, `fixpoint` evaluates only the changed keys and the nodes that reach them over present edges (Theorem 7.6).

## Time (R8)

| Construct | Function of `time(e)` and `arr(e)`, or clock selection |
|---|---|
| rows input with `time` and `lateness` | a row is late if `arr(e) > time(e) + lateness` (Def. 6.1). The engine reads a late row and a late withdrawal like any other row and counts them under `lateRows`. A late row revises what it reaches (Prop. 6.7 (2)) in the windows that the engine still keeps. The arrival time is not a column of the row yet (addition 1, #186), so a program cannot leave late rows out |
| `window` | of `time(e)` only |
| windowed `summarize` | T, `s` = window end, `u = ∞`; a window is kept until its end plus the largest lateness of its upstream rows inputs (Cor. 6.5); a program where one of them declares none, or none is upstream, is refused, and so is a lateness beyond the window retention (#169 D1). A late row replaces its window's total (Cor. 6.6 (1)) while the engine keeps the window: 48 hours after its end by default (`WindowRetentionNs`). A row for a window past that changes no total, and the window is marked `historyUnavailable`. The engine has no cutoff and no drain. With #186 the window states past the cutoff go to the drain and come back for a late row, one state per key and window, so no checkpoint. A row's window is that of its `time(e)`, also when it arrives after the window's end: a `nodes` write puts its event property at the row's `windowStart`, never at a window of the clock |
| `retain` | T, `s = −∞`, `u = time(e) + age` |
| `series` | T, `u` = window start + `lookback`; `since` is the clock at the end of which the element first had rows, sampled at the end of each clock (D3 on #159). It is a tick taken from the clock, and only the no-data record of `freshness` reads it. So a `series` without `freshness` meets R1; with it, two runs that end in the same state can differ, as Prop. 8.8 shows: its two runs move the clock at every step, so every state is the last of its clock (G12). With #186 the `lookback` no longer takes windows away from a `fold` that reads the `series`: the fold reads every window, and its memory is bounded by its cutoff (Thm 6.10); the selection by `lookback` stays for other readers |
| `series` with `fill` | the progress of a source is a recorded input, records (source, until), not a time: the greatest `until` per source (K), joined with the sources that feed the window (J), window end at or before `until` less the hop lag (L), and window end at or before the clock (T) |
| `series` with `freshness` | the no-data record of an element: T with `s = S + freshness`, `S` the later of `since` and the end of its newest record, until a newer record; it sits at the window that holds `S + freshness`. A roll-up in no data: K by the roll-up key, at the greatest window of its members' records |
| `fold` | `s` = the close of the transition's window, `u = ∞`; window `n` closes at its end plus λ, the lateness of its `window` or the `lateness` of the `series` it reads, and a fold without one is refused (#169 D1); the policy of a window is the present row of greatest `since` below its close; a row without a key value is not folded. Today `since` is a tick taken from the clock: the clock at which the row entered, 0 if it was there before the clock first moved, kept while the row is present at every clock end, for a policy from a graph and from a rows input alike, so every fold is the case of Prop. 8.8 and need not meet R1 (G10); the fold drops a window at its look-back and goes on from a seed (G11). With #186 `since` is read from the row (addition 2), 0 if the row has none (Def. 6.6); a late row, a withdrawal or a policy row with an earlier `since` revises the key's transitions from the least window it reaches on (Prop. 6.7 (2)); the fold is evaluated with its cutoff and the drain (Def. 6.7), so it meets R1 while the drain returns what was put (Thm 6.10 (1)), and a get that returns nothing is reported, with key and window, and retracts nothing (Thm 6.10 (3)) |

## Late rows, rule start and memory (#185, built in #186)

After #122 D36 and #182 D3, Ch. 6 does these three things:

- It reads a late row like any other (Def. 6.1, Thm 6.3, Cor. 6.6).
- It takes the start of a policy from its row (Def. 6.6).
- It limits the memory of a fold with a cutoff and a drain (Def. 6.7, Thm 6.10).

This replaces the seed at the look-back (#122 D32, #172 D1) and the drop of a key (#180).

The engine does only the first of the three. It reads a late row like any other. It does not have these parts:

- The start of a policy comes from the clock and not from its row.
- There is no cutoff and no drain. A window leaves the memory 48 hours after its end by default. A row for such a window does not change the result.
- There is no arrival time column.

So a `fold` does not meet R1 for every program, and Thm 6.10 does not apply to the engine. Until #186, the engine does what the rows above call "today".

The language gets three additions and nothing else.

1. **Arrival time column.** Every row of a rows input has its arrival time `arr(e)` as a column (Def. 5.1). A program that leaves late rows out says so with a `where` on it and `time`. Nothing else drops a row because it is late. A replay keeps the recorded arrival times.
2. **`since` column of policy rows.** A `fold` reads, from a column of the row, the tick from which a policy row holds. A row without this column holds from the start of the data, `since = 0` (Def. 6.6). The clock no longer stamps policy rows.
3. **Cutoff with its patterns, written in the projection.** A default cutoff and an ordered list of patterns. Each pattern names a graph, a projection or keys, and has its own cutoff. The first match wins. A cutoff counts from the window start. It is never shorter than the window plus its lateness. If it is shorter, the engine refuses the program (`cut_k(n) ≥ close(n)`, Def. 6.7). Windows past the cutoff and checkpoints go to the drain. The deployment connects the drain to storage or a cache.

## Gaps

Fixed in #159: G1 link withdrawal (D4), G2 hysteresis rows for each key and window, G3 series `since` (D3), G4 exact sums.

This note found these gaps (second pass, listed on #159 before code):

| # | Construct | What was wrong | Requirement | Now |
|---|---|---|---|---|
| G5 | decimals in `min`, `max`, `arg_max`, `arg_min`, keys, `distinct` | the output kept the digits of the first equal value that arrived | R1 | fixed with #161 (D7) |
| G6 | `series` with `fill` | the progress of a source looked like a second time | R8 | not a gap: progress is a recorded input (D7); see time |
| G7 | `series` no-data record | it sat at a window made from the clock | R8 | fixed (D8); no output changed, the window is not observable |
| G8 | windowed `summarize`, `fold` without a declared lateness | the state is dropped at a host horizon, not at a lateness of the program | R1 | fixed with #169 (D1): a rows input upstream of a `window` and a `series` read by a `fold` declare the lateness; there is no host horizon. With #186 the lateness no longer bounds the state and drops no row: the cutoff bounds it (addition 3) |
| G9 | `fold` whose `next` keeps changing the state over silent windows | Def. 6.5 item 3 allows any finite rest; the engine stops a key after 65,536 silent windows in a row and counts an invalid parameter | Def. 6.5 | deviation, kept: it bounds the work of one jump of the clock |
| G10 | `fold` with a policy from a rows input | the policy row is stamped with the clock at the clock ends, as a graph fact is, not read from the row, so the fold need not meet R1 (Prop. 8.8) | R1 | decided (#182 D3): `since` is a column of the policy row, none means the start of the data (Def. 6.6, addition 2); open in #186 |
| G11 | `fold` look-back | a fold that drops a window at its look-back and goes on from a seed state (#122 D32, #172 D1, built in #173), and forgets a key with no policy row and no window there when the clock moves (#180), cannot apply a row or a withdrawal that reaches a dropped window, so its output need not follow the last state | R1 | superseded (#122 D36, #182 D3): no window is dropped; windows past the cutoff and checkpoints go to the drain and come back when a row reaches them (Def. 6.7, Thm 6.10); open in #186 |
| G12 | `series` with `freshness` | `since` is a tick taken from the clock, so the no-data record need not be a function of the last input state (Prop. 8.8) | R1 | limit, kept: stated under time |
