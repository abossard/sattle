# Sattle

**Your family calls. The TV is dark, and you are 500 km away. Which plug is it?**

Sattle reads records and calculates graphs that show the reason for each result. It can answer this question from the notes of your family. It uses the same method for a cloud system.

When a record changes, Sattle calculates only the items that the change can reach. Each result keeps a connection to the records that support it. If a source reports a gap that can change a result, a rule can give Unknown.

[Read the white paper](https://abossard.github.io/sattle/paper/) or [open the site](https://abossard.github.io/sattle/). Both operate in your browser. You do not install software.

![A drawn home with a TV, a lamp, a power strip, a phone and a freezer. Each cable has a number for its note.](https://abossard.github.io/sattle/home.svg)

## Learn the six ideas

| Idea | Question |
| --- | --- |
| Identity | Do two records describe one item? |
| Support | Which records keep a result in the graph? |
| Change | Which items must the engine calculate again? |
| Exactness | Does the incremental calculation agree with a recalculation? |
| Time | When did the event occur, and when did the record arrive? |
| Limits | Which questions have no answer in the records? |

The [paper](https://abossard.github.io/sattle/paper/) explains each idea with one formula and one figure that calculates. The site has a game for each idea.

## What holds and what is open

- The engine and a separate evaluator give the same graphs. The [evidence index](EVIDENCE.md) gives the commands and the limits.
- With the rules as an input, Sattle gives the same health states as Azure for 47 signals. The test uses [recorded data](lab/health-model/README.md) from two times.
- We do not know how well Sattle explains an unfamiliar system. The field study is blocked, because one [record is missing](EVIDENCE.md#phase-5-decision).
- We do not know if a person learns from the games. No new player took part in a study.

Azure is the difficult test of the idea. The [charter](CHARTER.md) asks how much you can learn about an Azure workload from the records of the platform.

<a id="run-the-playground"></a>

## Start Sattle on your computer

Use Node.js 24 or a later version, and the .NET 11 SDK. You do not need an Azure account. Do these steps from the repository root.

1. Install the packages of Canvas.

   ```sh
   npm --prefix canvas ci --ignore-scripts
   ```

2. Start Canvas with the saved example. Open the address that the command shows.

   ```sh
   npm --prefix canvas run dev
   ```

3. To use the engine, stop Canvas. Then build the engine and start the replay.

   ```sh
   dotnet build engine/src/Sattle.Cli -c Release
   ./scripts/demo-replay.sh
   ```

4. Open [Graph space](http://localhost:5173/#source=engine&view=space) to see the changes in each graph.

## Find a part

| Part | Contents |
| --- | --- |
| [Site](site/index.html) | The games, the workspace and the check in the browser. To build it, run `npm --prefix site ci` and then `node site/build.mjs`. |
| [Paper](paper/README.md) | The six ideas, the measurements and the limits. The [core paper](paper/core/README.md) has the proofs. |
| [Canvas](canvas/README.md) | The workspace for graphs, history, evidence and rules. |
| [Games](engine/examples/rattle/README.md) | The town archive with 17 cases. You write real rules. |
| [Engine](engine/README.md) | The engine, the GKQL language and the command line. |
| [Lab](lab/README.md) | The programs that record data from Azure and Kubernetes. |
| [Research](research/README.md) | The experiments, their questions and their results. The [research graph](knowledge-graph/README.md) is a graph of our own sources. |
| [Evidence](EVIDENCE.md) | Each check with its command, its result and its limit. |

The [glossary](GLOSSARY.md) defines the terms. The [plan](PLAN.md) and the [status](STATUS.md) give the present work. The [archive](archive/README.md) has a link to each older part.

The licence is [MIT](LICENSE).
