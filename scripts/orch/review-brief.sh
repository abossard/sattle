#!/usr/bin/env bash
# review-brief.sh N [--ids A1,A5]  prints the variable part of a reviewer prompt.
set -euo pipefail
cd "$(dirname "$0")/../.."
n=$1; ids=${3:-}
j=$(gh issue view "$n" --json title,body,labels)
echo "Issue #$n: $(jq -r .title <<<"$j")"
echo "Area: $(jq -r '[.labels[].name | select(startswith("area:"))] | join(",")' <<<"$j")"
if [[ -n $ids ]]; then echo "Review only: $ids"
else echo "Open criteria: $(jq -r .body <<<"$j" | grep -oE '^- \[ \] A[0-9]+' | awk '{print $4}' | paste -sd, -)"; fi
echo "Commits (git log --grep '#$n'):"; git log --oneline -E --grep="#$n([^0-9]|$)" -20 | sed 's/^/  /'
echo "Proof comments (checked at):"
gh api "repos/abossard/sattle/issues/$n/comments?per_page=100" \
  | jq -r '.[] | select(.body | test("checked at")) | "  \(.html_url)"' | tail -3
echo "Decisions: in the body of #$n under ## Decisions, and #122's D-ledger."
