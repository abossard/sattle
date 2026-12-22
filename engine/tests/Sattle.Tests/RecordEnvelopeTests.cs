using System.Text.Json.Nodes;
using Sattle.Core;
using Sattle.Language;
using Sattle.Runtime;

namespace Sattle.Tests;

/// <summary>The forms of a record envelope that carry no row: a heartbeat and a loss mark (lab/CAPTURE-FORMAT.md, keyed records).</summary>
public class RecordEnvelopeTests
{
    sealed class Sink : IRowSink
    {
        public readonly List<string> Rejections = [];
        public readonly List<(long At, long Count, string Reason)> Losses = [];
        public RowWriter Begin(string rowType) => throw new InvalidOperationException($"a row of {rowType}");
        public void Rejected(string source, string reason) => Rejections.Add(reason);
        public void SourceLoss(long timeNs, long count, string reason = "sourceLoss", long? untilNs = null) => Losses.Add((timeNs, count, reason));
    }

    sealed class ThrowingStore : IDurableStore
    {
        public const string Failure = "unrelated store failure";
        readonly InMemoryGraphStore inner = new();
        public long JournalCount => inner.JournalCount;
        public HeadInfo Head(GraphKey graph) => inner.Head(graph);
        public CommitResult Commit(CommitBatch batch) => throw new InvalidOperationException(Failure);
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

    const string At = "2026-01-01T10:00:00.000Z";
    /// <summary>The kiln space: its sources read the row types `Reading`, `Dependency`, `TaskEvent` and `Clock` through the record adapter.</summary>
    static string Kiln => Path.Combine(Repo.Root, "engine", "examples", "kiln");
    static readonly Lazy<Catalog> KilnCatalog = new(() => SpaceHost.LoadDefinitions(Catalog.ReadDirectory(Kiln), Repo.Projections).Catalog);
    static HostOptions KilnOptions => new() { SpaceName = "kiln", Projections = Repo.Projections };
    static readonly long AtNs = Norm.TryParseInstant(At, out var ns) ? ns : throw new InvalidOperationException();

    [Theory]
    [InlineData(1)]
    [InlineData(50)]
    [InlineData(2000)]
    public void One_delivery_key_does_not_hide_a_dispute(int chunk)
    {
        using var host = new SpaceHost(Catalog.ReadDirectory(Kiln), KilnOptions);
        host.StartLive(new ReplayOptions { LatenessNs = 0, ChunkRows = chunk });
        var line = $$$$"""{"v":1,"source":"records:Dependency","capturedAt":"{{{{At}}}}","seq":1,"key":"same","payload":{"key":"firing line","values":{"consumer":"firing line","probe":"chamber","role":"controls firing","metric":"kiln temperature"}}}""";
        var changed = line.Replace("chamber", "sensor");
        Assert.Equal(SpaceHost.LiveResult.Consumed, host.LiveEnvelope("feed", line, "1"));
        Assert.Equal(SpaceHost.LiveResult.Duplicate, host.LiveEnvelope("feed", line, "2"));
        host.LiveFlush();
        var count = host.Engine.Master.State.EntityCount;
        Assert.True(count > 0);
        Assert.NotEqual(SpaceHost.LiveResult.Duplicate, host.LiveEnvelope("feed", changed, "3"));
        host.LiveFlush();
        Assert.Equal(0, host.Engine.Master.State.EntityCount);
        host.LiveEnvelope("feed", line, "4");
        host.LiveFlush();
        Assert.Equal(0, host.Engine.Master.State.EntityCount);
        host.LiveEnvelope("feed", changed.Replace(At, "2026-01-01T10:00:01Z"), "5");
        host.LiveFlush();
        Assert.Equal(count, host.Engine.Master.State.EntityCount);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void Each_distinct_event_time_in_a_dispute_marks_a_gap_after_restart(bool seal)
    {
        var defs = Catalog.ReadDirectory(Path.Combine(Repo.Root, "research", "release", "definitions"));
        var options = new HostOptions { Projections = Repo.Projections, UseSeal = seal };
        using var store = new InMemoryGraphStore();
        static string Metric(int minute, int total) => $$$$"""
            {"source":"records:MetricRow","key":"delivery","capturedAt":"2026-11-25T09:59:00Z","payload":{"key":"m1",
            "values":{"resourceId":"/r","metric":"UsageNanoCores","at":"2026-11-25T09:{{{{minute}}}}:00Z","grain":60,"total":{{{{total}}}},"count":2}}}
            """;
        using (var first = SpaceHost.OpenDurable(store, defs, options))
        {
            first.StartLive(new ReplayOptions { ChunkRows = 1 });
            Assert.Equal(SpaceHost.LiveResult.Consumed, first.LiveEnvelope("test", Metric(39, 2401268), "1"));
            Assert.Equal(SpaceHost.LiveResult.Rejected, first.LiveEnvelope("test", Metric(39, 2000000), "2"));
            if (seal) first.Seal();
        }
        using var next = SpaceHost.OpenDurable(store, null, options);
        Assert.Equal(seal, next.Restart!.FromSeal);
        Assert.Equal(SpaceHost.LiveResult.Rejected, next.LiveEnvelope("test", Metric(40, 3000000), "3"));
        Assert.Equal(SpaceHost.LiveResult.Duplicate, next.LiveEnvelope("test", Metric(40, 3000000), "4"));
        foreach (var graph in next.Engine.Graphs)
        {
            Assert.Empty(graph.State.Entities);
            Assert.Equal(new[] { "09:39", "09:40" }, next.Engine.Windows.PartialWindows(graph.Key).Keys
                .Order().Select(at => Sattle.Core.Norm.Instant(at).Substring(11, 5)));
        }
    }

    [Theory]
    [InlineData("memory", false)]
    [InlineData("memory", true)]
    [InlineData("sqlite", false)]
    [InlineData("sqlite", true)]
    public void A_bounded_record_history_preserves_versions_disputes_and_withdrawals_after_restart(string kind, bool seal)
    {
        using var store = new RestartTests.Durable(kind);
        var options = KilnOptions with { UseSeal = seal };
        var line = $$$$"""{"source":"records:Dependency","capturedAt":"{{{{At}}}}","key":"delivery","payload":{"key":"k\u0000α","values":{"consumer":"line","probe":"chamber","role":"controls\u001ffiring","metric":"temperature"}}}""";
        var changed = line.Replace("chamber", "sensor");
        var corrected = changed.Replace(At, Norm.Instant(AtNs + 1));
        var withdrawal = $$$"""{"source":"records:Dependency","capturedAt":"{{{Norm.Instant(AtNs + 2)}}}","key":"delivery","payload":{"key":"k\u0000α","deleted":true}}""";
        var dir = CaptureDirectory();
        try
        {
            var clocks = Enumerable.Range(0, 4096).Select(i =>
                $$$$"""{"source":"records:Clock","capturedAt":"{{{{At}}}}","payload":{"key":"k\u0000{{{{i}}}}","values":{"tick":"{{{{i}}}}"}}}""");
            const string later = """{"source":"records:Clock","capturedAt":"2026-01-01T10:05:00Z","payload":{}}""";
            File.WriteAllLines(Path.Combine(dir, "rows.ndjson"), clocks.Prepend(line).Append(later));
            string disputed, empty;
            using (var first = SpaceHost.OpenDurable(store.Open(), Catalog.ReadDirectory(Kiln), options))
            {
                var input = new ReplayOptions { LatenessNs = 0, FlushAtEnd = false };
                var stats = first.RunCapture(dir, input);
                Assert.Equal(0, stats.Rejected);
                Assert.Equal(4098, stats.Records.Values.Sum());
                Assert.InRange(Assert.Single(first.Adapters.OfType<RecordAdapter>()).ResidentKeys, 0, 4096);
                Assert.Equal(1, first.Engine.Master.State.RelCount);
                first.StartLive(input);
                Assert.Equal(SpaceHost.LiveResult.Rejected, first.LiveEnvelope("feed", changed, "1"));
                first.LiveFlush();
                Assert.Empty(first.Engine.Master.State.Entities);
                disputed = first.StateDigest();
                if (seal) first.Seal();
            }
            store.Close();
            using (var second = SpaceHost.OpenDurable(store.Open(), null, options))
            {
                Assert.Equal(seal, second.Restart!.FromSeal);
                Assert.Equal(disputed, second.StateDigest());
                var adapter = Assert.Single(second.Adapters.OfType<RecordAdapter>());
                Assert.InRange(adapter.ResidentKeys, 0, 4096);
                foreach (var row in CaptureReader.Read(dir))
                    if (row.Payload.TryGetProperty("key", out _)) Assert.False(adapter.Counts(row));
                using var repeated = CaptureReader.Parse(changed, "dispute", 1)!;
                Assert.False(adapter.Counts(repeated));
                var clock = second.Engine.LogicalTime;
                Assert.True(clock > AtNs + 2);
                Assert.Equal(SpaceHost.LiveResult.Consumed, second.LiveEnvelope("feed", corrected, "2"));
                second.LiveFlush();
                Assert.Equal(clock, second.Engine.LogicalTime);
                Assert.Equal(1, second.Engine.Master.State.RelCount);
                Assert.Equal(SpaceHost.LiveResult.Duplicate, second.LiveEnvelope("feed", line, "3"));
                Assert.Equal(SpaceHost.LiveResult.Consumed, second.LiveEnvelope("feed", withdrawal, "4"));
                second.LiveFlush();
                Assert.Empty(second.Engine.Master.State.Entities);
                empty = second.StateDigest();
            }
            store.Close();
            using var replay = SpaceHost.OpenDurable(store.Open(), null, options with { VerifyJournal = true });
            Assert.Equal(empty, replay.StateDigest());
            Assert.Equal(SpaceHost.LiveResult.Duplicate, replay.LiveEnvelope("feed", corrected, "5"));
            Assert.Equal(SpaceHost.LiveResult.Duplicate, replay.LiveEnvelope("feed", corrected.Replace("delivery", "fresh"), "6"));
            replay.LiveFlush();
            Assert.Equal(empty, replay.StateDigest());
            Assert.Empty(replay.Engine.Master.State.Entities);
            var restored = Assert.Single(replay.Adapters.OfType<RecordAdapter>());
            Assert.InRange(restored.ResidentKeys, 0, 4096);
        }
        finally { Directory.Delete(dir, true); }
    }

    static string CaptureDirectory()
    {
        var dir = Path.Combine(AppContext.BaseDirectory, "capture-lines-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir);
        return dir;
    }

    [Theory]
    [InlineData("{}", 0, -1L, null)]                                                                      // a heartbeat: progress, no row
    [InlineData("""{"lost":3}""", 0, 3L, "sourceLoss")]                                                   // a loss at the capture time
    [InlineData("""{"lost":0,"reason":"pollFailed"}""", 0, 0L, "pollFailed")]                             // a loss of unknown size
    [InlineData("""{"lost":2,"time":"2026-01-01T09:59:00.000Z"}""", 0, 2L, "sourceLoss")]                 // a loss at its own time
    [InlineData("""{"lost":1,"time":123}""", 1, -1L, null)]
    [InlineData("""{"lost":1,"time":false}""", 1, -1L, null)]
    [InlineData("""{"lost":1,"reason":true}""", 1, -1L, null)]
    [InlineData("""{"lost":1,"values":{}}""", 1, -1L, null)]
    [InlineData("""{"lost":-1}""", 1, -1L, null)]
    [InlineData("""{"lost":"3"}""", 1, -1L, null)]
    [InlineData("""{"lost":1,"time":"yesterday"}""", 1, -1L, null)]
    [InlineData("""{"values":{"a":1}}""", 1, -1L, null)]                                                  // values without a key
    [InlineData("""{"key":"","values":{}}""", 1, -1L, null)]
    [InlineData("""{"lost":3}""", 1, -1L, null, "Undeclared")]                                          // a loss of a row type the space does not read
    [InlineData("{}", 1, -1L, null, "Undeclared")]
    public void A_record_without_a_key_is_a_heartbeat_or_a_loss_mark(string payload, int rejections, long lost, string? reason, string type = "Reading")
    {
        var line = $$"""{"v":1,"source":"records:{{type}}","capturedAt":"{{At}}","seq":1,"key":"k","payload":{{payload}}}""";
        using var e = CaptureReader.Parse(line, "a.ndjson", 1)!;
        var sink = new Sink();
        new RecordAdapter(KilnCatalog.Value, KilnCatalog.Value.Spaces.Values.Single()).Consume(e, sink);
        Assert.Equal(rejections, sink.Rejections.Count);
        if (lost < 0) { Assert.Empty(sink.Losses); return; }
        var (when, count, why) = Assert.Single(sink.Losses);
        Assert.Equal((lost, reason), (count, why));
        Assert.Equal(payload.Contains("time") ? AtNs - 60_000_000_000 : AtNs, when);
    }

    /// <summary>A loss mark delivered twice is one loss: it has no record key that a newer delivery could replace.</summary>
    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    [InlineData(2)]
    public void A_loss_mark_delivered_again_is_a_duplicate(int size)
    {
        using var host = new SpaceHost(Catalog.ReadDirectory(Kiln), KilnOptions);
        host.StartLive(new ReplayOptions { LatenessNs = 0 });
        var line = $$$"""{"v":1,"source":"records:Reading","capturedAt":"{{{At}}}","seq":1,"key":"loss-1","payload":{"lost":3}}""";
        if (size > 0) line = line.Replace("\"payload\":", """ "meta":{"receiptGroup":"loss","index":0,"size":SIZE},"payload":""".Replace("SIZE", size.ToString()));
        var other = line.Replace("loss-1", "clock").Replace("\"index\":0", "\"index\":1").Replace("\"lost\":3", "");
        for (int pass = 0; pass < 2; pass++)
        {
            var expected = pass == 0 ? SpaceHost.LiveResult.Consumed : SpaceHost.LiveResult.Duplicate;
            Assert.Equal(expected, host.LiveEnvelope("feed", line, "1"));
            if (size == 2) Assert.Equal(expected, host.LiveEnvelope("feed", other, "2"));
            Assert.Equal(3, Assert.Single(host.Engine.Windows.PartialWindows(host.Engine.Master.Key)).Value.Count);
        }
    }

    /// <summary>Envelopes of a source no adapter reads (an `authoring` record of the old capture format) are counted as skipped; a capture of nothing else is refused, not replayed to an empty graph.</summary>
    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void An_envelope_no_adapter_reads_is_skipped_and_a_capture_of_only_those_is_refused(bool withRecord)
    {
        var dir = Directory.CreateTempSubdirectory("sattle-skip-").FullName;
        try
        {
            string[] lines = [
                $$$"""{"v":1,"source":"authoring","capturedAt":"{{{At}}}","seq":1,"key":"a/1","payload":{"kind":"capability","capId":"c"}}""",
                .. withRecord ? [$$$$"""{"v":1,"source":"records:Clock","capturedAt":"{{{{At}}}}","seq":2,"key":"c/1","payload":{"key":"t1","values":{"tick":"1"}}}"""] : Array.Empty<string>()];
            File.WriteAllLines(Path.Combine(dir, "capture.ndjson"), lines);
            using var host = new SpaceHost(Catalog.ReadDirectory(Kiln), KilnOptions);
            var replay = new Replay(host, host.Space, host.Adapters, new ReplayOptions { LatenessNs = 0 });
            if (!withRecord) { Assert.Contains("authoring", Assert.Throws<ReplayRefusedException>(() => replay.Run(dir)).Message); return; }
            Assert.Equal(1, replay.Run(dir).Skipped);
        }
        finally { Directory.Delete(dir, true); }
    }

    [Fact]
    public void A_malformed_line_among_valid_lines_is_counted_with_its_file_and_line()
    {
        var dir = CaptureDirectory();
        try
        {
            File.WriteAllLines(Path.Combine(dir, "capture.ndjson"), [
                "not json",
                $$$$"""{"v":1,"source":"records:Clock","capturedAt":"{{{{At}}}}","seq":2,"key":"c/1","payload":{"key":"t1","values":{"tick":"1"}}}"""
            ]);
            using var host = new SpaceHost(Catalog.ReadDirectory(Kiln), KilnOptions);
            var stats = new Replay(host, host.Space, host.Adapters, new ReplayOptions { LatenessNs = 0 }).Run(dir);

            Assert.Equal(1, stats.Records.Values.Sum());
            Assert.Equal(1, stats.Rejected);
            Assert.Equal(1, stats.Malformed);
            Assert.Contains(Path.Combine(dir, "capture.ndjson") + ":1", Assert.Single(stats.RejectionSamples));
        }
        finally { Directory.Delete(dir, true); }
    }

    /// <summary>A reader of a capture (the benches) reads what `replay` reads: a malformed line is passed over, the valid envelopes around it are read.</summary>
    [Theory]
    [InlineData("not json")]
    [InlineData("[]")]
    [InlineData("""{"capturedAt":"2026-01-01T10:00:00.000Z","payload":{}}""")]
    [InlineData("""{"source":"records:Clock","capturedAt":"2026-01-01T10:00:00.000Z","seq":"x","payload":{}}""")]
    public void Reading_a_capture_passes_over_a_malformed_line(string malformed)
    {
        var dir = CaptureDirectory();
        try
        {
            File.WriteAllLines(Path.Combine(dir, "capture.ndjson"), [
                $$$$"""{"v":1,"source":"records:Clock","capturedAt":"{{{{At}}}}","seq":1,"key":"c/1","payload":{"key":"t1","values":{"tick":"1"}}}""",
                malformed,
                $$$$"""{"v":1,"source":"records:Clock","capturedAt":"{{{{At}}}}","seq":3,"key":"c/3","payload":{"key":"t3","values":{"tick":"3"}}}"""
            ]);

            Assert.Equal([1L, 3L], CaptureReader.Read(dir).Select(e => e.Seq));
        }
        finally { Directory.Delete(dir, true); }
    }

    [Fact]
    public void A_capture_of_only_malformed_lines_is_refused()
    {
        var dir = CaptureDirectory();
        try
        {
            File.WriteAllLines(Path.Combine(dir, "capture.ndjson"), [
                "not json",
                "[]",
                "{}",
                """{"source":"records:Clock","payload":{}}""",
                """{"source":"records:Clock","capturedAt":"2026-01-01T10:00:00.000Z"}""",
                $$$"""{"v":1,"source":"records:Clock","capturedAt":"yesterday","seq":2,"key":"c/1","payload":{}}""",
                "not json 7",
                "not json 8",
                "not json 9",
                "not json 10",
                "not json 11",
                "not json 12"
            ]);
            using var host = new SpaceHost(Catalog.ReadDirectory(Kiln), KilnOptions);
            var replay = new Replay(host, host.Space, host.Adapters, new ReplayOptions { LatenessNs = 0 });

            var error = Assert.Throws<ReplayRefusedException>(() => replay.Run(dir));

            Assert.Contains("12", error.Message);
            Assert.Contains("malformed", error.Message);
            Assert.Equal(12, replay.Stats.Rejected);
            Assert.Equal(12, replay.Stats.Malformed);
            Assert.Equal(10, replay.Stats.RejectionSamples.Count);
            Assert.All(replay.Stats.RejectionSamples.Select((sample, i) => (sample, line: i + 1)),
                x => Assert.Contains(Path.Combine(dir, "capture.ndjson") + $":{x.line}", x.sample));
        }
        finally { Directory.Delete(dir, true); }
    }

    /// <summary>The replay report of the CLI tells apart a capture with no records, a record no adapter reads, a malformed line and a record the adapter rejects.</summary>
    [Theory]
    [InlineData("", "capture contained no non-empty records")]
    [InlineData("""{"v":1,"source":"authoring","capturedAt":"2026-01-01T10:00:00.000Z","seq":1,"key":"a/1","payload":{"kind":"capability","capId":"c"}}""", "1 not consumed: no adapter in this slice")]
    [InlineData("not json", "1 malformed capture line(s)")]
    [InlineData("""{"v":1,"source":"records:Reading","capturedAt":"2026-01-01T10:00:00.000Z","seq":1,"key":"r/1","payload":{"lost":-1}}""", "1 adapter rejection(s)")]
    public void The_cli_replay_report_tells_the_outcomes_apart(string line, string outcome)
    {
        string[] outcomes = ["capture contained no non-empty records", "1 not consumed: no adapter in this slice", "1 malformed capture line(s)", "1 adapter rejection(s)"];
        var dir = CaptureDirectory();
        try
        {
            string[] lines = line.Length == 0 ? [line] : [line, $$$$"""{"v":1,"source":"records:Clock","capturedAt":"{{{{At}}}}","seq":2,"key":"c/1","payload":{"key":"t1","values":{"tick":"1"}}}"""];
            File.WriteAllLines(Path.Combine(dir, "capture.ndjson"), lines);
            var output = new StringWriter();

            Assert.Equal(0, Sattle.Cli.Program.Run(["replay", dir, "--defs", Kiln, "--space", "kiln", "--lateness", "0s"], output));

            var report = output.ToString();
            Assert.Contains(outcome, report);
            Assert.All(outcomes.Where(o => o != outcome), o => Assert.DoesNotContain(o, report));
        }
        finally { Directory.Delete(dir, true); }
    }

    [Fact]
    public void The_cli_does_not_turn_an_unrelated_replay_failure_into_a_refusal()
    {
        var dir = CaptureDirectory();
        try
        {
            var line = System.Text.Json.JsonSerializer.Serialize(new
            {
                v = 1, source = "records:Reading", capturedAt = At, seq = 1, key = "reading/1",
                payload = new { key = "r1", values = new { probe = "p1", metric = "temperature", at = At, value = 12m } }
            });
            File.WriteAllLines(Path.Combine(dir, "capture.ndjson"), [line]);
            var extensions = new Sattle.Cli.Extensions(new Dictionary<string, Func<string, IDurableStore>>
            {
                ["throwing"] = _ => new ThrowingStore()
            });
            var output = new StringWriter();

            var error = Assert.Throws<InvalidOperationException>(() => Sattle.Cli.Program.Run(
                ["replay", dir, "--defs", Kiln, "--space", "kiln", "--store", "throwing=test", "--lateness", "0s"], output, extensions));

            Assert.Equal(ThrowingStore.Failure, error.Message);
            Assert.DoesNotContain("replay refused:", output.ToString());
        }
        finally { Directory.Delete(dir, true); }
    }

    /// <summary>A record names its row type, not its source: two sources of one row type through the record adapter are refused, since the second would never get a row.</summary>
    [Fact]
    public void Two_sources_of_one_row_type_are_refused()
    {
        var files = Catalog.ReadDirectory(Kiln);
        var i = files.FindIndex(f => f.Path.EndsWith("workshop.module.gkql.json", StringComparison.Ordinal));
        var module = JsonNode.Parse(files[i].Text)!;
        module["space"]!["sources"]!.AsArray().Add(new JsonObject { ["name"] = "moreReadings", ["adapter"] = "record", ["rows"] = "Reading" });
        files[i] = files[i] with { Text = module.ToJsonString() };
        var refused = Assert.Throws<InvalidOperationException>(() => new SpaceHost(files, KilnOptions));
        Assert.Contains("both read rows of type Reading", refused.Message);
    }

    static readonly Dictionary<string, (string[] Changed, string[] Final)> PlainRequirements = new()
    {
        [".csv"] = (["consumer,probe,role,metric,deleted", "line,chamber,display only,kiln temperature,", "\"line, two\",chamber,\"shows \"\"heat\"\"\",kiln temperature,",
            "line,chamber,controls firing,kiln temperature,false", "\"line, two\",chamber,,,true"], ["role,metric,consumer,probe", "controls firing,kiln temperature,line,chamber"]),
        [".jsonl"] = (["""{"consumer":"line","probe":"chamber","role":"display only","metric":"kiln temperature"}""", """{"consumer":"line, two","probe":"chamber","role":"shows heat","metric":"kiln temperature"}""", "",
            """{"consumer":"line","probe":"chamber","role":"controls firing","metric":"kiln temperature"}""", """{"consumer":"line, two","probe":"chamber","deleted":true}"""],
            ["""{"consumer":"line","probe":"chamber","role":"controls firing","metric":"kiln temperature"}"""]),
    };

    [Theory]
    [InlineData(".csv")] [InlineData(".jsonl")]
    public void A_corrected_and_a_withdrawn_plain_row_leave_the_graphs_of_the_final_rows(string kind)
    {
        var dir = Directory.CreateTempSubdirectory();
        try
        {
            string Digest(string[] lines, string rows)
            {
                var file = Path.Combine(dir.FullName, "requirements" + kind);
                File.WriteAllLines(file, lines);
                var output = new StringWriter();
                Assert.Equal(0, Sattle.Cli.Program.Run(["replay", "--defs", Kiln, "--rows", $"requirements:consumer,probe={file}"], output));
                Assert.Contains($"rows by source:    requirements={rows}", output.ToString());
                return output.ToString().Split("state digest ")[1];
            }
            var (changed, final) = PlainRequirements[kind];
            Assert.Equal(Digest(final, "1"), Digest(changed, "5"));      // two new rows, a correction of two changes and a withdrawal
        }
        finally { dir.Delete(true); }
    }

    [Theory]
    [InlineData("jobs:name", "id,batch,stage,at", "The key field name is not a field of TaskEvent.")]
    [InlineData("oven:id", "id", "The space has no source oven that reads records.")]
    [InlineData("jobs:id", "id,batch,stage,at\ne1,bowls,accepted", "jobs.csv, line 2: expected 4 values, found 3.")]
    [InlineData("jobs:id", "id,batch,stage,at\n,bowls,accepted,2026-01-01T10:00:00Z", "jobs.csv, line 2: The key field id is absent.")]
    [InlineData("jobs:id", "id,batch,stage,at\ne1,bowls,accepted,2026-01-01T10:00:00Z\ne2,bowls,accepted,10:00", "jobs.csv, line 3: Expected Instant at TaskEvent.at.")]
    [InlineData("jobs:id", "id,colour\ne1,red", "jobs.csv, line 2: TaskEvent has no field colour.")]
    [InlineData("jobs:id", "id,batch,batch,stage,at\ne1,bowls,cups,accepted,2026-01-01T10:00:00Z", "jobs.csv, line 1: The field batch occurs more than one time.")]
    [InlineData("jobs:id", "\nid,batch,stage,at\n\n  \ne1,\"bo\n\nwls\",accepted,2026-01-01T10:00:00Z\n\ne2,bowls,accepted,10:00", "jobs.csv, line 9: Expected Instant at TaskEvent.at.")]
    [InlineData("jobs:id", "\n{\"id\":\"e1\",\"batch\":\"bowls\",\"batch\":\"cups\"}", "jobs.jsonl, line 2: not valid JSON")]
    public void A_plain_file_that_does_not_fit_names_the_place_and_the_reason(string source, string text, string message)
    {
        var dir = Directory.CreateTempSubdirectory();
        try
        {
            var file = Path.Combine(dir.FullName, text.Contains('{') ? "jobs.jsonl" : "jobs.csv");
            File.WriteAllText(file, text);
            var catalog = KilnCatalog.Value;
            Assert.Contains(message, Assert.Throws<ArgumentException>(() => { foreach (var _ in RowFile.Read([RowFile.Parse($"{source}={file}")], catalog, catalog.Spaces.Values.Single())) { } }).Message);
        }
        finally { dir.Delete(true); }
    }
}
