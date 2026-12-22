using System.Diagnostics;
using System.Globalization;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Sattle.Core;
using Sattle.Language;
using Sattle.Runtime;

namespace Sattle.Cli;

public static class Program
{
    const string Usage = """
        sattle check  [--defs DIR] [--update-pins] [--plan]
        sattle replay CAPTURE [--defs DIR] [--overlay FILE] [--space NAME] [--speed N] [--advance-every 60s] [--lateness 60s] [--chunk N]
                              [--store memory|sqlite=PATH] [--until RFC3339] [--out DIR]
        sattle replay --defs DIR --rows SOURCE:KEY=FILE [--rows SOURCE:KEY,KEY=FILE] [replay options]       (CSV or JSON lines; serve takes the same options)
        sattle serve  CAPTURE [replay options] [--port 5080] [--read-only] [--write-definitions] [--store sqlite=PATH] [--seal-every ENTRIES] [--no-seal] [--verify-journal] [--retain-patches N] [--retain-events N]
        sattle serve  --store sqlite=PATH [--port 5080]       (restart from the journal of the store, no capture needed)
        sattle serve  --live --follow NDJSON [--from latest|earliest] [--seconds 300] [--live-out DIR]
        sattle bench  phases [--capture DIR] [--census [--unit-types TYPE,TYPE]] [--timing-only] [--graph-workers N]
        sattle bench  b5 [--store memory|sqlite] | b7 [--store KIND=SPEC] | b8 | b10-graphs | b10 --repeat SOURCE,SOURCE [--store KIND=SPEC]   [--capture DIR|latest] [--runs 10]
        CAPTURE is a capture directory, lab/fixtures, or "latest" (newest under lab/captures).
        --from is where a live run starts when its store has no saved position; with one it continues after it.
        """;

    /// <summary>The definition languages this build reads.</summary>
    public static readonly IProjectionSource Projections = new Sattle.Gkql.GkqlSource();

    public static int Main(string[] args) => Run(args, Console.Out);

    /// <summary>`Run` with no extensions.</summary>
    public static int Run(string[] args, TextWriter output) => Run(args, output, Extensions.None);

    /// <summary>The command line with the writer its report goes to (`check`, `replay` and what `serve` says before it listens). `Main` passes the console; a caller in the same process passes its own, so two calls never share an output. Errors go to the error stream of the console, the tables of `bench` to the console.</summary>
    public static int Run(string[] args, TextWriter output, Extensions ext)
    {
        try
        {
            if (args.Length == 0 || args[0] is "-h" or "--help") { output.WriteLine(Usage); return args.Length == 0 ? 2 : 0; }
            var o = Options.Parse(args[1..]);
            return args[0] switch
            {
                "check" => Check(o, output),
                "replay" => Replay(o, serve: false, output, ext),
                "serve" => Replay(o, serve: true, output, ext),
                "bench" => Bench.Run(o, ext),
                _ => Fail($"unknown command '{args[0]}'\n{Usage}"),
            };
        }
        catch (ArgumentException e) { return Fail(e.Message); }
    }

    static int Fail(string msg) { Console.Error.WriteLine(msg); return 2; }

    // ---- shared ----

    public sealed class Options
    {
        public List<string> Positional { get; } = [];
        public Dictionary<string, string> Named { get; } = new(StringComparer.Ordinal);
        public HashSet<string> Flags { get; } = new(StringComparer.Ordinal);
        /// <summary>The files of `--rows`, in the order of the options.</summary>
        public List<RowFile> Rows { get; } = [];
        static readonly HashSet<string> FlagNames = ["update-pins", "read-only", "plan", "no-flush", "trace-alloc", "live", "write-definitions", "no-seal", "verify-journal", "no-tree", "census", "export", "timing-only"];
        public static Options Parse(string[] a)
        {
            var o = new Options();
            for (var i = 0; i < a.Length; i++)
            {
                if (!a[i].StartsWith("--", StringComparison.Ordinal)) { o.Positional.Add(a[i]); continue; }
                var k = a[i][2..];
                if (FlagNames.Contains(k)) { o.Flags.Add(k); continue; }
                if (i + 1 >= a.Length) throw new ArgumentException($"--{k} needs a value");
                if (k == "rows") o.Rows.Add(RowFile.Parse(a[++i])); else o.Named[k] = a[++i];
            }
            return o;
        }
        public string? Get(string k) => Named.GetValueOrDefault(k);
        public long Duration(string k, long dflt)
        {
            if (!Named.TryGetValue(k, out var v)) return dflt;
            try { return Norm.DurationNs(v); } catch (Exception) { throw new ArgumentException($"--{k}: expected a duration like 60s, got '{v}'"); }
        }
    }

    static string FindDefinitions(Options o)
    {
        if (o.Get("defs") is { } d) return d;
        if ((o.Get("capture") ?? o.Positional.FirstOrDefault()) is { } input
            && Directory.GetParent(Path.TrimEndingDirectorySeparator(FindCapture(input))) is { } project)
        {
            var local = Path.Combine(project.FullName, "definitions");
            if (Directory.Exists(local) && Directory.EnumerateFiles(local).Any(Projections.IsModuleFile)) return local;
            if (project.Exists && project.EnumerateFiles().Any(f => Projections.IsModuleFile(f.Name))
                && project.EnumerateFiles().Any(f => Projections.Language(f.Name) is not null)) return project.FullName;
        }
        foreach (var start in new[] { Directory.GetCurrentDirectory(), AppContext.BaseDirectory })
            for (var dir = new DirectoryInfo(start); dir is not null; dir = dir.Parent)
            {
                var c = Path.Combine(dir.FullName, "definitions");
                if (Directory.Exists(c) && Directory.EnumerateFiles(c).Any(Projections.IsModuleFile)) return c;
                c = Path.Combine(dir.FullName, "engine", "definitions");
                if (Directory.Exists(c)) return c;
            }
        throw new ArgumentException("definitions directory not found; pass --defs DIR");
    }

    /// <summary>The definitions directory, with `--overlay FILE[,FILE]` replacing the module document of the same name (a different space binding for a synthetic capture, for example). Committed edits are written back to the original files, not to an overlay.</summary>
    public static IReadOnlyList<SourceFile> ReadDefinitions(Options o)
    {
        var definitions = FindDefinitions(o);
        var files = Catalog.ReadDirectory(definitions).ToList();
        var overlay = o.Get("overlay") ?? LocalCaptureOverlay(o, definitions);
        if (overlay is null) return files;
        foreach (var path in overlay.Split(',', StringSplitOptions.RemoveEmptyEntries))
        {
            var text = File.ReadAllText(path);
            var module = ModuleName(text) ?? throw new ArgumentException($"overlay {path} is not a gkql module document (no \"module\" name)");
            var i = files.FindIndex(f => f.Path.EndsWith(".module.gkql.json", StringComparison.Ordinal) && ModuleName(f.Text) == module);
            if (i < 0) throw new ArgumentException($"no module {module} in the definitions to overlay");
            files[i] = files[i] with { Text = text };
        }
        return files;
    }

    /// <summary>The name a gkql module document declares, or null when the text is not one.</summary>
    static string? ModuleName(string text)
    {
        try { return JsonNode.Parse(text) is JsonObject o && o["module"] is JsonValue v && v.TryGetValue<string>(out var name) ? name : null; }
        catch (JsonException) { return null; }
    }

    /// <summary>The definition files whose text is not the text of their file: a module replaced by an overlay. A commit writes every definition back, so with `--write-definitions` these would put an overlay into the tracked files.</summary>
    public static List<string> NotAsOnDisk(IReadOnlyList<SourceFile> files) =>
        [.. files.Where(f => !File.Exists(f.Path) || File.ReadAllText(f.Path) != f.Text).Select(f => Path.GetFileName(f.Path))];

    /// <summary>The local module documents for lab captures that use the default definitions.</summary>
    static string? LocalCaptureOverlay(Options o, string definitions)
    {
        if (o.Get("defs") is not null || (o.Get("capture") ?? o.Positional.FirstOrDefault()) is not { } input) return null;
        var parent = Directory.GetParent(Path.TrimEndingDirectorySeparator(FindCapture(input)));
        if (parent is { Name: "captures", Parent.Name: "lab" }
            && Path.Combine(parent.FullName, "definitions") != definitions && parent.FullName != definitions)
        {
            var local = Directory.EnumerateFiles(parent.FullName, "*.module.gkql.json").Order(StringComparer.Ordinal).ToList();
            return local.Count > 0 ? string.Join(',', local) : null;
        }
        return null;
    }

    /// <summary>The captures in a captures folder, oldest first: the directories named by their capture time (`20261110T105738Z`). Any other directory there is work in progress of the lab and no capture.</summary>
    public static IReadOnlyList<string> Captures(string folder) => !Directory.Exists(folder) ? [] :
        [.. Directory.EnumerateDirectories(folder).Where(d => System.Text.RegularExpressions.Regex.IsMatch(Path.GetFileName(d), @"^\d{8}T\d{6}Z$")).Order(StringComparer.Ordinal)];

    internal static string FindCapture(string arg)
    {
        if (arg != "latest") return arg;
        for (var dir = new DirectoryInfo(Directory.GetCurrentDirectory()); dir is not null; dir = dir.Parent)
        {
            var c = Path.Combine(dir.FullName, "lab", "captures");
            if (Directory.Exists(c)) return Captures(c).LastOrDefault() ?? throw new ArgumentException($"no capture under {c}");
        }
        throw new ArgumentException("lab/captures not found");
    }

    static void Print(IEnumerable<Diagnostic> diags) { foreach (var d in diags) Console.Error.WriteLine(d); }

    // ---- check ----

    static int Check(Options o, TextWriter output)
    {
        var dir = FindDefinitions(o);
        var files = Catalog.ReadDirectory(dir);
        var cat = new Catalog(Program.Projections);
        var res = cat.Load(files, updatePins: o.Flags.Contains("update-pins"));
        if (o.Flags.Contains("update-pins") && res.PinFixes.Count > 0)
        {
            foreach (var (path, text) in Catalog.ApplyPinFixes(files, res.PinFixes, Projections)) File.WriteAllText(path, text);
            output.WriteLine($"updated {res.PinFixes.Count} import pin(s) in {res.PinFixes.Select(f => f.File).Distinct().Count()} file(s)");
            files = Catalog.ReadDirectory(dir);
            cat = new Catalog(Program.Projections); res = cat.Load(files);
        }
        Print(res.Diagnostics);
        var errors = res.Diagnostics.Count(d => d.IsError);
        output.WriteLine($"{files.Count} file(s), {cat.Modules.Count - 1} module(s), {cat.Projections.Count} projection(s), {cat.Spaces.Count} graph space(s), catalog revision {cat.Log.Head}, {errors} error(s), {res.Diagnostics.Count - errors} warning(s)");
        foreach (var m in cat.Modules.Values.Where(m => m.Name != Ids.KernelModule)) output.WriteLine($"  {m.Name} @ {m.Version} {m.Digest}");
        if (o.Flags.Contains("plan") && errors == 0)
            foreach (var sp in cat.Spaces.Keys)
            {
                using var e = new Engine(cat, sp);
                var bad = AdapterRegistry.Verify(cat, cat.Spaces[sp], AdapterRegistry.Create(cat.Spaces[sp], cat));
                Print(bad); errors += bad.Count(x => x.IsError);
                foreach (var g in e.Graphs)
                {
                    output.WriteLine($"plan {g.Name} ({g.Plan.Info.Projection}) digest {g.Plan.Info.Digest}");
                    foreach (var s in g.Plan.Info.Strategies) output.WriteLine("  " + s);
                    foreach (var c in g.Plan.Info.FusedChains) output.WriteLine("  fused: " + string.Join(" > ", c));
                    output.WriteLine("  memory: " + g.Plan.Info.MemoryBound);
                }
                foreach (var g in e.Graphs.Where(g => g.Plan.Info.Repeats.Count > 0))
                    output.WriteLine($"warning: graph {g.Name} joins rows that can already be repeated ({string.Join(", ", g.Plan.Info.Repeats)}). A count of these rows can become too large for the engine. The engine keeps a second copy of the state of space {e.SpaceName} and does each step on that copy first. A step that fails then changes nothing. Each step needs two times the work, and the space needs more memory.");
            }
        return errors == 0 ? 0 : 1;
    }

    // ---- replay and serve ----


    /// <summary>The store of `--store`: none for `memory` (or no option), `sqlite=PATH`, or a kind an extension adds (`KIND=SPEC`).</summary>
    public static IDurableStore? OpenStore(string? spec, Extensions ext)
    {
        if (spec is null or "memory") return null;
        var kind = spec.Split('=', 2);
        if (kind.Length == 2 && kind[0] == "sqlite") return new SqliteGraphStore(kind[1]);
        if (kind.Length == 2 && ext.Stores.TryGetValue(kind[0], out var open)) return open(kind[1]);
        throw new ArgumentException($"unknown store '{spec}'");
    }

    static int Replay(Options o, bool serve, TextWriter output, Extensions ext)
    {
        var live = serve && o.Flags.Contains("live");
        if (live && o.Get("from") is { } from && from is not ("latest" or "earliest")) return Fail($"--from {from}: expected latest or earliest\n{Usage}");
        var plain = o.Rows.Count > 0;
        if (plain && (live || o.Positional.Count > 0)) return Fail("--rows takes the place of a capture. Remove the capture or --live.");
        if (o.Rows.FirstOrDefault(r => !File.Exists(r.Path)) is { } missing) return Fail($"The file {missing.Path} does not exist.");
        var resumeOnly = serve && !live && !plain && o.Positional.Count == 0 && o.Get("store") is { } sspec && sspec != "memory";   // serve --store X with no capture: the journal in X is all there is
        if (o.Positional.Count == 0 && !live && !plain && !resumeOnly) return Fail("a capture directory is needed\n" + Usage);
        var capture = live || plain || resumeOnly ? "" : FindCapture(o.Positional[0]);
        if (!live && !plain && !resumeOnly && !Directory.Exists(capture)) return Fail($"capture directory {capture} does not exist");
        if (resumeOnly) return Serve(o, "", output, ext);
        var files = ReadDefinitions(o);
        if (serve && o.Flags.Contains("write-definitions") && NotAsOnDisk(files) is { Count: > 0 } bound)
            return Fail($"--write-definitions is refused: {string.Join(", ", bound)} would be written with the text of an overlay, not as the file is. Serve without --write-definitions, or without the overlay.");
        var cat = new Catalog(Program.Projections);
        var load = cat.Load(files, updatePins: true);
        if (load.HasErrors) { Print(load.Diagnostics); return 1; }
        if (cat.Spaces.Count == 0) return Fail("The definitions contain no graph space. Select a project with --defs DIR.");
        var spaceId = o.Get("space") is { } sn ? cat.Spaces.Keys.FirstOrDefault(k => Ids.Name(k) == sn) ?? throw new ArgumentException($"no graph space '{sn}'") : cat.Spaces.Keys.First();
        if (plain) foreach (var _ in RowFile.Read(o.Rows, cat, cat.Spaces[spaceId])) { }       // a wrong line stops the command here, before a store has a part of the rows
        if (serve) return Serve(o, capture, output, ext);
        var adapters = AdapterRegistry.Create(cat.Spaces[spaceId], cat);
        using var recordAdapter = adapters.OfType<RecordAdapter>().Single();
        var bad = AdapterRegistry.Verify(cat, cat.Spaces[spaceId], adapters);
        if (bad.Count > 0) { Print(bad); return 1; }
        var store = o.Get("store") ?? "memory";
        var opts = new EngineOptions
        {
            Tenant = "lab",
            StoreFactory = _ => OpenStore(store, ext) ?? (IGraphStore)new HeadOnlyGraphStore(),
        };
        var engine = new Engine(cat, spaceId, opts);
        engine.TrackAllocations = o.Flags.Contains("trace-alloc");
        var export = new CanvasExport(engine, cat);
        export.Attach();
        var ropts = ReplayOptionsOf(o);
        var replay = new Replay(engine, cat.Spaces[spaceId], adapters, ropts);
        output.WriteLine($"{(plain ? "rows " + string.Join(", ", o.Rows.Select(r => r.Path)) : "capture " + Path.GetFileName(capture.TrimEnd('/')))}, space {Ids.Name(spaceId)}, store {store}, speed {(ropts.Speed > 0 ? ropts.Speed + "x" : "max")}");
        try
        {
            ReplayStats stats;
            try { stats = plain ? replay.Run(RowFile.Read(o.Rows, cat, cat.Spaces[spaceId])) : replay.Run(capture); }
            catch (ReplayRefusedException e)
            {
                ReportCapture(replay.Stats, output);
                output.WriteLine("replay refused: " + e.Message);
                return 1;
            }
            Report(engine, cat, stats, adapters, output);
            if (engine.TrackAllocations) { output.WriteLine("operator kinds over the replay:"); Bench.KindTable(engine, output); }
            if (o.Flags.Contains("census")) Bench.GcAndCensus(engine, output, ("canvas export", export), ("catalog", cat), ("adapters", adapters), ("replay", replay), ("replay stats", stats));
            if (o.Get("out") is { } outDir) { export.WriteFiles(outDir, cat.Spaces[spaceId]); output.WriteLine($"wrote canvas files to {outDir}"); }
            return 0;
        }
        finally { engine.Dispose(); }
    }

    public static ReplayOptions ReplayOptionsOf(Options o) => new()
    {
        ChunkRows = (int)(long.TryParse(o.Get("chunk"), out var ch) ? ch : 2000),
        AdvanceEveryNs = o.Duration("advance-every", 60_000_000_000), LatenessNs = o.Duration("lateness", 60_000_000_000),
        FlushAtEnd = !o.Flags.Contains("no-flush"), Speed = double.TryParse(o.Get("speed"), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var sp) ? sp : 0,
        UntilNs = o.Get("until") is { } u && Norm.TryParseInstant(u, out var un) ? un : null,
    };

    static void ReportCapture(ReplayStats s, TextWriter output)
    {
        var records = s.Records.Values.Sum();
        var adapterRejected = Math.Max(0, s.Rejected - s.Malformed);
        var span = records > 0 ? ((s.LastCaptureNs - s.FirstCaptureNs) / 1e9).ToString("F0", CultureInfo.InvariantCulture) + " s" : "n/a";
        output.WriteLine($"replayed {records:N0} record(s) in {s.Elapsed.TotalSeconds:F1} s, capture span {span}, {s.Advances} logical-time advance(s), {s.Chunks} chunk(s)");
        if (records == 0 && s.Malformed == 0) output.WriteLine("capture contained no non-empty records");
        output.WriteLine("records by source: " + (records == 0 ? "(none)" : string.Join(", ", s.Records.OrderBy(x => x.Key, StringComparer.Ordinal).Select(x => $"{x.Key}={x.Value:N0}"))) + (s.Skipped > 0 ? $" ({s.Skipped:N0} not consumed: no adapter in this slice)" : ""));
        output.WriteLine("rows by source:    " + string.Join(", ", s.Rows.OrderBy(x => x.Key, StringComparer.Ordinal).Select(x => $"{x.Key}={x.Value:N0}")));
        output.WriteLine($"rejected records: {s.Rejected:N0} ({s.Malformed:N0} malformed capture line(s), {adapterRejected:N0} adapter rejection(s))");
        foreach (var rejection in s.RejectionSamples) output.WriteLine("  " + rejection);
    }

    static void Report(Engine e, Catalog cat, ReplayStats s, IReadOnlyList<ISourceAdapter> adapters, TextWriter output)
    {
        ReportCapture(s, output);
        if (s.Dropped.Count > 0) output.WriteLine("dropped rows (no source of the space binds their type): " + string.Join(", ", s.Dropped.OrderBy(x => x.Key, StringComparer.Ordinal).Select(x => $"{x.Key.Replace('|', ' ')}={x.Value:N0}")));
        foreach (var g in e.Graphs)
        {
            var byType = g.State.Entities.GroupBy(x => Ids.Name(x.Type)).Select(x => $"{x.Key}={x.Count():N0}")
                .Concat(g.State.Rels.GroupBy(x => Ids.Name(x.Type)).Select(x => $"{x.Key}={x.Count():N0}")).OrderBy(x => x, StringComparer.Ordinal);
            var elementWindows = new HashSet<(int, long)>();
            var samples = e.Windows.ScanGraph(g.Key, (el, _, ws, _) => elementWindows.Add((el, ws)));
            var partial = e.Windows.PartialWindows(g.Key).Count;
            output.WriteLine($"graph {g.Name}: revision {g.Head:N0}, {g.State.EntityCount:N0} entities, {g.State.RelCount:N0} relationships, event samples {samples:N0} ({elementWindows.Count:N0} element-windows, {partial} partial window(s))");
            output.WriteLine("  " + string.Join(", ", byType));
        }
        var c = e.Counters();          // the numbers the liveness route serves under `counters`
        output.WriteLine($"identities: {c.Minted:N0} minted, {c.Aliased:N0} aliased, {c.Merged:N0} merged, {c.Conflicts:N0} conflict(s); runtime faults: {c.DivisionByZero} division by zero, {c.Overflow} overflow or canonicalization failure, {c.InvalidParameter} invalid parameter(s) (a fold that does not come to rest, a fixpoint value outside its order); late rows {c.LateRows}; skipped emits {e.Graphs.Sum(g => g.Cx.SkippedEmits):N0}, uniqueness rejections {e.Graphs.Sum(g => g.Out.Counts.Rejections)}");
        output.WriteLine($"merges: {c.Merged:N0} in {e.EpochsWithMerge:N0} epoch(s) of {e.Epochs:N0}, at most {e.MostMergesInOneEpoch:N0} in one; windows written under two ids of one class {e.Graphs.Sum(g => g.Out.Counts.WindowsOfTwoIds):N0}, of them without a value by a merge conflict {e.Graphs.Sum(g => g.Out.Counts.MergeConflicts):N0}");
        output.WriteLine($"conflicts: {e.Graphs.Sum(g => g.Out.Counts.PropertyConflicts):N0} property, {e.Graphs.Sum(g => g.Out.Counts.ElementConflicts):N0} element, {e.Graphs.Sum(g => g.Out.Counts.WindowConflicts) + e.Graphs.Sum(g => e.Windows.MergeConflicts(g.Key)):N0} window, {e.Graphs.Sum(g => g.Out.Counts.Rejections):N0} uniqueness" + string.Concat(e.Graphs.Where(g => g.Out.Counts.PropertyConflicts + g.Out.Counts.WindowConflicts + g.Out.Counts.Rejections > 0).Select(g => $"; {g.Name} {g.Out.Counts.PropertyConflicts}/{g.Out.Counts.WindowConflicts}/{g.Out.Counts.Rejections}")));
        output.WriteLine("state digest " + e.StateDigest());
    }


    // ---- serve ----

    /// <summary>The options `serve` builds its host with.</summary>
    public static Sattle.Runtime.HostOptions HostOptionsFor(Options o, IDurableStore? durable) =>
        new Sattle.Runtime.HostOptions { SpaceName = o.Get("space"), SealEvery = o.Flags.Contains("no-seal") ? 0 : long.TryParse(o.Get("seal-every"), out var se) ? se : durable is null ? 0 : 5000, UseSeal = !o.Flags.Contains("verify-journal") && !o.Flags.Contains("no-seal"), VerifyJournal = o.Flags.Contains("verify-journal"), RetainPatches = int.TryParse(o.Get("retain-patches"), out var rp) ? rp : 2_000, RetainEvents = int.TryParse(o.Get("retain-events"), out var re) ? re : 20_000, Projections = Program.Projections };

    static int Serve(Options o, string capture, TextWriter output, Extensions ext)
    {
        IReadOnlyList<SourceFile>? files = null;
        try { files = ReadDefinitions(o); } catch (ArgumentException) when (o.Get("store") is { } && o.Get("store") != "memory") { /* a store with a journal needs no definitions directory */ }
        var spec = o.Get("store");
        var durable = OpenStore(spec, ext);
        if (o.Rows.Count > 0 && durable is { JournalCount: > 0 })
        {
            durable.Dispose();
            return Fail($"The store {spec} already has the input of a space, so the engine does not read the files of --rows. To serve that space, remove --rows. To read the files, give a new store.");
        }
        var hopts = HostOptionsFor(o, durable);
        var host = durable is null ? new SpaceHost(files!, hopts) : SpaceHost.OpenDurable(durable, files, hopts);
        host.DefinitionsDir = files is null ? null : FindDefinitions(o); host.WriteDefinitions = o.Flags.Contains("write-definitions");
        if (host.Restart is not null) output.WriteLine($"restored from {spec}: {host.RestoreSummary()}. Sequence {host.Seq}, catalog revision {host.CatalogRevision}, state digest {host.StateDigest()}");
        return Server.Run(host, o, ext, capture, files ?? []);
    }
}

static class JsonExt
{
    public static JsonElement? P(this JsonElement e, string name) => e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v) && v.ValueKind != JsonValueKind.Null ? v : null;
    public static JsonElement? Path(this JsonElement e, params string[] path) { JsonElement? cur = e; foreach (var p in path) { cur = cur?.P(p); if (cur is null) return null; } return cur; }
}

