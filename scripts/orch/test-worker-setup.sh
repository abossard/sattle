#!/usr/bin/env bash
# Run the launch scripts against two Git worktrees. Do not start a pane or an agent.
set -euo pipefail
cd "$(dirname "$0")/../.."
scripts=$PWD/scripts/orch
mkdir -p tmp
testdir=$(mktemp -d "$PWD/tmp/worker-setup.XXXXXX")
trap 'rm -r "$testdir"' EXIT
cd "$testdir"
mkdir bin home
export HOME="$PWD/home" GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
export PATH="$PWD/bin:$PATH" TUIOS_SESSION=test TUIOS_PANE_ID=lead FREEHAND_HOME="$PWD/harness"
cat > bin/freehand <<'STUB'
#!/usr/bin/env bash
set -eu
case $1 in
  skills) printf '    %s/.agents/skills/hallmark/SKILL.md\n' "${skill_root:-$PWD}" ;;
  sessions) [[ $* == 'sessions list' ]]; printf 'worker-full-id  worker\nnewer-id  another session\n' ;;
  --resume) [[ $2 == worker-full-id && $3 == -p && $# == 4 ]]; printf '%s\n' "$2" "$PWD" "$4" > tmp/launch ;;
  -p) [[ $# == 2 ]]; printf '%s\n' "$PWD" "$2" > tmp/launch ;;
  *) exit 2 ;;
esac
STUB
cat > bin/tuios <<'STUB'
#!/usr/bin/env bash
set -eu
if [[ $1 == task ]]; then
  [[ $* == 'task ls -s test --json' ]] || exit 2
  jq -n --argjson holder "${card_holder:-null}" '{success:true,tasks:[{project:"github.com/abossard/sattle",title:"#1 first",holder:$holder}]}'
  exit "${board_exit:-0}"
fi
[[ $1 == new-window && $2 == -s && $3 == test ]] || exit 2
shift 4
while [[ $1 != -- ]]; do
  case $1 in
    --print-id|--no-focus|--keep-open) shift ;;
    --cwd) cd "$2"; shift 2 ;;
    *) exit 2 ;;
  esac
done
shift
[[ ${1##*/} == finish-worker.py && $2 == --run && $4 == freehand ]] || exit 2
export TUIOS_PANE_ID="01234567-test-$RANDOM"
"$@" >/dev/null
echo "$TUIOS_PANE_ID"
STUB
cat > bin/gh <<'STUB'
#!/usr/bin/env bash
set -eu
case $1 in
  issue) [[ $* == 'issue view 1 --json state -q .state' ]]; echo "${issue_state:-CLOSED}"; exit ;;
  pr) [[ $* == 'pr list --head wip/1 --base main --state merged --json headRefOid,mergeCommit,isCrossRepository' ]]
      jq -n --arg tip "${pr_tip:-missing}" --arg merge "$merge" '[{headRefOid:$tip,mergeCommit:{oid:$merge},isCrossRepository:false}]'; exit ;;
  api) [[ $* == 'api repos/abossard/sattle/issues/comments/123' ]] ;;
  *) exit 2 ;;
esac
jq -n --arg url "https://github.com/abossard/sattle/issues/${comment_issue:-2}#issuecomment-123" \
  '{html_url:$url,body:"1. Commit `abcdef0`\n2. Criteria\n3. Commits\n4. Next\n5. Decisions\n6. Artifacts\n7. Pitfalls\n8. Links"}'
STUB
chmod +x bin/{freehand,tuios,gh}
git init -qb main sattle
cd sattle
printf 'base\n' > tracked
printf '/tmp/\n' > .gitignore
git add tracked .gitignore
git -c user.name=fixture -c user.email=fixture commit -qm base
mkdir -p tmp/orch
echo lead > tmp/orch/lead
for n in 1 2; do
  tree=../worker-$n
  git worktree add -q -b "wip/$n" "$tree" main
  mkdir -p "$tree/tmp/briefs"
  echo "issue $n" > "$tree/tmp/briefs/$n.md"
done
one=../worker-1; two=../worker-2
# A project skill from main must not authorize either launch path.
url=https://github.com/abossard/sattle/issues/2#issuecomment-123
for cmd in start-worker handover; do
  args=("$two" 2 t2); if [[ $cmd == handover ]]; then args+=("$url"); fi
  if skill_root=$PWD "$scripts/$cmd.sh" "${args[@]}" > denied 2>&1; then exit 1; fi
  grep -Fq 'check folder trust in this issue worktree' denied
  [[ ! -e $two/tmp/launch ]]
done
echo 'PASS: both paths stop before launch without trust in the issue worktree.'
if comment_issue=1 "$scripts/handover.sh" "$two" 2 t2 "$url" > denied 2>&1; then exit 1; fi
grep -Fq 'handover comment does not belong to this issue' denied
[[ ! -e $two/tmp/launch && ! -e tmp/orch/expect/01234567 ]]
echo 'PASS: a handover comment on a different issue does not start a worker.'
"$scripts/start-worker.sh" "$one" 1 t1 >/dev/null
"$scripts/handover.sh" "$two" 2 t2 "$url" >/dev/null
for n in 1 2; do
  tree=../worker-$n
  [[ $(head -1 "$tree/tmp/launch") == "$(cd "$tree" && pwd -P)" ]]
  grep -Fq "card t$n for issue #$n" "$tree/tmp/launch"
  grep -Fq "tmp/briefs/$n.md" "$tree/tmp/launch"
  [[ $tree/tmp/orch/lead -ef tmp/orch/lead ]]
done
grep -Fq "$url" "$two/tmp/launch"
[[ $(cat tmp/orch/expect/01234567) == abcdef0 ]]
echo 'PASS: start and transfer use the issue directory, brief, card and shared lead record.'
index() { git -C "$1" rev-parse --path-format=absolute --git-path index; }
[[ $(index "$one") != "$(index "$two")" ]]
echo change > "$one/tracked"
git -C "$one" add tracked
[[ $(git -C "$one" show :tracked) == change && $(git -C "$two" show :tracked) == base ]]
echo 'PASS: the two indexes are separate; staging in one does not change the other.'

# Reuse the first directory. Give the remote a squash result that local main lacks.
git -C "$one" -c user.name=fixture -c user.email=fixture commit -qm first
export pr_tip=$(git -C "$one" rev-parse HEAD)
git clone -q . ../upstream
cp "$one/tracked" ../upstream/tracked
git -C ../upstream -c user.name=fixture -c user.email=fixture commit -qm squash -- tracked
export merge=$(git -C ../upstream rev-parse HEAD)
git remote add origin "$testdir/upstream"
printf 'issue 3\n' > "$one/tmp/briefs/3.md"
mkdir archive
mv "$one/tmp/launch" archive/
next=("$scripts/start-worker.sh" "$one" 3 t3 worker-full-id)
refuses() {
  reason=$1; shift
  if "$@" > denied 2>&1; then echo "Did not refuse: $reason"; exit 1; fi
  grep -Fq "$reason" denied || { cat denied; exit 1; }
  [[ $(git -C "$one" branch --show-current) == wip/1 && ! -e $one/tmp/launch ]]
}
refuses 'No such full session ID' "${next[@]:0:4}" worker
refuses 'Preserve ignored files' "${next[@]}"
mv "$one/tmp/briefs/1.md" archive/
printf 'untracked\n' > "$one/local-work"
refuses 'local changes' "${next[@]}"
mv "$one/local-work" archive/
# Keep a descriptor open in this shell. No background process or pane is needed.
exec 9< "$one/tracked"
refuses 'A process uses this worktree' "${next[@]}"
exec 9<&-
issue_state=OPEN refuses 'previous issue is not closed' "${next[@]}"
pr_tip=wrong refuses 'No merged PR' "${next[@]}"
echo 'PASS: reuse stops for an unknown session, old ignored files, local work, a live owner, an open issue or an unmerged tip.'
card_holder='{"window":"occupied"}' refuses 'Check release of the previous issue card' "${next[@]}"
# Even valid output does not prove release if the board command exits with an error.
board_exit=1 refuses 'Check release of the previous issue card' "${next[@]}"
lock=$FREEHAND_HOME/sessions/worker-full-id/.state/session.lock
mkdir -p "$(dirname "$lock")"
: > "$lock"
refuses 'named session is busy' python3 -c '
import fcntl, subprocess, sys
with open(sys.argv[1], "rb") as guard:
    fcntl.flock(guard, fcntl.LOCK_EX | fcntl.LOCK_NB)
    sys.exit(subprocess.run(sys.argv[2:]).returncode)
' "$lock" "${next[@]}"
[[ $(git rev-parse --verify wip/1) == "$pr_tip" ]]
if git show-ref --quiet --verify refs/heads/wip/3; then exit 1; fi
echo 'PASS: a held card, a failed board command and an exclusive session lock outside the worktree block the switch and launch.'
previous_index=$(index "$one")
"${next[@]}" >/dev/null
[[ $(index "$one") == "$previous_index" && $(git -C "$one" branch --show-current) == wip/3 ]]
[[ $(git -C "$one" rev-parse HEAD) == "$merge" && $(git rev-parse main) != "$merge" ]]
[[ $(git rev-parse wip/1) == "$pr_tip" && $(git -C "$two" branch --show-current) == wip/2 ]]
[[ $(sed -n '1p' "$one/tmp/launch") == worker-full-id && $(sed -n '2p' "$one/tmp/launch") == "$(cd "$one" && pwd -P)" ]]
for text in 'card t3 for issue #3' 'tmp/briefs/3.md' 'replace the old task' "base commit $merge"; do
  grep -Fq "$text" "$one/tmp/launch"
done
[[ $(cat "$one/tmp/briefs/3.md") == 'issue 3' && -f archive/1.md ]]
echo 'PASS: the fixed worktree and named session start issue 3 on the fetched base with its own brief. The other index and previous branch stay intact.'
