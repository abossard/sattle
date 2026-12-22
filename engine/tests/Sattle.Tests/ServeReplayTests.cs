using System.Diagnostics;
using Sattle.Cli;
using Sattle.Core;
using Sattle.Language;
using Sattle.Runtime;

namespace Sattle.Tests;

/// <summary>Serving a recorded capture is a replay: `sattle serve CAPTURE` ends in the state `sattle replay CAPTURE` computes. Neither has a late horizon of the host: a window stays revisable for the lateness its program declares (#169).</summary>
public class ServeReplayTests
{
    static string Estate => EstateTests.EstateDir;
    static string Kiln => Path.Combine(Repo.Root, "engine", "examples", "kiln");
    static string Cli => Path.Combine(Repo.Root, "engine", "src", "Sattle.Cli", "bin",
#if DEBUG
        "Debug",
#else
        "Release",
#endif
        "net11.0", "sattle.dll");

    /// <summary>#169 A1: the command line sets no late horizon. A replay given the former option `--late-horizon` ends in the state of a replay without it.</summary>
    [Theory]
    [InlineData("1")] [InlineData("3")] [InlineData("1000000")]
    public void A_replay_ends_in_one_state_whatever_late_horizon_its_command_line_names(string horizon) =>
        Assert.Equal(Digests(Estate).Replayed, Digests(Estate, "--late-horizon", horizon).Replayed);

    /// <summary>The digest `sattle replay` ends in, and the digest of a host built the way `sattle serve` builds it, for the same capture.</summary>
    static (string Replayed, string Served) Digests(string dir, params string[] more)
    {
        var r = Program.Options.Parse(["replay", dir, .. more]);
        var cat = Repo.CatalogFor(dir, out var res); Assert.Empty(res.Diagnostics);
        var space = cat.Spaces.Keys.Single();
        var engine = new Engine(cat, space, new EngineOptions { Tenant = "lab" });
        new Replay(engine, cat.Spaces[space], AdapterRegistry.Create(cat.Spaces[space], cat), Program.ReplayOptionsOf(r)).Run(dir);
        return (engine.StateDigest(), Served(dir));
    }

    /// <summary>The digest of a host built the way `sattle serve` builds it, after it served `dir`.</summary>
    static string Served(string dir)
    {
        var o = Program.Options.Parse(["serve", dir]);
        using var host = new SpaceHost(Repo.DefinitionFilesFor(dir), Program.HostOptionsFor(o, null));
        new Replay(host, host.Space, host.Adapters, Program.ReplayOptionsOf(o)).Run(dir);
        host.Finish();
        return host.StateDigest();
    }

    [Fact]
    public void Serving_the_estate_gives_the_state_digest_of_replaying_it()
    {
        var (replayed, served) = Digests(Estate);
        Assert.Equal(replayed, served);
        Assert.Equal(replayed, Scenarios.Of(Estate, Scenarios.Full).StateDigest);                   // the shared scenario runs have the settings of `sattle replay`
    }

    [Fact]
    public void Serve_exits_one_when_the_initial_capture_is_all_invalid()
    {
        var capture = Path.Combine(AppContext.BaseDirectory, "serve-invalid-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(capture);
        try
        {
            File.WriteAllText(Path.Combine(capture, "capture.ndjson"), "not json\n");
            var psi = new ProcessStartInfo("dotnet")
            {
                WorkingDirectory = Path.Combine(Repo.Root, "engine"),
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                UseShellExecute = false
            };
            psi.ArgumentList.Add(Cli);
            psi.ArgumentList.Add("serve");
            psi.ArgumentList.Add(capture);
            psi.ArgumentList.Add("--defs");
            psi.ArgumentList.Add(Path.Combine(Repo.Root, "engine", "examples", "kiln"));
            psi.ArgumentList.Add("--space");
            psi.ArgumentList.Add("kiln");
            psi.ArgumentList.Add("--port");
            psi.ArgumentList.Add("0");
            psi.ArgumentList.Add("--lateness");
            psi.ArgumentList.Add("0s");
            var output = new System.Text.StringBuilder();
            void Keep(string? line) { if (line is not null) lock (output) output.AppendLine(line); }
            string Said() { lock (output) return output.ToString(); }
            using var process = Process.Start(psi)!;
            try
            {
                process.OutputDataReceived += (_, e) => Keep(e.Data);
                process.ErrorDataReceived += (_, e) => Keep(e.Data);
                process.BeginOutputReadLine();
                process.BeginErrorReadLine();
                Assert.True(process.WaitForExit(30_000),
                    $"the serve process continued after its initial replay was refused. Its output:\n{Said()}");
                process.WaitForExit();
                Assert.Equal(1, process.ExitCode);
                Assert.Contains("input failed:", Said());
                Assert.Contains("no valid envelope of the capture was read", Said());
            }
            finally
            {
                if (!process.HasExited)
                {
                    process.Kill(entireProcessTree: true);
                    process.WaitForExit();
                }
            }
        }
        finally { Directory.Delete(capture, true); }
    }

    [Fact]
    public void Serve_does_not_wait_for_a_paced_replay_after_sigterm()
    {
        var psi = new ProcessStartInfo("dotnet")
        {
            WorkingDirectory = Path.Combine(Repo.Root, "engine"),
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false
        };
        psi.ArgumentList.Add(Cli);
        psi.ArgumentList.Add("serve");
        psi.ArgumentList.Add(Estate);
        psi.ArgumentList.Add("--port");
        psi.ArgumentList.Add("0");
        psi.ArgumentList.Add("--speed");
        psi.ArgumentList.Add("0.001");
        var output = new System.Text.StringBuilder();
        var started = new ManualResetEventSlim();
        void Keep(string? line)
        {
            if (line is null) return;
            lock (output) output.AppendLine(line);
            if (line.StartsWith("serving ", StringComparison.Ordinal)) started.Set();
        }
        string Said() { lock (output) return output.ToString(); }
        using var process = Process.Start(psi)!;
        try
        {
            process.OutputDataReceived += (_, e) => Keep(e.Data);
            process.ErrorDataReceived += (_, e) => Keep(e.Data);
            process.BeginOutputReadLine();
            process.BeginErrorReadLine();
            Assert.True(started.Wait(TimeSpan.FromSeconds(30)),
                $"the serve process did not start. Its output:\n{Said()}");
            Assert.False(process.HasExited, $"the serve process exited before SIGTERM. Its output:\n{Said()}");

            Process.Start("kill", $"-TERM {process.Id}")!.WaitForExit();

            Assert.True(process.WaitForExit(5_000),
                $"the serve process did not exit promptly after SIGTERM. Its output:\n{Said()}");
            Assert.Equal(0, process.ExitCode);
        }
        finally
        {
            if (!process.HasExited)
            {
                process.Kill(entireProcessTree: true);
                process.WaitForExit();
            }
        }
    }

    sealed class WaitingLiveSource(string line) : ILiveSource
    {
        public ManualResetEventSlim WaitingForCancellation { get; } = new();
        public string Id => "test:shutdown";
        public IEnumerable<LiveEvent?> Read(string? after, CancellationToken ct)
        {
            yield return new LiveEvent(line, "1");
            WaitingForCancellation.Set();
            ct.WaitHandle.WaitOne(TimeSpan.FromSeconds(30));
        }
    }

    sealed class BlockingFailureStore : IDurableStore
    {
        public const string Failure = "final live flush failed";
        readonly InMemoryGraphStore inner = new();
        public ManualResetEventSlim FlushStarted { get; } = new();
        public ManualResetEventSlim FailFlush { get; } = new();
        public ManualResetEventSlim FailureThrown { get; } = new();
        public long JournalCount => inner.JournalCount;
        public HeadInfo Head(GraphKey graph) => inner.Head(graph);
        public CommitResult Commit(CommitBatch batch)
        {
            FlushStarted.Set();
            FailFlush.Wait(TimeSpan.FromSeconds(30));
            FailureThrown.Set();
            throw new IOException(Failure);
        }
        public IReadOnlyList<ReadResult> Read(GraphKey graph, long revision, IReadOnlyList<ElementKey> keys) => inner.Read(graph, revision, keys);
        public AdjacencyPage ScanAdjacency(GraphKey graph, long revision, string endpoint, Direction direction, string? type, int pageSize, string? continuation) => inner.ScanAdjacency(graph, revision, endpoint, direction, type, pageSize, continuation);
        public IEnumerable<CommittedPatch> Follow(GraphKey graph, long after) => inner.Follow(graph, after);
        public SealInfo Seal(GraphKey graph, long revision) => inner.Seal(graph, revision);
        public IEnumerable<Element> OpenSnapshot(GraphKey graph, long revision) => inner.OpenSnapshot(graph, revision);
        public void JournalAppend(string body) => inner.JournalAppend(body);
        public IEnumerable<string> JournalRead(long after = 0) => inner.JournalRead(after);
        public void SealPut(long position, string meta, byte[] data) => inner.SealPut(position, meta, data);
        public SealRecord? SealLatest() => inner.SealLatest();
        public void Dispose() => inner.Dispose();
    }

    [Fact]
    public async Task Serve_waits_for_a_live_final_flush_failure_after_the_deadline_stops_the_server()
    {
        var line = """{"v":1,"source":"records:TaskEvent","capturedAt":"2026-01-01T10:00:01.000Z","seq":1,"key":"task/1","payload":{"key":"task-1","values":{"id":"task-1","batch":"batch-1","stage":"accepted","at":"2026-01-01T10:00:01.000Z"}}}""";
        var source = new WaitingLiveSource(line);
        using var store = new BlockingFailureStore();
        var extensions = new Extensions(new Dictionary<string, Func<string, IDurableStore>> { ["blocking"] = _ => store }, _ => source);
        var liveOut = Path.Combine(AppContext.BaseDirectory, "serve-live-shutdown-" + Guid.NewGuid().ToString("N"));
        var run = Task.Run(() => Program.Run(
            ["serve", "--live", "--defs", Kiln, "--space", "kiln", "--store", "blocking=test",
             "--seconds", "1", "--port", "0", "--lateness", "0s", "--live-out", liveOut],
            TextWriter.Null, extensions));
        try
        {
            Assert.True(source.WaitingForCancellation.Wait(TimeSpan.FromSeconds(30)), "the live source did not yield its event");
            Assert.True(store.FlushStarted.Wait(TimeSpan.FromSeconds(30)), "the deadline did not start the live final flush");
            Assert.NotSame(run, await Task.WhenAny(run, Task.Delay(TimeSpan.FromSeconds(5))));

            store.FailFlush.Set();
            Assert.Equal(1, await run.WaitAsync(TimeSpan.FromSeconds(30)));
            Assert.True(store.FailureThrown.IsSet, "the final live flush failure was not observed");
        }
        finally
        {
            store.FailFlush.Set();
            if (!run.IsCompleted) await run.WaitAsync(TimeSpan.FromSeconds(30));
            foreach (var f in Directory.Exists(liveOut) ? Directory.EnumerateFiles(liveOut, "*", SearchOption.AllDirectories) : []) File.Delete(f);
            if (Directory.Exists(liveOut)) Directory.Delete(liveOut, true);
        }
    }

    /// <summary>Code review 2, defect 5: `serve CAPTURE --write-definitions` is refused when a definition is not the text of its file, here the space replaced by an overlay. A commit writes every definition back, so the overlay would be written into the definitions folder. Temporary folders, invented values.</summary>
    [Fact]
    public void Serve_refuses_to_write_definitions_back_when_one_is_not_the_text_of_its_file()
    {
        string Temp(string name) { var d = Path.Combine(Path.GetTempPath(), $"sattle-{name}-" + Guid.NewGuid().ToString("N")); Directory.CreateDirectory(d); return d; }
        var defs = Temp("defs"); var cap = Temp("cap");
        try
        {
            foreach (var f in Directory.EnumerateFiles(Repo.Definitions, "*.gkql.json")) File.Copy(f, Path.Combine(defs, Path.GetFileName(f)));
            var spaceFile = Path.Combine(defs, "acme.space.module.gkql.json"); var space = File.ReadAllText(spaceFile);
            var capture = Directory.CreateDirectory(Path.Combine(cap, "captures", "example")).FullName;
            var overlay = Path.Combine(cap, "captures", "overlay.module.gkql.json");
            var other = space.Replace("\"projection\": \"dh.readiness\", \"master\": false, \"inputs\": {\"master\": \"master\"}", "\"projection\": \"dh.readiness\", \"master\": false, \"inputs\": {\"master\": \"master\", \"minReady\": {\"lit\": 1}}");
            Assert.NotEqual(space, other);
            File.WriteAllText(overlay, other);
            string[] args = [capture, "--defs", defs, "--write-definitions", "--overlay", overlay];
            Assert.Equal(["acme.space.module.gkql.json"], Program.NotAsOnDisk(Program.ReadDefinitions(Program.Options.Parse(args))));
            Assert.Empty(Program.NotAsOnDisk(Program.ReadDefinitions(Program.Options.Parse([capture, "--defs", defs]))));
            Assert.Contains(Program.ReadDefinitions(Program.Options.Parse([Path.Combine(Kiln, "capture")])), f => Path.GetFileName(f.Path) == "workshop.module.gkql.json");
            Assert.Equal(2, Program.Main(["serve", .. args]));                                 // refused before a host exists
            Assert.Equal(space, File.ReadAllText(spaceFile));
        }
        finally { Directory.Delete(defs, true); Directory.Delete(cap, true); }
    }

    /// <summary>A wrong line in a plain file stops `serve` before the store has a row of the file. A store that has input does not take a file.</summary>
    [Fact]
    public void Serve_takes_a_plain_file_completely_or_not_at_all()
    {
        var dir = Directory.CreateTempSubdirectory();
        try
        {
            var (file, db) = (Path.Combine(dir.FullName, "jobs.csv"), Path.Combine(dir.FullName, "s.db"));
            string[] args = ["--defs", Kiln, "--rows", $"jobs:id={file}", "--store", "sqlite=" + db, "--port", "0"];
            var rows = "id,batch,stage,at\ne1,bowls,accepted,2026-01-01T10:00:00Z\ne2,bowls,cooled,";
            File.WriteAllText(file, rows + "10:00");
            Assert.Equal(2, Program.Main(["serve", .. args]));
            File.WriteAllText(file, rows + "2026-01-01T11:00:00Z");
            var options = Program.Options.Parse(args);
            using (var store = new SqliteGraphStore(db))
            {
                Assert.Equal(0, store.JournalCount);
                using var host = SpaceHost.OpenDurable(store, Program.ReadDefinitions(options), new HostOptions { Projections = Repo.Projections });
                host.RunRows(options.Rows, new ReplayOptions());
                host.Finish();
                Assert.Equal(2, host.InputRows);
            }
            Assert.Equal(2, Program.Main(["serve", .. args]));
        }
        finally { dir.Delete(true); }
    }

    /// <summary>A stored run restarts in its state, from a seal or from the journal alone; neither records a late horizon (#169).</summary>
    [Theory]
    [InlineData(50)] [InlineData(0)]
    public void A_stored_run_restarts_in_its_state_from_a_seal_or_the_journal(long sealEvery)
    {
        var store = Path.Combine(Path.GetTempPath(), "sattle-horizon-" + Guid.NewGuid().ToString("N") + ".db");
        try
        {
            string digest;
            using (var g = new SqliteGraphStore(store))
            using (var h = SpaceHost.OpenDurable(g, Repo.DefinitionFilesFor(Estate), new HostOptions { Projections = Repo.Projections, SealEvery = sealEvery }))
            {
                new Replay(h, h.Space, h.Adapters, new ReplayOptions { ChunkRows = 100, AdvanceEveryNs = 60_000_000_000, LatenessNs = 60_000_000_000}).Run(Estate);
                h.Finish(); digest = h.StateDigest();
            }
            using var g2 = new SqliteGraphStore(store);
            using var again = SpaceHost.OpenDurable(g2, null, new HostOptions { Projections = Repo.Projections, VerifyJournal = true });
            Assert.NotNull(again.Restart);
            Assert.Equal(digest, again.StateDigest());
        }
        finally { foreach (var f in Directory.GetFiles(Path.GetTempPath(), Path.GetFileName(store) + "*")) File.Delete(f); }
    }
}
