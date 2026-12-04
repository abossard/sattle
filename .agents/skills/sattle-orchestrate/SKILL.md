---
name: sattle-orchestrate
description: Assign a Sattle issue, start its worker and check the review and release gates.
---

Use `docs/agents/briefs/orchestrator.md` for the launch and reuse checks and `docs/agents/github-flow.md` for the merge gate. Use `repowise` to find shared paths before assigning work. Give each worker one issue, index, branch, brief and PR.

For a harness run, use `docs/agents/harness/README.md`. Observe the **named** pane. If it reports an error or a refusal, check the result and notify the person as necessary. Never use a state, silence or a worker's own report as proof of exit, merge or release. Keep the independent review and `finish-worker.py` checks.
