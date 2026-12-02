#!/usr/bin/env bash
# run-logged.sh LOG [--paths P...] -- CMD...
# Runs CMD with a header (command, HEAD, files changed under P) and a footer (exit, end) in LOG.
set -uo pipefail
log=$1; shift; paths=()
mkdir -p "$(dirname "$log")"
while [[ $# -gt 0 && $1 != -- ]]; do [[ $1 == --paths ]] || paths+=("$1"); shift; done
shift || true
{ echo "# cmd $*"; echo "# head $(git rev-parse --short HEAD)"
  echo "# dirty $(git status --porcelain -- "${paths[@]:-.}" | wc -l | tr -d ' ')"
  echo "# start $(date '+%F %T')"; } > "$log"
"$@" >> "$log" 2>&1; rc=$?
{ echo "# exit $rc"; echo "# end $(date '+%F %T')"; } >> "$log"
exit $rc
