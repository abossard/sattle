#!/bin/sh
# Runs inside the reader pod (see flowlogs.sh). $1 is the storage account; the user's Entra token arrives on stdin.
# The token reaches curl through curl's config on stdin, so it is in no process argument and in no file.
# Prints each blob as `#BLOB <name>`, the blob, `#END`.
set -u
read -r T
A="$1"; C=insights-logs-flowlogflowevent; V="x-ms-version: 2023-11-03"; marker=""
names="${TMPDIR:-/tmp}/names"
get() { printf 'header = "Authorization: Bearer %s"\n' "$T" | curl -fsS -K - -H "$V" "$@"; }
while :; do
  set -- -G --data restype=container --data comp=list --data maxresults=500
  if [ -n "$marker" ]; then set -- "$@" --data-urlencode "marker=$marker"; fi
  xml=$(get "$@" "https://$A.blob.core.windows.net/$C") || exit 2
  echo "$xml" | grep -o '<Name>[^<]*</Name>' | sed 's/<[^>]*>//g' > "$names"
  while read -r n; do
    printf '#BLOB %s\n' "$n"
    get "https://$A.blob.core.windows.net/$C/$n" || exit 2
    printf '\n#END\n'
  done < "$names"
  next=$(echo "$xml" | sed -n 's/.*<NextMarker>\([^<]*\)<\/NextMarker>.*/\1/p' | sed 's/&lt;/</g; s/&gt;/>/g; s/&amp;/\&/g')
  [ -n "$next" ] || break
  [ "$next" != "$marker" ] || exit 2
  marker=$next
done
