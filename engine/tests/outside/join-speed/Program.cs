// Measures one change in a graph of packages: dotnet run --project engine/tests/outside/join-speed -c Release -- 1000 4000 16000 64000
// The rule joins each dependency with the next dependency. Equal digests show equal graphs.
using System.Diagnostics;
using Sattle.Gkql;
using Sattle.Language;
using Sattle.Runtime;

var catalog = new Catalog(new GkqlSource());
var folder = Path.Combine(Path.GetDirectoryName(Source())!, "definitions");
var errors = catalog.Load(Catalog.ReadDirectory(folder).ToList(), updatePins: true).Diagnostics.Where(d => d.IsError).ToList();
if (errors.Count > 0) throw new InvalidOperationException(string.Join("\n", errors));

foreach (var packages in args.Select(int.Parse))
{
    using var engine = new Engine(catalog, catalog.Spaces.Keys.Single());
    var random = new Random(1);
    long sequence = 0;
    Send("packages", Enumerable.Range(0, packages).Select(i => new[] { "p" + i }), 1);
    var links = Enumerable.Range(0, 2 * packages).Select(_ => (random.Next(packages), random.Next(packages))).Distinct().Select(x => new[] { "p" + x.Item1, "p" + x.Item2 }).ToList();
    Send("depends", links, 1);

    // The first 8 of 48 changes only prepare the program.
    var times = new List<double>();
    for (var i = 0; i < 24; i++)
    {
        var link = links[random.Next(links.Count)];
        foreach (var weight in new long[] { -1, 1 }) times.Add(Send("depends", [link], weight));
    }
    var measured = times.Skip(8).Order().ToList();
    Console.WriteLine($"{packages} packages: median {measured[measured.Count / 2]:F3} ms, maximum {measured[^1]:F3} ms, {engine.Graph("view").State.EntityCount} results, {engine.StateDigest()}");

    double Send(string source, IEnumerable<string[]> rows, long weight)
    {
        var clock = Stopwatch.StartNew();
        using var writer = new RowWriter(engine.RowLayout(source), engine.Interner);
        foreach (var row in rows)
        {
            writer.Begin(weight);
            for (var i = 0; i < row.Length; i++) writer.Text(i, row[i]);
        }
        engine.Ingest(source, writer.Build()!, ++sequence);
        return clock.Elapsed.TotalMilliseconds;
    }
}

static string Source([System.Runtime.CompilerServices.CallerFilePath] string path = "") => path;
