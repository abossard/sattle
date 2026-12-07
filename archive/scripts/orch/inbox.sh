#!/usr/bin/env bash
# Orchestrator inbox. inbox.sh [--wait MS]
# One line per unread mail (full text in tmp/orch/mail/<id>.txt), a RESUME check for
# a fresh worker's first mail against tmp/orch/expect/<pane8>, then the panes that wait on Andre.
set -uo pipefail
cd "$(dirname "$0")/../.." || exit 1
mkdir -p tmp/orch/mail tmp/orch/expect
S=${TUIOS_SESSION:-sattle-run}; ME=$(cat tmp/orch/lead)
if [[ ${1:-} == --wait ]]; then
  # one waiter at a time (D31): a second waiter would race for the same mail
  mkdir tmp/orch/inbox.lock 2>/dev/null || { echo "another inbox.sh --wait is running (tmp/orch/inbox.lock)"; exit 3; }
  trap 'rmdir tmp/orch/inbox.lock' EXIT
  tuios wait-for agent-message -s "$S" -w "$ME" --timeout "${2:-14400000}" >/dev/null 2>&1
fi
tuios read-agent-messages -s "$S" -w "$ME" --unread --json | jq -c '.messages[]?' | while IFS= read -r m; do
  id=$(jq -r .id <<<"$m"); from=$(jq -r '.from[0:8]' <<<"$m"); label=$(jq -r '.from_label // .from' <<<"$m")
  jq -r .text <<<"$m" > "tmp/orch/mail/$id.txt"
  n=$(wc -l < "tmp/orch/mail/$id.txt" | tr -d ' ')
  printf '%s %s (%s) | %s%s\n' "#$id" "$label" "$from" "$(head -1 "tmp/orch/mail/$id.txt" | cut -c1-600)" "$([[ $n -gt 1 ]] && echo " [+$((n-1)) lines]")"
  if [[ -f tmp/orch/expect/$from ]]; then
    sha=$(cat "tmp/orch/expect/$from")
    if grep -q "$sha" "tmp/orch/mail/$id.txt"; then echo "  RESUME OK $sha"; else echo "  RESUME MISMATCH: expected $sha"; fi
    rm -f "tmp/orch/expect/$from"
  fi
done
tuios list-agents -s "$S" --select 'needs:you' --json 2>/dev/null \
  | jq -r '.agents[]? | "NEEDS_YOU \(.window_id[0:8]) \(.name): \((.message // .reason // "") | .[0:160])"'
