# Protocol of the research graph

This page gives the rules of the comparison. The [first page](README.md) gives the results.

- The investigators are three AI models. The [list of investigators](investigators.ndjson) gives each model.
- They used the [first version of this protocol](https://github.com/abossard/sattle/blob/4bf788a/knowledge-graph/PROTOCOL.md).
- The owner of the project confirmed the six [requirements](REQUIREMENTS.md) on 14 December 2026. The owner did not set the size of the sample.

## Claims to challenge

- The same engine can calculate a research result from records without a change to the code of Sattle.
- A correction can change a result and its summaries. A withdrawal can remove its last support.
- Different workloads can have the same symptoms. One observation can agree with a success and with a failure.
- Independent results can disagree with the investigators, also if all investigators agree.

A check fails if a contribution is missing, if a change is incorrect, or if a claim has no sufficient evidence.
Record the first difference and keep the original record. A result does not apply to all possible graphs.

## Independent collection

- Give the three AI models the same six questions and the same instructions.
- Give each model the common topic about orders and two more topics.
- Give each model an empty context. Do not show it the other submissions or the answer key.
- Record the model, the instructions, the sources and the original answer.
- Keep duplicates, errors and answers that disagree with the others.
- A source supports only the statement that it makes.

| Investigator | Common topic | Second topic | Other topic |
| --- | --- | --- | --- |
| Cedar | Order processing | Synchronous requests | Private connectivity |
| Maple | Order processing | Synchronous requests | Data replication |
| Pine | Order processing | Data replication | Event processing |

## Common questions

Use only the facts in each row. Each question applies to the given instant.
Answer Yes, No or Unknown. Give a reason. If an observation is missing, give the smallest one.

| Question | Given facts | Claim |
| --- | --- | --- |
| Submission | The order service returned 201. | A document already exists for this order. |
| Pause | The only consumer is paused. An independent complete read of the order collection returns zero documents. | The collection contains this order at the read. |
| Resume | A complete read after recovery returns one document with the unique test token. | Exactly one document with that token exists at the read. |
| Repeat | Two documents have the same customer and items but different document keys. | The broker delivered one message twice. |
| Traffic | The only record is a forwarded packet from a web pod to a database pod. | The database processed the request. |
| Threshold | Two samples have a total of 2,401,268. The rule flags a mean of at least 1,200,000. | The rule flags the measurement. |

## Evaluation

- Count each question one time for each investigator. A duplicate gives no more credit.
- Count these four results separately: a correct definite answer, a justified Unknown, an incorrect definite answer and a missed definite answer.
- An Unknown is justified if two different outcomes are possible with the same facts.
- Divide the correct definite answers by all definite answers. If there are no definite answers, this fraction has no value.
- Divide the correct definite answers also by all questions that have a definite answer.
- Rank by three values in this sequence: the fewest incorrect definite answers, the most correct definite answers, the most justified Unknown answers.
- Equal results get the same rank. The number of supporters and the length of an answer give no points.

Examine each proposal separately. Check its source, its two outcomes and the observation that it recommends.
For each investigator and question, give credit one time for a difference that independent evidence supports.
Keep the claims without support visible. If a source or a measurement is missing, report a partial result.

One run does not show the quality of a model. The topics and the common training of the models can change the results.

## Acceptance

- Calculate the results again from the original records. Do not use the Sattle engine or its reference evaluator.
- Compare the data, the support and the changes at the same cuts. Compare each change with its previous value.
- Do the check again with a duplicate delivery, other sequences of the inputs, other batches and a restart.
- Change one classification and keep the submission. Then add late evidence, a conflict, a correction and a withdrawal.
- Compare the results before and after each change.
- In the Inspector of Canvas, follow a conclusion to its original record and rule.
- Give the inputs and the checks to a new reviewer. Keep the exercise for a new operator separate.

An automated run in a browser is not the result of a person. This work does not use a live system in Azure.
