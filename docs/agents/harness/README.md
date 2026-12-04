# Report a Sattle worker's pane state

## Enable or remove (person only)

1. Use the reviewed commit on `main`. Check `tuios --skill`, `tuios doctor agents --json` and `freehand skills`. Do not change folder trust. Freehand reads hooks from its **user** configuration, not from the worktree.
2. Copy `freehand.toml` from this directory into the tuios user harness directory (`~/.config/tuios/harnesses`, or `TUIOS_HARNESS_DIR`). Stop on a filename or harness ID conflict. At the next daemon start, check that `doctor agents --json` lists this file under `user_manifests`, without a manifest error. Do not restart a daemon with active workers.
3. Copy `scripts/orch/{freehand_harness.py,command_guard.py,lifecycle.py}` into a new `~/.freehand/hooks/sattle/` directory. Use a copy controlled by the person, not a path in a worker's checkout. In Freehand's `config.json` (`FREEHAND_HOME`, default `~/.freehand`), append only the two entries from `hooks.json` to their respective hook lists. Keep all other settings and hooks. Use the same reviewed version for the launcher, hooks and manifest.
4. In the lead pane, prefix the **normal** `scripts/orch/start-worker.sh` command with `SATTLE_HARNESS=1`. Only this opt-in launcher sets `SATTLE_WORKER=1` in the Freehand process. A plain launch still uses Freehand directly. The three project skills must appear in `freehand skills` in the trusted worktree.
5. To remove: finish active runs first. Omit `SATTLE_HARNESS=1` on future launches. Remove only the two entries you added, their three copied files and the copied manifest. At the next daemon start check `doctor agents --json` again. Do not remove other hooks, configuration or trust records.

## What the person can observe

The manifest identifies Freehand. It has no screen rules. The `on_session_start` hook inside the headless worker observes the start of a run. A permitted `pre_bash` observes work. The hook reads its own full pane ID and session and uses the pane transition calculation before a conditional state report. A refused command returns a reason to Freehand and does not end the run. There is no approval prompt.

Installed `freehand -p` does **not** emit `post_turn`. The opt-in launcher reads schema 1 of `freehand -p --json`. It matches the result to the Freehand session. `done` (or `replied` on resume) reports `done`; `error`, `stopped_usage_limit` and `stopped_refusal` report `errored` with the native status as the message. A classifier refusal stops the session; do not retry it with another model. Even this refusal can have process exit code 0. A tool error alone is not a terminal error. Freehand supplies no headless hook for time spent waiting for a human. Do not infer that state from silence.

A missing or unknown state, result, or session match cannot authorize completion. A report is about the **pane**, not the issue. The wrapper passes the process exit code to the existing launcher. Only `finish-worker.py` checks the launch owner, actual window exit, recorded result, process group, worktree use and card before release. Do not close the pane to make a check pass.

## What the pre-command hook checks

This is a check for accidental literal commands, **not a shell sandbox**. For a direct `git push`, permit only `origin` and an explicit `wip/N` destination (optionally `-u`, `--set-upstream`, or an explicit `HEAD:` or `wip/N:` source). Refuse force options, implicit destinations and other branches. For direct `git add`, refuse `-A`, `--all`, `.` and `:/`. For direct `rm` with recursive and force options, permit only a single command with literal paths below `tmp/` of the worker root. Check the path and resolved parents; reject a symlinked `tmp/`, `..` and mixed destinations. Prefer named paths even inside `tmp/`.

The check splits literal commands at separators such as `&&`, `;` and `|`. It checks literal authentication path names, including arguments and redirections, without opening the files. See `command_guard.py` for the name list. It can refuse harmless mentions of these names. It does not interpret shell programs, expand variables or globs, resolve aliases, inspect invoked scripts, police indirect reads or writes, or prevent a filesystem race. It cannot enforce these rules against a hostile process, Git configuration, hooks, commands outside Freehand or edits to the harness itself. The worker rules still apply to all forms.

## Focused checks

Run `python3 -B scripts/orch/test-command-guard.py` for permitted and refused literal commands. It passes only strings to the guard. Run `python3 -B scripts/orch/test-freehand-harness.py` for the installed-tool contract. It starts its own daemon in a temporary home, installs the versioned hook entries and manifest **there**, and uses fixed replies on loopback. It checks the named pane while Freehand runs and after a result. No live worker, profile, model service or change to trust is needed.

## Live pilot checklist — #207, after #226 merges

- [ ] Start a separate #207 card, brief, branch and PR with the normal ownership checks. Confirm the manifest, hooks, worktree skills and opt-in launch.
- [ ] Read the named pane in the named session. Record a `working` report from Freehand, then the native result and terminal pane report. If an observation is absent, record the gap; do not set a state to fill it.
- [ ] Keep the worker's clean-commit criterion checks separate from the pane read and actual exit. On error or refusal, notify the lead and keep the result; do not claim success.
- [ ] Use the normal CI, independent review, merge and owned-pane release gates. Record the pilot outcome on #207. A passing isolated contract does not check this box.
