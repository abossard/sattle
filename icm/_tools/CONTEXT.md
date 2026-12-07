---
type: contract
status: verified
accuracy: 99
confidence: 97
assessed_at: 2026-12-07
assessment_basis: "The ICM tools come from the pinned skill. The snapshot and schema checks are covered by their own source and direct runs."
---

# ICM tools

One job: generate inventories and indexes, check the graph, and draw the map.

## Inputs

- Reference (this snapshot): `../_meta/snapshot.json`
- Reference (every run): `../_meta/schema.md`

Do NOT load: the full CSV ledgers. Pass one row or one path to a script.

## Process

1. Run `python3 _tools/snapshot.py` to rebuild the source inventories when the repository or issue set changes.
2. Run `python3 -I _tools/index.py objects objects/coordination objects/execution objects/assurance objects/knowledge objects/delivery processes`.
3. Run `python3 -I _tools/links.py`.
4. Run `python3 -I _tools/check_icm.py`.
5. Run `python3 -I _tools/links.py --graph _meta/map.jsonl`.
6. If you need a browser view, run `python3 -I _tools/viz.py _meta/map.jsonl -o _meta/map.html`.

## Outputs

- source inventories
- generated indexes
- graph data
- check results

## Part scores

| Part | Accuracy | Confidence | Basis |
|---|---:|---:|---|
| `snapshot.py` | 99 | 97 | Git and GitHub data are copied, then explicit rules add a separate heuristic score |
| `index.py` | 100 | 100 | frontmatter and headings are copied deterministically |
| `links.py` | 100 | 100 | relative targets and graph records come from deterministic checks |
| `check_icm.py` | 99 | 98 | the checks cover schema, source rows, graph scores, citations, and input budgets |
| `viz.py` | 99 | 95 | the view copies the checked graph; it still has browser behavior outside the Python check |

## Check

Every command exits with code 0. Do not publish `map.html` unless the graph reflects the final cards.
