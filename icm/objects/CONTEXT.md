---
type: contract
status: verified
accuracy: 96
confidence: 92
assessed_at: 2026-12-07
assessment_basis: "Object clusters group durable nouns by editor questions. Each card cites a current owner and its first-order impact."
---

# Object cards

One job: define the durable nouns in the Sattle process.

## Inputs

- Reference (every run): `../_meta/schema.md`
- Reference (every run): `../_templates/object.md`
- Reference (this snapshot): `../_meta/snapshot.json`
- Reference (this change): `../sources/CONTEXT.md`

Do NOT load: the full CSV ledgers. Query one named row with a script.

## Process

1. Find the owning source.
2. State the reason for the shape.
3. List the parts that a change hits directly. List the related parts that a change does not hit.
4. Link to the source.

## Outputs

- one card for each durable noun
- one generated index for each cluster

## Check

Open one card from the cluster index. The card states the source, the reason, and the impact on the next part. Follow the `See` source link.
