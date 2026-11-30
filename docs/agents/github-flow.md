# GitHub flow

Since 2026-11-30 (D37 on #122) GitHub carries the test gate. The Mac runs only the tests a change touches.

```mermaid
flowchart LR
  I["Issue #N<br/>criteria"] --> B["Worker: worktree<br/>sattle--wip-N<br/>branch wip/N"]
  B --> P["PR<br/>Closes #N"]
  P --> C["CI: engine build<br/>default tests, canvas"]
  P -. "if the change needs it" .-> H["Heavy tests<br/>dispatch: slow, capture, all"]
  C --> R["Orchestrator: subagent review<br/>against the criteria"]
  H --> R
  R -- "findings" --> B
  R -- "green and no findings" --> M["Squash merge<br/>issue closes"]
```

## Worker

- One issue, one branch `wip/<N>`, one worktree `../sattle--wip-<N>` made from `main`.
- Before pushing: build, and run the tests the change reaches.
- Open the PR with `Closes #N`. The body says what changed, which criteria it meets and which tests ran. Move the card to `review`.
- Fix review findings on the same branch. Never merge.

## Orchestrator

- Wait on the PR, not on mail: `gh event listen --resource <pr url> --event com.github.pull_request.state.changed.v1,com.github.pull_request.review.submitted.v1`. Read CI with `gh pr checks <N>`.
- Heavy run, when the change reaches Slow or Capture tests: `gh workflow run heavy.yml -f ref=wip/<N> -f settings=slow`. Results are the run's artifact.
- Review the diff with a subagent scoped to the issue's criteria. Findings go on the PR as comments.
- Green CI and no open finding: `gh pr merge <N> --squash --delete-branch`, then remove the worktree.
