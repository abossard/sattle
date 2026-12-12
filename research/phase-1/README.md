# What can a static rule discover?

**Follow-up.** [Offline fixes and current checks](follow-up.md) supersede the original converter, tutorial and scoring observations below. Use b48a6af to reproduce the historical result.

Phase 1 · 2026-12-12 · [Acceptance tests](../../PLAN.md#phase-1-checklist)

**Static rules can establish useful, bounded facts. They cannot always recover how an unfamiliar workload works and how well it serves users from Azure observations alone.** Keep the complete Azure execution fixed. After the last response a browser can render immediately or stall for five seconds without sending another signal. The same platform observations admit different user latencies and opposite deadline outcomes. No graph transformation can recover the missing distinction.

In the original study there were three different reasons to withhold an answer. Each calls for a different response.

| Reason | Example | What would help |
| --- | --- | --- |
| The observer never saw it | A broker reports two deliveries. Swapping which consumer committed which order need not change the counts. | A per-message effect bound to the actual consumer, or a justified guarantee with equivalent information. |
| Collection lost it | The same log rows with and without a partial-query warning emitted identical records. | Preserve query status, coverage and source receipts through conversion. A successful query still cannot certify upstream completeness. |
| Interpretation changed its meaning | Two same-name pods with different UIDs survive conversion. With a missed deletion the original tutorial master lost UID but retained ready=true. | Inspect identity, conflict and withdrawal at each logical cut. A name alone cannot establish continuity. |

## Reading the results

1. [Claim contracts](claims.md) state the exact information test and eleven questions. A controller pair can have an observed transport attempt, an independently witnessed received operation or a causal effect under an intervention. Each requires its own evidence.
2. [Source matrix](sources.md) follows fields from native observations to records. The earlier local count of 209 forwards with nearby drops reproduced. All 834 selected drops lacked an explicit reply flag.
3. [Twenty paired tests](pairs.md) separate ten equal-input cases from eight conversion losses and two positive controls. The [replacement replay](pairs.md#when-a-replacement-loses-its-uid-in-the-graph) checks the running engine. [Eighteen cuts](time.md) give independent expected answers under duplicates, corrections, withdrawal, loss and clock changes.
4. [Full AKS Store](sample.md) separates browser acknowledgement, publisher acceptance, consumer receipt, database insertion, settlement and worker status. The admin UI calls status 1 Completed while the worker writes Processing. Treating it as fulfillment would manufacture ground truth.
5. [Blinded experiment](experiment.md) and [preregistration](protocol.md) define a demanding future test, including missing outcomes, source removal, overhead and two scoring attacks. A correct abstention can reveal an information limit and still fail the coverage target. [Independent audit](audit.md) records checks and changes.

**Open empirical question.** How often does a generic, untuned deployment have enough independent support for a useful answer, at what delay and cost? The study specifies how to find out. It provides no deployed accuracy, cost estimate, user study or proof of complete implementation. The most useful starting point for later architecture review is the UID example, where the distinguishing information is available before the graph is built.

## Public reproduction

These scripts now verify the [corrected behavior](follow-up.md#verify-the-correction). From the repository root run the following with Python 3.15.3. These checks use only tracked files and the standard library. Detailed collector, .NET and Go commands are in the linked reports. The sample checks require public source and registry access unless the exact inputs are cached.

```sh
set -e
for check in research/phase-1/evidence/*.py
do
  python3 -B "$check"
done
```

## Starting checkpoint

From the Sattle root, `git rev-parse --show-toplevel`, `git remote -v`, `git branch --show-current`, `git rev-parse HEAD origin/main` and `git ls-remote --symref origin HEAD refs/heads/main` agreed on the requested checkout, https://github.com/abossard/sattle and main at **d6d5b40ed821502933773fcbb6ffd228d1fbf484**. No diff from [5ea2db8](../phase-0/baseline.md) in engine, lab, paper or Canvas. Index clean. `git status --porcelain` had 473 deletions and 23 modifications. `git diff --binary | shasum -a 256` matched the earlier `8eece2210346dd7c7eb2900a0e1898529bdc84829f9f933e1462759a7bad695c`. Preserve these unrelated edits.

`python3 archive/github/verify.py` verified 219 files. In [closure.json](../../archive/github/closure.json), manifest SHA-256 matched the [snapshot](../../archive/github/manifest.json), sorted numbers matched all 48 original open numbers, event IDs were distinct and each archived numeric issue ID matched a closed receipt with reason `not_planned`. Zero reported open afterwards. This checks the historical record only. No issue operations.
