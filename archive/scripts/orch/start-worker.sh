#!/usr/bin/env bash
# From the main checkout: start-worker.sh TREE ISSUE CARD [SESSION_ID | HANDOVER_URL]
set -euo pipefail
fail() { echo "$*" >&2; exit 1; }
[[ $# -ge 3 && $# -le 4 && $2 =~ ^[1-9][0-9]*$ && $3 =~ ^t[0-9]+$ ]] || fail 'Usage: start-worker.sh TREE ISSUE CARD [SESSION_ID | HANDOVER_URL]'
n=$2 card=$3 brief="tmp/briefs/$2.md" session= handover=
harness=(freehand)
: "${TUIOS_SESSION:?Run in the orchestrator session.}"
if [[ $# == 4 ]]; then
  if [[ $4 =~ ^https://github\.com/abossard/sattle/issues/$n#issuecomment-[0-9]+$ ]]; then handover=$4
  elif [[ $4 =~ ^[[:alnum:]][[:alnum:]_-]*$ ]]; then session=$4
  else fail 'Use the full worker session ID or the issue handover URL.'; fi
fi
main=$(git rev-parse --show-toplevel)
[[ $(git branch --show-current) == main && $PWD == "$main" ]] || fail 'Start from the root of the main checkout.'
[[ -z ${GIT_INDEX_FILE:-} && -z ${GIT_DIR:-} && -z ${GIT_WORK_TREE:-} ]] || fail 'Use the worktree Git files.'
tree=$(cd -P "$1" && pwd)
g() { git -C "$tree" "$@"; }
[[ $tree != "$main" && ${tree%/*} == "${main%/*}" && $tree == "$(g rev-parse --show-toplevel)" &&
   $(g rev-parse --path-format=absolute --git-common-dir) == "$(git rev-parse --path-format=absolute --git-common-dir)" ]] || fail 'Use a sibling worktree of this repository.'
if [[ ${SATTLE_HARNESS:-} == 1 ]]; then
  harness=(python3 -BEs "$main/scripts/orch/freehand_harness.py" --worker)
fi
lead=$main/tmp/orch/lead
[[ -s $lead && $(cat "$lead") == "${TUIOS_PANE_ID:?Run from the orchestrator pane.}" ]] || fail 'Set the lead pane record in the main checkout.'
[[ -s $tree/$brief && ! -L $tree/$brief ]] && g check-ignore -q "$brief" || fail "Write the new ignored brief at $brief."
check_trust() {
  local skills
  skills=$(cd "$tree" && freehand skills) || fail 'Cannot check folder trust.'
  grep -Fxq "    $tree/.agents/skills/hallmark/SKILL.md" <<<"$skills" || fail 'Stop. Ask the person to check folder trust in this issue worktree.'
}
check_trust
if [[ -n $session ]]; then
  (cd "$tree" && freehand sessions list) | awk -v id="$session" '$1==id {found=1} END {exit !found}' || fail 'No such full session ID in this worktree.'
fi
prompt="Claim card $card for issue #$n. Stop if the claim fails. Read CLAUDE.md, docs/agents/briefs/common.md and $brief."
old=$(g branch --show-current)
if [[ $old != "wip/$n" ]]; then
  [[ $old =~ ^wip/([1-9][0-9]*)$ && -n $session ]] || fail 'Reuse requires the previous issue branch and worker session ID.'
  prev=${old#wip/}
  changes=$(g status --porcelain --untracked-files=all)
  [[ -z $changes ]] || fail 'The worktree has local changes.'
  ignored=$(g ls-files --others --ignored --exclude-standard -- . ":(exclude)$brief" ':(exclude)tmp/orch/lead')
  [[ -z $ignored ]] || fail 'Preserve ignored files outside this worktree before reuse.'
  [[ $tree/tmp/orch/lead -ef $lead ]] || fail 'Check the previous lead record.'
  # Run from main so this script does not hold the worker directory open.
  rc=0; busy=$(lsof -nP -t +D "$tree" 2>&1) || rc=$?
  [[ $rc == 1 && -z $busy ]] || fail 'A process uses this worktree, or the process check failed.'
  tuios task ls -s "$TUIOS_SESSION" --json | jq -e --arg p "#$prev " '
    .success == true and ([.tasks[] | select(.project == "github.com/abossard/sattle" and (.title|startswith($p)))] |
      length == 1 and (.[0] | has("holder") and .holder == null))' >/dev/null || fail 'Check release of the previous issue card.'
  [[ $(gh issue view "$prev" --json state -q .state) == CLOSED ]] || fail 'The previous issue is not closed.'
  merged=$(gh pr list --head "$old" --base main --state merged --json headRefOid,mergeCommit,isCrossRepository |
    jq -er --arg tip "$(g rev-parse HEAD)" 'map(select(.isCrossRepository == false and .headRefOid == $tip)) | if length == 1 then .[0].mergeCommit.oid else empty end') || fail 'No merged PR for the previous branch tip.'
  git fetch origin main:refs/remotes/origin/main
  base=$(git rev-parse origin/main)
  git merge-base --is-ancestor "$merged" "$base" || fail 'The merge is not on origin/main.'
  # Freehand holds an exclusive flock for a turn. Keep the same lock through the branch switch.
  lock=${FREEHAND_HOME:-$HOME/.freehand}/sessions/$session/.state/session.lock
  python3 - "$lock" "$tree" "wip/$n" "$base" <<'PYTHON'
import fcntl
import subprocess
import sys

lock, tree, branch, base = sys.argv[1:]
try:
    guard = open(lock, "rb")
except OSError:
    sys.exit("Cannot check the named session lock.")
with guard:
    try:
        fcntl.flock(guard, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        sys.exit("The named session is busy or its lock cannot be checked.")
    subprocess.run(["git", "-C", tree, "switch", "--no-overwrite-ignore", "--no-track", "-c", branch, base], check=True)
PYTHON
  g check-ignore -q "$brief" || fail 'The new branch does not ignore the brief.'
  check_trust
fi
if [[ -n $session ]]; then
  harness+=(--resume "$session")
  base=$(g merge-base HEAD origin/main)
  prompt+=" Keep the project rules. Edit your context: replace the old task with issue #$n and its new brief. Before edits, report the criterion IDs, branch wip/$n and base commit $base. Do not use mail, proof or files from a previous issue."
fi
if [[ -n $handover ]]; then
  # Comment IDs are repository-wide. Check the API link, not just the supplied issue number.
  comment=$(gh api "repos/abossard/sattle/issues/comments/${handover##*issuecomment-}")
  body=$(jq -er --arg url "$handover" 'select(.html_url == $url) | .body' <<<"$comment") || fail 'The handover comment does not belong to this issue.'
  for i in {1..8}; do grep -qE "^$i\. " <<<"$body" || fail "Missing section $i"; done
  sha=$(awk '/^1\. / && match($0,/`[0-9a-f]{7,40}`/) {print substr($0,RSTART+1,RLENGTH-2); exit}' <<<"$body")
  [[ -n $sha ]] || fail 'No commit in section 1.'
  prompt+=" Read the handover at $handover. Report its commit, open criterion IDs and next action to the orchestrator before work."
fi
mkdir -p "$tree/tmp/orch"
if [[ ! $tree/tmp/orch/lead -ef $lead ]]; then ln -s "$lead" "$tree/tmp/orch/lead" || fail 'Check the lead pane record.'; fi
# The launcher and the pane write independent records. Neither can stand in for the other.
umask 077
runs="$main/tmp/orch/workers/$n/$card"
mkdir -p "$runs"
pane=$(tuios new-window -s "${TUIOS_SESSION:?}" "issue-$n" --print-id --no-focus --keep-open --cwd "$tree" -- \
  "$(cd "$(dirname "$0")" && pwd)/finish-worker.py" --run "$runs" "${harness[@]}" -p "$prompt Carry out the brief.")
(set -C; printf '%s\n' "$TUIOS_SESSION" "$TUIOS_PANE_ID" "$tree" "$pane" > "$runs/$pane.owner")
if [[ -n $handover ]]; then
  mkdir -p tmp/orch/expect
  printf '%s\n' "$sha" > "tmp/orch/expect/${pane:0:8}"
fi
printf '%s\n' "$pane"
