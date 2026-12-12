# Orchestrator rules

The issue holds its criteria and decisions. The card shows the stage of work. Use [the GitHub flow](../github-flow.md) and the [worker rules](common.md). Read #122 and the applicable handover. Do not do the worker's work.

## Start a worker

Run these commands from the root of the main checkout in the orchestrator pane. Set `N` to the issue number and `CARD` to its card. Check that the card is free. Start only one worker for this issue.

```sh
mkdir -p tmp/orch
printf '%s\n' "$TUIOS_PANE_ID" > tmp/orch/lead
tree="../sattle--worker-a"  # fixed path for this worker
git fetch origin main:refs/remotes/origin/main
git worktree add --no-track -b "wip/$N" "$tree" origin/main
mkdir -p "$tree/tmp/briefs"
```

Write the issue brief in `tmp/briefs/N.md` **in the issue worktree**. Keep it out of Git. If the issue already has a worktree and branch, use them. Do not create a second pair.

```sh
scripts/orch/start-worker.sh "$tree" "$N" "$CARD"
```

The script checks the branch and runs `freehand skills` in the exact sibling worktree. It must list the project skill from that worktree. Trust in a parent folder does not grant trust in a nested worktree. If the check fails, stop. Only a person can grant trust. Repeat the check after the person grants trust.

The script links the worktree's `tmp/orch/lead` to the main checkout's lead record. It starts `freehand -p` in a new tuios pane with the issue worktree as its start directory. This does not need a harness manifest. The worker claims the named card and reports its own pane state.

## Complete an exited worker

Keep the full pane ID printed by `start-worker.sh`. From the same lead pane and main checkout, run:

```sh
scripts/orch/finish-worker.py "$N" "$CARD" "$PANE_ID"
```

Do not finish an active worker to start a review. The command checks the launch record, pane owner, state, exit event, result, answer and held card. It checks the pane process group and open files in the worktree. Only then does it close that pane and check that tuios released its card. It returns the worker's exit status. A refusal reports `Cannot complete worker`; leave the pane and card alone and inspect the cause. The answer and result stay under the main checkout's ignored `tmp/orch/workers/`, by issue, card and pane. They do not establish that issue criteria passed.

An empty process group and no visible open files do **not** rule out a detached child that left the group and closed its worktree files. Track known servers and jobs separately. Stop if ownership is unclear. Git's own file monitor can hold a worktree. Check it with `git -C "$tree" fsmonitor--daemon status`; if it is the identified owner, stop that monitor with `git -C "$tree" fsmonitor--daemon stop`. Do not change global settings or kill a process by PID to pass the check.

To check the installed tools, run `scripts/orch/test-worker-lifecycle.py`. It needs Python 3, Git, jq, lsof, tuios and freehand. The check starts a named daemon in a temporary home, uses a local Git remote and issue data, and serves fixed model replies on loopback. It runs the launch and completion commands, including a resume with a context edit and a failed turn with a surviving child. It tests local lifecycle behavior, not model judgment, a live GitHub merge or detection of all detached processes. Keep diagnostic output private.

## Reuse after merge

1. Record the full Freehand session ID from the worker. Keep this record private. Do not select the most recent session. One worker uses this directory and index at a time. Never move the directory to get trust.
2. Wait for the previous PR to merge and its issue to close. Use the completion command above for the previous pane and card. Leave the old branch checked out. Do not remove the worktree. Confirm that the old worker, its waiters, build processes and servers have stopped. A closed pane is not proof. If you cannot identify an owner, stop and ask the person.
3. Keep the proof with the old issue. Inspect local changes and ignored files. Move old briefs, logs, caches and other issue files to private storage for that issue. Do not delete them or stash changes to pass a check. Keep the lead link. Write a new `tmp/briefs/N.md` for the new card. Name its criteria and paths.
4. From the root of the main checkout, run:

   ```sh
   scripts/orch/start-worker.sh "$tree" "$N" "$CARD" "$SESSION_ID"
   ```

   The command checks the full session ID in that directory. Before it changes branches it checks the card release in this tuios session, closed issue, merged branch tip, index, files and open processes. It must hold the named Freehand session lock while it switches branches. It fetches `origin/main`, checks that it contains the merge and creates `wip/N` from that commit. It checks trust again and starts `freehand --resume` with the supplied ID. If a check fails, inspect the cause. Do not bypass it by switching branches yourself.
5. Check the context edit separately from the launch. `--resume ID -p TEXT` adds a user message to the session. It does not edit previous context. Before launch, note the edit count from `freehand trace "$SESSION_ID"`. Before file edits, the worker must replace the old task in context. Check for a new edit in the trace after resume. Compare the resulting context with the new brief locally: keep the project rules and the new task, not the old assignment. Check the issue, criterion IDs, branch and base commit. Neither a launch prompt nor a worker report proves a context edit. Keep the trace and context private. Use a different worker for review, never this session with a different prompt.

## While the worker runs

- Use `scripts/orch/inbox.sh` to read mail. Use at most one `inbox.sh --wait` and keep its output. Never type into a pane that waits for input. Ask the person about a block you cannot resolve.
- Let the worker edit its context in the same session on the same issue (D38). Keep the criterion IDs, commit, proof links and next action. Do not start a successor because of a context percentage.
- For an explicit transfer only: check the eight handover sections, the card release and that the old worker and its child processes have stopped. Closing a pane does not stop its children. Run `scripts/orch/handover.sh "$tree" "$N" "$CARD" "$HANDOVER_URL"` from the main checkout. It uses the same start checks, worktree and branch. Check the commit in the first status message against the handover.
- Keep decisions on #122 for the run or on the issue for that issue. Do not put local paths, transcripts, raw output, addresses, secrets, private identifiers or model attribution in public text.

## Review and merge

Use one PR with `Closes #N`. Do not request heavy tests. Assign the review to a different worker. Give the reviewer the PR head, the criteria and the proof. Record findings on the PR. Return findings to the worker for the same PR. Wait for green CI and a passing independent review at the final commit before a squash merge. Never push to `main`.

## Check a lifecycle event

Use `transition(machine, state, event)` from [lifecycle.py](../../../scripts/orch/lifecycle.py).
The table in that file declares the states and events for `issue` and `pane`. Use its names
as strings. The result is the next state, or `None` if there is no rule. On `None`, stop before
acting. The function does not read a card, set a label, call a tool or save the result.

- `issue.py verdict N pass` reads the issue card in the run session. It uses the card stage,
  or `blocked` if the card has a block. `record_pass` checks permission to record the verdict.
  The check does not establish a merge. The existing criterion checks still control issue closure.
- `finish-worker.py` reads the state of the owned pane. The daemon spells “needs input”
  `needs_input`. Its explicit `none` means there is no agent report; this is the initial
  `starting` state for the check. A missing or unknown observation does not count as `none`.
  `check_exit` only permits the caller to look for an exit. It does not change the pane state.
  The exit event, saved result, owner, process, card and release checks still apply.
