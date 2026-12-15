# Rattle in Sattle

Which rule still works after the input changes? Use the [projection editor](../../../canvas/README.md) to investigate 17 cases. All inputs are synthetic.

## Stillwater

- [Level 1] Follow one meal through a living pond. Watch a small fish. Find out what the fish eats and how the heron gets its food.
- [Level 3] Use a separate folder for this version of the food web. The commands below use the repository root, Node 26 and .NET 11. Use a browser with WebGL 2.

Start the local engine in the first terminal.

```sh
dotnet build engine/src/Sattle.Cli -c Release
node engine/examples/rattle/prepare.mjs out/pond --pond
dotnet engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll serve out/pond/capture \
  --defs out/pond/definitions --space rattle --chunk 20000 --lateness 0s --no-flush --port 5390
```

Start Canvas in the second terminal.

```sh
npm ci --prefix canvas --no-audit --no-fund
ENGINE_PORT=5390 npm --prefix canvas run dev -- --host 127.0.0.1 --port 5391 --strictPort
```

- [Level 1] Open [Stillwater](http://127.0.0.1:5391/pond.html). The pond is a study for the food web in case 9. Select **Glossary** to find the meaning of a word. You can go back and try again.
- [Level 1] Select **Explore freely** to leave the lesson. Select **Underwater** to dive and **Skylight** to look up. Click the water to make a wave. Select the eye to hide the controls. Click or press Escape to show them.
- [Level 3] In free exploration, **Tutorial** opens a separate visit. The current draft stays open.
- [Level 1] Select **Trace the food web**. Select an animal. Select **Follow this path in the pond**. Each stop comes from the current rule. Increase the number of links and follow the path again.
- [Level 1] Select **Try the backwater**. Make a prediction. Select **Check the rule**. For the calculation, select **Edit and debug the rule**. In **Debug**, examine the rows that reach each operation.
- [Level 1] Select **Experiment**. Predict the first change. Select **Add nutrients**. The second pond gets no extra nutrients. The two ponds have the same starting state. Switch between them. Open **Journal** to compare the counts from the two cameras.
- [Level 1] After the heron strikes, select **Watch the last strike**. Move the slider to frame 11. Select **See underwater** to examine the same frame from below. Compare the gap with the limit for that fish. Close the review to return to the same instant.
- [Level 3] A visit uses its own draft. Reloading starts a new visit. Written field notes stay in this browser if storage is available.

### Check Stillwater

[Level 2] Keep the engine and Canvas running. Use Chrome and a local installation of Playwright. Run the [browser check](../../../canvas/scripts/check-pond.mjs) in another terminal.

```sh
npm install --prefix out/pond/browser --ignore-scripts --no-save playwright@1.65.2
NODE_PATH="$PWD/out/pond/browser/node_modules" node canvas/scripts/check-pond.mjs out/pond/review
```

- [Level 1] Inspect the screenshots and `dive.webm`. Check the crossing in motion. Check the fish through the water, the reflections, the shadows and the light on the bed.
- [Level 2] The [engine checks](../../../canvas/tests/engine/pond.test.ts) compare each food link with an independent calculation. They also compare two ways of grouping the same simulation steps.
- [Level 3] The [simulation](../../../canvas/examples/rattle/pond/ecosystem.ts) uses 30 steps per second. Sattle calculates the nutrient supply and the food sources for each animal. The browser sends samples to the draft every two simulation seconds and after each change. A change to the food rule changes the path the player can follow. It leaves the observations intact.
- [Level 3] Growth is faster than in nature. The missing and conflicting camera readings are deliberate. The animals have limited perception and memory. The [water shader](../../../canvas/examples/rattle/pond/water.ts) approximates light and waves. The pond has no calibration against a real site.

## Start

[1] Use Node 26, .NET 11 and two terminals at the repository root. Use a new directory under `out/` for each run. The commands use the local engine only.

```sh
dotnet build engine/src/Sattle.Cli -c Release
node engine/examples/rattle/prepare.mjs out/rattle
cli=engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll
dotnet "$cli" check --defs out/rattle/definitions --plan
dotnet "$cli" serve out/rattle/capture --defs out/rattle/definitions --space rattle --chunk 20000 --advance-every 60s --lateness 0s --no-flush --port 5080
```

Wait for `replay finished`. In the second terminal, run these commands.

```sh
npm --prefix canvas ci
npm --prefix canvas run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open [the first case](http://127.0.0.1:5173/#source=engine&view=editor&guide=rattle-0).

1. Read the question. Select **Inspect input** to examine the graph. Select **Edit rule** to return.
2. Select **Check answer**. Each initial program runs. Each has an error at one or more revisions.
3. Edit the indicated operation in the projection graph or select **GKQL** and edit the program. Select **Check & store**. Correct each error before you continue.
4. Select **Check answer** again. If the first answer is correct, Canvas checks the next six revisions. Select an incorrect revision to examine the input. **Hint** is optional.
5. Solve case 7 before case 15. Solve case 11 before case 13. The later cases use the earlier results.

Keep the changes in the draft. A browser reload can discard them. The browser stores the award for each solved case locally. Stop both servers with Control+C.

## Evidence and limits

[Level 3] The [input generator](world.ts) and [GKQL programs](prepare.mjs) use the record adapter. Each receipt group gives one revision of the world graph. The seven revisions include corrections, withdrawals and duplicate identities. The projection editor checks the draft at each [cut](../../PROTOCOL.md#evidence-in-engine-02). An incomplete history or preview cannot earn an award.

[3] The [independent calculation](../../../canvas/examples/rattle/oracle.ts) uses the synthetic records. It checks the identity, type, properties and endpoints of each element. It uses no GKQL evaluator. The graph digest is available for inspection. The example uses the default tenant `lab`.

[3] The [design](../../../paper/research/13-rattle-in-sattle.md) uses KQL. This version uses GKQL. It includes 200 initial atoms, 5,000 animals, 300 species and 220 stations. The chemistry example uses at most four atoms of each symbol per molecule. These examples do not measure a full day of traffic.

[3] Each minute number identifies the start of a minute on 1 January 2026 UTC. Each cut is at the end of a minute.
The first heartbeat sets the clock before the first sample.
The world graph shows the inputs. The loader also gives the weight and wind samples to their own timed row sources.
The engine requires a separate row source for each graph that ingests data.

* Case 11 uses an hourly window on the sample time. The minute number orders the readings within that hour. A late correction changes the gain.
* Case 12 uses one-minute windows and a fold. The first three readings are 50. The signal starts calm. All nine wind readings arrive after their event times with a lateness limit of zero. The engine can still apply the readings to the retained windows.
* Case 13 reads a series of weights with a five-minute freshness limit. A fold counts successive closed minutes without a reading. The gain comes from case 11.
* Case 16 uses two fixpoints for the two alarm levels. Each track reduces the remaining distance by one. A traversal identifies the station that caused the alarm within 16 tracks.

[1] To repeat the browser check, keep the first server running. Use Chrome and a local installation of Playwright. The check submits edited GKQL in the browser and compares all seven revisions with the independent answers. From the repository root, run the following commands.

```sh
npm install --prefix out/rattle/browser --ignore-scripts --no-save playwright@1.65.2
NODE_PATH="$PWD/out/rattle/browser/node_modules" node canvas/scripts/check-rattle.mjs out/rattle/screens
```
