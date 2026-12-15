# Rattle in Sattle

## Goal

[Level 4] A player who has never used Sattle or GKQL must learn both by playing the game. After the tutorial, the player must solve new problems from an empty GKQL editor without a manual, hints or a starter program. The same goal applies to a new agent.

Sattle uses records to build and update graphs. GKQL is the language that tells Sattle how to calculate a new graph from its inputs. This calculation is a projection.

Each case supplies all the facts about its subject. The player learns by example and proves the skill by writing a working program.

## What the player must be able to do

| Skill | Task the player must complete independently |
| --- | --- |
| Read a graph | Find an item, inspect its properties and follow a connection in either direction. Distinguish two items with the same name. |
| Model and ingest data | Define types, keys and relationships. Connect a source to Sattle. Show what happens when a source adds, corrects, repeats or withdraws a record. |
| Write GKQL | Create a projection from an empty editor. Declare its inputs, connect operations, calculate values and produce nodes and relationships with stable identities. |
| Combine evidence | Join records by key, group them, calculate totals and count each distinct item once. Identify missing or conflicting evidence. |
| Work with time series | Group readings into time windows. Distinguish the time of the event from the time Sattle received the record. Handle late corrections, missing readings and expiry. |
| Trace dependencies | Find direct and indirect dependencies. Handle cycles, shared paths and removed connections. Use one projection as the input to another. |
| Find and correct an error | Reproduce an incorrect result at a specific time. Use the step debugger to find the first incorrect row. Fix the rule and replay the change. |
| Publish and verify a change | Compare a draft with the published graph. Publish in the exercise environment, verify the result after a restart and restore the previous version. |
| Support a conclusion | Show the source records, rule and revision that support an answer. State what the available evidence cannot prove. |

## Design backward from the final test

[Level 3] Prepare three unfamiliar problems before writing the lessons. Keep the actual test records and answers outside the tutorial.

1. **Build a graph from raw records.** Give the player records from two sources and a description of the result. The player must define the data model, ingest the records and write a complete GKQL projection.
2. **Repair a result that changes over time.** Give the player a time series and a faulty projection. The player must find the first incorrect result, correct it and show how late or missing evidence changes the answer.
3. **Solve a new dependency problem.** Give the player an unfamiliar network. The player must build connected projections, identify the cause of a change and prove which other items it affects.

For each problem, specify the expected graph and the changes that could expose an incorrect solution. Work backward from each task to the skills it needs. For each skill, identify where the player first sees it, practises it and uses it without help.

## One story across 17 cases

At 06:00 the station board said **Hold**. At 06:12 the town archive shows **Clear** for the same train at 06:00. The train carries animals and supplies away from a flooded island. The dispatcher asks why the two reports disagree.

The player works in the town archive. A machine called the Rattle lets the player return to any recorded moment. Each case opens with a letter from someone who needs an answer. The graph the player builds supplies evidence for the next case.

### Chapter 1. Identify the shipment

The laboratory marks each crate with a pattern of atoms and bonds. Reconstruct the damaged mark to find the shipment number.

| Case | What the player does in Sattle | What the simulation shows |
| --- | --- | --- |
| 0. The lab bench | Map source records to typed `rows`. Use `graph-match`, `project` and `nodes` to rebuild the register. | A correction changes one atom. A withdrawal removes it. |
| 1. Keep the oxygen | Write a `where` condition for an exact match. | A change from `O` to `O18` removes the atom from the selection. |
| 2. Weigh the atoms | Use `values` and `extend` to calculate mass from a supplied table. Handle an unknown symbol. | The scale changes as the player changes the rule. |
| 3. Keep the bonds | Match both ends of a bond and write `edges`. | A bond disappears when either end stops matching. |
| 4. Make water | Use `summarize` and `join` to identify a group from its members. Give the group a stable key. | An extra bond invalidates the group. |
| 5. Name each molecule | Write a projection from scratch. Use `traverse` to find connected groups and calculate their labels. | A broken bond splits a group. The resulting pattern identifies the crate. |

### Chapter 2. Reconcile the passenger lists

Two boats delivered the shipment. Find out which animals appear on both lists and which supplies they need.

| Case | What the player does in Sattle | What the simulation shows |
| --- | --- | --- |
| 6. Two of each | Select the lowest eligible tag in each group with `arg_min`. Keep the other properties from that record. | When an animal leaves, the next eligible animal takes its place. |
| 7. The census | Calculate totals and subtotals. Connect each animal to its species. | Each count opens the records behind it. |
| 8. Two ships | Combine reports with `union`. Use `distinct` for repeated rows and `link` for confirmed identities. | The census changes when the vet confirms or withdraws a match. |
| 9. Who eats whom | Write a rule that finds dependencies up to eight links away. Count each pair once. | The pond shows the path behind a result. Removing one of two paths keeps the dependency. Removing the last path ends it. |

The food records identify a shipment of hives. The label gives the number of the inspection book.

### Chapter 3. Reconstruct the warning

The inspector recorded the hive weights and the weather. The reports arrived in a different order from the events.

| Case | What the player does in Sattle | What the simulation shows |
| --- | --- | --- |
| 10. The last loan | Use `arg_max` to find the last loan by event time. Find the person who borrowed the inspection book. | An older record arrives late. The latest status stays the same. |
| 11. The hive scales | Ingest weight readings. Use `window` to calculate the gain per hive and hour. | A correction changes the calculated gain. The earlier result remains available. |
| 12. The lighthouse | Use `fold` and a policy table to change the signal after three consecutive high or low readings. | One gust leaves the lamp unchanged. The third qualifying reading changes it. |
| 13. The silent hive | Use `series` and `retain` to distinguish silence, zero and expired evidence. Read the gain from case 11. | A missing reading leaves a gap. A new reading with the same weight ends the silence. |

### Chapter 4. Reconstruct the decision

A courier delivered a correction. Two trains had the same departure time. Use the shipment number, the corrected census and the delivery receipt to identify the train and its route.

| Case | What the player does in Sattle | What the simulation shows |
| --- | --- | --- |
| 14. The post route | Join letters to the address graph at the selected time. Count letters by street pair. Find the delivery receipt. | A change of address redirects the route. Two letters to one person still count twice. |
| 15. The ark's answer | Use the player's census from case 7 and the dependencies from case 9. Find species at risk and the animals that need them. | An arrival changes a count from one to two. The warning clears. |
| 16. The rattling railway | Build the final projection. Use `fixpoint` to propagate alarms and `traverse` to identify the source within 16 tracks. Combine the route and signal history. | Two station boards show the same event time with different evidence. Select the record that changed the result. |

The player must show what the dispatcher knew at 06:00 and what the correction changed at 06:12. A later correction must never appear in the earlier view. Without a departure record, the player must leave the actual departure unknown.

## How each lesson works

- Keep the real GKQL editor beside the simulation. Show the question, the source records and the player's current result together. Keep the visual editor and GKQL text in sync.
- Introduce one skill through a worked example. Explain why the operation is necessary. Let the player change it and predict the result. Then give the player new records and remove the example.
- Run each valid edit in a draft. Update the scene from the resulting graph. If an edit fails, identify the error and label the last valid result.
- Let the player select an object in the scene and inspect the rows that produced it. Let the player select a row and find its effect in the scene.
- Make each simulation serve the case. Show only changes that help the player observe, predict or investigate the result. Give the player time to pause, step back and compare.
- Use ASD-STE100 and the [Sattle glossary](../../../GLOSSARY.md). Introduce technical words in context. The glossary is optional. Never ask the player to remember facts about animals, chemistry or trains.
- In cases 0–4, show how to build and change operations. In cases 5–9, remove starter code. In cases 10–13, let the player choose the time rules. In cases 14–16, give only the question, records and output requirements.

## When the work is complete

1. Map every operation in the [GKQL editor](../../../canvas/src/editor/gkql-plugins/core.json) to a task. Include all 19 verbs, scalar functions, aggregates, fold observations, inputs, parameters, identity rules, edit rules and output types. Check the scope against the [engine reader](../../src/Sattle.Gkql/GkqlSource.cs).
2. Implement all 17 lessons. For each one, talk through the task from a beginner's point of view. Identify what the player knows, what they must discover, what they must write and how the result helps them correct a mistake.
3. If the player can pass by guessing, copying the example or answering a question about the subject, revise the lesson. **Start testing only after all 17 lessons and all 17 walkthroughs are complete.**
4. Give a fresh agent access to one clean browser page. Block access to files, other tabs, search, manuals, previous sessions and other agents. Verify that the agent can type GKQL and use the full editor. Record what it can already do before the tutorial.
5. After the tutorial, give the three unfamiliar problems without help. Check the submitted programs against unseen records and changes. Compare every intermediate and final graph with an independent calculation. Accept different correct solutions.
6. The player must solve all three problems and show every core skill. Record incomplete visits and assisted work separately. Use different data for a later assessment. Assess first-time human players separately.

## Project files

- [Original game design](../../../paper/research/13-rattle-in-sattle.md)
- [Case questions](cases.ts), [source records](world.ts) and [projection definitions](prepare.mjs)
- [Developer lessons](../../../canvas/examples/developer-guide/lessons.ts) and [current game interface](../../../canvas/examples/rattle/Rattle.tsx)
- [Projection editor](../../../canvas/src/ui/editor/GkqlEditor.tsx) and [independent calculation](../../../canvas/examples/rattle/oracle.ts)
