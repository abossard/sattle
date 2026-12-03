#!/usr/bin/env bash
# Explicit transfer only. The previous worker must have stopped and released the card.
set -euo pipefail
[[ $# == 4 && $2 =~ ^[1-9][0-9]*$ && $4 =~ ^https://github\.com/abossard/sattle/issues/$2#issuecomment-([0-9]+)$ ]] || {
  echo 'Usage: handover.sh TREE ISSUE CARD ISSUE_COMMENT_URL' >&2; exit 2;
}
body=$(gh api "repos/abossard/sattle/issues/comments/${BASH_REMATCH[1]}" -q .body)
for i in {1..8}; do grep -qE "^$i\. " <<<"$body" || { echo "Missing section $i" >&2; exit 1; }; done
sha=$(awk '/^1\. / && match($0,/`[0-9a-f]{7,40}`/) {print substr($0,RSTART+1,RLENGTH-2); exit}' <<<"$body")
[[ -n $sha ]] || { echo 'No commit in section 1.' >&2; exit 1; }
new=$("$(dirname "$0")/start-worker.sh" "$@")
mkdir -p tmp/orch/expect
printf '%s\n' "$sha" > "tmp/orch/expect/${new:0:8}"
printf 'Started issue %s. Expected commit: %s\n' "$2" "$sha"
