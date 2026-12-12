# Reconciling Sattle

Phase 2 · 12 December 2026 · [Plan](../../PLAN.md#phase-2-checklist) · [Independent audit and corrections](audit.md) · [Gemini 4 Neon review](neon.md)

**Sattle can maintain a graph correctly while losing what an operator needs to justify it.** Two histories can have equal graphs and different answers after the same withdrawal. Even a fully reconstructed graph can refer to a name instead of a lifetime, or describe forwarding without establishing delivery.

See the [pod replacement test](replacement.md). One full relist removes u and adds v. With one row in each batch, the intermediate graph is empty. In the initial test at threshold 50, the reader sees only v. [Other inputs](replacement.md#batch-threshold-and-receipt-groups) can give an empty name slot at threshold 50 or 2,000. None of these results shows an interruption of service.

[The model](model.md) separates the received evidence, declared logical input, computation, publication and independently measured target. **Compare like cuts.** Recompute from surviving evidence for the semantic check. Apply every published change against its actual predecessor for the delivery check. Ask which worlds remain possible for the workload check. The three questions require different evidence.

## Discrepancies and proposed decisions

The table ranks choices by risk of a confident false statement, breadth of downstream effect and ability to detect a failure later. The ranking is investigator judgment. It sets no product or implementation mandate. All probes are offline. Source links refer to 69ddfcd unless identified as historical.

| Priority and intended law | Implementation and decisive check | Consequence and recommendation for review |
| --- | --- | --- |
| 1 · **Identity and time.** Identify the incarnation and the cut for each claim. | The [pod test](replacement.md) gives two different UIDs. An owner name can identify different objects. [Host admission](runtime.md#adapter-and-host-challenges-from-the-external-review) can remove evidence of a conflict. | Keep the UID and the source version. Use only a [permitted version sequence](model.md#version-sequence). Keep all maximal versions. Identify each receipt group. |
| 2 · **Coverage.** Identify the source, scope and interval for each observation. | An [applicable withdrawal](runtime.md#a-window-keyed-by-one-side-of-a-join) can leave a previous result. A [loss marker](runtime.md#loss-of-data-from-a-different-source) can affect a different source. A [policy conflict](runtime.md#policy-conflict) can leave a state without a conflict indication. | Keep the source with each loss marker. Show missing policies and conflicts. Do the calculation again after corrections. If data are missing, identify the gap. |
| 3 · **Recalculation.** Compare the results at common cuts. | The [test oracle](runtime.md#a-positive-bounded-result) agreed for 564 batch sequences. [Other tests](runtime.md#minimal-challenges-to-other-premises) show problems with ports, property types and aggregates. [Different pairs](runtime.md#property-types-and-conflict-text) can give the same conflict text. | Compare the values and their types directly. Examine all input ports. The test oracle must not use the engine or the reference evaluator. |
| 4 · **Lineage.** Identify the source of each result. | [Property sources](publication.md#the-source-of-a-property) can be missing. [Pages](publication.md#two-pages-one-impossible-answer) can include different cuts. [Client limits](publication.md#a-third-failure-at-the-client-limit) can prevent full delivery. | Include the extension rules. Use one cut and a cursor that identifies each source. Show limits and errors for lineage, reverse lineage and references. |
| 5 · **Recovery and publication.** Keep the same history after a restart. | A [journal check](publication.md#journal-check-and-seal-data) can give `SealChecked=true` with incorrect seal data. A [new connection](publication.md#restart-retention-and-reconnect) can use a different history. | Examine the seal data and the applicable journal history. Do a withdrawal after recovery. Keep all changes of a receipt group together for a source claim. |

A field result would still require the [independent truth and timing protocol](../phase-1/protocol.md). The tested examples fail its inspection criterion. No future field run has been scored. They establish no prevalence, measured utility, reliability rate or impossibility of a useful bounded deployment. The [earlier scope and measurement caveats](../phase-0/runtime.md#scale-evidence) stand. This investigation neither reruns the million-scale workload nor certifies all GKQL verbs or the 42 core statements.

## Reproduce by question

| Question | From a full Git clone |
| --- | --- |
| What changed across releases? | [20 replacement tests, 24 collector tests, 20 batch tests and a producer test](replacement.md#reproduction) |
| Which laws are conditional? | [Proofs and premises](model.md) and `python3 -B research/phase-2/evidence/contracts.py` |
| Where does the reference agree incorrectly? | [Expected and actual results](runtime.md) and `bash research/phase-2/evidence/runtime.sh` |
| What can operators recover? | [Host, SQLite, fake transport, Canvas and regression commands](publication.md#reproduction) |

## Starting receipt

`git rev-parse --show-toplevel` returned `/Users/abossard/Desktop/projects/sattle`. `git remote -v` showed https://github.com/abossard/sattle for fetch and push. `git branch --show-current` gave main. `git rev-parse HEAD origin/main` and `git ls-remote --symref origin HEAD refs/heads/main` agreed on **69ddfcd3a942d6b71f576aaf36e5589b995f58e7**, GitHub default main. Clean index. `git status --porcelain` gave 473 unstaged deletions and 23 modifications, `git diff --binary | shasum -a 256` gave `8eece2210346dd7c7eb2900a0e1898529bdc84829f9f933e1462759a7bad695c`, matching the [original receipt](../phase-0/baseline.md). Excluded these changes throughout.

Read the [recovery](../phase-0/README.md), [first audit](../phase-0/audit.md), [observation study](../phase-1/README.md), [second audit](../phase-1/audit.md) and [corrections](../phase-1/follow-up.md) with their investigation reports and project records. Reran the [five public scripts](../phase-1/README.md#public-reproduction) with Python 3.15.3. They passed including ten equal-input pairs, ten retained distinctions or different dispositions, 18 cuts, 206 emitted rows, the blinding controls and adversarial scoring. No private capture required. This verifies the offline checks only.
