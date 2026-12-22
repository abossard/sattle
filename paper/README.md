# What changed, and why

Graphs that keep their evidence

Sattle reads records and calculates graphs. When a record changes, Sattle calculates only the items that the change can reach. Each result keeps a connection to the records that support it. We explain the method with a telephone call about a dark TV, six short formulas and figures that calculate. We show that the incremental calculation agrees with a recalculation, and when it does not decrease the work. We also show a limit that applies to every engine. If two worlds give the same records, no rule can separate them. On recorded data, Sattle gave the same states as Azure Monitor for 47 signals. We do not know yet how well it explains an unfamiliar system.

## The idea, drawn

1. Your family calls. The TV is dark, and you are 500 km away. You only have their notes. Each number is one note about one cable.
2. Sattle makes a graph from the notes. This was the home in the morning. A thing has power if a path of cables reaches the power station.
3. Mia cleaned behind the sofa and pulled the plug of the power strip. The engine calculated five things again. Four went dark. The phone has a second path.
4. Then she put the plug into the strip itself. Each plug is in, but no path reaches the power station. This is why the TV is dark.
5. The cat lies down on the plug. Nobody can see where it goes. Sattle does not guess. It shows Unknown.

## Two records can describe one item

The label in the fuse box says "Baby room". The plan of the electrician says "Fuse 2". The baby is 31 now. Do the two names describe one fuse? The words do not show it. A coffee stain hides the rest of the plan.

In Sattle, a merge needs its own evidence. You ask Mia to switch "Baby room" off. She shouts: the freezer is quiet. This test is a new record, and it merges the two names. If the test was wrong, you withdraw the record, and the two names split again. The merge does not change the other records, so the split loses nothing.

$$
r \sim s \iff k_r = k_s \;\lor\; (k_r, k_s) \in S^{*}
$$

- $r \sim s$ means that the records r and s describe the same item.
- $k_r = k_s$ means that both records have the same key.
- $S^{*}$ contains the confirmed pairs of keys, and each chain of such pairs.

<!-- figure: identity | Select the test of Mia. The rope is a record too. Without it, the path of the freezer ends at the plan. -->

<details>
<summary>The exact statement</summary>

Let S be the set of confirmed pairs of keys. The items are the classes of the smallest equivalence relation that contains S. When S changes, a class can change only if it contains a key of a changed pair.

</details>

[Play: Is it off now?](https://abossard.github.io/sattle/#play-fuse)

## A result stays while one support stays

Notes 9 and 10 both show that socket 1 is on fuse 1. One is the label, and one is the plan. If the label falls off, the connection stays in the graph. If you also lose the plan, the connection goes.

A result can also have two paths. The phone of Dad has a cable, and it lies on a charging pad. You must break both paths to turn it off. A circle is not a support. If you plug a power strip into itself, each plug is in, but the strip has no power. Do not try this at home. Try it here.

$$
\ell \in G \iff w(\ell) = \sum_{r \in \ell} w(r) > 0
$$

- $\ell \in G$ means that the link is in the graph.
- $w(\ell)$ is the weight of the link.
- $\sum_{r \in \ell} w(r)$ adds the weights of all records of the link. An arrival has the weight +1. A withdrawal has the weight −1.

<!-- figure: support | Select a number to cross out a note. The phone has power until its last path goes. -->

<details>
<summary>The exact statement</summary>

A record can arrive only if it is absent. A withdrawal can remove it only if it is present. Then the sum is the number of records that are present. A rule that follows links gives one equation for each item, and the values have an order. The result is the least solution: the smallest values that agree with all equations. Thus a circle without a source gives no support.

</details>

[Play: Turn off Dad's phone](https://abossard.github.io/sattle/#play-phone)

## The engine calculates only what a change can reach

How many things must the engine check if the label falls off? None. If Dad pulls the cable of his phone? One. If Mia pulls the plug of the power strip? Five.

A change can reach only the things that depend on it. Each cable goes from a thing to the thing that gives it power. Follow the cables backward from the changed cable. You then have all the things that the engine must calculate again. All other things keep their results.

$$
v(x) = \max\Bigl( s(x),\; \max_{x \to y} v(y) \Bigr)
$$

- $v(x)$ is the value of the item x. The values have the order No < Unknown < Yes.
- $s(x)$ is the start value. A source has Yes. An item with a hidden connection has Unknown. All other items have No.
- $\max_{x \to y} v(y)$ is the greatest value of the items that x has a link to.

<!-- figure: change | Select a thing to see its equation with values. Select a number to cross out a note. Dashed rings show the set T. -->

<details>
<summary>The exact statement</summary>

With a circle, the equations can have more than one solution. The result is the least one. Make a set T of items. It contains each item with a changed start value and each item at the start of a changed link. It also contains each item with a path to one of these. No link goes from an item outside T to an item in T. Thus the items outside T are a closed group with the same equations as before, and their least solution stays the same. The incremental calculation reads only links that touch T. It can read the same link more than one time.

</details>

How much work does this save? The city can have 1,000 homes. One plug still reaches five things, and the engine reads 15 rows. A recalculation reads 36,998 rows. But if a digger cuts the main cable, the change reaches every home. The incremental calculation then reads more rows than a recalculation.

<!-- figure: cost | The page counts the rows that its small engine reads. The engine also keeps a list of all connections, and this list is not in the count. The homes are copies of one home. -->

[Play: What goes dark?](https://abossard.github.io/sattle/#play-dark)

## The incremental calculation must be exact

A fast result has no value if it is almost correct. Uncle Bob keeps a list: which device gets power from which socket? He joins two lists. One shows which device is in which strip. The other shows which strip is in which socket.

Each evening, Bob compares the new devices with the old strips. Then he compares the old devices with the new strips. On Christmas Eve, a new red strip arrives, and the Christmas lights go into it. Both are new. No step compares them, so the lights are on, but they are not on the list of Bob.

$$
\Delta(A \bowtie B) = \Delta A \bowtie B \;+\; A \bowtie \Delta B \;+\; \Delta A \bowtie \Delta B
$$

- $\Delta(A \bowtie B)$ is the change of the result.
- $\Delta A \bowtie B$ joins the new devices with the old strips.
- $A \bowtie \Delta B$ joins the old devices with the new strips.
- $\Delta A \bowtie \Delta B$ joins the new devices with the new strips. Bob forgets this term.

<!-- figure: exactness | Move the sliders. The area of each part is a number of pairs. Bob forgets the corner. -->

The [check on this site](https://abossard.github.io/sattle/#check) makes 2,000 random histories. If you put this fault into the check, most histories give an incorrect result. The check then removes each change that is not necessary to show the fault.

<details>
<summary>The exact statement</summary>

A and B are finite collections of rows with integer weights. ΔA is the new collection minus the old collection. A join multiplies the weights of two rows that agree on the key. Multiplication distributes over addition, so the difference has exactly these three terms. If each operation of a rule without cycles gives its exact change, the operations in dependency order give the exact change of the result.

</details>

[Play: Uncle Bob's list](https://abossard.github.io/sattle/#play-bob)

## Each record has two times

At 16:00 you look at your notes. The freezer is on, so you buy ice cream. At 19:00, at dinner, Grandma says: "At three I pulled a plug for the vacuum cleaner." Now the notes show that the freezer was off at 16:00. Nobody lied. The event time is 15:00, and the arrival time is 19:00.

A system that keeps only one time loses one of these answers. It loses the correction, or it loses the information that you had at 16:00. If the system keeps both times, it can answer both questions. It also proves that the ice cream was not your fault.

$$
a(t, n) = \operatorname{last}\,\{\, r \;:\; e_r \le t,\; k_r \le n \,\}
$$

- $a(t, n)$ is the answer about the time t with the evidence of the time n.
- $e_r \le t$ selects the records with an event time that is not after t.
- $k_r \le n$ selects the records that arrived not later than n.

<!-- figure: time | Move the two clocks. The blue field contains the notes that can answer the question. -->

<details>
<summary>The exact statement</summary>

A record with the event time e and the arrival time k can change only the answers with t ≥ e and n ≥ k. The function "last" selects the record with the latest event time. If two records have the same event time, it selects the record that arrived later.

</details>

[Play: Who melted the ice cream?](https://abossard.github.io/sattle/#play-freezer)

## Some questions have no answer in the records

Is the light in the fridge off when the door is closed? You open the door, and the light is on. You open it very quickly, and the light is on. This test can never decide.

If two worlds give the same records, a rule gives the same answer in both. If the correct answers are different, the rule is wrong in one world, or it gives Unknown in both. A better rule cannot change this. A better question can: which instrument shows a difference between the two worlds? Leave a phone inside that makes a video.

Computers have the same problem. A shop accepts an order and answers "created". The queue shows no waiting message. Is the order in the database? We tested this on 14 December 2026 with a public sample shop on one computer. We examined one order at two times. While the reader of the queue was paused, the database contained no order. After the reader resumed, it contained one order. The first two readings were the same at both times.

$$
O(a) = O(b) \;\Rightarrow\; q(a) = q(b)
$$

- $O(a) = O(b)$ means that the worlds a and b give the same records.
- $q(a) = q(b)$ means that the correct answer is the same in both worlds.

<!-- figure: limits | The recorded order. Select the readings that the rule can use. The last row is the correct answer. A rule does not see it. -->

<details>
<summary>The exact statement</summary>

Here, a rule is any function from records to an answer. Examine each pair of possible worlds a and b. A rule that is always correct exists if and only if the formula holds for each pair. If it fails for one pair, no rule is correct in both worlds of the pair. If it holds, use the common answer of all worlds that give the same records. This proves that a function exists. It does not prove that the language of Sattle can express it.

</details>

[Play: The fridge light](https://abossard.github.io/sattle/#play-worlds)

## What we checked and measured

<!-- figure: speed | One change in a graph of packages, before and after the correction. Each value is the median of 40 changes on a busy computer. Each line on the scale is ten times more. -->

**The calculation.** The engine and a separate evaluator calculated the graphs of 72 small systems. After each batch, both gave the same graphs. The two programs use the same parser and the same rule checker. For six rules, we also compared the engine with SQLite, which uses no code of Sattle. All 5,742 results were the same.

**A fault that both programs had.** Two programs can agree and both be wrong. The engine and the evaluator kept a pair of rows after the withdrawal of one row. Both used the same incorrect condition for late data. An example with two rows showed the fault. We corrected it, and the example now gives the correct result.

**The speed.** One type of join copied the complete state before each step. For 16,000 packages, one change needed 3,341 ms. We removed the copy, and one change now needs 0.045 ms. The engine needs about 1.4 times the memory for such a join.

**Real data.** We used recorded data from a health model in Azure Monitor. Sattle gave the same state as Azure for all 47 signals that we compared, at two recorded times. The states were the same at both times, and 38 signals were Healthy. The rules were an input to this test. Thus the test shows a correct calculation on real data. It does not show that Sattle can find these rules.

**The experiment that we could not complete.** We wanted to measure how well Sattle explains an unfamiliar system. We stopped before the first measurement. No independent record connected a delivery to the stored document. Without this record, we did not have the correct answer for the score.

[All results and their limits](https://abossard.github.io/sattle/#check)

## What is known, and what we add

**Incremental calculation.** [Gupta, Mumick and Subrahmanian](https://doi.org/10.1145/170035.170066) count the derivations of a view. For a recursive view, their method deletes too much and then derives it again. The small engine on this site uses this second method. [Differential dataflow](https://www.microsoft.com/en-us/research/publication/differential-dataflow/) includes nested iteration. [DBSP](https://arxiv.org/abs/2203.16684) gives a general method for rich query languages. [Szárnyas](https://arxiv.org/abs/1712.04108) describes a method for a part of the queries on property graphs.

**Evidence and time.** [Green, Karvounarakis and Tannen](https://doi.org/10.1145/1265530.1265535) describe how records combine to support a result. [Zhou and colleagues](https://doi.org/10.1145/1807167.1807234) keep the origin of each result while the rules of a network operate. [Snodgrass and Ahn](https://doi.org/10.1145/318898.318921) separate the time of a fact from the time at which a database stores it.

**Limits.** [Imieliński and Lipski](https://doi.org/10.1145/1634.1886) give conditions for correct calculations with unknown values. [Halpern and Moses](https://arxiv.org/abs/cs/0006009) describe the knowledge of an observer with the worlds that look the same. [Nash, Segoufin and Vianu](https://doi.org/10.1145/1806907.1806913) examine when a set of views decides a query. [Orion](https://www.usenix.org/conference/osdi-08/automating-network-application-dependency-discovery-experiences-limitations-and) finds dependencies in network traffic and reports its limits.

**The home is an example.** In the home, one path to the power station is sufficient. A cloud service often needs all its parts. That is a different rule, and the figures on this page do not show it.

**What we add.** We claim no new algorithm and no new theorem. We give a combination in one system that a person can test. The rules are graphs. Each result keeps its evidence. The author of a rule defines when it gives Unknown, and the next rule can use this value. We did not compare this combination with the nearest systems. We do not know if it helps an operator with an unfamiliar system.

## Continue

- The [core paper](core/README.md) gives the definitions and the proofs.
- The [evidence index](../EVIDENCE.md) gives the command and the limit for each check.
- The [references](references.md) give the sources of the core paper.
