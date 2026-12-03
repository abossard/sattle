#!/usr/bin/env bash
# Explicit transfer only. The previous worker must have stopped and released the card.
set -euo pipefail
[[ $# == 4 && $2 =~ ^[1-9][0-9]*$ && $4 =~ ^https://github\.com/abossard/sattle/issues/$2#issuecomment-([0-9]+)$ ]] || {
  echo 'Usage: handover.sh TREE ISSUE CARD ISSUE_COMMENT_URL' >&2; exit 2;
}
exec "$(dirname "$0")/start-worker.sh" "$@"
