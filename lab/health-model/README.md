# Compare Sattle with Azure health states

Azure Monitor calculates health states for a deployed system. Sattle reads the same types of records and calculates the states again. This check compares the two results.

The names in the records are not the original names. You do not need an Azure account.

## Do the check

Use the .NET 11 SDK and Python 3. Do these steps from the repository root.

1. Build the engine.

   ```sh
   dotnet build engine/src/Sattle.Cli -c Release
   ```

2. Replay the records of the first recorded time.

   ```sh
   bash lab/health-model/replay-cuts.sh lab/health-model/checkpoints/cp1
   ```

3. Compare the result with the states from Azure.

   ```sh
   python3 -B lab/health-model/checkpoint.py compare lab/health-model/checkpoints/cp1
   ```

The last line must be `47 signals, 29 entities, 27 edges, 0 mismatches`. To check the second recorded time, use `cp4` in place of `cp1`.

## How Azure reads the records

One day of observation gave these rules. The scripts of that observation are not available.

- For a window of 5 minutes, a metric signal uses the average of five one-minute buckets. The last bucket ends at the start of the minute of the calculation.
- A log signal uses only the rows that Azure had received at the time of the calculation.
- If no row matches, Azure gives 0 for a count. It gives Unknown for a ratio or a percentile.
- The 47 signals use 12 metric series and 16 query texts. Thus some signals do the same calculation.

## Limits

- The rules, the items and the links are an input. The check does not show that Sattle can find them.
- The states are the same at both times. Each time has 38 Healthy signals, 8 Unknown signals and 1 Unhealthy signal.
- A program that always gives Healthy agrees with 38 of the 47 signals.
- The check does not include the Resource Health signals.
