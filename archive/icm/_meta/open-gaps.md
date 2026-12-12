---
type: reference
status: verified
accuracy: 97
confidence: 95
assessed_at: 2026-12-07
assessment_basis: "Each row names a conflict or limit in current code, current contracts, a closed issue, or the dated audit."
---

# Open process gaps

This file records current conflicts and limits. It does not mark them as resolved.

## Closure and completion

| Gap | Evidence | Accuracy | Confidence |
|---|---|---:|---:|
| The GitHub flow says that merge closes the issue. `issue.py verdict pass` can close the issue when all criteria pass. | [flow](../../docs/agents/github-flow.md), [issue writer](../../scripts/orch/issue.py) | 100 | 99 |
| A pane report does not prove issue completion. The finish result and the criterion verdict remain separate. | [harness](../../scripts/orch/freehand_harness.py), [finish checker](../../scripts/orch/finish-worker.py) | 100 | 99 |
| The finish check cannot prove that every detached process has stopped after it drops open files. | [orchestrator rules](../../docs/agents/briefs/orchestrator.md), [session audit](../../docs/agents/session-failures.md) | 98 | 96 |
| The session audit lists worker completion without criterion proof as a missing control. | [session audit](../../docs/agents/session-failures.md), [worker rules](../../docs/agents/briefs/common.md) | 100 | 99 |
| The orchestrator has no check to stop and confirm an owned inbox waiter on worker exit. | [session audit](../../docs/agents/session-failures.md), [inbox](../../scripts/orch/inbox.sh) | 100 | 99 |
| A GitHub retry can repeat a comment because `issue.py` does not check whether the previous write already succeeded. | [issue writer](../../scripts/orch/issue.py), [review issue](https://github.com/abossard/sattle/issues/151) | 98 | 96 |

## Harness and safety

| Gap | Evidence | Accuracy | Confidence |
|---|---|---:|---:|
| The harness maps provider errors and refusals to `errored`, but it does not define an automatic retry or a rule to block the issue. | [harness](../../scripts/orch/freehand_harness.py), [session audit](../../docs/agents/session-failures.md) | 98 | 96 |
| The command guard checks selected literal commands. It is not a shell sandbox. | [command guard](../../scripts/orch/command_guard.py), [harness contract](../../docs/agents/harness/README.md) | 100 | 99 |
| The live Freehand pilot in issue 207 is not complete. The isolated loopback test does not prove the user installation. | [pilot issue](https://github.com/abossard/sattle/issues/207), [pilot checklist](../../docs/agents/harness/README.md) | 100 | 99 |
| The lead has no completed handoff controller for the `unknown` pane and approved successor case in issue 227. | [controller issue](https://github.com/abossard/sattle/issues/227), [finish checker](../../scripts/orch/finish-worker.py) | 100 | 99 |
| Tracked launch rules omit two items from D41: the long-context checks and the trim rule at 40 percent. | [state issue](https://github.com/abossard/sattle/issues/122), [launcher](../../scripts/orch/start-worker.sh) | 100 | 98 |
| The finish process records the `fsmonitor--daemon` trap, but the normal script does not own or stop a monitor when it holds a worktree. | [orchestrator rules](../../docs/agents/briefs/orchestrator.md), [lifecycle issue](https://github.com/abossard/sattle/issues/217) | 98 | 96 |

## State and contract drift

| Gap | Evidence | Accuracy | Confidence |
|---|---|---:|---:|
| Issue 122 has two public meanings for `D37`. It also has stale decisions and worker rows. | [state issue](https://github.com/abossard/sattle/issues/122), [GitHub flow](../../docs/agents/github-flow.md) | 100 | 99 |
| `CLAUDE.md` still names old default models and a web skill that is not installed. | [project rule](../../CLAUDE.md), [state issue](https://github.com/abossard/sattle/issues/122) | 100 | 98 |
| The launch script checks `hallmark` for trust, while the harness contract names three Sattle process skills. | [launcher](../../scripts/orch/start-worker.sh), [harness contract](../../docs/agents/harness/README.md) | 100 | 99 |
| Reviewer guidance and the review brief still assume a shared checkout and proof in issue comments. The live flow uses a fixed worktree, a `wip/N` branch, and PR proof. | [reviewer brief](../../docs/agents/briefs/reviewer.md), [review brief builder](../../scripts/orch/review-brief.sh), [GitHub flow](../../docs/agents/github-flow.md) | 100 | 98 |
| `heavy.yml` still allows manual dispatch while the current D37 policy forbids heavy runs. | [heavy workflow](../../.github/workflows/heavy.yml), [state issue](https://github.com/abossard/sattle/issues/122) | 100 | 99 |
| `wait-status.sh` reads pane screens, but the current harness disables screen-based completion. | [screen wait](../../scripts/orch/wait-status.sh), [harness manifest](../../docs/agents/harness/freehand.toml) | 100 | 99 |
| The `.claude/` settings still allow a direct push path to `main` and keep an old launch flag and fixture path. | [Claude settings](../../.claude/settings.json), [Claude launch](../../.claude/launch.json) | 99 | 97 |
| Issue 171 remains open although its Claude-on-`main` harness is a leftover. | [legacy issue](https://github.com/abossard/sattle/issues/171), [current launcher](../../scripts/orch/start-worker.sh) | 100 | 99 |
| No tracked lint test proves that every example in a brief matches the launcher contract. | [session audit](../../docs/agents/session-failures.md), [launcher](../../scripts/orch/start-worker.sh) | 100 | 99 |
| The historical scripts for board helpers live outside the repository and are not versioned. | [legacy issue](https://github.com/abossard/sattle/issues/171) | 98 | 95 |

## Privacy and CI

| Gap | Evidence | Accuracy | Confidence |
|---|---|---:|---:|
| The automatic issue scan covers selected literal patterns. Manual review still needs to catch more local path forms and other private data. | [issue writer](../../scripts/orch/issue.py), [worker rules](../../docs/agents/briefs/common.md) | 99 | 97 |
| `scripts/orch/issue.py` commits one private-folder pattern into public source. | [issue writer](../../scripts/orch/issue.py), [privacy issue](https://github.com/abossard/sattle/issues/200) | 100 | 99 |
| `scripts/orch/inbox.sh` includes a contributor first name in a source comment. | [inbox](../../scripts/orch/inbox.sh), [privacy rules](../../docs/agents/briefs/common.md) | 100 | 99 |
| The public failure audit omits later duplicate-comment and `unknown`-pane observations. | [session audit](../../docs/agents/session-failures.md), [handoff issue](https://github.com/abossard/sattle/issues/227) | 98 | 96 |
| Default CI does not run the tests for the orchestration scripts. | [default CI](../../.github/workflows/ci.yml), [lifecycle test](../../scripts/orch/test-worker-lifecycle.py) | 100 | 99 |
| Issue 200 requests a closed vocabulary for `proved`, `tested`, `measured`, `open`, and `unverified`. The vocabulary is not complete in one schema. | [status issue](https://github.com/abossard/sattle/issues/200) | 98 | 96 |
| The local code-index service is a search aid, not proof. It was unavailable in this task environment. | [Repowise skill](../../.agents/skills/repowise/SKILL.md) | 100 | 100 |

## Unbuilt process work

| Gap | Evidence | Accuracy | Confidence |
|---|---|---:|---:|
| The Handover 9 roadmap still names unbuilt Steps 5 through 7: a proof page, tests at 10, 100, and 1000 inputs, and checks against five closed golden tasks. | [state issue](https://github.com/abossard/sattle/issues/122) | 100 | 98 |
| External review issues 189 and 203 and the benchmark issue 184 remain open. | [issue 189](https://github.com/abossard/sattle/issues/189), [issue 203](https://github.com/abossard/sattle/issues/203), [issue 184](https://github.com/abossard/sattle/issues/184) | 100 | 99 |

## Required response

When a change depends on one of these gaps, open the affected cards. State the unresolved fact in the change. Do not close a gap by changing the score.
