# GitHub flow

Use one issue, one sibling worktree, one branch and one PR.

1. The orchestrator reads the criteria for issue `N`. From the main checkout, create `../sattle--wip-N` on `wip/N` from the current `main`. Use this worktree for all changes for the issue.
2. The worker commits only the paths for the issue. Build only what changed. Run only the small tests that check the change. Do not run or request heavy tests, locally or in CI.
3. Push only `wip/N`. Never push to `main`. Open a PR to `main` with `Closes #N`. In the PR, give the commit, the criterion IDs, the checks and their results. Keep local files and private data out of the PR. Move the card to `review`.
4. The orchestrator checks CI with `gh pr checks PR`. A reviewer who did not do the work checks the diff and the proof against each criterion. A worker report is not proof.
5. If a check fails or a finding is open, the worker fixes it on the same branch and updates the same PR. Check CI and the review again at the new commit.
6. Only after CI passes and the separate review passes at the PR head can the orchestrator squash merge the PR. The merge closes the issue. Remove the worktree only after you preserve any local work. The worker never merges.
