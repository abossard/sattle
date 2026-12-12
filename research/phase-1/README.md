# What can a static rule discover?

Phase 1 · 2026-12-12 · [Acceptance tests](../../PLAN.md#phase-1-checklist)

## Starting checkpoint

From the Sattle root, `git rev-parse --show-toplevel`, `git remote -v`, `git branch --show-current`, `git rev-parse HEAD origin/main` and `git ls-remote --symref origin HEAD refs/heads/main` agreed on the requested checkout, https://github.com/abossard/sattle and main at **d6d5b40ed821502933773fcbb6ffd228d1fbf484**. No diff from [5ea2db8](../phase-0/baseline.md) in engine, lab, paper or Canvas. Index clean. `git status --porcelain` had 473 deletions and 23 modifications. `git diff --binary | shasum -a 256` matched the earlier `8eece2210346dd7c7eb2900a0e1898529bdc84829f9f933e1462759a7bad695c`. Preserve these unrelated edits.

`python3 archive/github/verify.py` verified 219 files. In [closure.json](../../archive/github/closure.json), manifest SHA-256 matched the [snapshot](../../archive/github/manifest.json), sorted numbers matched all 48 original open numbers, event IDs were distinct and each archived numeric issue ID matched a closed receipt with reason `not_planned`. Zero reported open afterwards. This checks the historical record only. No issue operations.
