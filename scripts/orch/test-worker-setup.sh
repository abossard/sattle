#!/usr/bin/env bash
# Run the launch scripts against two Git worktrees. Do not start a pane or an agent.
set -euo pipefail
cd "$(dirname "$0")/../.."
scripts=$PWD/scripts/orch
mkdir -p tmp
testdir=$(mktemp -d "$PWD/tmp/worker-setup.XXXXXX")
trap 'rm -r "$testdir"' EXIT
cd "$testdir"
mkdir bin
export PATH="$PWD/bin:$PATH" TUIOS_SESSION=test TUIOS_PANE_ID=lead
cat > bin/freehand <<'STUB'
#!/usr/bin/env bash
set -eu
case $1 in
  skills) printf '    %s/.agents/skills/hallmark/SKILL.md\n' "${skill_root:-$PWD}" ;;
  -p) [[ $# == 2 ]]; printf '%s\n' "$PWD" "$2" > tmp/launch ;;
  *) exit 2 ;;
esac
STUB
cat > bin/tuios <<'STUB'
#!/usr/bin/env bash
set -eu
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
[[ $1 == freehand && $2 == -p ]] || exit 2
"$@"
echo 01234567-test
STUB
cat > bin/gh <<'STUB'
#!/usr/bin/env bash
[[ $* == 'api repos/abossard/sattle/issues/comments/123 -q .body' ]] || exit 2
printf '%s\n' '1. Commit `abcdef0`' '2. Criteria' '3. Commits' '4. Next' '5. Decisions' '6. Artifacts' '7. Pitfalls' '8. Links'
STUB
chmod +x bin/{freehand,tuios,gh}
git init -qb main sattle
cd sattle
printf 'base\n' > tracked
git add tracked
git -c user.name=fixture -c user.email=fixture commit -qm base
mkdir -p tmp/orch
echo lead > tmp/orch/lead
for n in 1 2; do
  tree=../sattle--wip-$n
  git worktree add -q -b "wip/$n" "$tree" main
  mkdir -p "$tree/tmp/briefs"
  echo brief > "$tree/tmp/briefs/$n.md"
done
one=../sattle--wip-1; two=../sattle--wip-2
# A project skill from main must not authorize either launch path.
url=https://github.com/abossard/sattle/issues/2#issuecomment-123
for cmd in start-worker handover; do
  args=(2 t2); if [[ $cmd == handover ]]; then args+=("$url"); fi
  if skill_root=$PWD "$scripts/$cmd.sh" "${args[@]}" > denied 2>&1; then exit 1; fi
  grep -Fq 'check folder trust in this issue worktree' denied
  [[ ! -e $two/tmp/launch ]]
done
echo 'PASS: both paths stop before launch without trust in the issue worktree.'
"$scripts/start-worker.sh" 1 t1 >/dev/null
"$scripts/handover.sh" 2 t2 "$url" >/dev/null
for n in 1 2; do
  tree=../sattle--wip-$n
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
