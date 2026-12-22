# Rattle in Sattle

At 06:00 the station board said **Hold**. At 06:12 the archive said **Clear** for the same train at 06:00. Which record changed the answer?

These games teach Sattle and its rule language GKQL. You write real rules, and the local engine calculates the graphs. There are three games:

- [Town archive](#town-archive): a story in 17 cases. Start here.
- [Stillwater](#stillwater): a pond that you can explore from above and below the water.
- [Original cases](#start): the first version of the 17 cases, in the Canvas editor. Each case has a rule with an error.

All records are synthetic. You do not need an Azure account.

## Install

Use Node.js 24 or a later version, the .NET 11 SDK and a browser with WebGL 2. Run all commands of this page from the root of the repository.

```sh
dotnet build engine/src/Sattle.Cli -c Release
npm --prefix canvas ci --no-audit --no-fund
```

## Town archive

A train carries animals and supplies away from a flooded island. The dispatcher asks why two reports disagree. You work in the archive of the town. A machine, the Rattle, takes you back to each recorded moment.

```sh
npm --prefix canvas run build
npm --prefix canvas run rattle
```

Open [the first lesson](http://127.0.0.1:5392/). Press Control+C to stop the server.

1. Select **Open North** or **Open South**. Choose the information for the label. Select **Check**.
2. Use **Play changes** to advance the clock. Use the time list to go back. In **Result**, select **Keep for comparison** before you change the time or the rule.
3. Select **Open the rule**. Select an operation. Compare **Operation** with **GKQL**.
4. Select **Debug** to inspect the rows at the selected time.
5. Select **Practice** for new records.

- A valid change updates your draft and the scene. If a change fails, the last valid result stays.
- Select a result to inspect its rows. Select an output row to find the item that it supplies.
- A completed case counts toward your progress. A worked example does not count.
- The browser tab keeps the text of the draft. The server keeps the completed cases until it stops.
- A projection is a rule that calculates a graph from inputs. In GKQL, `ref` reads a field and `lit` gives a fixed value. Select **GKQL words** in a lesson for other terms.

### The 17 cases

| Case | Name | What you do |
| --- | --- | --- |
| 0 | The lab bench | Copy a register of atoms. Follow a correction and a withdrawal. |
| 1 | Keep the oxygen | Select the atoms with one exact symbol. |
| 2 | Weigh the atoms | Calculate the mass from a table. Handle an unknown symbol. |
| 3 | Keep the bonds | Match both ends of a bond and draw the edge. |
| 4 | Make water | Identify a group from its members and give it a stable key. |
| 5 | Name each molecule | Find the connected groups and calculate their formulas. |
| 6 | Two of each | Select the smallest permitted tag in each group. |
| 7 | The census | Calculate totals and connect each animal to its species. |
| 8 | Two ships | Combine two passenger lists. Connect the reports about one animal. |
| 9 | Who eats whom | Find dependencies that are up to eight links away. |
| 10 | The last loan | Find the last loan by the time of the event and not by its arrival. |
| 11 | The hive scales | Calculate the gain for each hive and hour. |
| 12 | The lighthouse | Change a signal after three high or low readings in sequence. |
| 13 | The silent hive | Tell silence, zero and old data apart. |
| 14 | The post route | Join letters to the addresses at one time. |
| 15 | The ark's answer | Use two earlier graphs to find the species at risk. |
| 16 | The rattling railway | Send an alarm along the tracks and find its source. |

Cases 0 to 13 start with a worked example. Then you write your own rule for other records. Cases 14 to 16 give only the question, the records and the requirements for the output.

<a id="independent-problems"></a>

### Problems without help

Three problems use new subjects. You get no first rule and no help. A print shop checks what a player can do before the lessons. In **All cases**, select the activity. These commands give a server for one activity:

```sh
npm --prefix canvas run rattle -- --visit before --port 5400
npm --prefix canvas run rattle -- --visit tutorial --port 5401
npm --prefix canvas run rattle -- --visit after --port 5402
npm --prefix canvas run rattle -- --visit later --port 5403
```

- For an assessment, use a new server and a new browser session for each visit.
- The [records and the answers](archive/assessment.mjs) are in the repository. Do not show them to the player.
- The [check](archive/game.mjs) compares the types, IDs, properties and ends in each graph at each time. A second engine checks the rule on other records.
- The last problem publishes a rule, starts the engine again and restores the earlier rule. It uses a separate SQLite store.

## Stillwater

Follow one meal through a pond. Find out what a small fish eats and how the heron gets its food. The pond is a study for the food web in case 9.

Start the engine in the first terminal. Use a separate folder for this game.

```sh
node engine/examples/rattle/prepare.mjs out/pond --pond
dotnet engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll serve out/pond/capture \
  --defs out/pond/definitions --space rattle --chunk 20000 --lateness 0s --no-flush --port 5390
```

Start Canvas in the second terminal. Then open [Stillwater](http://127.0.0.1:5391/pond.html).

```sh
ENGINE_PORT=5390 npm --prefix canvas run dev -- --host 127.0.0.1 --port 5391 --strictPort
```

- **Glossary** gives the meaning of a word.
- **Explore freely** leaves the lesson. **Underwater** and **Skylight** change the view. Click the water to make a wave. The eye hides the controls, and Escape shows them.
- **Trace the food web**: select an animal and then **Follow this path in the pond**. Increase the number of links and follow the path again.
- **Try the backwater**: make a prediction and select **Check the rule**. Select **Edit and debug the rule** to see the rows of each operation.
- **Experiment**: predict the first change and select **Add nutrients**. A second pond with the same first state gets no nutrients. **Journal** compares the counts of the two cameras.
- **Watch the last strike**: after a strike of the heron, move the slider to frame 11. Select **See underwater** to see the same frame from below. Compare the gap with the limit for that fish.

A visit has its own draft. A reload starts a new visit. Field notes stay in the browser if storage is available.

- The [simulation](../../../canvas/examples/rattle/pond/ecosystem.ts) has 30 steps in one second. Sattle calculates the nutrients and the food sources of each animal. The browser sends samples every two simulation seconds and after each change.
- Growth is faster than in nature. The missing and conflicting camera readings are deliberate. The animals have limited perception and memory. The pond has no calibration against a real site.

<a id="start"></a>

## Original cases

Use two terminals and a new folder under `out/` for each run.

```sh
node engine/examples/rattle/prepare.mjs out/rattle
cli=engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll
dotnet "$cli" check --defs out/rattle/definitions --plan
dotnet "$cli" serve out/rattle/capture --defs out/rattle/definitions --space rattle --chunk 20000 --advance-every 60s --lateness 0s --no-flush --port 5080
```

Wait for `replay finished`. Start Canvas in the second terminal.

```sh
npm --prefix canvas run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open [the first case](http://127.0.0.1:5173/#source=engine&view=editor&guide=rattle-0).

1. Read the question. Select **Inspect input** to examine the graph. Select **Edit rule** to return.
2. Select **Check answer**. Each first rule operates, but it has an error at one or more revisions.
3. Edit the indicated operation in the graph, or select **GKQL** and edit the text. Select **Check & store**. Correct each error before you continue.
4. Select **Check answer** again. If the first answer is correct, Canvas checks the next six revisions. Select an incorrect revision to examine its input. **Hint** is optional.
5. Solve case 7 before case 15, and case 11 before case 13. The later cases use the earlier results.

A reload of the browser can discard your draft. The browser stores the award for each solved case.

- The input has 200 atoms, 5,000 animals, 300 species and 220 stations at the start. The [seven revisions](world.ts) include corrections, withdrawals and duplicate identities.
- Each minute number is a minute on 1 January 2026 UTC. The editor checks the draft at each [cut](../../PROTOCOL.md#evidence-and-cuts).
- Case 11 uses one window for each hour. The minute number orders the readings in that hour. A late correction changes the gain.
- Case 12 starts calm with three readings of 50. All nine wind readings arrive after their event times. The engine still applies them to the retained windows.
- Case 13 has a limit of five minutes without a reading. A fold counts the closed minutes without one.
- Case 16 uses two fixpoints for the two alarm levels. Each track reduces the remaining distance by one, and the limit is 16 tracks.

## Checks

The checks start Chrome through Playwright and use known answers. They show that the games accept a correct rule and reject an incorrect rule. They do not measure learning.

- All records are synthetic. The examples do not measure a full day of traffic.
- No new player took part in a study of the archive.
- The [evidence index](../../../EVIDENCE.md) has the results.

```sh
npm install --prefix out/browser --ignore-scripts --no-save playwright@1.65.2
export NODE_PATH="$PWD/out/browser/node_modules"
```

### Check the town archive

Keep the server of the archive running. The [check](../../../canvas/scripts/check-archive.mjs) covers the 17 cases, the first problem and both sets of independent problems. In each example it also tries an incorrect rule. It compares the train signal before and after the correction.

```sh
node canvas/scripts/check-archive.mjs out/review/archive
```

### Check Stillwater

Keep the engine and Canvas running. The [check](../../../canvas/scripts/check-pond.mjs) writes screenshots and `dive.webm`. Inspect them.

```sh
node canvas/scripts/check-pond.mjs out/review/pond
```

The [engine test](../../../canvas/tests/engine/pond.test.ts) compares each food link with an independent calculation.

### Check the original cases

Keep the engine running. The [check](../../../canvas/scripts/check-rattle.mjs) starts its own Canvas. It submits a corrected rule for each case and compares all seven revisions with the [independent calculation](../../../canvas/examples/rattle/oracle.ts). That calculation uses no GKQL evaluator.

```sh
node canvas/scripts/check-rattle.mjs out/review/cases
```

## For authors of cases

This part contains words of the solutions. A player does not need it.

### Language map

The cases use all 19 verbs, 29 functions, 10 aggregates and 3 observations of a fold. The [editor](../../../canvas/src/editor/gkql-plugins/core.json) and the [reader](../../src/Sattle.Gkql/GkqlSource.cs) have the same names. The exercises are in [laboratory](archive/laboratory.mjs), [passengers](archive/passengers.mjs), [signals](archive/signals.mjs) and [dispatch](archive/dispatch.mjs).

| Case | First use and practice | Independent check |
| --- | --- | --- |
| 0 | Connect a record source. Use typed rows, a Text key, `rows`, `graph-match`, `project`, `id` and `nodes`. Follow a correction, a repeat and a withdrawal. | Build the two graphs for the depots. |
| 1 | Bind an input. Use a Text parameter and `where`. Compare `==`, `!=`, `startswith`, `endswith`, `contains`, `not`, `lower` and `trim`. | Select an exact symbol. |
| 2 | Use `values`, `extend`, `toint`, `todecimal`, `isnotnull`, `coalesce`, `iff`, `*`, `/` and `round`. | Use zero for a missing mass. |
| 3 | Read a pattern in both directions. Use `and`, `or` and `edges`. Set the endpoint identities. | Draw one directed edge for each parcel in the depot graph. |
| 4 | Use `summarize`, `join`, `count`, `countif` and `count_distinct`. Name the left and right ports. | Reject a third bond. Count parcels and sum their units. |
| 5 | Use `traverse` with a zero minimum. Use `concat` to put the letters in order. | Build the molecule graph in an empty editor. |
| 6 | Use `arg_min` for several fields of one row. | Replace a missing passenger. |
| 7 | Compare `sum`, `min`, `max`, `avg` and `percentile` with a count. | Check each species total against the members. |
| 8 | Use `union`, `distinct` and `link`. Compare identity domains and a match under an equivalence policy. | Count the passengers after a withdrawal. |
| 9 | Use `fixpoint` to send an alarm from food to hunter. Find paths under a limit. | Check the power network and the railway. |
| 10 | Use `arg_max` on event time. | Repair the first incorrect row of the meter report. |
| 11 | Use `window`, `-` and `negate`. Set the time column, period and lateness. | Keep each hour separate after a correction. |
| 12 | Use `fold` with the observation `max`, a policy input and state. Compare `>`, `>=`, `<`, `<=` and add with `+`. | Keep the previous signal through a single gust. |
| 13 | Use `series`, `rate`, `shift` and `retain`. Compare the fold observations `count` and `min`. | Distinguish a zero, a gap and expiry. |
| 14 | Use the same graph twice with different column names. | Follow a receipt after an address change. |
| 15 | Join two previous projections. | Check a warning after an arrival. |
| 16 | Use an ordered alarm and a separate bounded traversal. | Reconstruct the earlier decision and the corrected decision. Select the record. State the limit of the evidence. |
