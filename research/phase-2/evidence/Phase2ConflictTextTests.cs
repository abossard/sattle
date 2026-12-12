using System.Text.Json.Nodes;
using Sattle.Core;
using Sattle.Reference;
using Sattle.Runtime;

namespace Sattle.Differential;

public class Phase2ConflictTextTests
{
    [Fact]
    public void DifferentTextPairsGiveTheSameConflictTextAndDifferentMessages()
    {
        var files = Worlds.Files("conflicting-fragments");
        var catalog = EngineRun.Load(files);
        var space = catalog.Spaces.Keys.Single();
        using var engine = new Engine(catalog, space);
        var options = new HostOptions { Projections = EngineRun.Projections };
        var error = Assert.Throws<InvalidOperationException>(() => new SpaceHost(files, options));
        Assert.Contains("AdapterContract", error.Message);
        // The host requires a different row type for each source. Give the unused source b a copy of R.
        var hostFiles = files.Select(file =>
        {
            var doc = JsonNode.Parse(file.Text)!;
            if (file.Path == "w.module.gkql.json")
            {
                var rows = doc["rows"]!.AsArray();
                var copy = rows[0]!.DeepClone();
                copy["name"] = "RB";
                rows.Add(copy);
            }
            if (file.Path == "w.ingest.gkql.json") doc["inputs"]![1]!["rows"] = "w.RB";
            if (file.Path == "w.space.module.gkql.json") doc["space"]!["sources"]![1]!["rows"] = "base.RB";
            return file with { Text = doc.ToJsonString() };
        }).ToArray();
        using var host = new SpaceHost(hostFiles, options);
        var history = new List<RowInput>();
        var commits = new List<CommitEvent>();
        engine.Committed += commits.Add;
        string[] first = ["a | b", "c"];
        string[] second = ["a", "b | c"];

        // Use one source. This lets one batch withdraw both rows and add the new pair.
        void Feed(long seq, string[] remove, string[] add)
        {
            var start = history.Count;
            using var writer = new RowWriter(host.RowLayout("a"), host.Interner);
            void Row(string value, long weight)
            {
                writer.Begin(weight);
                writer.Text("k", "K");
                writer.Text("g", value);
                writer.Int(writer.Col("n"), 1);
                writer.Instant("t", 0);
                history.Add(new RowInput("a", Logs.Row(("k", Value.Text("K")), ("g", Value.Text(value)),
                    ("n", Value.Integer(1)), ("d", Value.Null), ("t", Value.Instant(0))), weight));
            }
            foreach (var value in remove) Row(value, -1);
            foreach (var value in add) Row(value, 1);
            EngineRun.Ingest(engine, [.. history.Skip(start)], seq);
            host.Ingest("a", writer.Build()!, seq);
        }

        Conflict Check(string[] pair, long after, bool expectPatch)
        {
            var conflict = Assert.Single(engine.Master.Out.Conflicts);
            Assert.Equal("property", conflict.Kind);
            Assert.Equal("d:w/prop:g", conflict.Property);
            Assert.Equal(pair, conflict.Values);
            Assert.Equal($"property {conflict.Element} d:w/prop:g : a | b | c", conflict.Text);
            var reference = ReferenceEvaluator.Evaluate(catalog, space, history);
            foreach (var facts in new[] { EngineRun.FactsOf(engine), reference, EngineRun.FactsOf(host.Engine) })
            {
                var graph = facts.Graphs["master"];
                var entity = Assert.Single(graph.Entities.Values);
                Assert.Equal(conflict.Element, entity.Id);
                Assert.Equal("d:w/prop:k", Assert.Single(entity.Props).Key);
                Assert.Equal(Value.Text("K"), entity.Props["d:w/prop:k"]);
                Assert.Equal(conflict.Text, Assert.Single(graph.Conflicts));
            }

            var commit = Assert.Single(commits);
            commits.Clear();
            Assert.Equal(expectPatch, commit.Patch is not null);
            Assert.Equal(pair, Assert.Single(commit.Conflicts).Values);
            Assert.Equal(1, engine.Master.Head);
            Assert.Equal(1, host.Head("master"));
            var sub = host.Subscribe(["master"], false, after);
            var events = new List<JsonNode>();
            while (sub.Messages.Reader.TryRead(out var line)) events.Add(JsonNode.Parse(line)!);
            host.Unsubscribe(sub);
            Assert.Equal(expectPatch ? new[] { "patch", "conflicts" } : new[] { "conflicts" },
                events.Select(e => e["type"]!.ToString()));
            var message = Assert.Single(events.Last()["conflicts"]!.AsArray())!;
            Assert.Equal(conflict.Element, message["element"]!.ToString());
            Assert.Equal("g", message["property"]!.ToString());
            Assert.Equal(pair, message["values"]!.AsArray().Select(v => v!.GetValue<string>()));
            Console.WriteLine($"head={host.Head("master")} seq={host.Seq} patch={expectPatch} values={message["values"]!.ToJsonString()} text={conflict.Text}");
            return conflict;
        }

        Feed(1, [], first);
        var before = Check(first, 0, true);
        var cut = host.Seq;
        Feed(2, first, second);
        var after = Check(second, cut, false);
        Assert.Equal(cut + 1, host.Seq);
        Assert.False(before.Values.SequenceEqual(after.Values));
        Assert.Equal(before.Text, after.Text);
    }
}
