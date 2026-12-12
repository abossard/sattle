# Snapshot clarifications

The independent 12 December 2026 audit found a type label error in the [verification notes](verification.md#scope-and-privacy) and [manifest scope](manifest.json). Seven **texts** have limited replacements. Six are comments. The seventh is the [body of issue 154](issues/154.json), database ID 6568912318. Its worker session identifier was withheld. The stored issue and comment IDs, text locations and SHA-256 fields are correct. Comparing the original UTF-8 bytes to all seven stored digests succeeded. The original snapshot remains unchanged.

Two issues have reopened events. [119](issues/119.json) was open at capture. [127](issues/127.json) had already been closed again.

The [closure report](closure.md) is a separate record. GitHub also refreshed milestone update timestamps along with their aggregate counters. None of the previously closed issue bodies, comment records, reasons, closure times or assignees changed.

Across the original timeline records, 371 commit_id fields name 333 distinct commits. All were available with `git cat-file --batch-check` in the recovery checkout. Twelve were outside the ancestry of 5ea2db8. Commit references do not guarantee that all side branches will remain fetchable. For the explicit file links, 78 of 79 distinct blobs were reachable from the baseline and the last is included in this archive.
