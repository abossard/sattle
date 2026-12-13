# Rattle in Sattle

Which rule still works after the input changes? Use the [projection editor](../../../canvas/README.md) to investigate 17 cases. All inputs are synthetic.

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
3. Change the indicated operation and select **Apply setting**. You can also edit the projection graph or GKQL. For those edits, select **Check & store**.
4. Select **Check answer** again. If the first answer is correct, Canvas checks the next six revisions. Select an incorrect revision to examine the input. **Hint** is optional.
5. Solve case 7 before case 15. Solve case 11 before case 13. The later cases use the earlier results.

Keep the changes in the draft. A browser reload can discard them. The browser stores the award for each solved case locally. Stop both servers with Control+C.

## Evidence and limits

[3] The [input generator](world.ts) and [GKQL programs](prepare.mjs) use the record adapter. Each group of changes gives one input graph revision. The seven revisions include corrections, withdrawals and duplicate identities. The projection editor checks the actual draft at each [evidence cut](../../../research/release/rules.md). An incomplete history or preview cannot earn an award.

[3] The [independent calculation](../../../canvas/examples/rattle/oracle.ts) uses the synthetic records. It checks the identity, type, properties and endpoints of each element. It uses no GKQL evaluator. The graph digest is available for inspection. The example uses the default tenant `lab`.

[3] The [design](../../../paper/research/13-rattle-in-sattle.md) uses KQL. This version uses GKQL. It includes 200 initial atoms, 5,000 animals, 300 species and 220 stations. The chemistry example uses at most four atoms of each symbol per molecule. Time cases use integer minutes. The hive has one closed hour. The keeper has one reading each minute. The railway uses seven selected states and track changes. These examples do not measure a full day of traffic.

[1] To repeat the browser check, keep the first server running. Use Chrome and a local installation of Playwright. From the repository root, run the following commands.

```sh
npm install --prefix out/rattle/browser --ignore-scripts --no-save playwright@1.65.2
NODE_PATH="$PWD/out/rattle/browser/node_modules" node canvas/scripts/check-rattle.mjs out/rattle/screens
```
