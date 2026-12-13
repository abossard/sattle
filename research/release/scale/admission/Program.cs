using Sattle.Language;
using Sattle.Runtime;

var catalog = new Catalog(Sattle.Cli.Program.Projections);
if (catalog.Load(Catalog.ReadDirectory("engine/definitions")).HasErrors) return 2;
var space = catalog.Spaces.Single();
using var engine = new Engine(catalog, space.Key, new EngineOptions { Tenant = "lab", LateHorizonWindows = 1_000_000 });
var counter = new Counter(engine);
var replay = new Replay(counter, space.Value, AdapterRegistry.Create("synth"), new ReplayOptions { Cluster = "synth" });
var stats = replay.Run(args[0]);
foreach (var (name, count) in stats.Records.OrderBy(x => x.Key)) Console.WriteLine($"records {name} {count}");
foreach (var (name, count) in stats.Rows.OrderBy(x => x.Key)) Console.WriteLine($"rows {name} {count}");
Console.WriteLine($"records {stats.Records.Values.Sum()} rows {counter.Count} skipped {stats.Skipped} rejected {stats.Rejected} unbound {stats.Dropped.Values.Sum()}");
return stats.Records.Values.Sum() == long.Parse(args[1]) && counter.Count == long.Parse(args[2]) &&
       stats.Skipped == 0 && stats.Rejected == 0 && stats.Dropped.Values.Sum() == 0 ? 0 : 1;

sealed class Counter(Engine engine) : IEngineInput
{
    public long Count;
    public Interner Interner => engine.Interner;
    public Layout RowLayout(string source) => engine.RowLayout(source);
    public bool WantsProgress => engine.WantsProgress;
    public void Ingest(string source, Batch rows, long seq) { Count += rows.Rows; Interner.Release(rows); }
    public void Advance(long lambdaNs, long seq) { }
    public void RecordLoss(long timeNs, long count, string reason = "sourceLoss") => throw new InvalidDataException(reason);
    public void Progress(string source, long untilNs, long seq) { }
}
