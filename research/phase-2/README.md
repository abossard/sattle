# Reconciling Sattle

Phase 2 · 12 December 2026 · [Plan](../../PLAN.md#phase-2-checklist)

**Sattle can maintain a graph correctly while losing what an operator needs to justify it.** Two histories can have equal graphs and different answers after the same withdrawal. Even a fully reconstructed graph can refer to a name instead of a lifetime, or describe forwarding without establishing delivery.

Start with [the same-name replacement](replacement.md). A single complete relist removes u and installs v. With one row per batch the published middle graph is empty. With the larger batch only v appears. Both are compatible with a service that stayed available. The new identity solves the original collision, while the missing interval remains unknown.

[The model](model.md) separates the received evidence, declared logical input, computation, publication and independently measured target. **Compare like cuts.** Recompute from surviving evidence for the semantic check. Apply every published change against its actual predecessor for the delivery check. Ask which worlds remain possible for the workload check. The three questions require different evidence.

## Discrepancies and proposed decisions

The table ranks choices by risk of a confident false statement, breadth of downstream effect and ability to detect a failure later. The ranking is investigator judgment. It sets no product or implementation mandate. All probes are offline. Source links refer to 69ddfcd unless identified as historical.

| Priority and intended law | Implementation and decisive check | Consequence and recommendation for review |
| --- | --- | --- |
| 1 · **Subject and evidence cut.** Each claim identifies one generation or explicitly names a slot. Bind only within justified intervals. | [Collector](../../lab/collector/capture.py#L567) and [tutorial](../../engine/tutorial/tutorial.ingest.gkql.json#L595) separate Pod UIDs. [Cross-release and adversarial cases](replacement.md) show a reused owner, name-only link, same-version disagreement and file-order-dependent call. [Host deduplication](runtime.md#adapter-and-host-challenges-from-the-external-review) can skip conflicting content. | An accurate Pod ID does not make a unique controller or prove an operation. Preserve native versions, scope and ordering uncertainty through every join. Dispute conflicting copies. Withhold ambiguous attributions. |
| 2 · **Coverage and finality.** A negative needs an exhaustive scope. A final result needs all changing contributors bounded. | [Progress](../../engine/src/Sattle.Runtime/Replay.cs#L299) precedes validation. [Window cutoff](../../engine/src/Sattle.Runtime/Operators.cs#L929) can freeze a joined result while another input is still admissible. [Temporal tests](runtime.md) include a one-nanosecond correction through the adapter, a stale pair at second 300 and a frozen policy transition. | Require revision from sufficient history or explicit incomplete status. Reserve finality for proved horizons, including joins, policy and corrections. Keep provisional policy state separate from observed absence. |
| 3 · **Recomputation.** A checked rule gives one legal, typed answer on the same declared state. | [564 schedules](runtime.md#a-positive-bounded-result) match. [Counterexamples](runtime.md#minimal-challenges-to-other-premises) reach [shared lowering](../../engine/src/Sattle.Gkql/GkqlSource.cs#L637), [source binding](../../engine/src/Sattle.Runtime/Engine.cs#L397), [merge](../../engine/src/Sattle.Runtime/ElementLayer.cs#L477), numeric and tuple encodings. | Quarantine untypable facts. Require complete fan-out, structural order keys, framed tuples and a defined numeric domain. Preserve generated prefix oracles and negative controls independently of evaluator agreement. |
| 4 · **Explanation.** A claim identifies a consistent derivation, including replacements, alternatives and policy. | [Reader](../../engine/src/Sattle.Runtime/LineageReader.cs#L58) pages current bindings. [Canvas](../../canvas/src/source/engine.ts#L364) joins pages. [501 distinct supports](publication.md#two-pages-one-impossible-answer) can match neither cut. Even at a fixed cut a cursor tie can omit one source. Master lineage can stop at the input type. | Version support independently of graph structure. Pin pages and cached answers to one cut and order by the full source tuple. Keep source keys, disputed alternatives, exclusions and policy versions. Withdraw or replace explanations when only support changes. |
| 5 · **Delivery and restart.** A restored prefix must predict the same continuation. | [Journal comparison](../../engine/src/Sattle.Runtime/Journal.cs#L298) and [subscription](../../engine/src/Sattle.Runtime/Host.cs#L786) pass ordinary controls. [Injected wrong seal and different-run resume](publication.md#restart-retention-and-reconnect) expose narrower guarantees. [Patch composition](evidence/algebra.fsx) can hide an illegal intermediate state. | Bind a checkpoint to the actual prefix and serialized state. Validate constituent transitions. Resume only within the same history, otherwise refresh and flag the missing interval. Test a discriminating future change. |

A field result would still require the [independent truth and timing protocol](../phase-1/protocol.md). The tested examples fail its inspection criterion. No future field run has been scored. They establish no prevalence, measured utility, reliability rate or impossibility of a useful bounded deployment. The [earlier scope and measurement caveats](../phase-0/runtime.md#scale-evidence) stand. This investigation neither reruns the million-scale workload nor certifies all GKQL verbs or the 42 core statements.

## Reproduce by question

| Question | From a full Git clone |
| --- | --- |
| What changed across releases? | [Two builds, 20 matrix replays, producer control and 24 additional CLI replays](replacement.md#reproduction) |
| Which laws are conditional? | [Proofs and premises](model.md) and `python3 -B research/phase-2/evidence/contracts.py` |
| Where does the reference agree incorrectly? | [Expected and actual results](runtime.md) and `bash research/phase-2/evidence/runtime.sh` |
| What can operators recover? | [Host, SQLite, fake transport, Canvas and regression commands](publication.md#reproduction) |

## Starting receipt

`git rev-parse --show-toplevel` returned `/Users/abossard/Desktop/projects/sattle`. `git remote -v` showed https://github.com/abossard/sattle for fetch and push. `git branch --show-current` gave main. `git rev-parse HEAD origin/main` and `git ls-remote --symref origin HEAD refs/heads/main` agreed on **69ddfcd3a942d6b71f576aaf36e5589b995f58e7**, GitHub default main. Clean index. `git status --porcelain` gave 473 unstaged deletions and 23 modifications, `git diff --binary | shasum -a 256` gave `8eece2210346dd7c7eb2900a0e1898529bdc84829f9f933e1462759a7bad695c`, matching the [original receipt](../phase-0/baseline.md). Excluded these changes throughout.

Read the [recovery](../phase-0/README.md), [first audit](../phase-0/audit.md), [observation study](../phase-1/README.md), [second audit](../phase-1/audit.md) and [corrections](../phase-1/follow-up.md) with their investigation reports and project records. Reran the [five public scripts](../phase-1/README.md#public-reproduction) with Python 3.15.3. They passed including ten equal-input pairs, ten retained distinctions or different dispositions, 18 cuts, 206 emitted rows, the blinding controls and adversarial scoring. No private capture required. This verifies the offline checks only.
