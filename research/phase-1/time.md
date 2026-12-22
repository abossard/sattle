# What changes at each logical cut?

12 December 2026 · [Pairs](pairs.md) · [Calculation](evidence/cuts.py)

This page gives the correct answers for a small history with duplicates, corrections, withdrawals and losses. It asks two questions about the interval W:

* Does at least one attempt from A go to B?
* Does the client of the specified trial get a response with a 2xx status?

A transport record can answer only the first question. An additional record from the client answers the second question.
The [calculation](evidence/cuts.py) uses the full history. It does not use the Sattle engine.

## Clock and support

* **Interval.** W starts at 0 seconds and ends before 10 seconds. The event times in this example are exact. The clock can stay the same while the cut number increases.
* **Time error.** If a time t has the error ε, the possible times are t−ε to t+ε. Give a definite answer only if all possible times agree. Without a limit for the error, do not compare times from two clocks.
* **Versions.** For each key, use the highest version from the source. A copy of the same version adds no support. Different values for the same version are a conflict. A higher deletion version removes the fact but stays in the history.
* **Records f and g.** Each gives one attempt from A to the address x at the specified time.
* **Record j.** It connects the address x to one controller during W.
* **Record z.** It confirms or rejects that all attempts in W are known. This is a strong assumption, and later evidence can withdraw it. A timer cannot supply it.
* **Record k.** It gives the status that the client received at second 9.
* **Late changes.** Accept a late correction and calculate the answer for W again until 30 seconds. Keep the previous answers in the history. At 30 seconds, the current view expires.

The times 10 and 30 are choices for this test. They are not recommendations.

## Hand calculation

Each row is one cut. All the additions in a row occur together. The column j gives the current support for the connection. Y is a supported yes, N is a supported no and ? is no answer.

| Cut | Clock | Change | j | z | A → B in W | Client 2xx |
| ---: | ---: | --- | --- | --- | --- | --- |
| 0 | 0 | empty | – | – | ? | ? |
| 1 | 5 | f1 at 4 | – | – | ? unbound | ? |
| 2 | 6 | j1 maps x to B | j1 | – | Y f1 | ? |
| 3 | 6 | redeliver f1 | j1 | – | Y f1 | ? |
| 4 | 10 | f2 withdraws f1 | j1 | – | ? | ? |
| 5 | 12 | z1 complete | j1 | z1 | N | ? |
| 6 | 12 | z2 reports loss | j1 | z2 | ? gap | ? |
| 7 | 14 | late g1 at 8 | j1 | z2 | Y g1 | ? |
| 8 | 15 | j1 also names D | j1×2 | z2 | ? conflict | ? |
| 9 | 16 | j2 confirms B | j2 | z2 | Y g1 | ? |
| 10 | 16 | g2 corrects time to 10 | j2 | z2 | ? gap | ? |
| 11 | 17 | stale g1 | j2 | z2 | ? gap | ? |
| 12 | 18 | z3 complete after repair | j2 | z3 | N | ? |
| 13 | 19 | f3 restores at 6, z4 revokes coverage | j2 | z4 | Y f3 | ? |
| 14 | 20 | k1 says 200 | j2 | z4 | Y f3 | Y k1 |
| 15 | 21 | k2 corrects to 503 | j2 | z4 | Y f3 | N k2 |
| 16 | 22 | k3 withdraws status | j2 | z4 | Y f3 | ? |
| 17 | 30 | display expiry | j2 | z4 | expired | expired |

Cut 5 also needs the deletion f2. Cut 12 needs f2 and g2, because g2 moves the attempt out of W. Cut 16 gives no answer because of k3.
To explain an absence, keep the coverage record and the replaced versions. If two records support one link, the withdrawal of one record changes the support and keeps the link.

## Challenges and comparison

From the repository root, run this command.

```sh
python3 -B research/phase-1/evidence/cuts.py
```

* The calculation matched all 18 pairs of answers. The records of each cut arrived forward, in reverse and two times.
* All 24 sequences of f1, j1, f2 and z1 gave the same answer at clock 12.
* A rule that drops late records first fails at cut 7.
* A rule that uses the last arrival can bring back g1 at cut 11.
* A rule that uses a forwarded packet as a success first fails at cut 2.

The calculation gives no answer in some cases for which a more exact rule can give one. For example, it needs a connection j for each negative answer.

An incremental calculation must give the same answer as this full calculation at each equal cut. [DBSP](https://arxiv.org/abs/2203.16684) gives the general theory for incremental calculation. [Watermarks in Stream Processing](https://www.vldb.org/pvldb/vol14/p3135-begoli.pdf) distinguishes guaranteed times from estimates. [The core paper](../../paper/core/ch06-time.md#61-two-times-and-a-clock) separates a late record from the decision to drop it.

At d6d5b40, two tests of the engine showed limits: a clock step could supply a missing start time, and a conflict could remove a required property. Both are corrected. The [Phase 2 report](../phase-2/runtime.md#present-state) names the present tests.
