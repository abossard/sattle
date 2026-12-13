---
name: sattle-work
description: Start or resume one Sattle issue, check each criterion and send the PR for independent review.
---

Claim the named card. Stop if the claim fails. Follow `docs/agents/briefs/common.md` and the issue brief. Match the issue, criteria, worktree, branch and base before edits. On reuse, replace the old task in context; keep its proof separate.

Before changing shared behavior, use `git grep` to trace a caller and find a focused test. For example, trace `lifecycle.py::transition` to `finish-worker.py`, then check whether the pane-exit test observes hooks or sets states itself. Check the source and diff at the PR head. State which check you chose or which gap remains.

Check only the affected paths. Record each criterion at a clean commit with `scripts/orch/run-logged.sh`. Use `docs/agents/github-flow.md` to send the PR for review. A finished turn does not prove an issue criterion.
