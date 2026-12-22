# Decisions

This page gives the decisions that apply now. The [decisions of 15 December 2026](https://github.com/abossard/sattle/blob/e202100/DECISIONS.md) and the [closed issues](archive/github/README.md) contain the older ones.

The column "How" uses these words:

- **Owner:** the owner of the project decided.
- **Evidence:** a check or a measurement gave the answer.
- **Reasons:** we read the code and gave clear reasons. No measurement gave the answer.
- **Options:** we made more than one version and compared them.
- **Assumed:** we decided without sufficient information. We examine the decision again.

All dates are in December 2026.

## Project

| Decision | Reason | How | Date |
| --- | --- | --- | --- |
| A visitor sees the idea first. Azure is the difficult [test](CHARTER.md) of the idea. | We examine this decision again after the first readers. | Assumed | 22 |
| The site teaches with a home and a telephone call, not with a pond. | The owner rejected the example with the heron and the minnow. Agents proposed about 40 worlds, and judges scored 14. We test the home with people next. | Owner, Options | 22 |
| The home teaches. The recorded order is the proof. | The order is a record of a public sample shop. See the [order kit](research/release/evaluation/paused-order/README.md). | Options | 22 |
| The site uses a small engine in the page. Canvas opens a saved example. | A visitor does not install software. We also examine the Sattle engine as WebAssembly. This replaces "Use the real engine in the playground" of 12 December. | Options | 22 |
| Obsolete parts stay in the Git history only. The [archive page](archive/README.md) has a link to each part. | They describe an earlier version of Sattle. | Owner | 22 |
| Git has no binary files, no personal settings and no skills for AI agents. The site build draws the picture of the README. | A person must be able to read each change. | Owner | 22 |
| The old chapters of the paper and their glossary go. [GLOSSARY.md](GLOSSARY.md) is the only glossary. | The two glossaries gave different meanings for the same word. This replaces "Keep the paper glossary" of 12 December. | Owner | 22 |
| The model of the graph does not depend on Azure. | A proof about the calculation and a test on a cloud system need different evidence. | Owner | 12 |
| The discovery of an unfamiliar system is a claim that we can disprove. Test it on a system that we did not make, and keep the answers separate. | The same records can have different explanations. | Owner | 12 |
| Facts, decisions and plans are in Git. The GitHub issues are closed, and their [copy](archive/github/README.md) does not change. | A reader can find each reason without the old issues. | Owner | 12 |
| New text uses ASD-STE100 and the [glossary](GLOSSARY.md). | One word has one meaning. | Owner | 12 |

## Results and time

<a id="user-decisions-for-phase-4"></a>

| Decision | Reason | How | Date |
| --- | --- | --- | --- |
| A valid correction or withdrawal can arrive late. Show Unknown until Sattle calculates the result again. | The [old engine](research/phase-3/controls.md#results) kept the state Unhealthy after both changes. | Owner | 13 |
| If data are missing, keep the result while the available evidence supports it. Show the gap on each affected graph. | The old engine reported the gap on one graph only. | Owner | 13 |
| An earlier revision shows its original reading and its rule. If the source withdrew the reading later, show the withdrawal and its time. | Canvas showed the earlier result without its source. | Owner | 13 |
| The receipt of a record and the calculation are two points in the history. The notice of a withdrawal uses the capture time. | A correction can arrive before the graph changes. The record has no separate time for the action at the source. | Reasons | 13 |
| A failed poll has a start and an end. If one count of lost records is unknown, the total is unknown. | A single time left the middle of the gap without a warning. | Evidence | 13 |

## Engine

| Decision | Reason | How | Date |
| --- | --- | --- | --- |
| The engine compresses the state of a group after its window closes. It stores equal values of consecutive windows one time. | For 742,927 records, the memory decreased from 176 to 91 megabytes. The results stayed the same. | Evidence | 13 |
| If a count of rows can become too large, the engine does each step on a [second copy of the state](engine/README.md#a-step-that-fails) first. | For one type of join, the engine copied the complete state before each step. One change was slow. This replaces the rule of 13 December. | Evidence | 22 |

## Canvas and the rule editor

| Decision | Reason | How | Date |
| --- | --- | --- | --- |
| Each operation in the editor is a declared plugin. | The editor must follow changes to GKQL. | Owner | 14 |
| The graph, the fields and the text show one program. A reply for an earlier edit cannot delete a later edit. | A delayed save removed a local change. | Evidence | 14 |

## Games

| Decision | Reason | How | Date |
| --- | --- | --- | --- |
| Keep only the best examples: the home of the site and the [17 cases of the town archive](engine/examples/rattle/README.md#the-17-cases). The 3D pond and the first version of the cases stay in the Git history. | They are older, and the owner rejected the pond. This replaces the decision of 15 December to keep all games. | Owner | 22 |
| The tutorial shows the goal, the next action and the reason for the result. | The first player could not find the first task. | Owner | 15 |
| Each archive case has one simulation and one question. An error is red and gives its cause in usual words. | The player learns the words of GKQL in context. | Owner | 22 |
| Each archive exercise has its own engine. The game checks each answer on different records and accepts different programs. | A rule can be correct on the visible records and wrong on other records. | Reasons | 22 |
| A rule changes the conclusions. It does not change the records. | An observation and a conclusion are different things. | Reasons | 15 |

## Studies

| Decision | Reason | How | Date |
| --- | --- | --- | --- |
| The field study stays blocked until the [calibration rule](research/phase-1/protocol.md#before-field-measurement) holds. | No record connects a delivery to the [stored document](EVIDENCE.md#phase-5-decision). | Evidence | 14 |
| The field study uses the subscription, the region and the daily cost limit that the owner selected. | These values are private and are not in Git. | Owner | 14 |
| The knowledge graph examines our own research. It keeps each submission and obeys [six requirements](knowledge-graph/REQUIREMENTS.md). | It tests a second type of graph. | Owner | 14 |
| First find each part of Sattle that assumes cloud infrastructure, and correct it. A name must not change the behavior. | See the [audit of general use](knowledge-graph/GENERALITY.md). | Owner, Evidence | 14 |
| Agreement counts each original answer. Credit counts one time for each investigator (an AI model) and question. | Two different answers of one investigator have no single score. | Evidence | 14 |
