# What changed, why, and what no rule can know

Sattle reads records and calculates graphs. A rule makes a graph from records or from another graph. When a record changes, the engine calculates only the items that the change can reach. Each result keeps a connection to the records that support it. If a source reports a gap that can change a result, a rule can give Unknown. If a record is lost and no source reports the loss, the engine cannot detect it. This paper explains the method with one small pond. It shows that the incremental calculation agrees with a recalculation. It also shows when the incremental calculation does not decrease the work. One limit applies to every engine. If two worlds give the same records, no rule can separate them. The last sections give our checks, our measurements and the experiment that we could not complete.

## Two records can describe one item

<!-- figure: identity | The vet confirmed that both lists contain the same hare J. The rope is also a record. Without it, the graph has three hares. -->

Two boats arrive. Each passenger list has a hare with the tag J. Is it one hare or two? The tag is only a word on a list. Equal names do not prove that two items are the same.

In Sattle, a merge needs its own evidence. A vet confirms that both records describe one hare. The graph then shows one hare with two records. If the vet withdraws this statement, the hare splits into two items, and each item keeps its own record. The merge does not change a record, so the split loses nothing.

<details>
<summary>The exact statement</summary>

Let S be the set of confirmed pairs of keys. Two records describe the same item if and only if their keys are equal or a chain of pairs in S connects the keys. The items are the classes of the smallest equivalence relation that contains S. When S changes, a class can change only if it contains a key of a changed pair.

</details>

[Play: One hare or two?](#play-hares)

## A result stays while one support stays

<!-- figure: support | Records 2 and 3 are withdrawn. The heron is still Fed, because it eats perch and perch eat minnows. -->

In the pond, each record shows that one animal eats another. Records 2 and 3 both show that the heron eats minnows. If you withdraw one of them, the link stays. If you withdraw both, the link goes. The heron is still Fed, because it also eats perch, and perch eat minnows.

Thus a withdrawal removes one support. It does not remove the result. The result goes when its last support goes. A circle is not a support. If two fish eat only each other, both are Hungry.

<details>
<summary>The exact statement</summary>

A record can arrive only if it is absent. A withdrawal can remove it only if it is present. An arrival has the weight +1, and a withdrawal has the weight −1. A link is in the graph if and only if the sum of the weights of its records is greater than zero. A rule that follows links gives one equation for each item, and the values have an order. The result is the least solution: the smallest values that agree with all equations. Thus a circle without a source gives no support.

</details>

[Play: Starve the heron](#play-cut)

## The engine calculates only what a change can reach

<!-- figure: change | The page counts the rows that its small engine reads. The incremental calculation keeps a list of all links between two changes, and this list is not in the count. For separate ponds, the number of ponds has no effect. If one spring supplies all ponds, a change at the spring reaches every item. The incremental calculation then reads more rows than a recalculation. -->

A change can reach only the items that depend on it. In the pond, each arrow goes from an animal to its food. Follow the arrows backward from the changed link. You then have all the items that the engine must calculate again. All other items keep their results.

<details>
<summary>The exact statement</summary>

Use the order No < Unknown < Yes. Each item x has one equation. Its value is the greatest of its start value and the values of all items y with a link x → y. With a circle, the equations can have more than one solution. The result is the least one. Make a set T of items. It contains each item with a changed start value and each item at the start of a changed link. It also contains each item with a path to one of these. No link goes from an item outside T to an item in T. Thus the items outside T are a closed group with the same equations as before, and their least solution stays the same. The incremental calculation reads only links that touch T. It can read the same link more than one time.

</details>

[Play: Who gets a visit?](#play-wave) · [Explore: select 1,000 copies](#explore)

## The incremental calculation must be exact

<!-- figure: exactness | An evening without withdrawals. The complete square is the new result. The white part is the old result. The clerk adds the two strips and forgets the corner. -->

A fast result has no value if it is almost correct. A clerk joins two lists: passengers with their boats, and boats with their ports. Each evening, the clerk compares the new passengers with the old boats. Then the clerk compares the old passengers with the new boats. No step compares a new passenger with a new boat.

`Δ(A ⋈ B) = ΔA ⋈ B + A ⋈ ΔB + ΔA ⋈ ΔB`

The clerk forgets the last term. The check on this site makes 2,000 random histories. Each history has five days with changes in both lists. If you put this fault into the check, most histories give an incorrect result. The check then removes each change that is not necessary to show the fault.

<details>
<summary>The exact statement</summary>

A and B are finite collections of rows with integer weights. ΔA is the new collection minus the old collection. A join multiplies the weights of two rows that agree on the key. Multiplication distributes over addition. Thus (A + ΔA) ⋈ (B + ΔB) − A ⋈ B has exactly these three terms. If each operation of a rule without cycles gives its exact change, the operations in dependency order give the exact change of the result.

</details>

[Play: The lazy clerk](#play-clerk) · [Check: put the fault into the engine](#check)

## Each record has two times

<!-- figure: time | Each circle is a record. The question is about 06:00. The blue field contains all records that can answer it at 06:12. -->

At 06:00, a station board showed Hold. Today the archive shows Clear for the same minute. Both are correct. At 06:12, a correction arrived for 05:58. The event time is 05:58, and the arrival time is 06:12.

A system that keeps only one time loses one of these answers. It loses the correction, or it loses the information that the dispatcher had at 06:00. If the system keeps both times, it can answer both questions.

<details>
<summary>The exact statement</summary>

Each record has an event time e and an arrival time k. The answer about time t with the evidence of time n uses only records with e ≤ t and k ≤ n. A record with the times (e, k) can change only the answers with t ≥ e and n ≥ k. In this example, the record with the latest event time counts. If two records have the same event time, the record that arrived later counts.

</details>

[Play: The 06:00 board](#play-board)

## Some questions have no answer in the records

<!-- figure: limits | One recorded order, before and after the reader resumed. The first two readings are the same. The third reading is different. -->

A shop accepts an order and answers "created". The queue shows no waiting message. Is the order in the database? We tested this on 14 December 2026 with a public sample shop on one computer. We examined one order at two times. While the reader of the queue was paused, the database contained no order. After the reader resumed, it contained one order. The answer of the shop and the number of waiting messages were the same at both times.

If two worlds give the same records, a rule gives the same answer in both. If the correct answers are different, the rule is wrong in one world, or it gives Unknown in both. A better rule cannot change this. A better question can: which instrument shows a difference between the two worlds? Here it is the number of messages without a receipt. It is one in the first world and zero in the second world.

<details>
<summary>The exact statement</summary>

Let O(w) be the records that world w gives, and let q(w) be the correct answer. Here, a rule is any function from records to an answer. Examine each pair of possible worlds a and b. A rule that is always correct exists if and only if O(a) = O(b) implies q(a) = q(b) for each pair. If one pair does not agree with this condition, no rule is correct in both worlds of the pair. If all pairs agree, use the common answer of all worlds that give the same records. This proves that a function exists. It does not prove that the language of Sattle can express it.

</details>

[Play: Two worlds](#play-worlds)

## What we checked and measured

<!-- figure: speed | The Sattle engine calculates one change in a graph of packages. Each value is the median of 40 changes on a busy computer. -->

**The calculation.** The engine and a separate evaluator calculated the graphs of 72 small systems. After each batch, both gave the same graphs. The complete suite of 784 tests passed on 22 December 2026. The two programs use the same parser and the same rule checker. For six rules, we also compared the engine with SQLite, which uses no code of Sattle. All 5,742 results were the same. The small engine on this site and the Sattle engine gave the same results at all 61 recorded times of one random history. The check in your browser examines only the small engine.

**A fault that both programs had.** Two programs can agree and both be wrong. The engine and the evaluator kept a pair of rows after the withdrawal of one row. Both used the same incorrect condition for late data. An example with two rows showed the fault. We corrected it, and the example now gives the correct result.

**Real data.** We used recorded data from a health model in Azure Monitor. Sattle gave the same state as Azure for all 47 signals that we compared, at two recorded times. The states were the same at both times, and 38 signals were Healthy. The rules were an input to this test. Thus the test shows a correct calculation on real data. It does not show that Sattle can find these rules.

**The experiment that we could not complete.** We wanted to measure how well Sattle explains an unfamiliar system. We stopped before the first measurement. No independent record connected a delivery to the stored document. Without this record, we did not have the correct answer for the score.

[Check: all results and their limits](#check)

## What is known, and what we add

Incremental calculation is not new. [Gupta, Mumick and Subrahmanian](https://doi.org/10.1145/170035.170066) count the derivations of a view. For a recursive view, their method deletes too much and then derives it again. The small engine on this site uses this second method. [Differential dataflow](https://www.microsoft.com/en-us/research/publication/differential-dataflow/) includes nested iteration. [DBSP](https://arxiv.org/abs/2203.16684) gives a general method for rich query languages. [Szárnyas](https://arxiv.org/abs/1712.04108) describes a method for a part of the queries on property graphs. [Green, Karvounarakis and Tannen](https://doi.org/10.1145/1265530.1265535) describe how records combine to support a result. [Zhou and colleagues](https://doi.org/10.1145/1807167.1807234) keep the origin of each result while the rules of a network operate.

The two times are not new. [Snodgrass and Ahn](https://doi.org/10.1145/318898.318921) separate the time of a fact from the time at which a database stores it. [Imieliński and Lipski](https://doi.org/10.1145/1634.1886) give conditions for correct calculations with unknown values.

The limit is not new either. [Halpern and Moses](https://arxiv.org/abs/cs/0006009) describe the knowledge of an observer with the worlds that look the same. [Nash, Segoufin and Vianu](https://doi.org/10.1145/1806907.1806913) examine when a set of views decides a query. [Orion](https://www.usenix.org/conference/osdi-08/automating-network-application-dependency-discovery-experiences-limitations-and) finds dependencies in network traffic and reports its limits.

We claim no new algorithm and no new theorem. We give a combination in one system that a person can test. The rules are graphs. Each result keeps its evidence. The author of a rule defines when it gives Unknown, and the next rule can use this value. We did not compare this combination with the nearest systems. We do not know if it helps an operator with an unfamiliar system.

## Continue

- The [core paper](core/README.md) gives the definitions and the proofs.
- The [evidence index](../EVIDENCE.md) gives the command and the limit for each check.
- The [references](references.md) give the sources of the core paper.
