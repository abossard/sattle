# Recovery baseline

On 2026-12-12 the repository root was the existing Sattle checkout, on `main` tracking `origin/main` at **`5ea2db8080f0f53e5f85aee5daae21f3b5a683ac`**. All product references here use this commit unless qualified. `git remote -v` gave `https://github.com/abossard/sattle` for fetch and push. `git fetch origin --no-tags` and `git ls-remote --heads --tags origin` confirmed the default branch, 16 remote heads and no tags. No local tags either. `git rev-list --count HEAD` gave 497 reachable commits, beginning at `dc51331`.

The index was clean. The six root project records were untracked. `git status --porcelain -uno` showed 473 deletions (472 Archify files and the Repowise skill) and 23 modifications across skills, CLAUDE.md, agent briefs, ICM and the lock file. The SHA-256 of `git diff --binary` was `8eece2210346dd7c7eb2900a0e1898529bdc84829f9f933e1462759a7bad695c`. Treat those changes and other worktrees as independent work. Use `git show 5ea2db8:<path>` for historical instructions and manifests. Local ignored measurements and captures have a different evidential status.

## Branches and reviews

Counts use `git rev-list --count --left-right 5ea2db8...<tip>`. The left count is missing from the tip. A right count can include changes already squash-merged. Compare content before importing anything.

| Tip | Left / right | Recovery significance |
| --- | --- | --- |
| `4a9a57d`, `3bd77ac` local architecture branches | 175 / 0, 174 / 0 | Dashboard ancestors |
| `ee3d4d2` chore/archive-agent-process | 0 / 1 | [Open PR 232](https://github.com/abossard/sattle/pull/232) moves 873 paths in its diff including the review site, workers and ICM. Evaluate separately before any moves. |
| `6ed88a7` docs/research-audit-readable-content and local research/ch3-independent-verification | 176 / 2 | [Open PR 152](https://github.com/abossard/sattle/pull/152) includes tests and research qualifications. Its first commit also underlies local profiling work. |
| `a852030` local perf/projection-work-profile | 176 / 5 | Adds operator profiles, idle work changes and input/policy comparability. Keep separate from baseline figures. |
| `850fe7f` codex/gkql-126 | 181 / 1 | Shared-edge lineage and retraction tests |
| `a613a5d` copilot/open-gql-sattle-implementation | 15 / 0 | Merged GQL exploration in PR 192 |
| `fc8a0d3` docs/archify-sattle-data-flow | 1 / 2 | PR 231 landed as `5ea2db8` |
| wip/189, 209, 211, 214, 216 | 12 / 1, 10 / 4, 12 / 1, 10 / 3, 9 / 1 | `f0bc218` parked, `368ff2f`, `f8e56c2`, `e4520e8`, `0993387` correspond to PRs 210/213, 212, 215 and 218 |
| wip/217, 220, 222, 224, 226 | 8 / 2, 6 / 1, 5 / 1, 4 / 1, 3 / 2 | `9a4c79e`, `4e1c901`, `6b3233e`, `aebab19`, `8644555` correspond to PRs 219, 221, 223, 225 and 228 |
| local wip/229 `347326c` | 3 / 0 | No exclusive commit. Does not rule out local work. |

The ten listed remote wip heads have matching local branches. Cached origin/review/bossycode-abd356f0 and origin/wip/205 were absent on the server. PRs 204 and 206 landed review fixes and CI. PR 1 supplied usage examples and 230 the process map. `gh api --paginate 'repos/abossard/sattle/pulls?state=all&per_page=100'` gave 18 PRs, 16 merged and two open. None are issues in the archive.

## Decision paths and writer check

* The [root description](https://github.com/abossard/sattle/blob/e202100/architecture-review/README.md) fits [the old function](https://github.com/abossard/sattle/blob/4a9a57d/architecture-review/functions/api/feedback.js). It could create issues and post comments after a key check. Search the issue bodies and comments for `sattle-architecture-feedback:`. Two submissions survive, [delivery on 154](https://github.com/abossard/sattle/issues/154#issuecomment-7114873943) and [discussion on 155](https://github.com/abossard/sattle/issues/155#issuecomment-7127134137). They establish use of the format. Neither proves where the service ran.
* [14cac21](https://github.com/abossard/sattle/commit/14cac21) removed the functions. [main.ts](https://github.com/abossard/sattle/blob/e202100/architecture-review/src/main.ts#L413) reads a generated review. The [workflow](https://github.com/abossard/sattle/blob/e202100/.github/workflows/architecture-review-pages.yml) conditionally publishes. Paginating its runs and inspecting downloaded logs found 94 runs, 62 failures, one cancellation and **31 successes with explicit deployment-skipped notices**. Compare [original](https://github.com/abossard/sattle/actions/runs/45274500732), [replacement](https://github.com/abossard/sattle/actions/runs/45793118477) and [last success](https://github.com/abossard/sattle/actions/runs/47875905946). All 23 repository deployments were github-pages. The expected Cloudflare hostname did not resolve here. [188](https://github.com/abossard/sattle/issues/188#issuecomment-7288832820) reports a private artifact and Cloudflare off. Manual copies and private feedback remain unverified.
* The four workflow files declare no issue triggers. Repository webhook enumeration returned zero. No running local worker script was evident from a process scan. [issue.py](https://github.com/abossard/sattle/blob/e202100/scripts/orch/issue.py#L86) can still edit, comment, close, reopen and create issues. Never launch it for this project. Do not arm the old monitor. GitHub Projects can reflect closures automatically. Manual edits, other machines, installed apps and old LAN instances cannot be ruled out. Check for drift against the verified snapshot before closure.

## Replacement paths

| Historical input or writer | Disposition for this project |
| --- | --- |
| Issue 122, epics, milestones, project cards, approval comments and worker mail | Use the [plan](../../PLAN.md) for scope, [status](../../STATUS.md) for handoff, [decisions](../../DECISIONS.md) for choices and [evidence](../../EVIDENCE.md) for checks. Treat mail and feedback as leads until reviewed and recorded. |
| CLAUDE.md, agent skills, briefs, [issue workflow](https://github.com/abossard/sattle/blob/e202100/docs/agents/github-flow.md), worktree gates, launch, verdict and handover scripts | Leave inactive. Their issue checks, reloads, automatic close/reopen paths and closing keywords conflict with retirement. Use [AGENTS.md](../../AGENTS.md) and review Git diffs. Preserve existing PRs including the reference to 121 in PR 152. Omit issue-closing directives from new work. |
| [ICM snapshot](https://github.com/abossard/sattle/blob/e202100/icm/_tools/snapshot.py#L146), issue CSV, accuracy and process cards | Freeze at their historical baseline. A live refresh now has different states. Use the immutable [archive](../../archive/github/README.md) for old facts. Reconcile PR 232 before retiring paths. |
| Historical dashboard comments, week generator, manual copies, private artifact | Preserve the original comments and curated [week source](https://github.com/abossard/sattle/blob/e202100/architecture-review/data/week-source.json). The generator needs curated issue titles. Point future reviews to Git records. Review any separately obtained decisions with the owner before adopting them. Old credentials, private copies and services remain outside this change. |
| [Migration plan](../../docs/gkql-migration.md), examples and issue links in public text | Keep historical URLs. Add pinned archive links and replace instructions directing new work to issues when redesign is approved. CI and manual test workflows may continue without issue gates. |
| Project automation | [Observed 17 status changes](../../archive/github/closure.md). Treat card state as a side effect. No evidence it originated new decisions during the refresh. No settings changed. |
