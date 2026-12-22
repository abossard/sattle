# Working on Sattle

The current request of the user sets the scope. A plan, an old issue or a checkout does not give permission to start work or to change a live service. The [design rules](CLAUDE.md) apply to all code.

| Question | Record |
| --- | --- |
| What operates today, and what does not? | [STATUS.md](STATUS.md) |
| What is the next task, and how do we check it? | [site/plan.js](site/plan.js) and [PLAN.md](PLAN.md) |
| Why did we make a choice? | [DECISIONS.md](DECISIONS.md) |
| Which check supports a claim? | [EVIDENCE.md](EVIDENCE.md) |
| What does a word mean? | [GLOSSARY.md](GLOSSARY.md) |
| What is the difficult test? | [CHARTER.md](CHARTER.md) |

The public parts are the [site](site/index.html), the [paper](paper/README.md), the [engine](engine/README.md), [Canvas](canvas/README.md) and the [games](engine/examples/rattle/README.md).

## Sattle text

Use ASD-STE100 for all new Sattle text. Use [GLOSSARY.md](GLOSSARY.md) for the technical terms. If a necessary term is missing, add it with a definition. Do not change names, commands, file paths, identifiers or source data to obey this rule.

## Working agreement

- Before you change a file, check the branch and the working tree. Protect changes that are not yours.
- Keep plans, decisions and evidence in Git. The old issues and comments are history. Do not start a second list of tasks.
- Give the exact paths, revisions, commands and results. State what is uncertain and what contradicts a claim.
- Work is complete only after its check passes. State what you did not check.
- Connect each public claim to its check in [EVIDENCE.md](EVIDENCE.md).
- Do not put credentials or private Azure records into this public repository.
