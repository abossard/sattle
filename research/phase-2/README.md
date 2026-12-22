# When a correct graph is not sufficient

Phase 2 · 12 December 2026 · [Research index](../README.md)

This phase tested commit [69ddfcd](https://github.com/abossard/sattle/commit/69ddfcd3a942d6b71f576aaf36e5589b995f58e7) and looked for incorrect or incomplete answers. **Later work corrected most of the faults.** Each report starts with a table of the present state and the present tests.

**Sattle can keep a correct graph and lose the information that explains it.** Two histories can have equal graphs and give different answers after the same withdrawal. A graph can also use a name in place of an identity, or show a forwarded packet without a delivery.

Ask three separate questions:

* **Calculation.** Does the engine give the same result as a full calculation from the records that remain?
* **Publication.** Do the published changes give the same graph to a reader?
* **Workload.** Which conditions of the real system agree with the evidence?

## Discrepancies and proposed decisions

The rows start with the largest risk of a false statement. The sequence is a judgment of the investigator.

| Required behavior | Result at 69ddfcd | Present state |
| --- | --- | --- |
| **Identity and time.** Identify the instance and the cut for each claim. | A list could show [an empty graph between two pods](replacement.md). The name of an owner could identify different objects. The host could [remove the evidence of a conflict](runtime.md#adapter-and-host-challenges-from-the-external-review). | Corrected. The rows use the UID, and one list is one receipt group. |
| **Coverage.** Identify the source and the interval for each observation. | A [withdrawal](runtime.md#a-window-keyed-by-one-side-of-a-join) could leave the previous result. A [loss](runtime.md#loss-of-data-from-a-different-source) could affect a different source. A [policy conflict](runtime.md#policy-conflict) gave no indication. | Corrected. |
| **Calculation.** Compare the results at the same cuts. | The engine agreed with a [separate calculation](runtime.md#a-positive-bounded-result) for 564 batch sequences. [Other tests](runtime.md#minimal-challenges-to-other-premises) found faults with ports, required properties and minimum values. | Corrected. Two items about [the type `Any` and the text of a conflict](runtime.md#property-types-and-conflict-text) are open. |
| **Lineage.** Identify the source of each result. | [The source of a property](publication.md#the-source-of-a-property) could be missing. [Pages](publication.md#two-pages-one-impossible-answer) could use different cuts. The [client](publication.md#a-third-failure-at-the-client-limit) stopped at a limit. | Corrected. The cursor identifies the graph, and each page uses one cut. |
| **Recovery and publication.** Keep the same history after a restart. | The [seal check](publication.md#journal-check-and-seal-data) accepted incorrect data. A [new connection](publication.md#restart-retention-and-reconnect) could use a different history. | Corrected. A seal has a digest of its data and of the journal. A new host has a new run ID. |

These tests do not show how frequently a user finds a fault. They give no result for a real workload. A field result needs the [protocol](../phase-1/protocol.md) and independent answers.

## Reproduce by question

Use a full clone. The commands export 69ddfcd. **Some tests pass only if the old product gives the specified incorrect result.**

| Question | Commands |
| --- | --- |
| What changed when a pod replaced a different pod? | [20 replacement tests, 24 collector tests, 20 batch tests and a producer test](replacement.md#reproduction) |
| Which conditions does the model need? | [Model](model.md) and `python3 -B research/phase-2/evidence/contracts.py` |
| Where do the engine and the reference evaluator agree incorrectly? | [Report](runtime.md) and `bash research/phase-2/evidence/runtime.sh` |
| What can a reader recover? | [Host, SQLite and Canvas tests](publication.md#reproduction) |
