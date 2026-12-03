# Orchestrator rules

The issue holds its criteria and decisions. The card shows the stage of work. Use [the GitHub flow](../github-flow.md) and the [worker rules](common.md). Read #122 and the applicable handover. Do not do the worker's work.

## Start a worker

Run these commands from the root of the main checkout in the orchestrator pane. Set `N` to the issue number and `CARD` to its card. Check that the card is free. Start only one worker for this issue.

```sh
mkdir -p tmp/orch
printf '%s\n' "$TUIOS_PANE_ID" > tmp/orch/lead
tree="../sattle--wip-$N"
git worktree add -b "wip/$N" "$tree" main
mkdir -p "$tree/tmp/briefs"
```

Write the issue brief in `tmp/briefs/N.md` **in the issue worktree**. Keep it out of Git. If the issue already has a worktree and branch, use them. Do not create a second pair.

```sh
scripts/orch/start-worker.sh "$N" "$CARD"
```

The script checks the branch and runs `freehand skills` in the exact sibling worktree. It must list the project skill from that worktree. Trust in a parent folder does not grant trust in a nested worktree. If the check fails, stop. Only a person can grant trust. Repeat the check after the person grants trust.

The script links the worktree's `tmp/orch/lead` to the main checkout's lead record. It starts `freehand -p` in a new tuios pane with the issue worktree as its start directory. This does not need a harness manifest. The worker claims the named card and reports its own pane state.

## While the worker runs

- Use `scripts/orch/inbox.sh` to read mail. Use at most one `inbox.sh --wait` and keep its output. Never type into a pane that waits for input. Ask the person about a block you cannot resolve.
- Let the worker edit its context in the same session on the same issue (D38). Keep the criterion IDs, commit, proof links and next action. Do not start a successor because of a context percentage.
- For an explicit transfer only: check the eight handover sections, the card release and that the old worker and its child processes have stopped. Closing a pane does not stop its children. Run `scripts/orch/handover.sh "$N" "$CARD" "$HANDOVER_URL"` from the main checkout. It uses the same start checks, worktree and branch. Check the commit in the first status message against the handover.
- Keep decisions on #122 for the run or on the issue for that issue. Do not put local paths, transcripts, raw output, addresses, secrets, private identifiers or model attribution in public text.

## Review and merge

Use one PR with `Closes #N`. Do not request heavy tests. Arrange a review by a person or session other than the worker. Give the reviewer the PR head, the criteria and the proof. Record findings on the PR. Return findings to the worker for the same PR. Wait for green CI and a passing independent review at the final commit before a squash merge. Never push to `main`.
