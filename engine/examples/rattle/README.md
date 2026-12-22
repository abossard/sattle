# Rattle in Sattle

At 06:00 the station board said **Hold**. At 06:12 the archive said **Clear** for the same train at 06:00. Which record changed the answer?

This game teaches Sattle and its rule language GKQL. It is a story in 17 cases. You write real rules, and the local engine calculates the graphs.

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

## Checks

The checks start Chrome through Playwright and use known answers. They show that the game accepts a correct rule and rejects an incorrect rule. They do not measure learning.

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
