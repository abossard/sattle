# GitHub flow

Use one active issue per worker and per Git index. Each worker has a fixed sibling worktree. Each issue has one `wip/N` branch and one PR.

1. The orchestrator reads the criteria for issue `N`. For the first issue, create the worker worktree on `wip/N` from the current `origin/main`. Keep the worktree at that path. Give the worker the brief for `N`.
2. The worker commits only the paths for the issue. Build only what changed. Run only the small tests that check the change. Do not run or request heavy tests, locally or in CI.
3. Push only `wip/N`. Never push to `main`. Open a PR to `main` with `Closes #N`. In the PR, give the commit, the criterion IDs, the checks and their results. Keep local files and private data out of the PR. Move the card to `review`.
4. The orchestrator checks CI with `gh pr checks PR`. A reviewer who did not do the work checks the diff and the proof against each criterion. A worker report is not proof.
5. If a check fails or a finding is open, the worker fixes it on the same branch and updates the same PR. Check CI and the review again at the new commit.
6. Only after CI passes and the separate review passes at the PR head can the orchestrator squash merge the PR. The merge closes the issue. Keep the worktree and the worker session. The worker never merges.
7. After merge, release the old card, keep its proof with the old issue and check that no process owns the worktree. Preserve local work outside the worktree. Follow the [reuse checks](briefs/orchestrator.md#reuse-after-merge) before you start the next issue. Resume the same session by its full ID on a new branch from the current `origin/main`. Replace the old task in its context with the new brief. Do not reuse that worker for its own review.
