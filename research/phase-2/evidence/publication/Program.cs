using System.Text.Json.Nodes;
using Sattle.Gkql;
using Sattle.Language;
using Sattle.Runtime;

// Two distinct receipts for a key can both support the same Item. All Items support one Summary.
SourceFile[] files = [
    new("t.base.module.gkql.json", """
        {"module":"t.base","version":"1.0.0","imports":[],
         "entities":[{"name":"Item","properties":[{"name":"key","type":"Text"}]}],
         "identities":[{"name":"item","type":"Item","components":[{"name":"key","type":"Text"}]}],
         "rows":[{"name":"ItemRow","fields":[{"name":"key","type":"Text"},{"name":"receipt","type":"Text"}]}]}
        """),
    new("t.base.ingest.gkql.json", """
        {"graph":"ingest","ontology":"t.base","inputs":[{"name":"items","rows":"t.base.ItemRow"}],"parameters":[],
         "verbs":[{"id":"rows","verb":"rows","source":"items"},
                  {"id":"item","verb":"nodes","rule":"observed","target":{"nodes":[{"var":"i","label":"Item",
                       "id":{"identity":"item","args":[{"ref":"key"}]},"props":{"key":{"ref":"key"}}}]}}],
         "wires":[{"from":"rows","to":"item"}]}
        """),
    new("t.view.module.gkql.json", """
        {"module":"t.view","version":"1.0.0","imports":[{"module":"t.base","alias":"base","version":"1.0.0","digest":null}],
         "entities":[{"name":"Summary","properties":[{"name":"name","type":"Text"}]}],
         "identities":[{"name":"summary","type":"Summary","components":[{"name":"name","type":"Text"}]}]}
        """),
    new("t.view.roll.gkql.json", """
        {"graph":"roll","ontology":"t.view","inputs":[{"name":"master","ontology":"t.base"}],"parameters":[],
         "verbs":[{"id":"items","verb":"graph-match","graph":"master","pattern":{"nodes":[{"var":"i","label":"Item"}]}},
                  {"id":"roll","verb":"nodes","target":{"nodes":[{"var":"x","label":"Summary",
                       "id":{"identity":"summary","args":[{"lit":"all"}]},"props":{"name":{"lit":"all"}}}]}}],
         "wires":[{"from":"items","to":"roll"}]}
        """),
    new("t.space.module.gkql.json", """
        {"module":"t.space","version":"1.0.0","imports":[{"module":"t.base","alias":"base","version":"1.0.0","digest":null},
                                                        {"module":"t.view","alias":"v","version":"1.0.0","digest":null}],
         "space":{"name":"s","sources":[{"name":"items","adapter":"record","rows":"base.ItemRow"}],
          "graphs":[{"name":"master","projection":"base.ingest","master":true,"inputs":{"items":"items"}},
                    {"name":"rolled","projection":"v.roll","inputs":{"master":"master"}}]}}
        """)
];
var options = new HostOptions { Projections = new GkqlSource() };
static void Feed(SpaceHost h, long seq, params (string Key, string Receipt, long Weight)[] rows) {
    var writer = new RowWriter(h.RowLayout("items"), h.Interner);
    foreach (var (key, receipt, weight) in rows) {
        writer.Begin(weight);
        writer.Text("key", key);
        writer.Text("receipt", receipt);
    }
    h.Ingest("items", writer.Build()!, seq);
}

static void Check(bool ok, string detail) {
    if (!ok) throw new InvalidOperationException(detail);
}
static string Id(JsonNode? item) => item!["id"]!["value"]!.ToString();
static JsonArray Items(SpaceHost h) => h.Snapshot("master", null)["extent"]!["entities"]!.AsArray();
static string Key(JsonNode? item) => item!["properties"]![0]!["value"]!["value"]!.ToString();
static string Target(SpaceHost h) => Id(h.Snapshot("rolled", null)["extent"]!["entities"]!.AsArray().Single());
static string[] Sources(JsonNode result) => result["sources"]!.AsArray().Select(s => s!["element"]!.ToString()).ToArray();
static string[] Events(SpaceHost h, long? after, params string[] graphs) {
    var sub = h.Subscribe(graphs, false, after);
    var messages = new List<string>();
    while (sub.Messages.Reader.TryRead(out var line)) messages.Add(line);
    h.Unsubscribe(sub);
    return messages.ToArray();
}
static string Public(SpaceHost h) {
    var lineage = new LineageReader(h.Engine);
    return string.Join("\n", new[] { h.StateDigest(), h.SpaceInfo().ToJsonString() }
        .Concat(Events(h, null, "master", "rolled")).Concat(Events(h, 0))
        .Concat(new[] { "master", "rolled" }.SelectMany(g => lineage.AllForward(g).Concat(lineage.AllReverse(g))).Select(j => j.ToJsonString())));
}

// The receipt field is present at Ingest, but omitted in the element. Same public history, different future.
foreach (var sqlite in new[] { false, true })
foreach (var verify in new[] { false, true }) {
    var db = $"probe-{Guid.NewGuid():N}.db";
    using var memory = new InMemoryGraphStore();
    IDurableStore Open() => sqlite ? new SqliteGraphStore(db) : memory;
    string saved, expected;
    using (var store = Open())
    using (var x = SpaceHost.OpenDurable(store, files, options))
    using (var y = new SpaceHost(files, options))
    using (var uninterrupted = new SpaceHost(files, options)) {
        foreach (var h in new[] { x, y, uninterrupted }) {
            Feed(h, 1, ("1","A",1), ("2","A",1));
            var before = h.StateDigest();
            Feed(h, 2, (h == y ? "2" : "1","B",1));
            Check(h.Seq == 2 && h.StateDigest() == before, "support changed seq/digest");
        }
        saved = Public(x);
        Check(saved == Public(y) && saved == Public(uninterrupted), "public prefixes differed");
        var input = x.Lineage("master", Id(Items(x)[0]));
        Check(input["complete"]!.GetValue<bool>() && Sources(input).Length == 0 && input["inputs"]![0]!.ToString() == "ItemRow", "master lineage");
        x.Seal();
        foreach (var h in new[] { x, y, uninterrupted }) Feed(h, 3, ("1","A",-1));
        Check(Items(x).Select(Key).Order().SequenceEqual(["1","2"]) && Items(y).Select(Key).SequenceEqual(["2"]), "withdrawal");
        Check(x.Seq == 2 && y.Seq == 3 && x.Head("rolled") == 1 && y.Head("rolled") == 1, "after withdrawal");
        expected = Public(uninterrupted);
        Check(Public(x) == expected, "uninterrupted control");
    }
    using var reopened = Open();
    using var restored = SpaceHost.OpenDurable(reopened, null, options with { VerifyJournal = verify });
    var restart = restored.Restart!;
    Check(restart.FromSeal == !verify && restart.SealChecked == verify && restart.EntriesReplayed == (verify ? 3 : 1), "recovery path");
    Check(Public(restored) == expected, "recovered output");
    Feed(restored, 4, ("1","B",-1));
    Check(Items(restored).Select(Key).SequenceEqual(["2"]) && restored.Seq == 3, "support after recovery");
    Console.WriteLine($"sqlite={sqlite} support A1+A2, then B1 vs B2: public prefixes equal; -A1 gives {{1,2}} vs {{2}}. fromSeal={restart.FromSeal} replayed={restart.EntriesReplayed} verifiedSeal={restart.SealChecked}; -B1 after restart gives {{2}}");
}

foreach (var limit in new[] { 1, 500 }) {
    // Arrange the keys by the IDs the producer will use as cursors. No assumptions about its hash.
    using var seed = new SpaceHost(files, options);
    Feed(seed, 1, Enumerable.Range(0, limit + 3).Select(k => (k.ToString(), "A", 1L)).ToArray());
    var rows = Items(seed).OrderBy(Id, StringComparer.Ordinal).ToArray();
    var ids = rows.Select(Id).ToArray();
    var keys = rows.Select(Key).ToArray();
    var before = ids[1..^1];
    string[] after = [ids[0], ..ids[2..^2], ids[^1]];
    using var h = new SpaceHost(files, options);
    Feed(h, 1, keys[1..^1].Select(k => (k, "A", 1L)).ToArray());
    var target = Target(h);
    var old = h.Lineage("rolled", target, limit + 1);
    var page1 = h.Lineage("rolled", target, limit);
    var cursor = page1["next"]!.ToString();
    var stable = h.Lineage("rolled", target, limit, cursor);
    Check(Sources(old).SequenceEqual(before) && Sources(page1).Concat(Sources(stable)).SequenceEqual(before), "stable paging");
    var firstCut = h.Seq;
    var firstSummary = h.Snapshot("rolled", null);
    var firstItems = Items(h);
    Feed(h, 2, (keys[1],"A",-1), (keys[^2],"A",-1), (keys[0],"A",1), (keys[^1],"A",1));
    var fresh = h.Lineage("rolled", target, limit + 1);
    var page2 = h.Lineage("rolled", target, limit, cursor);
    var mixed = Sources(page1).Concat(Sources(page2)).ToArray();
    Check(h.Head("master") == 2 && h.Head("rolled") == 1 && JsonNode.DeepEquals(firstSummary, h.Snapshot("rolled", null)), "revision scope");
    Check(Sources(fresh).SequenceEqual(after) && Items(h).Select(Id).Order(StringComparer.Ordinal).SequenceEqual(after), "support after");
    Check(page1["complete"]!.GetValue<bool>() && page2["complete"]!.GetValue<bool>() && page2["next"] is null
        && page1["sourceCount"]!.ToString() == mixed.Length.ToString() && page2["sourceCount"]!.ToString() == mixed.Length.ToString()
        && mixed.Distinct().Count() == limit + 1 && !mixed.SequenceEqual(before) && !mixed.SequenceEqual(after), "mixed page counterexample");
    var stream = Events(h, firstCut);
    Check(firstCut == 2 && h.Seq == 3 && Events(h, firstCut, "rolled").Length == 0, "stream scope");
    var patch = JsonNode.Parse(stream.Single())!["patch"]!;
    var replica = firstItems.ToDictionary(Id);
    Check(patch["from"]!["revision"]!["value"]!.ToString() == "1" && patch["to"]!["revision"]!["value"]!.ToString() == "2", "patch revisions");
    foreach (var edit in patch["edits"]!.AsArray()) {
        var id = Id(edit);
        Check(JsonNode.DeepEquals(replica.GetValueOrDefault(id), edit!["before"]), "patch before");
        if (edit["after"] is null) replica.Remove(id); else replica[id] = edit["after"];
    }
    Check(replica.Keys.Order(StringComparer.Ordinal).SequenceEqual(after) && Items(h).All(item => JsonNode.DeepEquals(replica[Id(item)],item)), "patch after");
    Console.WriteLine($"page={limit}, master 1→2 replayed, rolled 1→1 no event, seq 2→3; {mixed.Length} distinct of {mixed.Length}, complete, neither cut");
    if (limit == 1) Console.WriteLine($"ordered ranks: before={string.Join(',', before.Select(id => Array.IndexOf(ids,id)))} after={string.Join(',', after.Select(id => Array.IndexOf(ids,id)))} mixed={string.Join(',', mixed.Select(id => Array.IndexOf(ids,id)))}");
    if (limit == 500 && args.Length > 0)
        File.WriteAllText(args[0], System.Text.Json.JsonSerializer.Serialize(new { page1, page2, before, after }));
}

// A recycled endpoint can have the same space, sequence and heads, with different contents.
using (var left = new SpaceHost(files, options))
using (var right = new SpaceHost(files, options)) {
    Feed(left, 1, ("1","A",1));
    Feed(right, 1, ("2","A",1));
    var resumed = Events(right, left.Seq, "master");
    Check(left.Seq == 2 && left.Head("master") == 1 && JsonNode.DeepEquals(left.SpaceInfo(), right.SpaceInfo()), "reconnect metadata");
    Check(!JsonNode.DeepEquals(left.Snapshot("master", null), right.Snapshot("master", null)) && left.StateDigest() != right.StateDigest(), "different stores");
    Check(resumed.Length == 0 && right.Patches("master", left.Head("master")).Count == 0, "silent reconnect");
    var reset = JsonNode.Parse(Events(right, null, "master").Single())!;
    Check(JsonNode.DeepEquals(reset["snapshot"], right.Snapshot("master", null)), "fresh subscription");
    Console.WriteLine("new run with matching /space at seq=2 and master=1: no resumed events or patches; snapshot differs");
    if (args.Length > 0) {
        var data = JsonNode.Parse(File.ReadAllText(args[0]))!;
        data["space"] = left.SpaceInfo();
        data["patches"] = new JsonArray(left.Patches("master", 0).ToArray());
        data["times"] = new JsonArray(left.Revisions("master", 0).ToArray());
        data["replacement"] = right.Snapshot("master", null);
        foreach (var g in new[] { "master", "rolled", "catalog" }) {
            data[g + "Genesis"] = left.Snapshot(g, 0, false);
            data[g + "Ontology"] = left.Ontology(g);
        }
        File.WriteAllText(args[0], data.ToJsonString());
    }
}

// Retention control. Both histories are intentionally shorter than this run.
using (var h = new SpaceHost(files, options with { RetainEvents = 1, RetainPatches = 1 })) {
    Feed(h, 1, ("1","A",1));
    var seq = h.Seq;
    Feed(h, 2, ("2","A",1));
    Feed(h, 3, ("3","A",1));
    var expired = Events(h, seq, "master").Select(m => JsonNode.Parse(m)!).ToArray();
    Check(expired.Length == 2 && expired[0]["type"]!.ToString() == "gap" && expired[0]["firstSeq"]!.ToString() == "4"
        && expired[1]["seq"]!.ToString() == "4" && JsonNode.DeepEquals(expired[1]["snapshot"], h.Snapshot("master", null)), "gap repair");
    var latest = JsonNode.Parse(Events(h, 3, "master").Single())!;
    Check(JsonNode.DeepEquals(latest["patch"], h.Patches("master", 2).Single()), "retained suffix");
    try { h.Patches("master", 1); throw new InvalidOperationException("missing gap"); }
    catch (HostError e) when (e.Status == 410 && e.Code == "Gap" && e.Extra["lastAvailable"]!.ToString() == "2") { }
    Console.WriteLine("retention 1: after seq=2 gap+snapshot@4, after seq=3 exactly last patch; after r1 HTTP 410 Gap, after r2 exactly last patch");
}

// Fault injection in isolated memory only. Model selection of a valid seal for the wrong journal prefix.
// This checks the strength of the restart comparison, not the likelihood of mixing up stores.
using (var xStore = new InMemoryGraphStore())
using (var yStore = new InMemoryGraphStore()) {
    using (var x = SpaceHost.OpenDurable(xStore, files, options))
    using (var y = SpaceHost.OpenDurable(yStore, files, options)) {
        foreach (var h in new[] { x, y }) {
            Feed(h, 1, ("1","A",1), ("2","A",1));
            Feed(h, 2, (h == x ? "1" : "2","B",1));
            h.Seal();
        }
    }
    var sx = xStore.SealLatest()!;
    var sy = yStore.SealLatest()!;
    Check(sx.Position == sy.Position && sx.Meta == sy.Meta && !sx.Data.SequenceEqual(sy.Data), "fixture needs distinct seals with equal metadata");
    xStore.SealPut(sy.Position, sy.Meta, sy.Data);
    using (var replay = SpaceHost.OpenDurable(xStore, null, options with { VerifyJournal = true }))
        Check(replay.Restart!.SealChecked && !replay.Restart.FromSeal, "journal verification");
    using var restart = SpaceHost.OpenDurable(xStore, null, options);
    using var oracle = new SpaceHost(files, options);
    Feed(oracle, 1, ("1","A",1), ("2","A",1));
    Feed(oracle, 2, ("1","B",1));
    Check(restart.Restart!.FromSeal && Public(oracle) == Public(restart), "equal output before suffix");
    foreach (var h in new[] { restart, oracle }) Feed(h, 3, ("1","A",-1));
    Check(Items(oracle).Select(Key).Order().SequenceEqual(["1","2"]) && Items(restart).Select(Key).SequenceEqual(["2"]), "different continuation");
    Console.WriteLine("injected wrong-prefix seal: identical metadata, verified journal and accepted seal, then -A1 gives {2} vs uninterrupted {1,2}");
}


// One fixed cut. Two sources differ only in graph. A position on (role, element) cannot separate them.
{
    var defs = files.ToList();
    var input = JsonNode.Parse(files[0].Text)!;
    var types = input["rows"]!.AsArray();
    var other = types[0]!.DeepClone();
    other["name"] = "OtherRow";
    types.Add(other);
    defs[0] = files[0] with { Text = input.ToJsonString() };
    defs.Add(new("t.base.other.gkql.json", files[1].Text.Replace("ingest", "other").Replace("ItemRow", "OtherRow")));
    var roll = JsonNode.Parse(files[3].Text)!;
    roll["inputs"]!.AsArray().Add(new JsonObject { ["name"]="mirror", ["ontology"]="t.base" });
    var verbs = roll["verbs"]!.AsArray();
    var match = verbs[0]!.DeepClone();
    match["id"] = "otherItems";
    match["graph"] = "mirror";
    var emit = verbs[1]!.DeepClone();
    emit["id"] = "otherRoll";
    verbs.Add(match);
    verbs.Add(emit);
    roll["wires"]!.AsArray().Add(new JsonObject { ["from"]="otherItems", ["to"]="otherRoll" });
    defs[3] = files[3] with { Text = roll.ToJsonString() };
    var root = JsonNode.Parse(files[4].Text)!;
    var space = root["space"]!;
    space["sources"]!.AsArray().Add(new JsonObject { ["name"]="other", ["adapter"]="record", ["rows"]="base.OtherRow" });
    var graphs = space["graphs"]!.AsArray();
    graphs[1]!["inputs"]!["mirror"] = "mirror";
    graphs.Insert(1, new JsonObject { ["name"]="mirror", ["projection"]="base.other", ["inputs"]=new JsonObject { ["items"]="other" } });
    defs[4] = files[4] with { Text = root.ToJsonString() };
    foreach (var limit in new[] { 1, 500 }) {
        using var h = new SpaceHost(defs, options);
        Feed(h, 1, Enumerable.Range(0, limit).Select(k => (k.ToString(), "A", 1L)).ToArray());
        var last = Items(h).OrderBy(Id, StringComparer.Ordinal).Last();
        var writer = new RowWriter(h.RowLayout("other"), h.Interner);
        writer.Begin(1);
        writer.Text("key",Key(last));
        writer.Text("receipt","B");
        h.Ingest("other", writer.Build()!, 2);
        var target = Target(h);
        var all = h.Lineage("rolled", target, limit + 1);
        var one = h.Lineage("rolled", target, limit);
        var two = h.Lineage("rolled", target, limit, one["next"]!.ToString());
        var tied = all["sources"]!.AsArray().Where(s => s!["element"]!.ToString() == Id(last)).ToArray();
        Check(Sources(all).Length == limit + 1 && Sources(all).Distinct().Count() == limit
            && tied.Select(s => s!["graph"]!.ToString()).Order().SequenceEqual(["master","mirror"])
            && tied.All(s => s!["role"]!.ToString() == "i"), "two graph sources");
        Check(Sources(one).Length == limit && Sources(two).Length == 0 && two["next"] is null
            && two["sourceCount"]!.ToString() == (limit + 1).ToString() && two["complete"]!.GetValue<bool>(), "cursor skips equal key");
        if (limit == 500 && args.Length > 0) {
            var data = JsonNode.Parse(File.ReadAllText(args[0]))!;
            data["fixedFirst"] = one;
            data["fixedLast"] = two;
            File.WriteAllText(args[0], data.ToJsonString());
        }
        Console.WriteLine($"same cut, two graphs with identical role and ID: unpaged {limit + 1} sources, paged {limit} + 0, complete, no next");
    }
    // The master creates the Summary. The mirror supplies only the optional property.
    var module = JsonNode.Parse(files[2].Text)!;
    module["entities"]![0]!["properties"]!.AsArray().Add(new JsonObject {
        ["name"] = "detail", ["type"] = "Text", ["optional"] = true
    });
    defs[2] = files[2] with { Text = module.ToJsonString() };
    var update = emit["target"]!["nodes"]![0]!;
    update["extend"] = true;
    update["props"] = new JsonObject { ["detail"] = new JsonObject { ["ref"] = "i.key" } };
    defs[3] = files[3] with { Text = roll.ToJsonString() };
    using var fixture = new SpaceHost(defs, options);
    Feed(fixture, 1, ("1", "A", 1));
    string? Detail() => fixture.Snapshot("rolled", null)["extent"]!["entities"]![0]!["properties"]!.AsArray()
        .SingleOrDefault(x => x!["property"]!["value"]!.ToString() == "detail")?["value"]!["value"]!.ToString();
    var initial = fixture.Lineage("rolled", Target(fixture));
    Check(Detail() is null, "initial detail");
    foreach (var sign in new[] { 1, -1 }) {
        var writer = new RowWriter(fixture.RowLayout("other"), fixture.Interner);
        writer.Begin(sign);
        writer.Text("key","2");
        writer.Text("receipt","B");
        fixture.Ingest("other", writer.Build()!, sign == 1 ? 2 : 3);
        var line = fixture.Lineage("rolled", Target(fixture));
        Console.WriteLine($"detail={Detail() ?? "absent"}, lineage={line.ToJsonString()}");
        Check(Detail() == (sign == 1 ? "2" : null), "detail from the mirror");
        Check(line["complete"]!.GetValue<bool>() && line["sources"]!.AsArray().Count == 1
            && line["sources"]![0]!["graph"]!.ToString() == "master"
            && JsonNode.DeepEquals(initial, line), "only the master supplies the entity");
    }
}

// Keep the seal position and the digest. Replace only the seal data.
using (var store = new InMemoryGraphStore()) {
    string expected;
    using (var host = SpaceHost.OpenDurable(store, files, options)) {
        Feed(host, 1, ("1","A",1));
        host.Seal();
        expected = Public(host);
    }
    var seal = store.SealLatest()!;
    store.SealPut(seal.Position, seal.Meta, [0xff]);
    Check(store.SealLatest()!.Data.SequenceEqual(new byte[] { 0xff }), "seal data");
    using (var replay = SpaceHost.OpenDurable(store, null, options with { VerifyJournal = true })) {
        Check(replay.Restart!.SealChecked && !replay.Restart.FromSeal, "journal check");
        Check(expected == Public(replay), "journal replay");
    }
    using var normal = SpaceHost.OpenDurable(store, null, options);
    Check(!normal.Restart!.FromSeal && normal.Restart.SealRefusal != null, "seal rejection");
    Check(expected == Public(normal), "recovery from the journal");
    Console.WriteLine("SealChecked=true with one incorrect byte. Normal restart used the journal.");
}
