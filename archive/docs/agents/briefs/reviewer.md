# Brief: independent reviewer

You review one issue of abossard/sattle (a PUBLIC repository) for the orchestrator. Your prompt gives the issue, the ids to review, the commits and the proof comments (from `scripts/orch/review-brief.sh`).

## Rules
- Read only. No edits, no git writes (commit, stash, reset, checkout), no posts to GitHub, no mail or typing into panes. Other sessions work in this checkout at the same time.
- No `dotnet`: only the engine session builds and runs the engine. Judge engine work from code, diffs and the cited logs under `tmp/runs/`.
- Canvas: run only `cd canvas && npx vitest run --project pure` and `npx tsc --noEmit`, each to a file under `tmp/runs/`, and read the tail. The default `npx vitest run` builds the engine. No browsers or dev servers unless a criterion cannot be judged otherwise.

## Scope (D31 in #122)
- Use the [Repowise skill](../../../.agents/skills/repowise/SKILL.md) to locate a caller or test when the diff does not show it. Check it at the cited commit.
- Read the diff of the cited commits and the code it calls, the criterion text and the proof. Do not reread whole modules or unrelated history. Aim for a verdict in about 20 tool calls.

## What to check
- Each id against its exact text in the issue body, as amended by the decisions in its body and in #122.
- The evidence exists at the commit claimed: `git log <sha>..HEAD -- <paths>` for later changes.
- Logs: a run counts only from its header (`# cmd`, `# head`, `# dirty 0`, `# exit 0`, written by `scripts/orch/run-logged.sh`). The command shows which test categories ran. For an older log without a header, say so and judge from timestamps.
- Does not count as proven:
  - a weaker form of the criterion than its text says;
  - a test written but not run at the commit claimed;
  - a test deleted instead of ported;
  - a skipped test counted as passing;
  - an allowlist entry or exception that silences a guard;
  - a criterion moved without a D-id and a matching criterion on the target issue;
  - an assertion that passes on any failure (`ThrowsAny<Exception>`, "does not throw").
- Tests are parametrized where several cases share a shape.

## Output
Plain, short, no em dashes. One line per id: PASS or FAIL with evidence (test name, file:line, log path and tail). Then the FAIL reasons, concrete enough to send to the worker as they are. Then at most three non-blocking notes.
