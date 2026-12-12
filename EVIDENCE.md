# Sattle evidence index

Use this page to find the primary evidence behind a claim. The entries below are starting points for [Phase 0](PLAN.md#phase-0--recover-the-project). They do not certify the engine, the research or the completeness of the archive.

For each research result record the precise claim, scope and assumptions, status, revision, primary artifact, reproduction command or proof, observed result, counterevidence and remaining uncertainty. Label proof, measured behavior, implementation without verification, proposal, refutation and open question separately. Keep detailed runs with their sources.

## GitHub inventory

The [frozen issue index](archive/github/README.md), [manifest](archive/github/manifest.json) and [verification record](archive/github/verification.md) confirm the counts below. See the [baseline](research/phase-0/baseline.md) for revision and writer checks.

A preliminary paginated read on 2026-12-12 returned **214 issues** in `abossard/sattle`, including **48 open** and **166 closed**, with **663 issue comments** after excluding pull requests. Counts matched the per-issue comment totals in that read. The [earlier inventory](icm/sources/github/issues.csv) also contains 214 issue rows.

Recount using the current API. These read-only commands give an initial comparison.

```sh
gh api --paginate 'repos/abossard/sattle/issues?state=all&per_page=100' \
  --jq '.[] | select(.pull_request == null) | [.number, .state, .comments] | @tsv' \
  | awk '{count[$2]++; comments += $3} END {print NR, count["open"], count["closed"], comments}'
```

This sums reported comment counts. Verify actual comment IDs and bodies separately. The CSV and the preliminary read cannot replace a durable copy of issue bodies, discussion, links and histories. Follow the [archive checklist](PLAN.md#c-migrate-the-issue-record).

## Architecture review

At revision `5ea2db8` the [root README](README.md#architecture-review-dashboard) describes an issue-backed decision workflow. The [dashboard README](architecture-review/README.md) describes a static weekly review. The [historical worker workflow](docs/agents/github-flow.md) also depends on issues.

Inspect [the site code](architecture-review/), [deployment workflow](.github/workflows/architecture-review-pages.yml), [issue writer](scripts/orch/issue.py), Git history and any accessible deployment record. Establish which mechanisms remain active and where older decisions are stored.

## Research leads

| Question to verify | Primary material to inspect |
| --- | --- |
| Which graph laws hold, under which premises? | [Formal core](paper/core/), [inventory](paper/inventory.md), [reference evaluator](engine/tests/Sattle.Reference/ReferenceEvaluator.cs), [differential tests](engine/tests/Sattle.Differential/DifferentialTests.cs) |
| What do the scale runs establish about memory, CPU and latency? | [Performance records](engine/PERF.md), [evaluation](paper/ch14-evaluation.md), [paper evidence](paper/evidence/) and the original run files they cite |
| What can be inferred from source observations alone? | [Capture format](lab/CAPTURE-FORMAT.md), [flow discovery](docs/flow-discovery-and-ontology-coverage.md), [health mirror](lab/health-mirror/README.md) and actual input records kept locally |
| Do the walkthroughs use today's graph space? | [Space definition](engine/definitions/acme.space.module.gkql.json), [tutorial script](scripts/tutorial.sh), [walkthrough sources](docs/learn/README.md) and a fresh replay |

A link identifies where to investigate. Replace leads with checked results and reproduction instructions as the project progresses.
