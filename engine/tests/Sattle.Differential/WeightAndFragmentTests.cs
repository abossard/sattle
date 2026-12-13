using System.Collections.Immutable;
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
    [InlineData("self-join", 46341)]
    [InlineData("distinct", 2)]
    public void A_rejected_batch_leaves_no_weight_for_the_next_row(string world, int rows)
    {
        var catalog = EngineRun.Load(Worlds.Files(world));
        using var engine = new Engine(catalog, catalog.Spaces.Keys.Single());
        var item = Row("a", "K", "group", 1);
        var first = world == "distinct" ? item with { Weight = long.MaxValue } : item;
        Assert.Throws<OverflowException>(() => EngineRun.Ingest(engine, [first, .. Enumerable.Repeat(item, rows - 1)], 1));
        Assert.Empty(engine.Master.State.Entities);
        Assert.Equal(0, engine.Master.Head);
        EngineRun.Ingest(engine, [item], 2);
        Assert.Equal(Value.Integer(1), Assert.Single(engine.Master.State.Entities).Props.Get("d:w/prop:c"));
    }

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
    [InlineData(false, 10)] [InlineData(true, 10)] [InlineData(true, 99)]
    public void A_signed_window_replacement_cancels_only_the_matching_value(bool stored, int withdrawn)
    {
        var catalog = EngineRun.Load(Worlds.Files("window-late-revise").Select(file =>
        {
            if (file.Path != "w.ingest.gkql.json") return file;
            var doc = JsonNode.Parse(file.Text)!;
            var verbs = doc["verbs"]!.AsArray();
            verbs.RemoveAt(2);
            verbs[2]!["target"]!["nodes"]![0]!["props"] = JsonNode.Parse("""{"k":{"ref":"k"},"total":{"ref":"n"}}""");
            doc["wires"]!.AsArray().RemoveAt(2);
            doc["wires"]![1]!["to"] = "observed_1";
            return file with { Text = doc.ToJsonString() };
        }));
        RowInput Point(int n, long weight) => new("a", Logs.Row(("k", Value.Text("k")), ("g", Value.Text("g")),
            ("n", Value.Integer(n)), ("t", Value.Instant(Logs.Origin))), weight);
        foreach (var split in new[] { false, true })
        {
            using var engine = new Engine(catalog, catalog.Spaces.Keys.Single());
            var seq = 0;
            if (stored) EngineRun.Ingest(engine, [Point(10, 1)], ++seq);
            if (split)
            {
                EngineRun.Ingest(engine, [Point(20, 1)], ++seq);
                EngineRun.Ingest(engine, [Point(withdrawn, -1)], ++seq);
            }
            else EngineRun.Ingest(engine, [Point(20, 1), Point(withdrawn, -1)], ++seq);
            if (!stored) EngineRun.Ingest(engine, [Point(10, 1)], ++seq);
            var facts = EngineRun.FactsOf(engine).Graphs["master"];
            if (withdrawn == 99)
            {
                Assert.Empty(facts.Windows);
                Assert.Single(facts.Conflicts);
            }
            else
            {
                Assert.Equal(20m, Assert.Single(facts.Windows).Value);
                Assert.Empty(facts.Conflicts);
            }
        }
    }

    [Theory]
    [InlineData("group-count-with-countDistinct", false)] [InlineData("group-count-with-countDistinct", true)]
    [InlineData("group-last-of-one-row", true)]
    public void A_weight_overflow_does_not_commit_a_sibling_group(string world, bool secondary)
    {
        var catalog = EngineRun.Load(Worlds.Files(world));
        using var engine = new Engine(catalog, catalog.Spaces.Keys.Single());
        EngineRun.Ingest(engine, [Row("a", "k1", "G", long.MaxValue)], 1);
        if (secondary) EngineRun.Ingest(engine, [Row("a", "k2", "G", -1)], 2);
        var before = engine.StateDigest();
        var head = engine.Master.Head;
        Assert.Throws<OverflowException>(() => EngineRun.Ingest(engine, [Row("a", "k1", "H", 1), Row("a", "k1", "G", 1)], 3));
        Assert.Equal(before, engine.StateDigest());
        Assert.Equal(head, engine.Master.Head);
        EngineRun.Ingest(engine, [Row("a", "k2", "H", 1)], 4);
        var nodes = engine.Master.State.Entities.ToDictionary(e => e.Props.Text("d:w/prop:g")!);
        if (world == "group-last-of-one-row")
        {
            Assert.Equal("k1", nodes["G"].Props.Text("d:w/prop:v"));
            Assert.Equal("k2", nodes["H"].Props.Text("d:w/prop:v"));
            EngineRun.Ingest(engine, [Row("a", "k1", "G", -long.MaxValue), Row("a", "k2", "G", 1)], 5);
            Assert.Equal("H", Assert.Single(engine.Master.State.Entities).Props.Text("d:w/prop:g"));
            return;
        }
        Assert.Equal(Value.Integer(1), nodes["H"].Props.Get("d:w/prop:c"));
        Assert.Equal(Value.Integer(1), nodes["H"].Props.Get("d:w/prop:v"));
        Assert.Equal(Value.Integer(secondary ? long.MaxValue - 1 : long.MaxValue), nodes["G"].Props.Get("d:w/prop:c"));
        Assert.Equal(Value.Integer(1), nodes["G"].Props.Get("d:w/prop:v"));
        Assert.Empty(engine.Master.Out.Conflicts);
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

    [Theory]
    [InlineData(false, 2L)]
    [InlineData(true, 2L)]
    [InlineData(true, long.MaxValue)]
    public void A_decimal_sum_outside_the_range_cannot_supply_a_required_field(bool required, long copies)
    {
        var catalog = EngineRun.Load(Worlds.Files("group-sum").Select(file => !required ? file :
            file with { Text = file.Text.Replace("\"optional\": true", "\"optional\": false", StringComparison.Ordinal) }));
        using var engine = new Engine(catalog, catalog.Spaces.Keys.Single());
        var row = Row("a", "K", "G", 1);
        row = row with { Fields = row.Fields.SetItem("d", Value.Decimal(decimal.MaxValue)) };
        EngineRun.Ingest(engine, [row], 1);
        var before = Assert.Single(engine.Master.State.Entities);
        Assert.Equal(Value.Decimal(decimal.MaxValue), before.Props.Get("d:w/prop:w"));
        EngineRun.Ingest(engine, [row with { Weight = copies - 1 }], 2);
        Assert.Equal(1, engine.Counters().Overflow);
        if (required) Assert.Empty(engine.Master.State.Entities);
        else Assert.Null(Assert.Single(engine.Master.State.Entities).Props.Get("d:w/prop:w"));
        EngineRun.Ingest(engine, [row with { Weight = 1 - copies }], 3);
        Assert.Equal(before, Assert.Single(engine.Master.State.Entities));
        EngineRun.Ingest(engine, [row with { Weight = -1 }], 4);
        Assert.Empty(engine.Master.State.Entities);
    }

    [Theory]
    [InlineData(1L << 31)]
    [InlineData(1L << 32)]
    public void A_rejected_join_leaves_no_row_for_later_expiry(long weight)
    {
        var catalog = EngineRun.Load(Worlds.Files("join").Select(file =>
        {
            if (file.Path != "w.ingest.gkql.json") return file;
            var doc = JsonNode.Parse(file.Text)!;
            doc["verbs"]!.AsArray().Add(JsonNode.Parse("""{"id":"held","verb":"retain","retain":{"time":"t","age":"60s"}}"""));
            var wires = doc["wires"]!.AsArray();
            wires.Single(w => w!["from"]!.ToString() == "a")!["from"] = "held";
            wires.Add(new JsonObject { ["from"] = "a", ["to"] = "held" });
            return file with { Text = doc.ToJsonString() };
        }));
        using var engine = new Engine(catalog, catalog.Spaces.Keys.Single());
        var sibling = Row("a", "A", "H", 1);
        EngineRun.Ingest(engine, [Row("b", "B", "G", 1L << 32)], 1);
        Assert.Throws<OverflowException>(() => EngineRun.Ingest(engine, [sibling, Row("a", "A", "G", weight)], 2));
        EngineRun.Ingest(engine, [Row("b", "B", "H", 1)], 3);
        engine.Advance(Logs.Origin + Logs.Minute, 4);
        Assert.Equal(0, engine.Master.Head);
        var retry = sibling with { Fields = sibling.Fields.SetItem("t", Value.Instant(Logs.Origin + Logs.Minute)) };
        EngineRun.Ingest(engine, [retry], 5);
        Assert.Equal(Value.Integer(1), Assert.Single(engine.Master.State.Entities).Props.Get("d:w/prop:c"));
        EngineRun.Ingest(engine, [retry with { Weight = -1 }], 6);
        Assert.Empty(engine.Master.State.Entities);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void A_graph_and_a_row_source_join_at_the_same_accepted_cut(bool reverse)
    {
        var catalog = EngineRun.Load([
            new("two.module.gkql.json", """
                {"module":"two","version":"1.0.0","imports":[],
                 "entities":[{"name":"A","properties":[{"name":"k","type":"Text"}]},
                             {"name":"Out","properties":[{"name":"k","type":"Text"},{"name":"n","type":"Integer"}]}],
                 "identities":[{"name":"a","type":"A","components":[{"name":"k","type":"Text"}]},
                               {"name":"out","type":"Out","components":[{"name":"k","type":"Text"}]}],
                 "rows":[{"name":"ARow","fields":[{"name":"k","type":"Text"}]},{"name":"CRow","fields":[{"name":"k","type":"Text"}]}],
                 "space":{"name":"s","sources":[{"name":"a","adapter":"record","rows":"ARow"},{"name":"c","adapter":"record","rows":"CRow"}],
                 "graphs":[{"name":"master","projection":"ingest","master":true,"inputs":{"a":"a"}},
                           {"name":"derived","projection":"derive","inputs":{"master":"master","c":"c"}}]}}
                """),
            new("two.ingest.gkql.json", """
                {"graph":"ingest","ontology":"two","inputs":[{"name":"a","rows":"two.ARow"}],"parameters":[],
                 "verbs":[{"id":"ra","verb":"rows","source":"a"},
                          {"id":"ea","verb":"nodes","rule":"a","target":{"nodes":[{"var":"x","label":"A","id":{"identity":"a","args":[{"ref":"k"}]},"props":{"k":{"ref":"k"}}}]}}],
                 "wires":[{"from":"ra","to":"ea"}]}
                """),
            new("two.derive.gkql.json", """
                {"graph":"derive","ontology":"two","inputs":[{"name":"master","ontology":"two"},{"name":"c","rows":"two.CRow"}],"parameters":[],
                 "verbs":[{"id":"m","verb":"graph-match","graph":"master","pattern":{"nodes":[{"var":"x","label":"A"}]}},
                          {"id":"p","verb":"project","columns":{"ak":{"ref":"x.k"}}},
                          {"id":"rc","verb":"rows","source":"c"},
                          {"id":"j","verb":"join","kind":"inner","on":[{"left":"ak","right":"k"}]},
                          {"id":"g","verb":"summarize","by":{"k":{"ref":"k"}},"aggregates":{"n":{"fn":"count"}}},
                          {"id":"out","verb":"nodes","rule":"o","target":{"nodes":[{"var":"o","label":"Out","id":{"identity":"out","args":[{"ref":"k"}]},"props":{"k":{"ref":"k"},"n":{"ref":"n"}}}]}}],
                 "wires":[{"from":"m","to":"p"},{"from":"p","to":"j","port":"left"},{"from":"rc","to":"j","port":"right"},{"from":"j","to":"g"},{"from":"g","to":"out"}]}
                """),
        ]);
        using var store = new InMemoryGraphStore();
        using var engine = new Engine(catalog, catalog.Spaces.Keys.Single(), new EngineOptions { StoreFactory = _ => store });
        var derived = engine.Graph("derived");
        Batch Input(string source, string key, long weight)
        {
            using var writer = new RowWriter(engine.RowLayout(source), engine.Interner);
            writer.Begin(weight);
            writer.Text("k", key);
            return writer.Build()!;
        }
        var first = reverse ? "a" : "c";
        var second = reverse ? "c" : "a";
        engine.Ingest(first, Input(first, "k1", reverse ? 1 : long.MaxValue), 1);
        engine.Ingest(second, Input(second, "k1", reverse ? long.MaxValue : 1), 2);
        Assert.Equal(Value.Integer(long.MaxValue), Assert.Single(derived.State.Entities).Props.Get("d:two/prop:n"));
        var before = engine.StateDigest();
        void Submit(string key, long weight, long seq)
        {
            var a = new EngineInput.Rows("a", Input("a", "k2", weight), seq);
            var c = new EngineInput.Rows("c", Input("c", key, weight), seq);
            engine.IngestGroup(new EngineInput.Group(reverse ? [a, c] : [c, a], Logs.Origin));
        }
        Assert.Throws<OverflowException>(() => Submit("k1", 1, 3));
        Assert.Equal(before, engine.StateDigest());
        Assert.Equal(long.MinValue, engine.LogicalTime);
        foreach (var graph in engine.Graphs) Assert.Single(store.Follow(graph.Key, 0));
        Submit("k2", 1, 4);
        Assert.Equal(2, derived.State.EntityCount);
        Assert.Equal(2, Assert.Single(store.Follow(derived.Key, 1)).Patch.To);
        Submit("k2", -1, 5);
        Assert.Equal(before, engine.StateDigest());
        Assert.Equal([1L, 2L, 3L], store.Follow(derived.Key, 0).Select(p => p.Patch.To));
        engine.Ingest("a", Input("a", "k1", -1), 6);
        Assert.Empty(derived.State.Entities);
    }

    [Theory]
    [InlineData(1, false, false)] [InlineData(1, false, true)]
    [InlineData(4, false, false)] [InlineData(4, false, true)]
    [InlineData(8, true, false)] [InlineData(8, true, true)]
    public void Unit_rows_that_overflow_a_derived_join_leave_both_histories_unchanged(int joins, bool linear, bool advance)
    {
        var right = linear ? 205 : 100;
        var catalog = EngineRun.Load(Worlds.Files("match-nodes").Select(file =>
        {
            if (advance && file.Path == "w.base.ingest.gkql.json")
            {
                var ingest = JsonNode.Parse(file.Text)!;
                var output = ingest["verbs"]![4]!.DeepClone();
                output["id"] = "fromClose";
                var props = output["target"]!["nodes"]![0]!["props"]!;
                props["g"] = new JsonObject { ["lit"] = "x" };
                props["n"] = new JsonObject { ["lit"] = 0 };
                ingest["verbs"]!.AsArray().Add(output);
                ingest["wires"]!.AsArray().Add(new JsonObject { ["from"] = "item_2", ["to"] = "fromClose" });
                return file with { Text = ingest.ToJsonString() };
            }
            if (file.Path != "w.view.v.gkql.json") return file;
            var doc = JsonNode.Parse(file.Text)!;
            var verbs = doc["verbs"]!.AsArray();
            var wires = doc["wires"]!.AsArray();
            wires.RemoveAt(1);
            foreach (var side in new[] { "a", "b" })
            {
                var prefix = joins == 1 ? "a" : side;
                verbs.Add(JsonNode.Parse($$$"""{"id":"{{{side}}}","verb":"where","condition":{"fn":"startswith","args":[{"ref":"k"},{"lit":"{{{prefix}}}"}]}}"""));
                wires.Add(new JsonObject { ["from"] = "copy_2", ["to"] = side });
            }
            for (var i = 0; i < joins; i++)
            {
                foreach (var side in new[] { "a", "b" })
                {
                    var column = side + i;
                    var from = i == 0 || linear && side == "b" ? side : "j" + (i - 1);
                    var field = i == 0 || linear && side == "b" ? "g" : "a" + (i - 1);
                    verbs.Add(new JsonObject { ["id"] = column, ["verb"] = "project",
                        ["columns"] = new JsonObject { [column] = new JsonObject { ["ref"] = field } } });
                    wires.Add(new JsonObject { ["from"] = from, ["to"] = column });
                    wires.Add(new JsonObject { ["from"] = column, ["to"] = "j" + i, ["port"] = side == "a" ? "left" : "right" });
                }
                verbs.Add(JsonNode.Parse($$$"""{"id":"j{{{i}}}","verb":"join","kind":"inner","on":[{"left":"a{{{i}}}","right":"b{{{i}}}"}]}"""));
            }
            var last = joins - 1;
            verbs.Add(JsonNode.Parse($$$$"""{"id":"count","verb":"summarize","by":{"k":{"ref":"a{{{{last}}}}"},"g":{"ref":"a{{{{last}}}}"}},"aggregates":{"n":{"fn":"count"}}}"""));
            wires.Add(new JsonObject { ["from"] = "j" + last, ["to"] = "count" });
            wires.Add(new JsonObject { ["from"] = "count", ["to"] = "emit_1" });
            return file with { Text = doc.ToJsonString() };
        }));
        using var store = new InMemoryGraphStore();
        using var engine = new Engine(catalog, catalog.Spaces.Keys.Single(), new EngineOptions { StoreFactory = _ => store });
        var view = engine.Graph("view");
        if (joins == 1)
        {
            var batch = Enumerable.Range(0, 33000).Select(i => Row(advance ? "b" : "a", "a" + i, "x", 1)).ToImmutableArray();
            if (advance) EngineRun.Ingest(engine, batch, 1);
            var digest = engine.StateDigest();
            if (advance) Assert.Throws<OverflowException>(() => engine.Advance(Logs.Origin + Logs.Minute, 2));
            else Assert.Throws<OverflowException>(() => EngineRun.Ingest(engine, batch, 1));
            Assert.Equal(long.MinValue, engine.LogicalTime);
            Assert.Equal(digest, engine.StateDigest());
            foreach (var graph in engine.Graphs)
            {
                Assert.Equal(0, graph.Head);
                Assert.Empty(store.Follow(graph.Key, 0));
            }
            if (advance)
            {
                EngineRun.Ingest(engine, [.. batch.Skip(1).Select(r => r with { Weight = -1 })], 3);
                engine.Advance(Logs.Origin + Logs.Minute, 4);
            }
            else EngineRun.Ingest(engine, [batch[0]], 3);
            Assert.Equal(Value.Integer(1), Assert.Single(view.State.Entities).Props.Get("d:w.view/prop:n"));
            return;
        }
        EngineRun.Ingest(engine, [.. Enumerable.Range(0, right).Select(i => Row("a", "bx" + i, "x", 1)), Row("a", "by", "y", 1)], 1);
        EngineRun.Ingest(engine, [Row("a", "ax1", "x", 1)], 2);
        EngineRun.Ingest(engine, [Row("a", "ax2", "x", 1)], 3);
        Assert.Equal(Value.Integer(linear ? 2 * BigInteger.Pow(right, 8) : BigInteger.Pow(200, 8)), Assert.Single(view.State.Entities).Props.Get("d:w.view/prop:n"));
        if (advance) EngineRun.Ingest(engine, [Row("b", "ax3", "x", 1)], 4);
        var before = engine.StateDigest();
        var retry = Row("a", "ay1", "y", 1);
        if (advance)
        {
            Assert.Throws<OverflowException>(() => engine.Advance(Logs.Origin + Logs.Minute, 5));
            Assert.Equal(long.MinValue, engine.LogicalTime);
        }
        else Assert.Throws<OverflowException>(() => EngineRun.Ingest(engine, [Row("a", "ax3", "x", 1), retry], 4));
        Assert.Equal(before, engine.StateDigest());
        Assert.Empty(store.Follow(engine.Master.Key, 3));
        Assert.Empty(store.Follow(view.Key, 2));
        if (advance) EngineRun.Ingest(engine, [Row("b", "ax3", "x", -1)], 6);
        EngineRun.Ingest(engine, [Row("a", "ay2", "y", 1)], 7);
        foreach (var (weight, seq) in new[] { (1, 8), (-1, 9) })
        {
            EngineRun.Ingest(engine, [retry with { Weight = weight }], seq);
            var y = view.State.Entities.Single(e => e.Props.Text("d:w.view/prop:g") == "y");
            Assert.Equal(Value.Integer(weight > 0 ? (linear ? 2 : 256) : 1), y.Props.Get("d:w.view/prop:n"));
        }
    }
}
