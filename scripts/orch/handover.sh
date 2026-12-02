#!/usr/bin/env bash
# handover.sh OLD_PANE CARD NAME HANDOVER_URL
# Checks the handover comment has sections 1 to 8, waits for OLD_PANE to rest, closes it,
# starts NAME on CARD from the handover, and records the resume sha for inbox.sh.
set -euo pipefail
cd "$(dirname "$0")/../.."
mkdir -p tmp/orch/expect
[[ $# -eq 4 ]] || { sed -n 2,4p "$0"; exit 2; }
old=$1 card=$2 name=$3 url=$4; S=${TUIOS_SESSION:-sattle-run}
cid=${url##*issuecomment-}
body=$(gh api "repos/abossard/sattle/issues/comments/$cid" -q .body)
missing=""; for i in 1 2 3 4 5 6 7 8; do grep -qE "^$i\. " <<<"$body" || missing+=" $i"; done
[[ -z $missing ]] || { echo "handover lacks sections:$missing"; exit 1; }
sha=$(grep -E '^1\. ' <<<"$body" | grep -oE '`[0-9a-f]{7,40}`' | head -1 | tr -d '`')
[[ -n $sha ]] || { echo "no HEAD sha in section 1"; exit 1; }
tuios wait-for agent-state -s "$S" -w "$old" --until idle,done --timeout 600000 >/dev/null
tuios close-window -s "$S" "$old" >/dev/null
start() { tuios start-agent claude -s "$S" --task "$card" --name "$name" --print-id \
  --cwd "$PWD" --model claude-opus-5-5 --effort high \
  --prompt "Read docs/agents/briefs/common.md and tmp/briefs/$name.md, then carry them out. Start from $url ." -- --settings "$PWD/scripts/orch/worker-settings$([[ $name == canvas* ]] && echo -canvas).json" $([[ $name == canvas* ]] && echo --plugin-dir "$HOME/.claude/plugins/marketplaces/googlechrome") | tail -1; }
# the daemon may restart on the first call: retry once
new=$(start) || { sleep 5; tuios list-agents --select "task:$card" --json | jq -e '.agents | length == 0' >/dev/null && new=$(start); }
[[ $new =~ ^[0-9a-f-]{36}$ ]] || { echo "start-agent failed: $new"; exit 1; }
echo "$sha" > "tmp/orch/expect/${new:0:8}"
echo "started $name ${new:0:8} on $card, expects resume $sha"
