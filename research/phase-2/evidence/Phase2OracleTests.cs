// Copy into tests/Sattle.Differential in a disposable engine export.
// These checks pin observations, including known limitations. A correction can make them fail.
using System.Text.Json;
using System.Text.Json.Nodes;
using Sattle.Core;
using Sattle.Reference;
using Sattle.Runtime;

namespace Sattle.Differential;

public class Phase2OracleTests
{
    // Expected answers for the one-key "conflicting-fragments" fixture use only raw inputs.
    // Atom 1 creates K. Atoms 2 and 3 extend K. Only singleton sets of values are visible.
    sealed record Atom(string Source, string Group, int Number);
    static readonly Atom[] Atoms = [new("a", "G", 1), new("b", "H", 2), new("b", "G", 3)];
    sealed record Visible(string? Group, int? Number);
    static (Visible? Node, string[] Disputes) Recompute(Atom[] live)
    {
        if (!live.Any(a => a.Source == "a")) return (null, []);
        var groups = live.Select(a => a.Group).Distinct().Order().ToArray();
        var numbers = live.Where(a => a.Source == "b").Select(a => a.Number).Distinct().Order().ToArray();
        var disputes = new List<string>();
        if (groups.Length > 1) disputes.Add("g : " + string.Join(" | ", groups));
        if (numbers.Length > 1) disputes.Add("n : " + string.Join(" | ", numbers));
        return (new Visible(groups.Length == 1 ? groups[0] : null, numbers.Length == 1 ? numbers[0] : null), disputes.ToArray());
    }

    static IEnumerable<int[]> Orders(int[] prefix)
    {
        if (prefix.Length == 6) yield return prefix;
        for (int i = 1; i <= 3; i++)
            if (!prefix.Contains(-i))
                foreach (var next in Orders([.. prefix, prefix.Contains(i) ? -i : i])) yield return next;
    }

    // Fixture adapters only. Neither digest generation, type checking nor reference
    // materialization determines which row or which properties the oracle expects.
    static RowInput Row(string k, string g, long n, decimal d = 0, long t = 0, string source = "a") =>
        new(source, Logs.Row(("k", Value.Text(k)), ("g", Value.Text(g)), ("n", Value.Integer(n)),
            ("d", Value.Decimal(d)), ("t", Value.Instant(t))), 1);
    static RowInput Convert(Atom a) => Row("K", a.Group, a.Number, source: a.Source);
    const string P = "d:w/prop:";
    static Visible Read(string type, IEnumerable<KeyValuePair<string,Value>> fields)
    {
        Assert.Equal("d:w/entity:E", type);
        var p = fields.ToDictionary();
        Assert.Equal("K", Assert.IsType<TextValue>(p[P+"k"]).S);
        string? g = p.TryGetValue(P+"g", out var group) ? Assert.IsType<TextValue>(group).S : null;
        int? n = p.TryGetValue(P+"n", out var number) ? (int)Assert.IsType<IntegerValue>(number).N : null;
        Assert.Equal(1 + (g == null ? 0 : 1) + (n == null ? 0 : 1), p.Count);
        return new(g, n);
    }
    static Visible? ReadEdit(Element? e, string id)
    {
        if (e is null) return null;
        var node = Assert.IsType<Entity>(e);
        Assert.Equal(id, node.Id);
        return Read(node.Type, node.Props.Items);
    }

    [Fact]
    public void AllOrdersAndLegalPartitions()
    {
        var catalog = EngineRun.Load(Worlds.Files("conflicting-fragments"));
        var space = catalog.Spaces.Keys.Single();
        // Opaque ID checked for constancy, not for agreement with a particular hash.
        string? id = null;
        var fresh = new Dictionary<int, GraphFacts>();
        int orders = 0, schedules = 0, cuts = 0, edits = 0, disputed = 0;
        foreach (var order in Orders([]))
        {
            orders++;
            var rows = order.Select(i => Convert(Atoms[Math.Abs(i)-1]) with { Weight = Math.Sign(i) }).ToArray();
            var reference = ReferenceEvaluator.Prefixes(catalog, space, rows).ToArray();
            int mandatory = 0;
            for (int i = 0; i < 5; i++)
                if (rows[i].Source != rows[i+1].Source) mandatory |= 1 << i;
            for (int mask = 0; mask < 32; mask++)
            {
                if ((mandatory & mask) != mandatory) continue;
                schedules++;
                using var engine = new Engine(catalog, space);
                Visible? replica = null;
                long revision = 0;
                engine.Committed += commit =>
                {
                    if (commit.Patch is not { } patch) return;
                    Assert.Equal("master", patch.GraphId);
                    Assert.Equal(revision, patch.From);
                    Assert.Equal(++revision, patch.To);
                    var edit = Assert.Single(patch.Edits);
                    Assert.Equal(id ??= edit.Key.Id, edit.Key.Id);
                    Assert.Equal(replica, ReadEdit(edit.Before, id));
                    replica = ReadEdit(edit.After, id);
                    edits++;
                };
                int start = 0;
                for (int end = 1; end <= 6; end++)
                {
                    if (end != 6 && (mask & (1 << (end-1))) == 0) continue;
                    cuts++;
                    EngineRun.Ingest(engine, [.. rows[start..end]], end);
                    start = end;
                    // Recompute from the prefix, independently of previously observed cuts.
                    var prefix = order.Take(end).ToArray();
                    var active = prefix.Where(i => i > 0 && !prefix.Contains(-i)).Order().ToArray();
                    var live = active.Select(i => Atoms[i-1]).ToArray();
                    var want = Recompute(live);
                    if (want.Disputes.Length > 0) disputed++;
                    Assert.Equal(want.Node, replica);
                    Assert.Equal(engine.Master.Head, revision);
                    // One brand-new engine per distinct input set, in canonical order.
                    int key = active.Sum(i => 1 << (i-1));
                    if (!fresh.ContainsKey(key))
                        fresh.Add(key, EngineRun.Final(catalog, live.Select(Convert).ToArray(), Chunking.Largest).Graphs["master"]);
                    foreach (var actual in new[] { fresh[key], reference[end].Graphs["master"], EngineRun.FactsOf(engine).Graphs["master"] })
                    {
                        Assert.Empty(actual.Rels);
                        Assert.Empty(actual.Windows);
                        var node = actual.Entities.Values.SingleOrDefault();
                        if (node != null) Assert.Equal(id, node.Id);
                        Assert.Equal(want.Node, node == null ? null : Read(node.Type, node.Props));
                        Assert.Equal(want.Disputes.Select(s => $"property {id} {P}{s}"), actual.Conflicts.Order(StringComparer.Ordinal));
                    }
                }
            }
        }
        Assert.Equal((90, 564, 2550, 8, 1136, 244), (orders, schedules, cuts, fresh.Count, edits, disputed));
        Console.WriteLine($"orders={orders} schedules={schedules} cuts={cuts} rebuilds={fresh.Count} edits={edits} disputedCuts={disputed}");
    }

    [Fact]
    public void OneSpaceCanSplitOneWinner()
    {
        var files = Worlds.Files("group-last-of-one-row");
        var edited = files.Select(f => f with { Text = f.Text.Replace(
            """{"ref": "n"}, {"ref": "k"}""", """{"ref":"n"}, {"ref": "k"}""") }).ToArray();
        var (before, after) = Assert.Single(files.Zip(edited), x => x.First.Text != x.Second.Text);
        Assert.Equal(1, before.Text.Length - after.Text.Length);
        Assert.True(JsonElement.DeepEquals(JsonElement.Parse(before.Text), JsonElement.Parse(after.Text)));
        var a = Row("A","G",1,2);
        var b = Row("B","G",1,1);
        foreach (var changed in new[] { false, true })
        {
            var catalog = EngineRun.Load(changed ? edited : files);
            foreach (Input[] log in new Input[][] { [a,b], [b,a] })
            {
                var reference = ReferenceEvaluator.Prefixes(catalog, catalog.Spaces.Keys.Single(), log).ToArray();
                foreach (var batches in new[] { Chunking.OneByOne, Chunking.Largest })
                foreach (var (n, facts) in EngineRun.States(catalog, log, batches).Skip(1))
                foreach (var result in new[] { facts, reference[n] })
                {
                    var props = Assert.Single(result.Graphs["master"].Entities.Values).Props;
                    var answer = (Assert.IsType<TextValue>(props[P+"v"]).S, Assert.IsType<DecimalValue>(props[P+"w"]).Q);
                    // Whichever way a tie is broken, the pair must occur in one input row.
                    var legal = log.Take(n).Select(i => i == a ? ("A",2m) : ("B",1m)).ToArray();
                    var broken = changed && n == 2;
                    Assert.Equal(!broken, legal.Contains(answer));
                    Assert.Equal(broken ? ("B",2m) : n == 2 ? ("A",2m) : legal.Single(), answer);
                }
            }
        }
        Console.WriteLine("same JSON, same two rows, both evaluators: (A,2) becomes absent combination (B,2)");
    }

    [Fact]
    public void MixedKindsCannotReachThisCheckedConflict()
    {
        // Review challenge. Can the same printed "7" conceal two typed alternatives?
        var files = Worlds.Files("conflicting-fragments").Select(f => {
            var doc = JsonNode.Parse(f.Text)!;
            if (f.Path == "w.module.gkql.json")
                doc["entities"]![0]!["properties"]![1]!["type"] = "Any";
            if (f.Path == "w.ingest.gkql.json")
            {
                var verbs = doc["verbs"]!;
                verbs[1]!["target"]!["nodes"]![0]!["props"]!["g"] = new JsonObject { ["lit"] = "7" };
                verbs[3]!["target"]!["nodes"]![0]!["props"]!["g"] = new JsonObject { ["lit"] = 7 };
            }
            return f with { Text = doc.ToJsonString() };
        }).ToArray();
        var refusal = Assert.Throws<InvalidOperationException>(() => EngineRun.Load(files));
        Assert.Contains("property g expects Text, found Integer", refusal.Message);
    }

    [Fact]
    public void MinimumIntegerIsAValidMinimum()
    {
        var files = Worlds.Files("group-last-of-one-row").Select(f =>
            f with { Text = f.Text.Replace("arg_max", "arg_min") });
        var catalog = EngineRun.Load(files);
        Input[] log = [Row("a","G",long.MinValue,1), Row("b","G",1,2)];
        static string Winner(SpaceFacts result) =>
            Assert.IsType<TextValue>(Assert.Single(result.Graphs["master"].Entities.Values).Props[P+"v"]).S;
        var reference = ReferenceEvaluator.Evaluate(catalog, catalog.Spaces.Keys.Single(), log);
        Assert.Equal("a", Winner(reference));
        Assert.Equal("b", Winner(EngineRun.Final(catalog, log, Chunking.OneByOne)));
    }

    [Fact]
    public void WithdrawalAtAndBeyondThePortBoundary()
    {
        const long second = 1_000_000_000;
        var catalog = EngineRun.Load(Worlds.Files("window-late-revise"));
        var old = Row("K", "G", 2, t: second);
        var replacement = Row("K", "G", 3, t: 2*second);
        var finish = new AdvanceInput(182*second);
        static (decimal Count, decimal Total) Observe(SpaceFacts result)
        {
            Assert.Equal(182_000_000_000L, result.Frontier);
            var graph = result.Graphs["master"];
            var id = Assert.Single(graph.Entities.Values).Id;
            Assert.Equal(2, graph.Windows.Count);
            return (graph.Windows[new(id, P+"hits", 0)], graph.Windows[new(id, P+"total", 0)]);
        }
        // Same signed rows and final clock. Only the clock at the correction changes.
        foreach (long lag in new long[] { 0, 1 })
        {
            Input[] log = [new AdvanceInput(second), old, new AdvanceInput(181*second + lag),
                old with { Weight = -1 }, replacement, finish];
            Input[] accepted = lag == 0 ? [replacement, finish] : [old, replacement, finish];
            var raw = Observe(EngineRun.Final(catalog, [replacement, finish], Chunking.Largest));
            var rebuilt = Observe(EngineRun.Final(catalog, accepted, Chunking.Largest));
            Assert.Equal((1m,3m), raw);
            Assert.Equal(lag == 0 ? raw : (2m,5m), rebuilt);
            Assert.Equal(rebuilt, Observe(ReferenceEvaluator.Evaluate(catalog, catalog.Spaces.Keys.Single(), log)));
            foreach (var batches in new[] { Chunking.OneByOne, Chunking.Largest, Chunking.Reversed })
                Assert.Equal(rebuilt, Observe(EngineRun.Final(catalog, log, batches)));
            Console.WriteLine($"lag past 181s={lag}ns, accepted={rebuilt}, current input={raw}");
        }
    }
}
