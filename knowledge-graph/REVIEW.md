# Can a classification change an original submission?

[Level 2] At `cce01a7`, removing one classification stopped the import.
The [input code](https://github.com/abossard/sattle/blob/cce01a7/knowledge-graph/prepare.py#L16-L33) needed a question for each idea before it could save that idea.
The correction moves this decision to a relationship in the graph.

[Level 2] A run without the classification kept all 27 contributions and all nine proposals.
The number of classified cases for the investigator fell from three to two.
The six common answers and their scores did not change.
Build the archive first. Check the evidence and groups before comparing the investigators.
Then check inspection and independent verification.

## What changes together

[Level 3] Arrows show the direction of data flow.
The original text has a direct route to the archive.
The graph can now keep an idea before an investigator assigns a group.

```mermaid
flowchart LR
    Original["Original contribution<br/>and source key"]
    Decision["Classification<br/>and question"]
    Archive["Archive<br/>Contribution"]
    Link["Archive<br/>Addresses"]
    Member["Topics<br/>Member"]
    Group["Topics<br/>Includes"]
    Score["Comparison<br/>Credit per question"]
    Original --> Archive
    Archive --> Member
    Decision --> Link
    Link --> Score
    Decision --> Group
    Member --> Group
    Archive --> Score
```

[Level 3] The [adapter](prepare.py#L16-L45) keeps the original words and the investigator.
An answer includes its question. An idea can have a classification later.
The [archive](definitions/research.archive.gkql.json#L73-L85) gets the link for an idea from the classification.
Two classifications can supply one link. The [member](definitions/research.topics.gkql.json#L21-L30) comes from the contribution.

[Level 3] A default question in the adapter would make an assignment without evidence.
A check for duplicate names alone would still lose an idea with no assignment.
The new route needs one more relationship rule. A missing classification no longer stops intake.

## Requirements and controls

[Level 4] The user confirmed the [six functions](REQUIREMENTS.md#requirements-confirmed-by-the-user).
[Level 3] The design infers the ranges for support and comparison with the independent calculation.
Each function has a control. Each control serves a function.

| Function and range | Control |
| --- | --- |
| FR1 Keep every original byte | DP1 Original lines, stable keys and digests |
| FR2 Keep zero unsupported definite answers | DP2 Scope and counts for each claim |
| FR3 Answer all ten questions with all applicable members | DP3 Classification links, group rules and raw answer counts |
| FR4 Compare every investigator without extra credit for a repeat | DP4 Answer key, review and score rules |
| FR5 Trace one complete change and withdrawal | DP5 History, source labels and selection in Canvas |
| FR6 Find zero unexplained differences at each common step | DP6 Separate calculation, comparison and fault controls |

## Before the correction

| Function | DP1 | DP2 | DP3 | DP4 | DP5 | DP6 |
| --- | --- | --- | --- | --- | --- | --- |
| FR1 | X | 0 | X | 0 | 0 | 0 |
| FR2 | X | X | 0 | 0 | 0 | 0 |
| FR3 | X | X | X | 0 | 0 | 0 |
| FR4 | X | 0 | X | X | 0 | 0 |
| FR5 | X | X | X | X | X | 0 |
| FR6 | X | X | X | X | X | X |

## After the correction

| Function | DP1 | DP2 | DP3 | DP4 | DP5 | DP6 |
| --- | --- | --- | --- | --- | --- | --- |
| FR1 | X | 0 | 0 | 0 | 0 | 0 |
| FR2 | X | X | 0 | 0 | 0 | 0 |
| FR3 | X | X | X | 0 | 0 | 0 |
| FR4 | X | 0 | X | X | 0 | 0 |
| FR5 | X | X | X | X | X | 0 |
| FR6 | X | X | X | X | X | X |

[Level 2] The BossyCode matrix check found a coupled block in the first three functions.
The tool identified the mark at FR1 and DP3 as sufficient to break the cycle.
The revised matrix is decoupled. The tool gave the order DP1, DP2, DP3, DP4, DP5 and DP6.
Keep this design for these ranges.

## Evidence for the marks

[Level 2] The [checks](../EVIDENCE.md#research-graph) supply the following observations.
Each row applies to the two matrices unless it names one.
An X means that a change to the control can make the function fail.
A zero applies to valid inputs within this study. The original submission function covers the stored contribution and its source.

| Function | Controls | Evidence |
| --- | --- | --- |
| FR1 | DP1 | ran. [Compare the bytes](check.py#L57-L95) with the original lines. A changed final line break invalidated a review. |
| FR1 | DP3 before | ran. Omit the assignment of `cedar-7`. The earlier import raised `KeyError`. |
| FR2 | DP1, DP2 | ran. Withdrawing the last reading gave Unknown. A positive collection count and a wrong scope gave no definite result. [Rule](definitions/research.facts.gkql.json#L27-L45). |
| FR3 | DP1, DP2, DP3 | ran. A repeat added a source. Conflicting readings added a check. A new classification moved a member. [Groups](definitions/research.topics.gkql.json#L9-L35). |
| FR4 | DP1, DP3, DP4 | ran. A missing assignment reduced the case count. An incorrect answer reduced the score. A duplicate gave no extra credit. [Counts](definitions/research.totals.gkql.json#L19-L34). |
| FR5 | DP1, DP2, DP3, DP4, DP5 | ran. The [browser](canvas.mjs#L31-L95) followed the original reading, conflict, correction, withdrawal, group and ranking. Identical labels made the two sources difficult to distinguish. |
| FR6 | DP1, DP2, DP3, DP4, DP5, DP6 | ran. The [comparison](check.py#L222-L410) checked each graph, every source link and all patches. A changed header, rule or previous value failed. The first verifier missed a changed header. |

[Level 3] Read the [comparison](definitions/research.comparison.gkql.json#L25-L38).
The count of different answers reads the originals directly.
The score uses reviewed answers. Changing a score cannot hide a different answer.

## Limits

[Level 3] All cells have a decision for the six stated ranges.
The review covers this input format and the eight study steps.
A damaged file or a missing file can still stop preparation.
The checks do not cover every change to the language, a new human operator or a live Azure workload.
Refer to the [generality audit](GENERALITY.md) for other graph limits.

## Selection while a request is pending

[Level 2] A clean run at `74fd033` stopped at the recorded reading.
Chrome showed “Loading lineage…” after 30 seconds.
A [controlled selection](../canvas/tests/ui/tree.test.tsx#L17-L55) reproduced the missing refresh in each direction.

Select the first item. Hold the reply for a related item.
Select the related item, then release the reply. The old view stored the link but did not display it.

[Level 3] The selected graph, element and cut identify the request.
The [workspace](../canvas/src/app/workspace.ts#L466-L530) owns each pending request.
The second selection waits for that request. The request updates the links once.

Only the current selection can continue the search. A cut change invalidates earlier replies.
After a failure, the user can try again.

[Level 2] The first repair let one search start two selections.
The check counted 601 calls for a graph with 600 children.
[Search](../canvas/src/state/effects.ts#L97-L111) now dispatches one selection.
A pending lookup uses one place in each search that waits for it.
The checks stopped at 400 calls for each direction and for a search in the two directions.

[Level 3] The [host](../engine/src/Sattle.Runtime/Host.cs#L1258-L1285) owns one reader for one cut.
It checks the run, cursor and cut before reuse.
It releases a restored engine on a different selection of time, new input, activation or disposal.
A callback can read during a change. The host also clears the reader when it records the new cut.
The current engine stays separate from the disposable copy.

[Level 2] The first reuse test exposed stale rules after a failed write and stale counts after a callback.
The [history case](../engine/tests/Sattle.Tests/LineageTests.cs#L132-L154) checks the source rules before and after a callback.
The review also checked failures, retry, retention and disposal.
One old graph can remain in memory between requests. The check gives no bound on memory for a larger graph.
