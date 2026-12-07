---
type: object
cluster: assurance
universe: live
status: verified
entity: scripts/orch/run-logged.sh
description: A local command record that binds one check to one commit and exit code.
accuracy: 99
confidence: 97
assessed_at: 2026-12-07
assessment_basis: "Run-logged.sh writes the exact header and footer. Worker and reviewer rules state the acceptance conditions."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "scripts/orch/run-logged.sh:1-14"
---

# Proof log

A proof log is a local record of one check command at one Git commit.

## Why this shape

The log lets a reviewer separate a real command result from a worker report.

## Shape

- The header stores the command, short HEAD, dirty path count, and start time.
- The log stores the command output after the header.
- The footer stores the exit code and end time.
- A reviewer accepts a current proof log only when the header says `# dirty 0` and the footer says `# exit 0`.
- The worker records proof for each criterion at the tested commit.
- If any checked path changes, the worker repeats the check.
- The session audit still lists a proof-per-criterion completion gate as missing. The record in `_meta/open-gaps.md` owns that limit.

## Connected to

- **owns:** command metadata and output
- **owned-by:** the issue worktree and the criterion check
- **joins:** [acceptance criterion](../coordination/acceptance-criterion.md), [review verdict](review-verdict.md)
- **looks-like-but-is-not:** a message from a worker that claims completion

## If you change this

- **Hits:** worker proof, reviewer checks, log parsers, and criterion evidence.
- **Does not hit:** code behavior unless the command itself runs the correct test.

## Surfaces

| Surface | Role |
|---|---|
| Worker | runs the logger and supplies the result |
| `run-logged.sh` | writes and returns the native command result |
| Reviewer | checks the commit, paths, command, dirty count, and exit code |

## See

Citation: `scripts/orch/run-logged.sh:1-14`

- [Proof logger](../../../scripts/orch/run-logged.sh)
- [Worker rules](../../../docs/agents/briefs/common.md)
- [Reviewer rules](../../../docs/agents/briefs/reviewer.md)
- [Completion gaps](../../_meta/open-gaps.md)
