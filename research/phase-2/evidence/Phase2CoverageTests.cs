// Observation test for a rejected sample and its effect on the policy of fill-and-no-data.
using System.Text.Json.Nodes;
using Sattle.Language;
using Sattle.Runtime;

namespace Sattle.Differential;

public class Phase2CoverageTests
{
    // Replay.Bind routes by adapter and row type. Give source a its own copy of R so
    // only b reports progress for the sampled hits. The policy and sinks stay unchanged.
    static SourceFile Split(SourceFile f)
    {
        if (f.Path == "w.base.module.gkql.json")
        {
            var module = JsonNode.Parse(f.Text)!;
            var rows = module["rows"]!.AsArray();
            var item = rows[0]!.DeepClone();
            item["name"] = "ItemRow";
            rows.Add(item);
            return f with { Text = module.ToJsonString() };
        }
        if (f.Path is "w.base.ingest.gkql.json" or "w.space.module.gkql.json")
        {
            var doc = JsonNode.Parse(f.Text)!;
            if (doc["inputs"] is { } inputs) inputs[0]!["rows"] = "w.base.ItemRow";
            else doc["space"]!["sources"]![0]!["rows"] = "base.ItemRow";
            return f with { Text = doc.ToJsonString() };
        }
        return f;
    }

    [Fact]
    public void RejectedStillReports()
    {
        var catalog = EngineRun.Load(Worlds.Files("fill-and-no-data").Select(Split));
        var (id, space) = catalog.Spaces.Single();
        foreach (var chunk in new[] { 1, 100000 })
        foreach (var mode in new[] { "missing", "rejected", "heartbeat", "loss", "hit", "repair", "late",
                                    "duplicate", "lowFirst", "highFirst", "anotherKey",
                                    "otherLoss", "nextLoss", "hitAndLoss" })
        {
            using var engine = new Engine(catalog, id);
            var replay = new Replay(engine, space, [new RecordAdapter(catalog, space)], new ReplayOptions { ChunkRows = chunk });
            long seq = 0;
            void Send(int minute, string type, string payload)
            {
                // Capture trails the event and leads the replay clock by one minute.
                var text = $$"""{"source":"records:{{type}}","capturedAt":"2026-01-01T00:0{{minute+1}}:00Z","payload":{{payload}}}""";
                using var envelope = CaptureReader.Parse(text, "synthetic", ++seq)!;
                Assert.True(replay.Process(envelope));
            }
            Send(1, "ItemRow", """{"key":"item","values":{"k":"K","g":"G","n":1,"t":"2026-01-01T00:01:00Z"}}""");
            var sample = """{"key":"sample","values":{"k":"K","g":"G","n":5,"t":"2026-01-01T00:01:30Z"}}""";
            var low = sample.Replace(":5,", ":1,");
            switch (mode)
            {
                case "missing": Send(2, "EdgeRow", "{}"); break;
                case "heartbeat": Send(2, "R", "{}"); break;
                case "loss": Send(2, "R", """{"lost":1,"time":"2026-01-01T00:01:30Z"}"""); break;
                case "otherLoss":
                case "nextLoss":
                case "hitAndLoss":
                    Send(2, "R", mode == "hitAndLoss" ? sample : "{}");
                    Send(2, "EdgeRow", mode == "nextLoss"
                        ? """{"lost":1,"time":"2026-01-01T00:02:00Z"}"""
                        : """{"lost":1,"time":"2026-01-01T00:01:30Z"}""");
                    break;
                case "duplicate": Send(2, "R", sample); Send(2, "R", sample); break;
                case "lowFirst": Send(2, "R", low); Send(2, "R", sample); break;
                case "highFirst": Send(2, "R", sample); Send(2, "R", low); break;
                case "anotherKey": Send(2, "R", sample); Send(2, "R", sample.Replace("sample", "other")); break;
                case "hit": Send(2, "R", sample); break;
                default: Send(2, "R", sample.Replace(":5,",":\"five\",")); break;
            }
            if (mode == "repair") Send(3, "R", sample);
            Send(5, "EdgeRow", "{}");
            if (mode == "late") Send(5, "R", sample);
            replay.FlushPending();
            var disagreement = mode is "lowFirst" or "highFirst";
            var failed = disagreement || mode is "rejected" or "repair" or "late";
            Assert.Equal(failed ? 1 : 0, replay.Stats.Rejected);
            if (failed) Assert.Contains(disagreement ? "Conflicting values" : "Expected Integer at R.n", Assert.Single(replay.Stats.RejectionSamples));
            Assert.Equal(mode is "loss" or "nextLoss" or "otherLoss" or "hitAndLoss" ? 1 : 0, replay.Stats.LostEvents);
            Assert.Equal(mode == "late" ? 1 : 0, engine.Counters().LateRows);
            var result = EngineRun.FactsOf(engine);
            Assert.Single(result.Graphs["master"].Entities);
            var windows = result.Graphs["master"].Windows;
            if (mode is "hit" or "hitAndLoss" or "repair" or "duplicate" or "highFirst") Assert.Equal(5m, Assert.Single(windows).Value);
            else if (mode == "lowFirst") Assert.Equal(1m, Assert.Single(windows).Value);
            else if (mode == "anotherKey") Assert.Equal(10m, Assert.Single(windows).Value);
            else Assert.Empty(windows);
            var signal = engine.Graph("view").State.Entities.SingleOrDefault();
            string? observed = signal == null ? null : signal.Props.Text("d:w.view/prop:state") ?? throw new Exception("state missing");
            string? expected = mode switch { "missing" or "loss" or "otherLoss" => null,
                "hit" or "hitAndLoss" or "repair" or "duplicate" or "anotherKey" or "highFirst" => "on", _ => "off" };
            Assert.Equal(expected, observed);
            Console.WriteLine($"chunk={chunk} {mode}: rejected={replay.Stats.Rejected} lost={replay.Stats.LostEvents} late={engine.Counters().LateRows} state={observed ?? "absent"}");
        }
    }

    // Feed the host entry point directly, with no broker or network transport.
    [Fact]
    public void HostDeduplicatesBeforeRejectingAnEqualTimeDisagreement()
    {
        var files = Worlds.Files("fill-and-no-data").Select(Split).ToArray();
        foreach (var chunk in new[] { 1, 100000 })
        foreach (var first in new[] { 1, 5 })
        {
            using var store = new InMemoryGraphStore();
            using var host = SpaceHost.OpenDurable(store, files, new HostOptions { Projections = EngineRun.Projections });
            host.StartLive(new ReplayOptions { ChunkRows = chunk });
            int pos = 0;
            SpaceHost.LiveResult Send(int minute, string key, string type, string payload) =>
                host.LiveEnvelope("fake", $$"""{"key":"{{key}}","source":"records:{{type}}","capturedAt":"2026-01-01T00:0{{minute+1}}:00Z","payload":{{payload}}}""", (++pos).ToString());
            SpaceHost.LiveResult Sample(int n) => Send(2, "R/sample", "R",
                """{"key":"sample","values":{"k":"K","g":"G","n":5,"t":"2026-01-01T00:01:30Z"}}""".Replace(":5,", $":{n},"));
            Assert.Equal(SpaceHost.LiveResult.Consumed, Send(1, "ItemRow/item", "ItemRow",
                """{"key":"item","values":{"k":"K","g":"G","n":1,"t":"2026-01-01T00:01:00Z"}}"""));
            Assert.Equal(SpaceHost.LiveResult.Consumed, Sample(first));
            Assert.Equal(SpaceHost.LiveResult.Duplicate, Sample(6-first));
            Assert.Equal(SpaceHost.LiveResult.Consumed, Send(5, "tick", "EdgeRow", "{}"));
            host.LiveFlush();
            Assert.Equal(3, host.LiveEnvelopeTexts().Count);
            Assert.Equal("4", host.SourcePosition("fake"));
            var value = Assert.Single(EngineRun.FactsOf(host.Engine).Graphs["master"].Windows).Value;
            Assert.Equal((decimal)first, value);
            var signal = Assert.Single(host.Engine.Graph("view").State.Entities);
            Assert.Equal(first == 1 ? "off" : "on", signal.Props.Text("d:w.view/prop:state"));
            Console.WriteLine($"host chunk={chunk} first={first}, second duplicate, sum={value}");
        }
    }

    [Fact]
    public void SameRecordCorrectionThroughReplay()
    {
        var catalog = EngineRun.Load(Worlds.Files("fill-and-no-data").Select(Split));
        var (id, space) = catalog.Spaces.Single();
        foreach (var chunk in new[] { 1, 100000 })
        foreach (var delay in new[] { 0, 1 })
        {
            using var engine = new Engine(catalog, id);
            var replay = new Replay(engine, space, [new RecordAdapter(catalog, space)],
                new ReplayOptions { ChunkRows = chunk, AdvanceEveryNs = 1, LatenessNs = 0 });
            long seq = 0;
            void Send(string at, string type, string payload)
            {
                using var env = CaptureReader.Parse($$"""{"key":"{{type}}/K","source":"records:{{type}}","capturedAt":"2026-01-01T00:{{at}}Z","payload":{{payload}}}""",
                    "synthetic", ++seq)!;
                Assert.True(replay.Process(env));
            }
            Send("01:00", "ItemRow", """{"key":"K","values":{"k":"K","g":"G","n":1,"t":"2026-01-01T00:01:00Z"}}""");
            Send("02:00", "R", """{"key":"K","values":{"k":"K","g":"G","n":5,"t":"2026-01-01T00:01:30Z"}}""");
            Send($"04:30.{delay:D9}", "R", """{"key":"K","values":{"k":"K","g":"G","n":1,"t":"2026-01-01T00:01:31Z"}}""");
            Send("05:00", "EdgeRow", "{}");
            replay.FlushPending();
            Assert.Equal(0, replay.Stats.Rejected);
            Assert.Equal(delay, engine.Counters().LateRows);
            var sum = Assert.Single(EngineRun.FactsOf(engine).Graphs["master"].Windows).Value;
            Assert.Equal(delay == 0 ? 1m : 6m, sum);
            var signal = Assert.Single(engine.Graph("view").State.Entities);
            Assert.Equal(delay == 0 ? "off" : "on", signal.Props.Text("d:w.view/prop:state"));
            Console.WriteLine($"adapter correction chunk={chunk} delay={delay}ns late={engine.Counters().LateRows} sum={sum}");
        }
    }
}
