# Research protocol

[Level 4] The user confirmed all six [requirements](REQUIREMENTS.md) on 14 December 2026.
[Level 3] These choices set the experiment. The user did not set the sample size.

## Claims to challenge

- The same engine can calculate a research result from records without a change to product code.
- A correction can change a result and its summaries. A withdrawal can remove its last support.
- Different workloads can have the same symptoms. One observation can fit a success and a failure.
- Independent results can disagree with the investigators, even if all investigators agree.

A missing contribution, an incorrect change or a claim without sufficient evidence fails the applicable check.
Record the first difference. Keep the original record. No conclusion extends to all possible graphs.

## Independent collection

[Level 3] Give three models the same six questions and the same instructions.
Each receives one common order problem and two more tasks.
Each model examines a second topic that it shares and one topic of its own.

Use a fresh context for each investigator. Do not show other submissions or the answer key.
Record the assigned model, brief, sources and original answer. Keep duplicates, mistakes and minority views.
A source citation supports only the statement that the source makes.

| Investigator | Common topic | Second topic | Other topic |
| --- | --- | --- | --- |
| Cedar | Order processing | Synchronous requests | Private connectivity |
| Maple | Order processing | Synchronous requests | Data replication |
| Pine | Order processing | Data replication | Event processing |

## Common questions

[Level 3] Use only the facts in each row. Each question concerns the stated instant.
Answer Yes, No or Unknown. Give a reason and the smallest missing observation, if any.

| Question | Given facts | Claim |
| --- | --- | --- |
| Submission | The order service returned 201. | A document already exists for this order. |
| Pause | The only consumer is paused. An independent complete read of the order collection returns zero documents. | The collection contains this order at the read. |
| Resume | A complete read after recovery returns one document with the unique test token. | Exactly one document with that token exists at the read. |
| Repeat | Two documents have the same customer and items but different document keys. | The broker delivered one message twice. |
| Traffic | The only record is a forwarded packet from a web pod to a database pod. | The database processed the request. |
| Threshold | Two samples have a total of 2,401,268. The rule flags a mean of at least 1,200,000. | The rule flags the measurement. |

## Evaluation

[Level 3] Count each question once per investigator. A duplicate submission gives no extra credit.
Count a correct definite answer, a justified unknown, a wrong definite answer and a missed definite answer separately.
An unknown needs two possible outcomes with the same facts.

Report correct definite answers divided by all definite answers. Leave this fraction undefined if there are none.
Report correct definite answers divided by all questions with a definite answer.

Rank by fewest wrong definite answers, then most correct definite answers, then most justified unknowns.
Keep ties. Use no points for popularity or length.

Assess each original investigation separately. Check its source, the pair of outcomes and the recommended observation.
Give credit for a distinction with independent evidence only once per investigator and question.
Keep unsupported claims visible. Report a partial result if a source or a measurement is missing.

Do not infer model quality from one run. Assignments and shared training can change the results.

## Acceptance

[Level 3] Recalculate from the original records without the Sattle engine or its reference evaluator.
Compare the data, support and changes at common cuts. Check every published change against its previous value.

Run the check again with duplicate delivery, independent input orders, different batches and a restart.
Change one classification without changing the submission. Add late evidence, a conflict, a correction and a withdrawal.
Compare the results before and after each change.

Use the existing Canvas inspector to trace a conclusion to the original record and rule.
Give a fresh reviewer the inputs and the checks. Keep a separate exercise for a new operator.
An automated browser run supplies no human result. This work uses no live Azure deployment.
