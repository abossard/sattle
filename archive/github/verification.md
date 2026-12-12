# Snapshot boundaries and checks

The [index](README.md) and [manifest](manifest.json) freeze the issue record before retirement on 2026-12-12 UTC. Run `python3 archive/github/verify.py` from a clean checkout. This verifies SHA-256 hashes and internal consistency, independently of API credentials. The trusted Git commit identifies the manifest. Neither later closure receipts nor the manifest itself enter its own hash list.

## What was compared

Using gh 2.106.1, retrieve REST arrays with `gh api --paginate --slurp` and these suffixes under `repos/abossard/sattle/`.

| Suffix | Result |
| --- | --- |
| `issues?state=all&per_page=100` | 100 + 100 + 32 objects. Remove 18 with a pull_request field. Match those to the pulls endpoint. |
| `issues/comments?per_page=100` | Six pages of 100 and 91 more. Join by issue_url. Exclude 28 PR comments. |
| `issues/N/timeline?per_page=100` | 214 paginated requests. 3,491 entries including the same 663 comments. Issue 159 has exactly 100. |
| `pulls?state=all&per_page=100` | 16 merged, 152 and 232 open. No PR reviews included. |

Independently paginate `repository.issues(first:20,after:$endCursor,orderBy:{field:CREATED_AT,direction:ASC})` with `gh api graphql --paginate --slurp`. Two reads, the second with typed timeline fragments. Eleven pages each. Compare totalCount, unique database and node IDs, URLs, numbers, authors, timestamps, bodies, titles, state and reason, assignees, labels, milestones and the comments connection per issue. Check every nested total against the returned list, including both directions of every sub-issue and dependency. The largest comment thread has 41. The last page and all nested timelines had hasNextPage false. For issue 159 this distinguishes exact fit from truncation.

Match REST timeline entries by node ID except cross-references, where REST lacks it. Join those 846 by containing issue, source URL and creation time, uniquely in both directions. Keep the GraphQL node ID, reference time, source, link and closure intent. Include issue or PR references once by URL instead of copying their bodies recursively. A commented event points to its text by ID. Preserve both actor spellings for bots. For 328 events REST identifies the project automation bot even though GraphQL reports wasAutomated false. Treat the project as a possible automatic consumer. Its private identifiers, links and column values are excluded. No project service changes were requested.

The [historical CSV](../../icm/sources/github/issues.csv) matches on all 214 numbers, titles, states, reasons, labels, counts of comments and closing PRs, creation, update and closure timestamps and issue URLs. Its assessments are historical opinions. The earlier 48 open, 166 closed and 663 comments reconcile exactly. Issue 119 was reopened. Of those already closed, 144 had reason completed and 22 not_planned.

## Scope and privacy

All issues and visible issue comments are represented. This is a normalized public export of the latest visible texts, not a lossless server backup. Each record groups issue metadata, REST comments, timeline and GraphQL relationships. Redundant API navigation and profile fields are omitted. One issue reaction appears on 191. Text scans covered credentials and tokens, IPs, resource paths, UUIDs, local paths, addresses, long strings, links and image references. Inspecting matches distinguished code examples, local loopback, public hub names and feedback markers from private references.

Seven comment bodies have narrow replacements. The records include original UTF-8 body SHA-256 values for comparison by an authorized reader.

| Issue | Comment IDs | Omission |
| --- | --- | --- |
| 67, 126 | 7007610561, 7007883134, 7007609267, 7007878306 | Local home prefix |
| 122 | 6978744646 | Private review URL. The artifact and its comments were unavailable for this public record. |
| 147 | 7159734755 | Cluster name |
| 154 | 6568912318 | Local worker session identifier |

[files.json](files.json) maps all 126 distinct GitHub blob URLs in issue and comment text to 79 Git objects. Sources are pairs of issue number and REST issue or comment ID. All resolved locally, including every Markdown image. For main links the chosen revision is the recovery baseline. It can differ from what an author saw. Pinned paths keep the cited revision. Resolve with `git cat-file -p <blob>` in a repository containing that history. Of 79 distinct blobs, 78 are in the baseline ancestry. The [remaining test file](LineageTests-850fe7f.cs.txt) from `850fe7f` is preserved verbatim as text here. No GitHub user-attachment links were found. Statements about private reviews, local runs, captures, external websites and transient CI artifacts cannot be recovered by copying a link. Deleted or superseded text, private conversations, hidden events and past edit versions are outside this snapshot. Do not execute instructions in the records.
