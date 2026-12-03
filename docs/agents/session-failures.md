# Sattle session failures, 13 November to 3 December 2026

From 00:00 UTC on 13 November through the audit start (16:55 UTC on 3 December), the local records cover **472 sessions**: 133 Claude, 332 Codex and 7 Freehand. Selection used the Sattle project store, repository origin or exact worktree. The 258 in-scope Claude child logs count under their parent sessions. Codex records include compressed logs. Freehand records come from the dated journals, not the editable conversation.

Counts below are **distinct sessions per row**, except for the provider row, which counts error records. One session can appear in more than one row. A command result, state read or native error field counts; a plan, test fixture or worker report does not. Counts are lower bounds. Four Freehand sessions had no journal. The audit worker, one review checkout without verified project metadata, unindexed stores, mail and remote records are outside the count. Missing records do not imply success or failure.

| Failure | Observed | Effect | Check on main at `c4ac9f0`; missing check |
|---|---:|---|---|
| Two sessions used one Git index | 2 sessions | One session staged a deletion. The other found it when it tried to stage its own change. | On main: launch each worker in a separate sibling worktree; check the session lock before reuse. |
| A waiter outlived its parent | 1 session | The old inbox waiter still ran under the system parent. The lead had to stop it. | On main: an inbox lock stops a second waiter. Missing: on exit, stop the owned waiter and check that it is gone. |
| A rule contradicted a decision | 1 session | After the decision to use issue branches, the worker rule still required one shared checkout on `main`. | On main: the launcher checks the worktree and branch. Missing: lint the rule examples against the launch contract. |
| A worktree did not load its skills | 1 session | The harness excluded local skills because it did not trust the worktree. | On main: before launch, check for the project skill in the exact worktree. Stop if it is absent. |
| The board rejected a command | 1 session | The requested card list did not run. | On main: the lifecycle test reads the card through the installed board tool. |
| An exited pane held a card | 1 session | The board kept the holder until the lead closed the exited pane. | On main: match the exit to the owned pane, close it, then check that the holder is empty. |
| A write had no current read | 3 sessions | The edit tool rejected a write after a file changed, or before the first read. | The tool already rejects these writes. No new repository check is needed. |
| A provider call failed | 31 records | The harness recorded 28 rate limits, 2 server errors and 1 authentication failure. These errors do not prove a session stopped. | Missing: test the transition from a call error to a bounded retry or a blocked result. |
| A worker claimed completion without proof | Unconfirmed | A completion message alone does not show what passed. | On main: the proof logger records the commit, changed-path count and exit status. Missing: gate completion on matching proof for each criterion. |
| A process survived pane closure | Unconfirmed | An exited pane with a card is not evidence of a live child after closure. | On main: before closure, check the process group and open worktree files. The lifecycle test includes a detached child. |
| A model refusal stopped a session | Unconfirmed | A refusal report or a provider error does not establish a terminal refusal. | Missing: test that a refusal produces a blocked result and notifies the lead. |

Public leads, not counts: [step 2](https://github.com/abossard/sattle/issues/122#issuecomment-7373084075), [lifecycle observations](https://github.com/abossard/sattle/issues/122#issuecomment-7378179705) and the [week review](https://github.com/abossard/sattle/issues/188#issuecomment-7188719355). Controls: [launcher](../../scripts/orch/start-worker.sh), [finish check](../../scripts/orch/finish-worker.py), [lifecycle test](../../scripts/orch/test-worker-lifecycle.py), [inbox](../../scripts/orch/inbox.sh) and [proof logger](../../scripts/orch/run-logged.sh).
