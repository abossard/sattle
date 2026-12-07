---
type: process
status: verified
universe: live
description: Report one known Freehand observation to the owned Tuios pane.
consumes: ["../objects/execution/worker-session.md", "../objects/execution/pane.md", "../objects/execution/freehand-harness.md"]
produces: ["../objects/execution/pane.md"]
accuracy: 98
confidence: 96
assessed_at: 2026-12-07
assessment_basis: "The Freehand harness and harness test map native outcomes to pane states and keep process exit separate."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "scripts/orch/freehand_harness.py:1-78"
---

# Observe pane state

Report a known Freehand event to the pane that owns the event.

## Input -> Movement -> Output

The input is a Freehand session event and a named Tuios pane. The process reads the current pane state and calculates a valid transition. The output is a new pane state with the native result text.

## Why this shape

Do not treat silence, the exit code of the process, or model prose as a valid event for pane state.

## Steps

1. Read the full pane ID and session from the worker process.
2. Read the current pane state from Tuios.
3. If the read does not confirm this pane and this worker session, stop.
4. Calculate the transition with `lifecycle.py`.
5. Set the state only if the current state still matches.
6. Map `done` and `replied` to `finish`.
7. Map `error`, usage limit, and refusal statuses to `error`.
8. Keep the exit event of the process separate from the pane state.
9. Keep the unrun live pilot in issue 207 visible. Isolated loopback checks do not prove the live installation.

## If you change this

- **Hits:** native result mapping, state transitions, reports, and the finish gate.
- **Does not hit:** a GitHub issue state or a criterion verdict.

## Surfaces

| Surface | Role |
|---|---|
| Freehand | emits native session results |
| Harness | maps only known events |
| Tuios | stores the conditional pane state |
| Finish checker | consumes state and checks exit separately |

## See

Citation: `scripts/orch/freehand_harness.py:1-78`

- Objects: [pane](../objects/execution/pane.md), [session](../objects/execution/worker-session.md)
- Objects: [Freehand harness](../objects/execution/freehand-harness.md)
- Source: [Freehand harness](../../scripts/orch/freehand_harness.py)
- Source: [harness test](../../scripts/orch/test-freehand-harness.py)
- Open gap: [live pilot](../_meta/open-gaps.md)
