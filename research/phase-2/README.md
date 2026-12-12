# Reconciling Sattle

Phase 2 · 12 December 2026 · [Plan](../../PLAN.md#phase-2-checklist)

[Start with the same-name replacement](replacement.md).

## Starting receipt

`git rev-parse --show-toplevel` returned `/Users/abossard/Desktop/projects/sattle`. `git remote -v` showed https://github.com/abossard/sattle for fetch and push. `git branch --show-current` gave main. `git rev-parse HEAD origin/main` and `git ls-remote --symref origin HEAD refs/heads/main` agreed on **69ddfcd3a942d6b71f576aaf36e5589b995f58e7**, GitHub default main. Clean index. `git status --porcelain` gave 473 unstaged deletions and 23 modifications, `git diff --binary | shasum -a 256` gave `8eece2210346dd7c7eb2900a0e1898529bdc84829f9f933e1462759a7bad695c`, matching the [original receipt](../phase-0/baseline.md). Excluded these changes throughout.

Read the [recovery](../phase-0/README.md), [first audit](../phase-0/audit.md), [observation study](../phase-1/README.md), [second audit](../phase-1/audit.md) and [corrections](../phase-1/follow-up.md) with their investigation reports and project records. Reran the [five public scripts](../phase-1/README.md#public-reproduction) with Python 3.15.3. They passed including ten equal-input pairs, ten retained distinctions or different dispositions, 18 cuts, 206 emitted rows, the blinding controls and adversarial scoring. No private capture required. This verifies the offline checks only.
