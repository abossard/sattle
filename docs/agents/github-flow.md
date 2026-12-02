# GitHub flow

Since 2026-11-30 (D37 on #122) GitHub holds the test gate. The Mac runs only the tests that the change touches.

```mermaid
flowchart LR
  I["Issue #N<br/>criteria"] --> B["Worker: worktree<br/>sattle--wip-N<br/>branch wip/N"]
  B --> P["PR<br/>Closes #N"]
  P --> C["CI: engine build<br/>default tests, canvas"]
  P -. "if the change needs it" .-> H["Heavy tests<br/>dispatch: slow or all"]
  C --> R["Orchestrator: subagent review<br/>against the criteria"]
  H --> R
  R -- "findings" --> B
  R -- "green and no findings" --> M["Squash merge<br/>issue closes"]
```

## Worker

- Use one issue, one branch `wip/<N>` and one worktree `../sattle--wip-<N>` made from `main`.
- Before you push, build. Then run the tests that the change reaches.
- Open the PR with `Closes #N`. In the body, write what changed, which criteria it meets and which tests ran. Move the card to `review`.
- Fix review findings on the same branch. Never merge.

## Orchestrator

- Wait for the PR, not for mail: `gh event listen --resource <pr url> --event com.github.pull_request.state.changed.v1,com.github.pull_request.review.submitted.v1`. To read CI, use `gh pr checks <N>`.
- If the change reaches Slow tests, do a heavy run: `gh workflow run heavy.yml -f ref=wip/<N> -f settings=slow`. The results are the artifact of the run.
- Use a subagent to review the diff. Limit it to the criteria of the issue. Put the findings on the PR as comments.
- If CI is green and no finding is open, do `gh pr merge <N> --squash --delete-branch`. Then remove the worktree.
