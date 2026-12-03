#!/usr/bin/env bash
# Run from the main checkout: start-worker.sh ISSUE CARD [HANDOVER_URL]
set -euo pipefail
fail() { echo "$*" >&2; exit 1; }
[[ $# -ge 2 && $# -le 3 && $1 =~ ^[1-9][0-9]*$ && $2 =~ ^t[0-9]+$ ]] || fail 'Usage: start-worker.sh ISSUE CARD [HANDOVER_URL]'
n=$1 card=$2
cd -P "$(git rev-parse --show-toplevel)"
[[ $(git branch --show-current) == main ]] || fail 'Start from the main checkout.'
repo=$(git rev-parse --path-format=absolute --git-common-dir)
lead=$PWD/tmp/orch/lead
[[ -s $lead && $(cat "$lead") == "${TUIOS_PANE_ID:?Run from the orchestrator pane.}" ]] || fail 'Set the lead pane record in the main checkout.'
cd -P "../sattle--wip-$n"
[[ $PWD == "$(git rev-parse --show-toplevel)" && $(git branch --show-current) == "wip/$n" &&
   $(git rev-parse --path-format=absolute --git-common-dir) == "$repo" ]] || fail 'Wrong issue worktree or branch.'
[[ -z ${GIT_INDEX_FILE:-} ]] || fail 'Do not use a separate index file.'
brief="tmp/briefs/$n.md"
[[ -s $brief ]] || fail "Missing $brief in the issue worktree."

# Ask the harness in this worktree. A user skill or a skill from main is not enough.
skills=$(freehand skills) || fail 'Cannot check folder trust.'
grep -Fxq "    $PWD/.agents/skills/hallmark/SKILL.md" <<<"$skills" ||
  fail 'Stop. Ask the person to check folder trust in this issue worktree.'
mkdir -p tmp/orch
if [[ ! tmp/orch/lead -ef $lead ]]; then
  ln -s "$lead" tmp/orch/lead || fail 'Check the lead pane record in the issue worktree.'
fi
prompt="Claim card $card for issue #$n. Stop if the claim fails. Read CLAUDE.md, docs/agents/briefs/common.md and $brief. Carry out the brief."
if [[ $# == 3 ]]; then prompt+=" Read the handover at $3. Report its commit, open criterion IDs and next action to the orchestrator before work."; fi
exec tuios new-window -s "${TUIOS_SESSION:?}" "issue-$n" --print-id --no-focus --keep-open --cwd "$PWD" -- \
  freehand -p "$prompt"
