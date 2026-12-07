---
type: object
cluster: execution
universe: live
status: verified
entity: scripts/orch/freehand_harness.py
description: The opt-in Freehand wrapper, pane-state reporter, and literal command guard for a Sattle worker.
accuracy: 98
confidence: 95
assessed_at: 2026-12-07
assessment_basis: "The wrapper, manifest, hooks, command guard, tests, and issue 226 define the live contract. Issue 207 still owns an unrun live pilot."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "scripts/orch/freehand_harness.py:1-78"
---

# Freehand harness

The Freehand harness observes one worker pane and checks selected literal shell commands.

## Why this shape

The pane state and the native Freehand result can disagree. A wrapper keeps those observations separate.

## Shape

- The lead enables the wrapper with `SATTLE_HARNESS=1`.
- The wrapper starts Freehand with `SATTLE_WORKER=1`.
- `docs/agents/harness/freehand.toml` disables screen-based completion.
- `docs/agents/harness/hooks.json` runs `on_session_start` and `pre_bash` for an enabled worker.
- Print mode does not emit `post_turn`. The wrapper reads schema 1 `--json` results and matches the full session ID.
- The wrapper maps `done` and `replied` to the pane `finish` event.
- The wrapper maps the results of provider errors, usage limits, and `stopped_refusal` to the pane `error` event.
- A refusal can exit with process code `0`. Exit code `0` does not prove that the worker succeeded.
- The command guard permits an explicit `git push` only to `origin wip/N` without force.
- The command guard rejects broad `git add` forms, including `-A`, `--all`, `.`, and `:/`.
- The command guard permits recursive force removal only for one literal command on safe children of `tmp/`.
- The command guard rejects selected literal names of authentication paths in arguments and assignments.
- The guard does not interpret variables, globs, aliases, scripts, races, indirect file access, or hostile processes. It is not a shell sandbox.
- A person installs the reviewed manifest and hook copies in the user configuration.
- The isolated harness tests pass. The live pilot in issue 207 remains unrun.

## Connected to

- **owns:** selected command checks and native-result reporting
- **owned-by:** the Sattle worker launch
- **joins:** [pane](pane.md), [issue branch](../delivery/issue-branch.md), [issue card](../coordination/issue-card.md)
- **looks-like-but-is-not:** the result from the process exit

## If you change this

- **Hits:** launch, copies of user hooks, pane reports, and literal command refusals.
- **Hits:** native result mapping and isolated harness tests.
- **Does not hit:** the PR verdict. A pane report is not a criterion check.

## Surfaces

| Surface | Role |
|---|---|
| Lead and person | enable and install the reviewed harness |
| Freehand wrapper | reads the native result |
| Command guard | rejects selected unsafe literal forms |
| Tuios | stores the conditional pane state |
| Finish checker | checks exit and ownership separately |

## See

Citation: `scripts/orch/freehand_harness.py:1-78`

- [Harness contract](../../../docs/agents/harness/README.md)
- [Freehand wrapper](../../../scripts/orch/freehand_harness.py)
- [Command guard](../../../scripts/orch/command_guard.py)
- [Harness manifest](../../../docs/agents/harness/freehand.toml)
- [Hooks](../../../docs/agents/harness/hooks.json)
- [Harness implementation issue](https://github.com/abossard/sattle/issues/226)
- [Unrun live pilot](https://github.com/abossard/sattle/issues/207)
- [Harness gaps](../../_meta/open-gaps.md)
