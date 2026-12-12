using System.Text.Json.Nodes;
using Sattle.Core;
using Sattle.Language;
using Sattle.Reference;
using Sattle.Runtime;
using static Sattle.Differential.Logs;

namespace Sattle.Differential;

public class Phase2PolicyTests
{
    // Use the threshold from field n of each policy row. The test fixture has a constant threshold of 2.
    static SourceFile Threshold(SourceFile file)
    {
        if (file.Path != "w.ingest.gkql.json") return file;
        var doc = JsonNode.Parse(file.Text)!;
        var policy = doc["verbs"]!.AsArray().Single(v => (string?)v!["id"] == "signal_policy")!;
        policy["columns"]!["above"] = new JsonObject { ["ref"] = "n" };
        return file with { Text = doc.ToJsonString() };
    }

    static RowInput Item(string source, int n, int second) => new(source, Row(
        ("k", Value.Text("k")), ("g", Value.Text("g")), ("n", Value.Integer(n)),
        ("d", Value.Decimal(1m)), ("t", Value.Instant(Origin + second * Second))), 1);

    [Theory]
    [InlineData(true, 1, 2, 180)]
    [InlineData(true, 2, 1, 180)]
    [InlineData(true, 1, 0, 120)]
    [InlineData(true, 2, 0, 120)]
    [InlineData(true, 1, 1, 120)]
    [InlineData(true, 0, 0, 120)]
    [InlineData(false, 1, 2, 180)]
    [InlineData(false, 0, 0, 180)]
    public void CheckPolicy(bool initial, int first, int second, int startOfOnWindow)
    {
        var catalog = EngineRun.Load(Worlds.Files("fold-over-a-windowed-summarize").Select(Threshold));
        var id = catalog.Spaces.Keys.Single();
        using var engine = new Engine(catalog, id);
        var reports = 0;
        engine.Committed += e => reports += e.Conflicts.Count;
        List<Input> inputs = [];
        void Add(Input input)
        {
            inputs.Add(input);
            if (input is AdvanceInput a) engine.Advance(a.Frontier, inputs.Count);
            else EngineRun.Ingest(engine, [(RowInput)input], inputs.Count);
        }

        void Check(int close)
        {
            Add(new AdvanceInput(Origin + close * Second));
            var actual = EngineRun.FactsOf(engine);
            var reference = ReferenceEvaluator.Evaluate(catalog, id, inputs);
            Assert.Equal(Origin + close * Second, actual.Frontier);
            Assert.Equal(actual.Frontier, reference.Frontier);
            var graph = actual.Graphs["master"];
            var other = reference.Graphs["master"];
            Assert.Equal<string>(graph.Lines(), other.Lines());
            Assert.Empty(graph.Conflicts);
            Assert.Empty(other.Conflicts);
            Assert.Equal(0, reports);
            Assert.Equal(0, engine.Counters().Conflicts);
            Assert.Equal(0, engine.Counters().LateRows);
            var f = engine.Faults;
            Assert.Equal((0L, 0L, 0L, 0L), (f.DivisionByZero, f.Overflow, f.InvalidParameter, f.MissingRequired));

            var off = initial && close >= 300;
            var on = close >= startOfOnWindow + 240;
            var entities = graph.Entities.Values.ToArray();
            Assert.Equal((off || on ? 1 : 0) + (off ? 1 : 0) + (on ? 1 : 0), entities.Length);
            if (off || on)
            {
                var signal = entities.Single(e => e.Type == "d:w/entity:Signal");
                Assert.Equal(Value.Text(on ? "on" : "off"), signal.Props["d:w/prop:state"]);
            }
            void Transition(int start, string state)
            {
                var t = entities.Single(e => e.Type == "d:w/entity:Transition" &&
                    e.Props["d:w/prop:windowStart"] == Value.Instant(Origin + start * Second));
                Assert.Equal(Value.Text(state), t.Props["d:w/prop:to"]);
            }
            if (off) Transition(60, "off");
            if (on) Transition(startOfOnWindow, "on");
        }

        // The four windows have 1, 1, 3 and 4 observations. Each window closes 240 s after its start.
        foreach (var t in new[] { 0, 60, 120, 121, 122, 180, 181, 182, 183 })
        {
            Add(new AdvanceInput(Origin + t * Second));
            Add(Item("a", 1, t));
        }
        Check(240);
        if (initial) Add(Item("b", 3, 240));
        Check(300);
        if (first > 0) Add(Item("b", first, 300));
        if (second > 0) Add(Item("b", second, 300));
        Check(360);
        Add(Item("b", 4, 360));
        Check(420);
    }
}
