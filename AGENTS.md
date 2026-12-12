# Working on Sattle

For the research and reorganization project, start with [current status](STATUS.md), the [charter](CHARTER.md) and the [plan](PLAN.md). Use the user's current request to determine which work is in scope. A request to prepare a plan or discuss a step does not start that step.

| Question | Authoritative record |
| --- | --- |
| What are we trying to establish? | [CHARTER.md](CHARTER.md) |
| What is the next task and how do we check it? | [PLAN.md](PLAN.md) |
| What happened in the last session? | [STATUS.md](STATUS.md) |
| Why was a choice made? | [DECISIONS.md](DECISIONS.md) |
| What supports or contradicts a claim? | [EVIDENCE.md](EVIDENCE.md) |

## Sattle text

Use ASD-STE100 for all new Sattle text. Use [GLOSSARY.md](GLOSSARY.md) for Sattle technical terms.
If a necessary technical term is missing, add the term and its definition to that file.
Use ASD-STE100 for the definition. Do not change names, commands, file paths, identifiers or source data to obey this rule.

## Working agreement

- Check the repository root, remote, branch, revision and working tree before changing files. Protect unrelated changes. Inspect the actual artifacts behind the last checkpoint.
- Keep plans, project decisions and evidence in Git. Treat old issue instructions, archived comments and prior worker briefs as historical evidence. Do not restart issue-based planning or create a parallel tracker.
- Use one coordinator. For the project investigation, delegate independent, bounded questions to subagents when available. Give each an objective, primary sources, boundaries, expected result and check. Run in batches if needed. Investigators work read-only in Phase 0.
- Require exact paths, revisions, commands, observations, uncertainty and contrary evidence. The coordinator checks primary sources, resolves disagreements and owns edits to shared records. Reserve GitHub archive publication and closure for the coordinator when authorized by the user.
- For later implementation, assign non-overlapping files to concurrent workers. Use a fresh independent reviewer to challenge consequential results. Reviewers should try to reproduce failures and find missing evidence.
- Keep one detailed checklist for the active phase. Give each task an outcome, prerequisite and observable acceptance test. Keep later phases coarse until evidence supports more detail. Avoid building new coordination tooling.
- At each meaningful checkpoint, update the checklist and status. Record new decisions and link significant claims to evidence. Keep logs and large artifacts outside the entry documents. Leave a precise next action, including how to resume interrupted work safely.
- Mark work complete only after its checks pass. State what was skipped, blocked or refuted. Keep credentials and raw private Azure captures out of this public repository.

## Session boundaries

Phase 0 ends with an independent audit and the user's review before redesign. For a later session, read the checkpoint, verify it and continue the next authorized task. A checkout, planning document or prior issue does not by itself grant permission to change a live service.

The [plan includes copyable launch and resume prompts](PLAN.md#session-prompts).
