---
type: process
status: verified
universe: live
description: Judge exact criteria at the PR head in a different worker session.
consumes: ["../objects/delivery/pull-request.md", "../objects/assurance/proof-log.md", "../objects/coordination/acceptance-criterion.md"]
produces: ["../objects/assurance/review-verdict.md"]
accuracy: 99
confidence: 97
assessed_at: 2026-12-07
assessment_basis: "The independent reviewer contract, review brief, and issue verdict command define this process."
revision: d2b772f300132bd830a0850357d6e17730a4f619
citation: "docs/agents/briefs/reviewer.md:1-29"
---

# Review a pull request

Judge each named criterion at the PR head in a different session.

## Input -> Movement -> Output

The input is the PR head, criteria, decisions, and proof. The process reads the diff and the affected source. The output is a `PASS` or `FAIL` verdict for each named ID.

## Why this shape

Independent review catches a weaker test, a wrong commit, or a wrong claim before merge.

## Steps

1. Check that the reviewer did not do the work.
2. Keep the review to the diff, called code, criteria, and proof. Aim for about 20 tool calls.
3. Read the exact criteria and applicable decisions.
4. Read the cited commits and the code they call.
5. Use Repowise for one affected caller or test. Verify that lead at the PR head.
6. Do not run `dotnet` as the reviewer. Judge work on the engine from code, diffs, and cited logs.
7. For canvas, run only `npx vitest run --project pure` and `npx tsc --noEmit`. Do not use the default command that builds the engine.
   Canvas has no ESLint step in this review contract.
8. Check that the proof exists at the claimed commit.
   If a criterion needs a browser, use the named canvas check. The accessibility script needs a running engine.
9. Require `# dirty 0` and `# exit 0` in a valid proof log.
10. Reject `ThrowsAny<Exception>`, a guard allowlist that hides a failure, a skipped test, or a weaker assertion.
11. Reject a criterion move unless it has a D-ID and the target issue has a matching criterion.
12. Use at most two review rounds before owner escalation. Keep a narrow recorded exception in its issue.
13. Reject a flaky run unless a real condition controls the wait and the issue check passes.
14. Record one `PASS` or `FAIL` line per ID.
15. Add at most three non-blocking notes.
16. Do not treat issue closure from `issue.py` as proof that the PR merged.

## If you change this

- **Hits:** reviewer prompts, proof rules, issue verdicts, and merge eligibility.
- **Does not hit:** the worker branch. The reviewer is read-only.

## Surfaces

| Surface | Role |
|---|---|
| Orchestrator | assigns a different reviewer |
| Reviewer | reads and reports |
| Worker | receives findings |
| `issue.py` | records the verdict |

## See

Citation: `docs/agents/briefs/reviewer.md:1-29`

- Objects: [PR](../objects/delivery/pull-request.md), [proof](../objects/assurance/proof-log.md), [verdict](../objects/assurance/review-verdict.md)
- Source: [reviewer rules](../../docs/agents/briefs/reviewer.md)
- Source: [review brief](../../scripts/orch/review-brief.sh)
- [Review-rule drift](../_meta/open-gaps.md)
