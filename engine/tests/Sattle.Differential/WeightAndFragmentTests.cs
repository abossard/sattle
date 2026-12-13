using System.Numerics;
using System.Text.Json.Nodes;
using Sattle.Core;
using Sattle.Reference;
using Sattle.Runtime;

namespace Sattle.Differential;

public class WeightAndFragmentTests
{
    static RowInput Row(string source, string k, string g, long weight) =>
        new(source, Logs.Row(("k", Value.Text(k)), ("g", Value.Text(g)), ("n", Value.Integer(0)), ("t", Value.Instant(Logs.Origin))), weight);

    [Theory]
    [InlineData(false, false)] [InlineData(false, true)]
    [InlineData(true, false)] [InlineData(true, true)]
    public void A_group_rejects_overflow_without_publishing_a_change(bool repeat, bool mixed)
    {
        var catalog = EngineRun.Load(Worlds.Files("group-count"));
        var id = catalog.Spaces.Keys.Single();
        var first = Row("a", "A", "G", long.MaxValue - 1);
        var next = Row("a", repeat ? "A" : "B", "G", 1);
        var other = Row("a", "other", "H", 1);
        using var engine = new Engine(catalog, id);
        EngineRun.Ingest(engine, [first], 1);
        EngineRun.Ingest(engine, [next], 2);
        var node = Assert.Single(engine.Master.State.Entities);
        Assert.Equal(Value.Integer(long.MaxValue), node.Props.Get("d:w/prop:v"));
        var head = engine.Master.Head;
        Assert.Throws<OverflowException>(() => EngineRun.Ingest(engine, mixed ? [other, next] : [next], 3));
        Assert.Throws<OverflowException>(() => ReferenceEvaluator.Evaluate(catalog, id, [first, next, next]));
        Assert.Equal(head, engine.Master.Head);
        Assert.Equal(node, Assert.Single(engine.Master.State.Entities));
        EngineRun.Ingest(engine, [next with { Weight = -1 }, other], 4);
        var values = engine.Master.State.Entities.ToDictionary(e => e.Props.Text("d:w/prop:g")!, e => e.Props.Get("d:w/prop:v"));
        Assert.Equal(Value.Integer(long.MaxValue - 1), values["G"]);
        Assert.Equal(Value.Integer(1), values["H"]);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void A_window_rejects_the_whole_batch_and_allows_a_later_withdrawal(bool closed)
    {
        var catalog = Worlds.Windowed.Catalog;
        var id = catalog.Spaces.Keys.Single();
        var first = Row("a", "A", "G", long.MaxValue);
        var next = Row("a", "A", "G", 1);
        var other = Row("a", "B", "G", 1);
        using var engine = new Engine(catalog, id);
        EngineRun.Ingest(engine, [first], 1);
        if (closed) engine.Advance(Logs.Origin + Logs.Minute, 2);
        var head = engine.Master.Head;
        var before = engine.StateDigest();
        Assert.Throws<OverflowException>(() => EngineRun.Ingest(engine, [other, next], 3));
        Assert.Equal(head, engine.Master.Head);
        Assert.Equal(before, engine.StateDigest());
        EngineRun.Ingest(engine, [next with { Weight = -1 }], 4);
        engine.Advance(Logs.Origin + 2 * Logs.Minute, 5);
        var node = Assert.Single(engine.Master.State.Entities);
        var hits = EngineRun.FactsOf(engine).Graphs["master"].Windows[new(node.Id, "d:w/prop:hits", Logs.Origin)];
        Assert.Equal((decimal)long.MaxValue - 1, hits);
    }

    [Theory]
    [InlineData("join", 1L << 31, 1L << 31)]
    [InlineData("join", 1L << 32, 1L << 31)]
    [InlineData("join", long.MaxValue, 3L)]
    [InlineData("join", long.MaxValue, 1L)]
    [InlineData("self-join", 3037000499L, 3037000499L)]
    [InlineData("self-join", 3037000500L, 3037000500L)]
    public void The_weight_of_a_join_must_fit_the_signed_row(string world, long left, long right)
    {
        var catalog = EngineRun.Load(Worlds.Files(world));
        var id = catalog.Spaces.Keys.Single();
        using var engine = new Engine(catalog, id);
        var l = Row("a", "A", "G", left);
        var r = Row("b", "B", "G", right);
        var incoming = world == "join" ? r : l;
        Input[] log = world == "join" ? [l, r] : [l];
        if (world == "join") EngineRun.Ingest(engine, [l], 1);
        var expected = (BigInteger)left * right;
        if (expected > long.MaxValue)
        {
            Assert.Throws<OverflowException>(() => EngineRun.Ingest(engine, [incoming], 2));
            Assert.Throws<OverflowException>(() => ReferenceEvaluator.Evaluate(catalog, id, log));
            Assert.Empty(engine.Master.State.Entities);
            Assert.Equal(0, engine.Master.Head);
            incoming = incoming with { Weight = 1 };
            expected = world == "join" ? left : 1;
        }
        else
            Assert.Equal(Value.Integer(expected), Assert.Single(ReferenceEvaluator.Evaluate(catalog, id, log).Graphs["master"].Entities.Values).Props["d:w/prop:c"]);
        EngineRun.Ingest(engine, [incoming], 3);
        Assert.Equal(Value.Integer(expected), Assert.Single(engine.Master.State.Entities).Props.Get("d:w/prop:c"));
        EngineRun.Ingest(engine, [incoming with { Weight = -incoming.Weight }], 4);
        Assert.Empty(engine.Master.State.Entities);
    }

    [Theory]
    [InlineData(",d:w/prop:k=t:")]
    [InlineData(",d:w/prop:k=x:")]
    public void Property_text_cannot_join_two_different_fragments(string separator)
    {
        var files = Worlds.Files("conflicting-fragments").Select(f =>
        {
            if (f.Path != "w.ingest.gkql.json") return f;
            var doc = JsonNode.Parse(f.Text)!;
            foreach (var verb in doc["verbs"]!.AsArray())
                if (verb!["target"] is { } target) target["nodes"]![0]!["id"]!["args"]![0] = new JsonObject { ["lit"] = "fixed" };
            return f with { Text = doc.ToJsonString() };
        });
        var catalog = EngineRun.Load(files);
        var a = Row("a", "C", "A" + separator + "B", 1);
        var b = Row("a", "B" + separator + "C", "A", 1);
        Input[] log = [a, b, a with { Weight = -1 }];
        var reference = ReferenceEvaluator.Prefixes(catalog, catalog.Spaces.Keys.Single(), log).ToArray();
        foreach (var (cut, state) in EngineRun.States(catalog, log, Chunking.OneByOne).Skip(1))
        foreach (var facts in new[] { state, reference[cut] })
        {
            var graph = facts.Graphs["master"];
            if (cut == 2)
            {
                Assert.Empty(graph.Entities);
                Assert.Equal(2, graph.Conflicts.Count);
                continue;
            }
            var node = Assert.Single(graph.Entities.Values);
            var source = cut == 1 ? a : b;
            Assert.Equal(source.Fields["k"], node.Props["d:w/prop:k"]);
            Assert.Equal(source.Fields["g"], node.Props["d:w/prop:g"]);
            Assert.Empty(graph.Conflicts);
        }
    }

    [Fact]
    public void A_link_does_not_merge_an_unrelated_key_that_contains_the_separator()
    {
        var a = new IdentityKey("d", ["A\u001fB", "C"]);
        var b = new IdentityKey("d", ["A", "B\u001fC"]);
        var other = new IdentityKey("u", ["D"]);
        var identities = new Identities("lab", [new LinkFact(a, other)]);
        Assert.Equal(identities.IdOf(a), identities.IdOf(other));
        Assert.NotEqual(identities.IdOf(a), identities.IdOf(b));
        Assert.Equal(Identities.Allocate("lab", b), identities.IdOf(b));
    }

    [Fact]
    public void An_overflow_in_the_group_does_not_change_the_join()
    {
        var catalog = EngineRun.Load(Worlds.Files("join"));
        using var engine = new Engine(catalog, catalog.Spaces.Keys.Single());
        var left = Row("a", "A", "G", long.MaxValue);
        var right = Row("b", "B", "G", 1);
        EngineRun.Ingest(engine, [left], 1);
        EngineRun.Ingest(engine, [right], 2);
        var node = Assert.Single(engine.Master.State.Entities);
        Assert.Equal(Value.Integer(long.MaxValue), node.Props.Get("d:w/prop:c"));
        Assert.Throws<OverflowException>(() => EngineRun.Ingest(engine, [right], 3));
        Assert.Equal(node, Assert.Single(engine.Master.State.Entities));
        EngineRun.Ingest(engine, [left with { Weight = -left.Weight }], 4);
        Assert.Empty(engine.Master.State.Entities);
    }

    [Theory]
    [InlineData(true, false)] [InlineData(false, false)]
    [InlineData(true, true)] [InlineData(false, true)]
    public void A_rejected_join_input_does_not_support_a_match(bool siblingFirst, bool alreadyMatched)
    {
        var catalog = EngineRun.Load(Worlds.Files("join"));
        using var engine = new Engine(catalog, catalog.Spaces.Keys.Single());
        var full = Row("a", "old", "G", long.MaxValue);
        var extra = full with { Weight = 1 };
        var sibling = Row("a", "other", alreadyMatched ? "H" : "G", 1);
        EngineRun.Ingest(engine, [full], 1);
        if (alreadyMatched) EngineRun.Ingest(engine, [Row("b", "B", "H", 1)], 2);
        Assert.Throws<OverflowException>(() => EngineRun.Ingest(engine, siblingFirst ? [sibling, extra] : [extra, sibling], 3));
        Assert.Empty(engine.Master.State.Entities);
        Assert.Equal(0, engine.Master.Head);
        EngineRun.Ingest(engine, [Row("b", "B", "G", 1)], 4);
        var node = Assert.Single(engine.Master.State.Entities);
        Assert.Equal("old+B", node.Props.Text("d:w/prop:k"));
        Assert.Equal(Value.Integer(long.MaxValue), node.Props.Get("d:w/prop:c"));
        EngineRun.Ingest(engine, [full with { Weight = -full.Weight }], 5);
        Assert.Empty(engine.Master.State.Entities);
    }
}
