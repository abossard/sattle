---
type: contract
status: verified
accuracy: 98
confidence: 94
assessed_at: 2026-12-07
assessment_basis: "Form and rules follow the installed ICM skill. The current process is mapped from repository code, contracts, and all 214 GitHub issues."
---

# Process system map and evidence ledger

This workspace uses the ICM system-map form. The `sources/` folder is a small evidence ledger. It keeps the system map tied to files and to the complete GitHub issue set.

## Inputs

- Reference (every run): `../.agents/skills/icm-architect/SKILL.md`
- Reference (every run): `_meta/schema.md`
- Reference (every run): `_meta/assessment.md`
- Reference (this snapshot): `_meta/snapshot.json`
- Reference (this snapshot): `sources/CONTEXT.md`

Do NOT load: `sources/repository/files.csv`, `sources/github/issues.csv`, or `_meta/issue-review.csv`. Query them with a tool for one named row.

## Process

1. Open one object or process card.
2. Follow the `See` links when a claim needs proof.
3. Open `effects/CONTEXT.md` before you change a shared part.
4. Update the card and its source links when the source changes.
5. Run the checks in `_tools/CONTEXT.md` before you publish the map.

## Outputs

- Object cards in `objects/`
- Process cards in `processes/`
- Change effects in `effects/CONTEXT.md`
- Source inventories in `sources/`

## Check

Run `python3 -I _tools/check_icm.py`. Run `python3 -I _tools/links.py`. Next, a person follows one route from `AGENTS.md` to a source. That person checks that the route does not need another card.

## Universes

- `live`: the current path in code, a contract, or an open issue.
- `leftover`: evidence that still exists after a later decision replaced it on the current path.
- `ghost`: a name or file that no current process uses.

## Name rules

- A GitHub issue is an issue.
- A Tuios task is an issue card.
- A Tuios window is a pane.
- A worker is the agent process in one pane and one fixed worktree.
- A proof log is a command record with a commit, a dirty count, and an exit code.

## Colliding names

| Name | Meaning in this map |
|---|---|
| `D37` on issue 122 | two different public decisions: the 2026-11-30 CI and PR gate, and the 2026-12-03 Freehand restart |
| `architecture-review/` | the current static week report; the live GitHub feedback dashboard remains a ghost in issue 154 |
| Canvas `npm test` | the engine-backed test project; `npx vitest run --project pure` runs the pure Canvas tests |
| count of project skills | the harness contract names three Sattle skills, the launcher trusts `hallmark`, and `.agents/skills/` contains six skills |
| issue closure | `issue.py verdict pass` can close an issue before the PR merge; PR merge through `Closes #N` is a separate event |

## Form exception

The system-map form normally contains only `objects/`, `processes/`, and `effects/`. This map adds `sources/` because GitHub stores issues outside the repository. The `sources/` folder records coverage of every issue without copying private or temporary local data into the map.

This map does not write `check.md` files. The same map scripts write a deterministic exit code for each check. A failed command stops publication.
