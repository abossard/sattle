# Design of the research graph

[Level 4] The [requirements](REQUIREMENTS.md) fix the engine, the language and the inspection tool.
[Level 3] Compare two choices for each open decision. Each choice below changes one function.
Neither choice changes which facts qualify as evidence. The other functions have fixed execution constraints or follow from these choices.

## Selection for original material

[Level 2] Write four lines with the same key and observation.
Change the field order, spaces and spelling of the final letter in `café`.
Use a literal letter or the escape `\u00e9`. Compare the bytes.
Sorting keys and printing compact text again kept one original. Keeping the input kept all four.

| FR | Design range | Original plus fields | Fields alone | Evidence |
| --- | --- | --- | --- | --- |
| FR1 Exact copies in four attempts | >= 4 | 4 | 1 | Both measured on the four lines. |

## Selection for evidence

[Level 2] Add support, add contrary evidence, withdraw the contrary evidence, then withdraw the support.
Expect support, conflict, support and unknown, in that order.
Keeping only the last decision lost the conflict and the earlier support.

| FR | Design range | Separate evidence | Last decision | Evidence |
| --- | --- | --- | --- | --- |
| FR2 Correct states in four changes | >= 4 | 4 | 2 | Both measured on the four changes. |

## Initial design

[Level 2] The [implementation review](REVIEW.md) found one more dependency for counts of classified cases.
Use the order from that review for the implementation.
The initial matrices below keep the evidence for the original choice.

## Level 1

| FR | DP |
| --- | --- |
| FR1 Keep contributions | DP1 Original records with stable keys |
| FR2 Determine support | DP2 Evidence for a specific claim |
| FR3 Regroup contributions | DP3 GKQL views of the classifications |
| FR4 Compare investigators | DP4 Common questions and scoring rules |
| FR5 Explain a change | DP5 History and inspector in Canvas |
| FR6 Verify the results | DP6 Independent calculation and comparison |

| Function | DP1 | DP2 | DP3 | DP4 | DP5 | DP6 |
| --- | --- | --- | --- | --- | --- | --- |
| FR1 | X | 0 | 0 | 0 | 0 | 0 |
| FR2 | X | X | 0 | 0 | 0 | 0 |
| FR3 | X | X | X | 0 | 0 | 0 |
| FR4 | X | 0 | 0 | X | 0 | 0 |
| FR5 | X | X | X | X | X | 0 |
| FR6 | X | X | X | X | X | X |

[Level 3] The input keys identify support, group members, investigators and the sources in the inspector.
The evidence state also selects open questions for the groups.
The inspector must follow the evidence, group rules and score changes to show the reasons.
The comparison checks all inputs, all three types of result and the history that the operator sees.
Changing the comparison cannot change any product result.

## Original records

| FR | DP |
| --- | --- |
| FR1.1 Identify each submission | DP1.1 Source file, line and digest |
| FR1.2 Keep the original words | DP1.2 Unchanged text in the input record |
| FR1.3 Expose the research content | DP1.3 Typed fields and relationships |

| Function | DP1.1 | DP1.2 | DP1.3 |
| --- | --- | --- | --- |
| FR1.1 | X | 0 | 0 |
| FR1.2 | X | X | 0 |
| FR1.3 | X | X | X |

[Level 3] The file and line select the text and its destination. The text supplies the fields.
Use a different key for each contribution. A delivery retry keeps its key.

## Claim support

| FR | DP |
| --- | --- |
| FR2.1 Keep each reason for a claim | DP2.1 Independent source keys and observation times |
| FR2.2 Determine the current answer | DP2.2 Counts for and against the claim |

| Function | DP2.1 | DP2.2 |
| --- | --- | --- |
| FR2.1 | X | 0 |
| FR2.2 | X | X |

[Level 3] The keys select which evidence remains after a correction. Never count an investigator's conclusion as independent evidence.
Keep an open claim visible when it has no evidence.

## Research views

| FR | DP |
| --- | --- |
| FR3.1 Keep alternative interpretations | DP3.1 Versioned classification records |
| FR3.2 Find common patterns | DP3.2 Groups by symptom, cause and successful response |
| FR3.3 Identify the next experiment | DP3.3 Count of distinct open questions per observation |

| Function | DP3.1 | DP3.2 | DP3.3 |
| --- | --- | --- | --- |
| FR3.1 | X | 0 | 0 |
| FR3.2 | X | X | 0 |
| FR3.3 | X | 0 | X |

[Level 3] A classification selects the group and the recommended observation. Count each question once per observation.
Keep the reasons for difficulty and the source of a limit visible.

## Investigator comparison

| FR | DP |
| --- | --- |
| FR4.1 Check an answer | DP4.1 Independent answer key and review of the reason |
| FR4.2 Compare performance | DP4.2 Counts by investigator and question |

| Function | DP4.1 | DP4.2 |
| --- | --- | --- |
| FR4.1 | X | 0 |
| FR4.2 | X | X |

[Level 3] The check gives the score category. Count only distinct answers to common questions.
Keep the qualitative review of the original cases separate.

## Inspection

| FR | DP |
| --- | --- |
| FR5.1 Select a previous result | DP5.1 Ordered input history |
| FR5.2 Explain the selected result | DP5.2 Source links at the selected cut |

| Function | DP5.1 | DP5.2 |
| --- | --- | --- |
| FR5.1 | X | 0 |
| FR5.2 | X | X |

[Level 3] The selected cut limits the available sources. A later withdrawal cannot remove the explanation for an earlier cut.

## Verification

| FR | DP |
| --- | --- |
| FR6.1 Calculate the expected answer | DP6.1 Independent calculation from the source records |
| FR6.2 Detect a difference | DP6.2 Comparison of snapshots, patches and source links |

| Function | DP6.1 | DP6.2 |
| --- | --- | --- |
| FR6.1 | X | 0 |
| FR6.2 | X | X |

[Level 3] The expected answers set the comparison values. The calculation cannot read the output or the GKQL files.
Compare before and after each change. Reject a deliberately incorrect result.

## Decisions and build sequence

[Level 2] The BossyCode information check selected original text with fields and separate evidence records.
The probability of meeting each exact bound in its fixed sample was 1 for the selected choice.
The second choices, fields alone and the last decision, each had probability 0.

Each comparison has one decisive requirement. Neither comparison uses an estimate.
A second choice needs four correct results to tie. A lower score for the first choice would remove it.
These values give no probability for other data.

[Level 2] The matrix tool classified all seven matrices as decoupled.
Start with the original records. Then build claim support and the investigator comparison in either order.
Build the research views next. Then check inspection. Finish with the independent comparison.

Within each branch, use the listed order. After classification, build the groups and the experiment counts in either order.
The child inputs confirm the parent dependencies. A change to a classification cannot change an original answer or its score.

## Evidence and grouping decisions

[Level 3] The [archive](definitions/research.archive.gkql.json) gives each submission a file, line, author, digest and original text.
A separate review concerns the distinction between outcomes, the recommended check and the cited mechanism.
A case can have a second classification.
Each classification has its own key. A change can replace one classification without replacing the submission.

[Level 3] The [grouping](classifications.ndjson) connects nine ideas to seven [operational questions](investigations.ndjson).
Two ideas ask about immediate orders. Two ask about a secondary copy.
The scheduled order has a different observation time.

The second gateway classification asks about forwarding. The first asks about the commit.
These judgments can change.

[Level 2] An initial union of rows gave the correct counts with no source links.
The [checker](../engine/src/Sattle.Language/Checker.cs#L359-L370) clears the source of a column at that operation.
Keep each question, observation, assessment and group assignment in [facts](definitions/research.facts.gkql.json).
Then summarize those entities.
Keep [totals](definitions/research.totals.gkql.json) before the comparison so each rank can refer to each candidate.

[Level 3] A classification does not supply evidence. A question with no current readings stays open.
The [support rule](definitions/research.support.gkql.json) counts readings for and against the claim separately.
The [priorities](definitions/research.priorities.gkql.json) count distinct open questions for one type of check.
One check on one system cannot answer every question about that type of check.

[Level 3] For the common questions, the [answer key](questions.ndjson) stays fixed.
A later change to the available evidence can change the current finding.
It cannot change the question that each investigator received.
The [comparison](definitions/research.comparison.gkql.json) uses one answer per author and question.
The [report](definitions/research.brief.gkql.json) converts counts from zero to six to text for the two fractions. Six is the size of this comparison.
