# Does the engine agree with the core paper?

This page compares the present GKQL language with the requirements R1 to R8 of the [core paper](../paper/core/ch07-requirements-on-a-projection-language.md). It has the form of Section 7.6 of that chapter.

The engine does not meet all the requirements. The first section gives the differences. The other sections show how each part of the language agrees with the requirements.

## Differences between the engine and the core paper

These parts of the core paper are not in the engine:

| Part of the core paper | The engine | Result |
|---|---|---|
| The start of a policy comes from its row (Def. 6.6). | The start comes from the clock. The policy row has no column for it. | Two runs that end with the same input can give different results for a `fold` (Prop. 8.8). |
| A cutoff limits the memory of a `fold`, and a drain returns old windows (Def. 6.7, Thm 6.10). | There is no cutoff and no drain. A window leaves the memory 48 hours after its end by default. A `fold` then starts again at the first window that it still has. | A row or a withdrawal for an old window does not change the result. |
| The arrival time is a column of each row (Def. 5.1). | There is no such column. | A program cannot select rows by their arrival time. |

R1 requires that the last state of the input alone decides the output. Thus a `fold` does not meet R1 for each program. Theorem 6.10 does not apply to the engine.

Two other limits stay:

- **A `fold` that does not come to rest.** Definition 6.5 permits each finite number of silent windows. A silent window has no rows. The engine stops a key after 65,536 silent windows in sequence and counts an invalid parameter. This limits the work of one jump of the clock.
- **A `series` with `freshness`.** The time `since` comes from the clock. Thus the record that shows "no data" can be different for two runs with the same last input (Prop. 8.8).

The engine reads a late row like any other row. This agrees with Definition 6.1, Theorem 6.3 and Corollary 6.6.

## Letters on this page

The core paper divides the steps of a program into five classes (Def. 7.3):

| Class | Meaning | Its functions |
|---|---|---|
| L | A linear step. The result of a row does not depend on the other rows. | none |
| J | A join of two inputs on a key. | `κ₁` and `κ₂` give the key of each input. |
| K | A step that calculates each key separately. | `κ` gives the key. |
| T | A selection by the clock. | A row is in the result from the time `s` until the time `u`. |
| F | A fixpoint. | `κ_F` gives the keys to which a row belongs. |

A *merge* puts the parts of one element together (Def. 7.4). The function `ι` makes an ID from values. The letter `λ` is the lateness.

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

| For | GKQL |
|---|---|
| `⟦p⟧` (R1) | the composition of the functions of the verbs along the wires |
| `⊢ p` (R3) | the lowering, and then the checker |
| presentation (R6) | the kernel graph |
| time (R8) | The clock is the only "now". |

### Meaning of a program (R1)

- A program is a finite graph of verbs without a loop. Its wires carry rows with a weight and with named columns.
- The engine refuses a loop in the wires. The verb `fixpoint` does the recursion.
- For each row, an expression gives a value or is absent. A division by zero, an overflow and a missing property are absent.
- If an argument is absent, the result is absent. The exceptions are `coalesce` and `isnotnull`.
- A filter drops a row if its condition is absent.
- Only `coalesce`, `isnotnull`, `round` and `toint` take an optional argument. The checker refuses it for the other functions.
- Decimals are numbers: 2.5 and 2.50 are one value and one key. If an operator keeps one of two equal decimals, it keeps the number without trailing zeros.

### Scalar functions

A scalar is a function of the values of its arguments.

`round(x, digits)` takes an Integer or a Decimal `x`. It takes an Integer `digits` from 0 to 28.

- The result is the multiple of 10^−`digits` that is nearest to `x`. It is a Decimal.
- If two multiples are equally near, the result is the one that is farther from zero.
- `round(100.0 * 2 / 3, 2)` is 66.67, `round(2.5, 0)` is 3 and `round(-2.5, 0)` is −3.
- Any other `digits` gives no value.

`toint(t)` takes a Text `t`. The result is the Integer that the text shows.

- The text can start with `+` or `-`. The other part must have one or more of the digits 0 to 9 and nothing else.
- The number must be in the range of a 64 bit Integer. Any other text gives no value.
- "503" is 503, "5" is 5 and "3000000000" is 3000000000.
- "abc", "", " 5" and "5.0" have no value.

### Check of a program (R3)

- The lowering refuses a program with an incorrect form.
- Then the checker finds the type of each column in each step. It checks the wires. It also compares the result with the output ontology.
- Each type and each property must have a declaration. The type must not be abstract. Each required property must have a value.
- The two ends of an edge must have the permitted types.
- If a person can edit the result of a rule, only one rule can write each property or relationship type.
- The key of a window must not be finer than the identity.
- The engine does not run a program that has an error.

### Presentation (R6)

- The lowering writes the kernel graph from the program alone. The kernel graph has one operator for each step, with its ports and wires.
- The engine makes one physical operator for each step of the kernel graph.
- The key functions in the tables below come from the fields of the verb.

### Clock and lateness (R8)

- A program declares a lateness where it reads events (Def. 6.1). An input of rows declares its `time` column and its `lateness`. A `series` that a `fold` reads declares its `lateness`.
- The lateness decides when the engine first shows a result over a window (Cor. 6.6).

## Verbs

Each verb has one row. If a row is wrong, the requirements in the last column do not hold.

| Verb | Steps and class | Keys, or `s` and `u` | Stores | Requirements |
|---|---|---|---|---|
| `values` | a constant wire (Def. 7.2) | none | nothing | R1 |
| `rows` | an input wire | none | nothing | R1 |
| `graph-match` | L, then a sequence of J | See [Match](#match-and-traverse). | nothing; it reads the links of the input graph | R5, R6 |
| `where` | L: a row stays if the condition is true | none | nothing | R5 |
| `project` | L: only the named columns, with the same weight | none | nothing | R5 |
| `extend` | L: the input columns and the named ones, with the same weight | none | nothing | R5 |
| `union` | L: the sum of its wires | none | nothing | R5 |
| `distinct` | K, not summarised | `κ(r) = r` | the net weight of each row | R1, R6 |
| `join` | J, with one equality or more | `κ₁` = the left `on` columns, `κ₂` = the right `on` columns | the rows of each side by key | R5, R6 |
| `summarize` | K, for each aggregate below | `κ` = the `by` columns | for each key the state of each aggregate | R1, R6 |
| `window` | L: a row goes to each window that contains `time(e)` | none | nothing | R8 |
| `summarize` after `window` | K, then T | `κ` = (`by`, window start); `s` = window end, `u = ∞` | for each key and window the state | R6, R8 |
| `series` | J, then T; with `fill`: K, J, L, T | `κ₁` = the element column, `κ₂` = the element of the window; `s = −∞`, `u` = window start + `lookback` | for each element its rows and `since` | R1 only without `freshness`; R6, R8 |
| `fold` | K over two inputs, then T (Def. 6.5) | `κ` = the `by` columns; `s` = the close of the window, `u = ∞` | See [Fold](#fold). | R1 not for each program; R6, R8 |
| `retain` | T | `s = −∞`, `u = time(e) + age` | the rows by time | R8 |
| `traverse` | J at most `max` times, then K | See [Traverse](#match-and-traverse). | the rows by start; the depth for each start and ID | R5, R6 |
| `fixpoint` | F, then J with the node rows | See [Recursion](#recursion-r7). | for each node its rows, its edges and its value | R7 |
| `link` | L, then the classes of the present links | the pair of own IDs | the weight of each pair; the classes; the own IDs in the sinks | R1, R4 |
| `nodes` | construction, then merge | See [Elements](#elements-r4-r2). | for each element its parts | R2, R4 |
| `edges` | construction, then merge | See [Elements](#elements-r4-r2). | for each edge its parts | R2, R4 |

- `join`: a key with an absent part joins nothing.
- `summarize`: the verb drops a row with an absent key.
- `window`: each window has the length `period`. One window starts at each `hop`.
- `series`: J joins the rows of the elements with their windows.

### Match and traverse

`graph-match` first selects the nodes and edges by type (L). Then each edge `u → w` of the pattern gives two joins:

- `κ₁ = id(n_u)` and `κ₂ = source(e)`
- `κ₁ = target(e)` and `κ₂ = id(n_w)`

A reference node joins by its ID alone.

`traverse` has these keys:

- J: the key of a row is its start. The key of an edge is the ID that the search reached last.
- K: the key is (start, reached ID). The step keeps the smallest depth.

The limits must agree with `0 ≤ min ≤ max ≤ 64` and `max ≥ 1`. The engine refuses other limits.

### Fold

A `fold` keeps a state for each key over its windows in sequence, also over silent windows. It reads window rows and policy rows. The two inputs have the `by` columns with the same names.

The window rows are one of these:

- a `series`
- a summary of the windows of a `series`
- a `summarize` with the key `windowStart`, if no other verb reads it

The third form gives the fold its windows before their end. If another verb needs the same rows, it needs its own `summarize`.

For each key, the engine stores its policy rows, its windows, its states and its transitions. When the clock moves, it removes a key that has no policy row and no window in memory. A move of the clock is a separate step without rows.

### Aggregates of `summarize`

| Aggregate | Summarised | `φ` and `d`, or the state for each group | Result |
|---|---|---|---|
| `count` | yes | `d = 1`, `Σ w` | a row only if `Σ w > 0` |
| `countif` | yes | `d = 1`, `Σ w·[c]` | |
| `sum` | yes | `d = 1`, `Σ w·v`, exact: 128 bit integers, 256 bit decimals with 28 decimal places | If the sum is too large for the type, it is absent and counts as `overflow`. |
| `avg` | yes | `d = 2`, (`Σ w·v`, `Σ w`) exact | `g = s / n`; absent at `n = 0` or at an overflow |
| `min`, `max` | no | the values with their weights | absent without a value |
| `count_distinct` | no | the values with their weights | |
| `arg_max`, `arg_min` | no | the rows (order, values) with their weights | the row with the greatest or the smallest order; if two are equal, the values decide |
| `percentile(v, p)` | no | the values with their weights (Theorem 7.4 b) | the value at the nearest rank `max(1, ⌈p·n/100⌉)` |

- For `percentile`, each row with a positive weight counts as often as its weight. `n` is the sum of these weights.
- Over windows, you can use only `count`, `sum`, `min`, `max` and `avg`.

## Elements (R4, R2)

| Construct | IDs |
|---|---|
| `graph-match`, `traverse`, `fixpoint` | They copy the ID of an input element into a column. They make no new ID. |
| `nodes` | a copied element column, or `identity(domain, values)` |
| `edges` | `ι(c, source, target)`. The constant `c` is (program, edge key). The type is not a part of the ID. |
| other functions | No function gives an ID. `id(e)` reads an element as text. Only `nodes`, `edges` and `link` can use `identity`. |

For `identity(domain, values)`:

- The ID is `ι(domain, canonical values)`. This is a hash with 130 bits of the tenant, the domain and the canonical values. It is the same for all programs of a tenant.
- The canonical form is a part of the key values `v_j`. The domain selects the form of a text: the exact text, lower case, no spaces at the ends, or the usual form of an address or a UUID.
- A number, an instant or a Boolean gives its normal text.
- The engine writes the ID that represents the class of the element under the present links (Ch. 2, Prop. 2.3).

A merge (Def. 7.4) operates separately for each graph. One program writes one graph.

- Only parts with a positive weight count.
- If two rules create an element with different types or different ends, the element is absent (case 0).
- If one property has two values, the engine drops that property and keeps the other properties (case `s′`).
- If two or more edges have the same source, target and type, only the edge with the smallest ID is present.
- The engine records each conflict.

## Recursion (R7)

The language has two verbs for recursion: `traverse` and `fixpoint`. There is no verb `rollup`. For a total over windows, use `summarize`. For a total over a tree, use `fixpoint`.

### Fixpoint

| Part of R7 | GKQL |
|---|---|
| Order `V`, `⊥` | `{⊥}` and the closed list `order`, smallest value first |
| `h_{a,k}` | the greatest of the own values of the node and of the images of the values on which it depends |
| `V_a`, `ht_a` | `V_a = V`, a chain; `ht_a = \|order\|` |
| `κ_F` | A node row names its key. An edge row names its `from`. |

- The result is the least solution. A circle is permitted.
- Then J adds the node rows. The result has only the keys with a value above `⊥` and with an own row of positive weight.
- If a value is not in `order` when the program runs, the value is `⊥`. The engine counts it.
- After a change, `fixpoint` evaluates only the changed keys and the nodes that reach them over present edges (Theorem 7.6).

The checker refuses a `fixpoint` (R3) in these cases:

- `order` is empty or has a value two times. Or its values do not have the type of the value column.
- The value column is not Text, Integer, Decimal or Boolean.
- An image list does not have one entry for each value of `order`, has an entry that is not in `order`, or goes down.
- The column that selects the image list is not a Text column of the edge rows.
- Its inputs are not data rows, or they have windows.
- It names a key, value, `from` or `to` column that its inputs do not have.
- Its key is a list, a null or a relationship.
- Its `from` and `to` do not have the type of the key.

### Traverse

`traverse` is not a step of the class F. It is a J and a K with at most 64 rounds.

- It follows links only from the starts that a change reaches.
- A new edge decreases the depths from its far end.
- After the loss of an edge, the engine does the search again for each start that reached an end of this edge.

A `fixpoint` can calculate the same result only with the key (start, node). It then needs one edge row for each start and each edge. Thus its work grows with the number of starts times the number of edges.

## Time (R8)

| Construct | Function of `time(e)` and `arr(e)`, or clock selection |
|---|---|
| input of rows with `time` and `lateness` | A row is late if `arr(e) > time(e) + lateness` (Def. 6.1). |
| `window` | a function of `time(e)` only |
| windowed `summarize` | T, `s` = window end, `u = ∞` |
| `retain` | T, `s = −∞`, `u = time(e) + age` |
| `series` | T, `u` = window start + `lookback` |
| `fold` | T, `s` = the close of the window of the transition, `u = ∞` |

### Late rows

- The engine reads a late row and a late withdrawal like any other row. It counts them as `lateRows`.
- A late row changes the results in the windows that the engine still keeps (Prop. 6.7 (2)).
- The arrival time is not a column of the row. Thus a program cannot ignore late rows.

### Windowed `summarize`

- A window can change at least until its end plus the largest lateness of its inputs (Cor. 6.5). By default, the engine keeps a window for 48 hours after its end (`WindowRetentionNs`).
- The engine refuses a program if one of these inputs has no lateness, or if there is no such input. It also refuses a lateness that is longer than the retention.
- While the engine keeps the window, a late row replaces the total of its window (Cor. 6.6 (1)).
- A row for an older window changes no total. The engine marks the window with `historyUnavailable`.
- The window of a row comes from its `time(e)`, also if the row arrives after the end of the window. `nodes` writes an event property at the `windowStart` of the row. It never uses the window of the clock.

### Series

- `since` is the clock at which the first rows of an element arrived. The engine keeps it while the element has a row at the end of each clock.
- `since` comes from the clock, and only a `series` with `freshness` uses it. Thus a `series` without `freshness` meets R1.
- With `freshness`, two runs that end in the same state can give different results (Prop. 8.8). The two runs of that proposition move the clock at each step. Thus each of their states is the last state of its clock.

With `fill`, the progress of a source is a recorded input and not a time. Its records are (source, `until`). The steps are:

1. K finds the greatest `until` of each source.
2. J joins it with the sources that supply the window.
3. L keeps a window that ends at or before `until` minus the hop lag. The hop lag is the length of the window minus its hop.
4. T keeps a window that ends at or before the clock.

With `freshness`, an element without a new record gets a "no data" record:

- The step is T with `s = S + freshness`. `S` is the later of `since` and the end of the newest record.
- The record stays until a newer record comes. It is in the window that contains `S + freshness`.
- If a group has no data, K gives its record by the key of the group. The record is in the greatest window of the records of its members.

### Fold and its policy

- A window closes at its end plus `λ`. This is the lateness of its `window` or of the `series` that it reads. The engine refuses a fold without a lateness.
- The policy of a window is the present policy row with the greatest `since` before the close of the window.
- A row without a key value is not in the fold.
- `since` is the clock at which the policy row arrived. It is 0 if the row was there before the clock first moved. It stays the same while the row is present at the end of each clock.
- This is the same for a policy from a graph and for a policy from rows. Thus each fold is a case of Proposition 8.8 and can fail R1.
- When a window leaves the memory, the fold starts again at the first window in memory that has rows and a policy. It ignores its earlier states.
- If another verb also reads the `series` of the fold, a window leaves the memory at the `lookback` of the series.
