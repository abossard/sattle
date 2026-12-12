# Administrative retirement on 2026-12-12 UTC

**48 of 48 verified open issues closed as `not_planned`. Zero open issues.** No exception or outstanding retry. This retires a planning process. The [original issue texts](README.md) remain the source for unfinished work.

1. Published [5140a3f07cf84a78d047e210a18fe7719b859254](https://github.com/abossard/sattle/commit/5140a3f07cf84a78d047e210a18fe7719b859254) to main. GitHub returned tree `5a10b6966cdcc561a08d123c66c0ceb671bf0f09`. [CI passed](https://github.com/abossard/sattle/actions/runs/48911126684).
2. Fetched main into a new empty repository using HTTPS, no local objects. Extracted only archive/github from FETCH_HEAD. Its 220 files were the manifest plus 219 verified payload files. The [manifest](manifest.json) SHA-256 was `250d366b64b0ac75f68b56028c705ca6e5fd9154c1496de4f342bea76ba4e7b0`. The offline verifier passed. All 233 explicit issue-comment references in the original texts pointed to the correct issues and 152 distinct comments.
3. Repeated the paginated REST and GraphQL reads. At 01:12:11 the full issue objects, issue comments and queried relationships, decisions and timeline data matched. Confirmed main and all hashes again. Rechecked each live issue and its discussion before applying a single state and reason PATCH. No comments added. First closure 01:12:19, last 01:15:34.
4. Post-closure reads ended at 01:16:07. [Receipts](closure.json) reconcile all 48 unique database and node IDs, closure timestamps, reasons and new GraphQL event IDs. The event time on 43, 50 and 148 is one second later than the issue closed_at. Both times are preserved. All 166 earlier closure times, actors and reasons match. The final count is 144 completed and 70 not_planned. Titles, bodies, 663 comments, labels, assignments and relationship sets matched. Only aggregate milestone and dependency or child counters can change on other records in this comparison.
5. In addition to 48 ClosedEvents, GitHub recorded 17 ProjectV2ItemStatusChangedEvents by project automation. The project remains an automatic consumer. No separate project writes or settings changes were made. All 18 PRs retained their head SHAs, titles, bodies, states and merge times. The only results for the open REST endpoint were PRs 152 and 232. PR 152 still says `Closes #121`. Administrative closure does not resolve that review.

To reproduce the publication check independently of this checkout, use a fresh directory.

```sh
d=$(mktemp -d)
git init -q "$d"
git -C "$d" fetch --depth=1 --no-tags https://github.com/abossard/sattle 5140a3f07cf84a78d047e210a18fe7719b859254
git -C "$d" archive FETCH_HEAD archive/github | tar -x -C "$d"
shasum -a 256 "$d/archive/github/manifest.json"
python3 "$d/archive/github/verify.py"
gh api --paginate 'repos/abossard/sattle/issues?state=open&per_page=100' --jq '.[] | select(.pull_request == null) | .number'
```

The last command reports present state. A future new or reopened issue falls outside this retirement. Never replay the old closure list. Consult the dated snapshot and receipts first.
