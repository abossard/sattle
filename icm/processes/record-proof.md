---
type: process
status: verified
universe: live
description: Bind one criterion check to one commit before a worker reports it.
consumes: ["../objects/delivery/issue-branch.md", "../objects/coordination/acceptance-criterion.md"]
produces: ["../objects/assurance/proof-log.md"]
accuracy: 99
confidence: 97
assessed_at: 2026-12-07
assessment_basis: "Run-logged.sh and the worker and reviewer rules define the proof header, footer, commit, dirty count, and exit result."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "scripts/orch/run-logged.sh:1-14"
---

# Record proof

Record the exact command result at the commit that proves a criterion.

## Input -> Movement -> Output

The input is a command and a named path set. The process writes the command context, runs the command, and writes the exit result. The output is a proof log.

## Why this shape

A result without a commit or a dirty count can describe a different source state.

## Steps

1. Select the command that checks the exact criterion.
2. Run `scripts/orch/run-logged.sh LOG --paths PATHS -- COMMAND`.
3. Check the `cmd`, `head`, and `dirty` header lines.
4. Check the native exit code in the footer.
5. Repeat the check if the named paths change.
6. Run Python checks with `python3 -B` when cache files can change the dirty count.
7. Do not pipe a test command to `tail`. The shell can hide the exit code of the test.
8. In zsh, pass path lists with an array or one argument per path.
9. Require `# dirty 0` and `# exit 0` at the cited commit.
10. Mark an unchecked criterion as open. Do not count a skipped or weaker test as proof.

## If you change this

- **Hits:** proof format, review rules, PR text, and criterion closure.
- **Does not hit:** the review verdict. The reviewer still judges the evidence.

## Surfaces

| Surface | Role |
|---|---|
| Worker | runs and cites the logger |
| `run-logged.sh` | writes the record and returns the command result |
| Reviewer | checks the log at the claimed commit |

## See

Citation: `scripts/orch/run-logged.sh:1-14`

- Objects: [proof log](../objects/assurance/proof-log.md), [criterion](../objects/coordination/acceptance-criterion.md)
- Source: [proof logger](../../scripts/orch/run-logged.sh)
- Source: [reviewer rules](../../docs/agents/briefs/reviewer.md)
- [Proof and retry gaps](../_meta/open-gaps.md)
