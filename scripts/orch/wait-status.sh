#!/bin/zsh
# usage: wait-status.sh NAME  -> returns when NAME is idle/done and its last screen holds a STATUS line
w=$1
while true; do
  tuios wait-for agent-state -s "$TUIOS_SESSION" -w $w --until idle,done --timeout 14400000 >/dev/null || exit 1
  if tuios capture-pane -s "$TUIOS_SESSION" -w $w --lines 30 | grep -qE '^\s*STATUS: (done|handover|blocked|review)'; then echo "$w STATUS"; exit 0; fi
  tuios wait-for agent-state -s "$TUIOS_SESSION" -w $w --until working --timeout 14400000 >/dev/null || exit 1
done
