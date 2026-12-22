# Performance

This page gives the speed and the memory of the engine, and the commands that measure them. All input is synthetic or private. No figure shows the time that a user waits.

- Each table gives its date. The figures with a date in November are from an earlier engine with other definitions. Do not compare them with later figures.
- All runs used one Apple M1 Max computer with 10 cores and 68.7 GB of memory. Other work ran on it at the same time.
- The full log of the earlier measurements is in the [page at e202100](https://github.com/abossard/sattle/blob/e202100/engine/PERF.md).

## One change in a growing graph

The rule finds the packages that are two dependencies away. It joins two pattern matches. The table gives the time for one changed row. Date: 22 December 2026.

| Packages | Before the correction | Now |
| ---: | ---: | ---: |
| 1,000 | 179 ms | 0.084 ms |
| 4,000 | 710 ms | 0.067 ms |
| 16,000 | 3,341 ms | 0.045 ms |
| 64,000 | not measured | 0.053 ms |

- Before the correction, the engine copied its full state before each step of such a join. Now it keeps a second state between the steps. The second state needs about 1.4 times the memory.
- The copy is still necessary after a step that failed. See [A step that fails](README.md#a-step-that-fails).
- Run the measurement from the repository root:

  ```sh
  dotnet run --project engine/tests/outside/join-speed -c Release -- 1000 4000 16000 64000
  ```

- For the time before the correction, copy the folder `join-speed` into a copy of commit `2d03fa7`. The program shows a digest of the graphs. The digests before and after the correction are equal.
- Each value is the median of 40 changes. The load of the computer was between 110 and 160 during the runs.
- The program does not measure the memory. The memory value comes from an earlier program that is not in Git.

## 1.9 million nodes

The command asks for one million nodes. The master graph had 1.9 million.

The input has 101 minutes and 74,320,054 records. The limits come from an [earlier plan](https://github.com/abossard/sattle/blob/e202100/paper/ch13-performance.md#131-the-target-of-gate-1c-and-what-the-hypotheses-are). Both runs are from December 2026 and gave the same graphs and the same state digest. The master graph had 1,914,879 entities and 2,191,573 relationships.

| Measurement | First run | Second run | Limit |
| --- | ---: | ---: | ---: |
| Live memory after compaction | 8,070,614,200 bytes | 5,915,009,408 bytes | 8,000,000,000 bytes |
| Peak memory of the process | 10,911,924,224 bytes | 7,821,705,216 bytes | 12,000,000,000 bytes |
| Processor time for each record | 13.76 µs | 12.50 µs | 37 µs |
| 99th percentile of the 103 window closes | 7.433 s | 4.369 s | 5 s |
| First window with data | 37.528 s | 22.642 s | no limit |

- The first run did not meet two limits. The second run met all four.
- The second run had newer code and a less busy computer. The logs do not separate the two effects.
- The first window with data is the largest of the 103 values. The 99th percentile is the second largest value, so it does not show the first window.
- The [logs of both runs](../research/release/scale) include each window close, the counts of the graphs and the digests of the input.

## Commands

Build the Release version first. `sattle` is `dotnet engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll`. `sattle-lab` is `dotnet lab/sattle-lab/bin/Release/net11.0/sattle-lab.dll`.

| Command | Measures |
| --- | --- |
| `sattle bench phases --capture DIR` | The parts of a replay and each window close |
| `sattle bench b5 --store memory` | One record at a time, from the source to the graph. `sqlite` is also possible. |
| `sattle bench b7` | Reads from the memory store and the SQLite store. A host can add a store with `--store KIND=SPEC`. |
| `sattle bench b8` | One view: 10,000 entities with 60 windows of 4 series |
| `sattle bench b10-graphs` | The load of the graphs from a snapshot and from the log |
| `sattle bench b10 --repeat SOURCE,SOURCE` | A restart from the journal, with `--hours`, `--seal-every` and `--no-seal` |
| `sattle-lab bench q14` | The rows for each second and the allocation in one chain of operators |
| `sattle-lab bench estate` | A large synthetic estate in memory |
| `sattle-lab bench gen-estate --nodes N --minutes M --out DIR` | Nothing. It makes a synthetic capture. |

- `bench phases --timing-only` turns off the counters for each record and each operator. Use it for all time figures.
- `bench phases --census` gives the memory for each structure. `--unit-types A,B` gives it for each entity of these types.
- `phases`, `b5`, `b10-graphs` and `b10` use the newest capture in `lab/captures` by default. These captures are private. Use `--capture DIR` for a different one.
- The replays above ran with a limit for the managed heap: `DOTNET_GCHeapHardLimit=0x300000000`.

## Method

- A stopwatch and the counters of the runtime give the figures. There is no benchmark library.
- A window close includes the progress of the sources, the clock advance and the commits of all graphs.
- The first close with data has its own line, because it builds all series. The later closes are the steady closes.
- A percentile uses the nearest rank. With nine closes, the 99th percentile is the maximum.
- Live memory is what stays after a forced compaction. `GC.GetTotalMemory` gives a higher value.
- Processor time of the process includes garbage collection. Writer time is the thread that calculates.
- The state digest of a run shows that two runs have the same result.

<a id="first-populated-window-and-steady-closes-on-the-scale-ladder-2026-11-19"></a>

## Two sizes of one estate

Each run had ten minutes of input, one worker and 13 graphs. Date: 19 November 2026.

| Measurement | 100,011 nodes | 1,000,006 nodes |
| --- | ---: | ---: |
| Records | 816,075 | 8,159,533 |
| Replay time | 28.81 s | 334.48 s |
| Processor time for each record | 39.77 µs | 43.72 µs |
| Peak memory | 1,717 MB | 9,215 MB |
| First close with data | 4.697 s | 69.819 s |
| Nine steady closes, median and maximum | 0.261 s and 0.337 s | 4.080 s and 4.531 s |

## Parallel preparation of graph matches

The engine calculates graphs and operators in order. In a large graph match, several workers can read separate ranges of a patch. The writer joins their rows in the order of the patch before the next operator runs. The result and the state digest do not depend on the number of workers. The default is one worker. Set `SATTLE_PREPARATION_WORKERS`, `EngineOptions.PreparationWorkers` or `bench phases --graph-workers N`.

The table gives the first close with data at 1,000,006 nodes. Each row is one run. Date: 19 November 2026.

| Workers | Time | Writer time | Processor time of the process |
| ---: | ---: | ---: | ---: |
| 1 | 64.181 s | 59.898 s | 71.714 s |
| 2 | 98.096 s | 53.464 s | 79.620 s |
| 4 | 50.443 s | 44.204 s | 72.185 s |

- The load of the computer changed between the runs. In a replay of the full capture, four workers needed more time than one (447.54 s and 353.38 s).
- The benefit at this size is therefore open. Most steady closes are too small for the workers.

## Latency, reads and restart

These figures are from November 2026 with .NET 10 and a private capture. The table gives the median of ten runs or more. The restart without a seal has three runs.

| Measurement | Store | Result | Target |
| --- | --- | ---: | ---: |
| One record to the graph, 99th percentile | memory | 0.620 ms | 2 s |
| | SQLite | 1.998 ms | 2 s |
| Read of one element, 99th percentile | SQLite | 0.044 ms | 10 ms |
| | Cosmos DB emulator | 6.55 ms | 10 ms |
| Read of 100 neighbors, 99th percentile | SQLite | 0.179 ms | 20 ms |
| | Cosmos DB emulator | 11.9 ms | 20 ms |
| View of 10,000 entities with windows | memory | 17.5 ms | 100 ms |
| Restart after 1 hour of history, with a seal | SQLite | 7.52 s | |
| Restart after 4 hours of history, with a seal | SQLite | 8.33 s | |
| Restart after 4 hours of history, without a seal | SQLite | 16.2 s | |

- The first row is the service time in one process. It does not include a network or the delay of a source.
- One run on the emulator was above the target. The emulator is not the real service, so this result is open.
- With a seal, the time of a restart changes little with the length of the history. The host limits the patches and events that it keeps.
