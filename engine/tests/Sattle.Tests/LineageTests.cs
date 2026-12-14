using System.Text.Json.Nodes;
using Sattle.Language;
using Sattle.Runtime;

namespace Sattle.Tests;

/// <summary>Theorem 9.7, lineage of lifted elements: an edge or node of a higher level names every lower element it is made of (complete, paged), and a lower element names the higher elements it is part of. `replay --out` writes the same answers as files.</summary>
public class LineageTests
{
    static SourceFile[] Receipts(bool extend = false) =>
    [
        new("origin.module.gkql.json", """
            {"module":"origin","version":"1.0.0","imports":[],
             "entities":[{"name":"Item","properties":[{"name":"key","type":"Text"}]},
                         {"name":"Summary","properties":[{"name":"name","type":"Text"},{"name":"detail","type":"Text","optional":true}]}],
             "identities":[{"name":"item","type":"Item","components":[{"name":"key","type":"Text"}]},
                           {"name":"summary","type":"Summary","components":[{"name":"name","type":"Text"}]}],
             "rows":[{"name":"ItemRow","fields":[{"name":"key","type":"Text"},{"name":"$recordKey","type":"Text"}]},
                     {"name":"OtherRow","fields":[{"name":"key","type":"Text"},{"name":"$recordKey","type":"Text"}]}],
             "space":{"name":"s","sources":[{"name":"items","adapter":"record","rows":"ItemRow"},{"name":"other","adapter":"record","rows":"OtherRow"}],
             "graphs":[{"name":"master","projection":"ingest","master":true,"inputs":{"items":"items"}},
                       {"name":"mirror","projection":"mirror","inputs":{"items":"other"}},
                       {"name":"rolled","projection":"roll","inputs":{"master":"master","mirror":"mirror"}}]}}
            """),
        new("origin.ingest.gkql.json", IngestText),
        new("origin.mirror.gkql.json", IngestText.Replace("ingest", "mirror").Replace("ItemRow", "OtherRow")),
        new("origin.roll.gkql.json", """
            {"graph":"roll","ontology":"origin","inputs":[{"name":"master","ontology":"origin"},{"name":"mirror","ontology":"origin"}],"parameters":[],
             "verbs":[{"id":"a","verb":"graph-match","graph":"master","pattern":{"nodes":[{"var":"i","label":"Item"}]}},
                      {"id":"b","verb":"graph-match","graph":"mirror","pattern":{"nodes":[{"var":"i","label":"Item"}]}},
                      {"id":"first","verb":"nodes","rule":"createSummary","target":{"nodes":[{"var":"x","label":"Summary","id":{"identity":"summary","args":[{"lit":"all"}]},"props":{"name":{"lit":"all"}}}]}},
                      {"id":"second","verb":"nodes","rule":"secondSource","target":{"nodes":[{"var":"x","label":"Summary","id":{"identity":"summary","args":[{"lit":"all"}]},REMAINING}]}}],
             "wires":[{"from":"a","to":"first"},{"from":"b","to":"second"}]}
            """.Replace("REMAINING", extend ? """
            "extend":true,"props":{"detail":{"ref":"i.key"}}
            """ : """
            "props":{"name":{"lit":"all"}}
            """))
    ];

    const string IngestText = """
        {"graph":"ingest","ontology":"origin","inputs":[{"name":"items","rows":"origin.ItemRow"}],"parameters":[],
         "verbs":[{"id":"rows","verb":"rows","source":"items"},
                  {"id":"item","verb":"nodes","rule":"observed","target":{"nodes":[{"var":"i","label":"Item",
                        "id":{"identity":"item","args":[{"ref":"key"}]},"props":{"key":{"ref":"key"}}}]}}],
         "wires":[{"from":"rows","to":"item"}]}
        """;

    static void Write(SpaceHost host, long seq, string source, string receipt, long weight, params string[] keys)
    {
        var writer = new RowWriter(host.RowLayout(source), host.Interner);
        foreach (var key in keys)
        {
            writer.Begin(weight);
            writer.Text("key", key);
            writer.Text("$recordKey", receipt + key);
        }
        host.Ingest(source, writer.Build()!, seq);
    }

    [Theory]
    [InlineData("left", "items", "A", "1970-01-01T00:00:01Z")]
    [InlineData("right", "other", "B", "1970-01-01T00:00:02Z")]
    [InlineData("split", "items", "A", "unknown")]
    [InlineData("union", "unknown", "A B", "1970-01-01T00:00:01Z 1970-01-01T00:00:02Z")]
    public void Forward_lineage_follows_the_record_key_through_a_projection(string shape, string source, string keys, string version)
    {
        var files = Receipts()[..2];
        var module = JsonNode.Parse(files[0].Text)!;
        module["space"]!["graphs"] = JsonNode.Parse("""
            [{"name":"master","projection":"ingest","master":true,"inputs":{"items":"items","partner":"other"}}]
            """);
        foreach (var row in module["rows"]!.AsArray())
            row!["fields"]!.AsArray().Add(JsonNode.Parse("""{"name":"$recordVersion","type":"Instant"}"""));
        files[0] = files[0] with { Text = module.ToJsonString() };
        var projection = JsonNode.Parse(IngestText)!;
        projection["inputs"]!.AsArray().Add(JsonNode.Parse("""{"name":"partner","rows":"origin.OtherRow"}"""));
        var verbs = projection["verbs"]!.AsArray();
        verbs.Add(JsonNode.Parse("""{"id":"second","verb":"rows","source":"partner"}"""));
        if (shape == "union")
        {
            verbs.Add(JsonNode.Parse("""{"id":"both","verb":"union"}"""));
            projection["wires"] = JsonNode.Parse("""[{"from":"rows","to":"both"},{"from":"second","to":"both"},{"from":"both","to":"item"}]""");
        }
        else
        {
            var left = JsonNode.Parse("""{"id":"left","verb":"project","columns":{"key":{"ref":"key"}}}""")!;
            var right = JsonNode.Parse("""{"id":"right","verb":"project","columns":{"match":{"ref":"key"}}}""")!;
            (shape == "right" ? right : left)["columns"]!["chosen"] = JsonNode.Parse("""{"ref":"$recordKey"}""");
            (shape == "left" ? left : right)["columns"]!["stamp"] = JsonNode.Parse("""{"ref":"$recordVersion"}""");
            verbs.Add(left);
            verbs.Add(right);
            verbs.Add(JsonNode.Parse("""{"id":"both","verb":"join","kind":"inner","on":[{"left":"key","right":"match"}]}"""));
            verbs.Add(JsonNode.Parse("""{"id":"keep","verb":"project","columns":{"key":{"ref":"key"},"$recordKey":{"ref":"chosen"},"$recordVersion":{"ref":"stamp"}}}"""));
            projection["wires"] = JsonNode.Parse("""
                [{"from":"rows","to":"left"},{"from":"second","to":"right"},
                 {"from":"left","to":"both","port":"left"},{"from":"right","to":"both","port":"right"},
                 {"from":"both","to":"keep"},{"from":"keep","to":"item"}]
                """);
        }
        files[1] = files[1] with { Text = projection.ToJsonString() };
        using var h = new SpaceHost(files, new HostOptions { Projections = Repo.Projections });
        foreach (var (input, key, seq) in new[] { ("items", "A", 1), ("other", "B", 2) })
        {
            using var writer = new RowWriter(h.RowLayout(input), h.Interner);
            writer.Begin();
            writer.Text("key", "x");
            writer.Text("$recordKey", key);
            writer.Instant("$recordVersion", seq * 1_000_000_000L);
            h.Ingest(input, writer.Build()!, seq);
        }
        var entry = h.Lineage("master", h.Engine.Master.State.Entities.Single().Id);
        var records = entry["records"]!.AsArray();
        Assert.Equal(keys, string.Join(' ', records.Select(r => r!["key"]!.ToString())));
        Assert.All(records, r => Assert.Equal(source, r!["source"]!.ToString()));
        Assert.All(records, r => Assert.Equal(entry["sink"]!.ToString(), r!["sink"]?.ToString()));
        Assert.Equal(version, string.Join(' ', records.Select(r => r!["version"]!.ToString())));
    }

    [Theory]
    [InlineData(false)] [InlineData(true)]
    public void A_property_names_only_the_rules_that_supply_its_value(bool creator)
    {
        var files = Receipts(true);
        var module = JsonNode.Parse(files[0].Text)!;
        module["entities"]![0]!["properties"]!.AsArray().Add(JsonNode.Parse("""{"name":"detail","type":"Text","optional":true}"""));
        files[0] = files[0] with { Text = module.ToJsonString() };
        var roll = JsonNode.Parse(files[3].Text)!;
        var target = roll["verbs"]![2]!["target"]!["nodes"]![0]!["props"]!;
        target["detail"] = new JsonObject { ["ref"] = creator ? "i.key" : "i.detail" };
        files[3] = files[3] with { Text = roll.ToJsonString() };
        using var h = new SpaceHost(files, new HostOptions { Projections = Repo.Projections });
        Write(h, 1, "items", "A", 1, "x");
        var id = h.Engine.Graph("rolled").State.Entities.Single().Id;
        string[] Rules(long? cut = null) => h.Lineage("rolled", id, cut: cut)["propertySources"]!.AsArray()
            .Where(r => r!["property"]!.ToString().EndsWith("/prop:detail", StringComparison.Ordinal))
            .Select(r => r!["rule"]!.ToString()).Order().ToArray();
        var creators = creator ? 1 : 0;
        Assert.Equal(creators, Rules().Length);
        h.Engine.Committed += _ => h.Lineage("rolled", id);
        Write(h, 2, "other", "B", 1, "x");
        Assert.Equal(creators, Rules(1).Length);
        Assert.Equal(creator ? ["createSummary", "secondSource"] : new[] { "secondSource" }, Rules());
        Write(h, 3, "other", "C", 1, "y");
        Assert.Empty(Rules());
        foreach (var cut in new[] { 1, 2, 2, 1 })
        {
            Assert.Equal(creators + cut - 1, Rules(cut).Length);
            Assert.Equal(cut.ToString(), h.LineageReverse("rolled", id, cut: cut)["cut"]!.ToString());
        }
        Write(h, 4, "other", "C", -1, "y");
        Assert.Equal(1 + creators, Rules().Length);
        Assert.Empty(Rules(3));
    }

    [Theory]
    [InlineData(1, false, 1)]
    [InlineData(500, false, 500)]
    [InlineData(500, false, 10_000)]
    [InlineData(1, true, 1)]
    public void Every_page_includes_the_sources_of_one_cut(int limit, bool extend, int count)
    {
        using var h = new SpaceHost(Receipts(extend), new HostOptions { Projections = Repo.Projections });
        Write(h, 1, "items", "A", 1, [.. Enumerable.Range(1, count).Select(i => i.ToString())]);
        var master = h.Snapshot("master", null)["extent"]!["entities"]!.AsArray().OrderBy(x => x!["id"].Id(), StringComparer.Ordinal).ToArray();
        var last = master[^1]!;
        var key = last["properties"]![0]!["value"]!["value"]!.ToString();
        Write(h, 2, "other", "B", 1, key);
        var id = h.Snapshot("rolled", null)["extent"]!["entities"]![0]!["id"].Id();
        var one = h.Lineage("rolled", id, limit);
        Assert.Equal((count + 1).ToString(), one["sourceCount"]!.ToString());
        var next = one["next"]!.ToString();
        var page = one;
        var sources = new List<(string Graph, string Element)>();
        for (var start = 0; start <= count; start += limit)
        {
            if (start > 0) page = h.Lineage("rolled", id, limit, page["next"]!.ToString());
            var items = page["sources"]!.AsArray();
            Assert.Equal(Math.Min(limit, count + 1 - start), items.Count);
            sources.AddRange(items.Select(s => (s!["graph"]!.ToString(), s["element"]!.ToString())));
        }
        Assert.Null(page["next"]);
        Assert.Equal(master.Select(m => ("master", m!["id"].Id())).Append(("mirror", last["id"].Id())), sources);
        Write(h, 3, "other", "B", -1, key);
        Assert.Equal(409, Assert.Throws<HostError>(() => h.Lineage("rolled", id, limit, next)).Status);
        Assert.Equal(count.ToString(), h.Lineage("rolled", id)["sourceCount"]!.ToString());
    }

    [Theory]
    [InlineData("sqlite", "valid")]
    [InlineData("memory", "valid")]
    [InlineData("sqlite", "data")]
    [InlineData("memory", "data")]
    [InlineData("sqlite", "prefix")]
    [InlineData("memory", "prefix")]
    public void A_seal_must_match_the_journal_before_the_next_withdrawal(string kind, string fault)
    {
        var options = new HostOptions { Projections = Repo.Projections };
        using var durable = new RestartTests.Durable(kind);
        var store = durable.Open();
        using var other = new InMemoryGraphStore();
        using (var x = SpaceHost.OpenDurable(store, Receipts(), options))
        using (var y = SpaceHost.OpenDurable(other, Receipts(), options))
            foreach (var h in new[] { x, y })
            {
                Write(h, 1, "items", "A", 1, "1", "2");
                Write(h, 2, "items", "B", 1, h == x ? "1" : "2");
                h.Seal();
            }
        var seal = store.SealLatest()!;
        var wrong = other.SealLatest()!;
        Assert.Equal(seal.Position, wrong.Position);
        if (fault == "data") store.SealPut(seal.Position, seal.Meta, [0xff]);
        if (fault == "prefix") store.SealPut(wrong.Position, wrong.Meta, wrong.Data);
        durable.Close();
        store = durable.Open();
        using (var check = SpaceHost.OpenDurable(store, null, options with { VerifyJournal = true }))
            Assert.Equal(fault == "valid", check.Restart!.SealChecked);
        using var restart = SpaceHost.OpenDurable(store, null, options);
        Assert.Equal(fault == "valid", restart.Restart!.FromSeal);
        Write(restart, 3, "items", "A", -1, "1");
        Assert.Equal(2, restart.Engine.Master.State.EntityCount);
        Write(restart, 4, "items", "B", -1, "1");
        Assert.Equal(1, restart.Engine.Master.State.EntityCount);
    }

    [Theory]
    [InlineData("resume")]
    [InlineData("different")]
    [InlineData("gap")]
    public async Task A_socket_resumes_only_a_retained_prefix_of_the_same_run(string mode)
    {
        var options = new HostOptions { Projections = Repo.Projections, RetainEvents = mode == "gap" ? 1 : 20 };
        using var first = new SpaceHost(Receipts(), options);
        using var next = new SpaceHost(Receipts(), options);
        Write(first, 1, "items", "A", 1, "1");
        Write(next, 1, "items", "A", 1, "2");
        Assert.Equal(first.Seq, next.Seq);
        using var warning = new Timer(_ => Console.Error.WriteLine("Warning. The socket resume check still runs after 30 s."), null, 30_000, Timeout.Infinite);
        async Task<JsonNode> Read(SpaceHost h, string? after)
        {
            return await ServerTests.Serving(h, async http =>
            {
                using var socket = new System.Net.WebSockets.ClientWebSocket();
                await socket.ConnectAsync(new UriBuilder(http.BaseAddress!) { Scheme = "ws", Path = "/ws" }.Uri, CancellationToken.None);
                async Task<JsonNode> Receive()
                {
                    var bytes = new byte[65536];
                    var message = await socket.ReceiveAsync(new ArraySegment<byte>(bytes), CancellationToken.None);
                    Assert.True(message.EndOfMessage);
                    return JsonNode.Parse(bytes.AsSpan(0, message.Count))!;
                }
                var hello = await Receive();
                Assert.Equal("hello", hello["type"]!.ToString());
                Assert.Equal(h.Instance, hello["space"]!["run"]?.ToString());
                var request = new JsonObject { ["op"] = "subscribe", ["graph"] = "master", ["run"] = first.Instance, ["after"] = after };
                var body = System.Text.Encoding.UTF8.GetBytes(request.ToJsonString());
                await socket.SendAsync(new ArraySegment<byte>(body), System.Net.WebSockets.WebSocketMessageType.Text, true, CancellationToken.None);
                var response = await Receive();
                if (after is not null && mode != "resume")
                {
                    Assert.Equal("gap", response["type"]!.ToString());
                    response = await Receive();
                }
                await socket.CloseOutputAsync(System.Net.WebSockets.WebSocketCloseStatus.NormalClosure, "", CancellationToken.None);
                return response;
            });
        }
        var initial = await Read(first, null);
        Assert.Equal("snapshot", initial["type"]!.ToString());
        if (mode != "different") Write(first, 2, "items", "B", 1, "2");
        if (mode == "gap") Write(first, 3, "items", "C", 1, "3");
        var current = mode == "different" ? next : first;
        var resumed = await Read(current, initial["seq"]!.ToString());
        Assert.Equal(mode == "resume" ? "patch" : "snapshot", resumed["type"]!.ToString());
        if (mode == "resume")
            Assert.True(JsonNode.DeepEquals(current.Patches("master", 1).Single(), resumed["patch"]));
        else
            Assert.True(JsonNode.DeepEquals(current.Snapshot("master", null), resumed["snapshot"]));
    }

    [Theory]
    [InlineData("memory", false)]
    [InlineData("memory", true)]
    [InlineData("sqlite", false)]
    [InlineData("sqlite", true)]
    public void A_live_withdrawal_can_remove_a_record_from_a_recovered_capture(string kind, bool seal)
    {
        var options = new HostOptions { Projections = Repo.Projections, UseSeal = seal };
        using var durable = new RestartTests.Durable(kind);
        var dir = Directory.CreateTempSubdirectory();
        try
        {
            File.WriteAllLines(Path.Combine(dir.FullName, "input.ndjson"), [
                """{"source":"records:ItemRow","capturedAt":"2026-01-01T00:00:00Z","meta":{"receiptGroup":"pair","index":0,"size":2},"payload":{"key":"r1","values":{"key":"a"}}}""",
                """{"source":"records:OtherRow","capturedAt":"2026-01-01T00:00:00Z","meta":{"receiptGroup":"pair","index":1,"size":2},"payload":{"key":"r2","values":{"key":"b"}}}"""
            ]);
            using (var initial = SpaceHost.OpenDurable(durable.Open(), Receipts(), options))
            {
                initial.RunCapture(dir.FullName, new ReplayOptions { FlushAtEnd = false });
                initial.Finish();
                Assert.Equal(1, initial.Engine.Master.State.EntityCount);
                if (seal) initial.Seal();
            }
            durable.Close();
            using (var host = SpaceHost.OpenDurable(durable.Open(), null, options))
            {
                host.StartLive(new ReplayOptions());
                const string delete = """{"source":"records:ItemRow","capturedAt":"2026-01-01T00:01:00Z","payload":{"key":"r1","deleted":true}}""";
                host.LiveEnvelope("test", delete, "1");
                host.LiveFlush();
                Assert.Equal(0, host.Engine.Master.State.EntityCount);
            }
            durable.Close();
            using var again = SpaceHost.OpenDurable(durable.Open(), null, options with { VerifyJournal = true });
            Assert.Equal(0, again.Engine.Master.State.EntityCount);
            Assert.Equal(1, again.Engine.Graph("mirror").State.EntityCount);
            Assert.Equal(1, again.Head("rolled"));
        }
        finally { dir.Delete(true); }
    }

    [Theory]
    [InlineData(1)]
    [InlineData(50)]
    [InlineData(2000)]
    public void A_partial_receipt_cannot_remove_the_previous_item(int threshold)
    {
        using var h = new SpaceHost(Receipts(), new HostOptions { Projections = Repo.Projections });
        h.StartLive(new ReplayOptions { ChunkRows = threshold, LatenessNs = 0 });
        const string first = """{"source":"records:ItemRow","capturedAt":"2026-01-01T00:00:00Z","payload":{"key":"r1","values":{"key":"a"}}}""";
        const string remove = """{"source":"records:ItemRow","capturedAt":"2026-01-01T00:01:00Z","meta":{"receiptGroup":"batch","index":0,"size":2},"payload":{"key":"r1","deleted":true}}""";
        const string add = """{"source":"records:ItemRow","capturedAt":"2026-01-01T00:01:00Z","meta":{"receiptGroup":"batch","index":1,"size":2},"payload":{"key":"r2","values":{"key":"b"}}}""";
        h.LiveEnvelope("test", first, "1");
        h.LiveFlush();
        foreach (var invalid in new[] { "null", "1", "\" \"" })
        {
            Assert.Equal(SpaceHost.LiveResult.Rejected, h.LiveEnvelope("test", remove.Replace("\"batch\"", invalid), "2"));
            Assert.Equal(1, h.Head("master"));
        }
        h.LiveEnvelope("test", remove, "2");
        Assert.Equal(SpaceHost.LiveResult.Duplicate, h.LiveEnvelope("test", remove, "2"));
        h.LiveFlush();
        Assert.Equal(1, h.Head("master"));
        Assert.Equal(1, h.Engine.Master.State.EntityCount);
        var at = h.Engine.LogicalTime;
        Assert.Equal(SpaceHost.LiveResult.Rejected, h.LiveEnvelope("test", add.Replace("\"b\"", "false"), "3"));
        Assert.Equal(at, h.Engine.LogicalTime);
        Assert.Equal(1, h.Head("master"));
        Assert.NotEmpty(h.Engine.Windows.PartialWindows(h.Engine.Master.Key));
        h.LiveEnvelope("test", remove.Replace("batch", "unfinished"), "4");
        Assert.Equal(SpaceHost.LiveResult.Consumed, h.LiveEnvelope("test", remove.Replace("\"size\":2", "\"size\":3"), "4"));
        var other = add.Replace("ItemRow", "OtherRow").Replace("\"size\":2", "\"size\":3");
        h.LiveEnvelope("test", other, "5");
        h.LiveFlush();
        Assert.Equal(1, h.Head("master"));
        Assert.Equal(0, h.Head("mirror"));
        h.LiveEnvelope("test", add.Replace("\"index\":1,\"size\":2", "\"index\":2,\"size\":3"), "6");
        Assert.Equal(1, h.Head("mirror"));
        h.LiveFlush();
        Assert.Equal(2, h.Head("master"));
        Assert.Equal(1, h.Engine.Master.State.EntityCount);
        Assert.Equal(1, h.Head("rolled"));
        Assert.Equal(2, h.Patches("master", 1).Single()["edits"]!.AsArray().Count);
    }

    [Theory]
    [InlineData("memory", false, "exact")]
    [InlineData("memory", false, "fresh")]
    [InlineData("memory", false, "same")]
    [InlineData("memory", true, "exact")]
    [InlineData("memory", true, "fresh")]
    [InlineData("memory", true, "same")]
    [InlineData("sqlite", false, "exact")]
    [InlineData("sqlite", false, "fresh")]
    [InlineData("sqlite", false, "same")]
    [InlineData("sqlite", true, "exact")]
    [InlineData("sqlite", true, "fresh")]
    [InlineData("sqlite", true, "same")]
    public void A_duplicate_member_preserves_a_dispute_in_the_same_receipt(string kind, bool seal, string mode)
    {
        var options = new HostOptions { Projections = Repo.Projections, UseSeal = seal };
        using var store = new RestartTests.Durable(kind);
        const string a = """{"source":"records:ItemRow","key":"a","capturedAt":"2026-01-01T00:01:00Z","meta":{"receiptGroup":"pair","index":0,"size":2},"payload":{"key":"first","values":{"key":"A"}}}""";
        const string b = """{"source":"records:OtherRow","key":"b","capturedAt":"2026-01-01T00:01:00Z","meta":{"receiptGroup":"pair","index":1,"size":2},"payload":{"key":"second","values":{"key":"B"}}}""";
        const string del = """{"source":"records:OtherRow","key":"delete","capturedAt":"2026-01-01T00:02:00Z","payload":{"key":"second","deleted":true}}""";
        using (var h = SpaceHost.OpenDurable(store.Open(), Receipts(), options))
        {
            h.StartLive(new ReplayOptions { ChunkRows = 1, LatenessNs = 0 });
            Assert.Equal(SpaceHost.LiveResult.Consumed, h.LiveEnvelope("fixture", a, "1"));
            Assert.Equal(0, h.Head("master"));
            Assert.Equal(SpaceHost.LiveResult.Consumed, h.LiveEnvelope("fixture", b, "2"));
            h.LiveFlush();
            Assert.Equal(1, h.Head("master"));
            Assert.Equal(1, h.Head("mirror"));
            if (seal) h.Seal();
        }
        store.Close();
        using var next = SpaceHost.OpenDurable(store.Open(), null, options);
        Assert.Equal(seal, next.Restart!.FromSeal);
        var second = mode == "exact" ? b : b.Replace("\"B\"", "\"changed\"");
        var ra = next.LiveEnvelope("fixture", mode == "fresh" ? a.Replace("\"a\"", "\"a2\"") : a, "3");
        var rb = next.LiveEnvelope("fixture", mode == "fresh" ? second.Replace("\"b\"", "\"b2\"") : second, "4");
        next.LiveFlush();
        var mirror = next.Engine.Graph("mirror");
        Assert.Equal(1, next.Engine.Master.State.EntityCount);
        if (mode == "exact")
        {
            Assert.Equal((SpaceHost.LiveResult.Duplicate, SpaceHost.LiveResult.Duplicate), (ra, rb));
            Assert.Equal(1, mirror.State.EntityCount);
            Assert.Empty(next.Engine.Windows.PartialWindows(mirror.Key));
            Assert.Equal(SpaceHost.LiveResult.Duplicate, next.LiveEnvelope("fixture", a, "4"));
        }
        else
        {
            Assert.Equal(SpaceHost.LiveResult.Rejected, rb);
            Assert.Empty(mirror.State.Entities);
            Assert.Equal("recordConflict", Assert.Single(next.Engine.Windows.PartialWindows(mirror.Key)).Value.Reason);
        }
        next.LiveEnvelope("fixture", del, "5");
        next.LiveFlush();
        Assert.Empty(mirror.State.Entities);
        Assert.Empty(next.Engine.Windows.PartialWindows(next.Engine.Master.Key));
    }

    [Theory]
    [InlineData(1, false)] [InlineData(50, false)] [InlineData(2000, false)]
    [InlineData(1, true)] [InlineData(50, true)] [InlineData(2000, true)]
    [InlineData(1, false, true)] [InlineData(50, false, true)] [InlineData(2000, false, true)]
    public void A_receipt_distinguishes_superseded_values_from_conflicts(int chunk, bool together, bool newer = false)
    {
        using var host = new SpaceHost(Receipts(), new HostOptions { Projections = Repo.Projections });
        host.StartLive(new ReplayOptions { ChunkRows = chunk, LatenessNs = 0 });
        int index = 0;
        SpaceHost.LiveResult Deliver(string id, string? value, int minute, bool grouped)
        {
            var row = new JsonObject
            {
                ["source"] = "records:ItemRow", ["capturedAt"] = $"2026-01-01T00:0{minute}:00Z",
                ["payload"] = value is null ? new JsonObject { ["key"] = id, ["deleted"] = true }
                    : new JsonObject { ["key"] = id, ["values"] = new JsonObject { ["key"] = value } }
            };
            if (grouped) row["meta"] = new JsonObject { ["receiptGroup"] = "batch", ["size"] = together ? 3 : 2, ["index"] = index++ };
            var result = host.LiveEnvelope("test", row.ToJsonString(), index.ToString());
            host.LiveFlush();
            return result;
        }
        if (newer)
        {
            Deliver("old", "u", 2, false);
            var clock = host.Engine.LogicalTime;
            Deliver("old", null, 1, true);
            Assert.Equal(SpaceHost.LiveResult.Consumed, Deliver("new", "b", 1, true));
            Assert.Equal(clock, host.Engine.LogicalTime);
            Assert.Equal(["b", "u"], host.Entities("master", "Item").Select(e => e.Prop("key")).Order());
            Assert.Empty(host.Engine.Windows.PartialWindows(host.Engine.Master.Key));
            return;
        }
        Deliver("old", "u", 0, false);
        if (!together) Deliver("new", "a", 1, false);
        Deliver("old", null, 1, true);
        if (together) Deliver("new", "a", 1, true);
        Assert.Equal(SpaceHost.LiveResult.Rejected, Deliver("new", "b", 1, true));
        Assert.Equal("u", Assert.Single(host.Entities("master", "Item")).Prop("key"));
        Assert.NotEmpty(host.Engine.Windows.PartialWindows(host.Engine.Master.Key));
        Deliver("new", "b", 2, false);
        Assert.Equal(2, host.Engine.Master.State.EntityCount);
    }

    [Theory]
    [InlineData(0)] [InlineData(1)]
    public void A_historical_reference_does_not_use_a_later_graph(int keep)
    {
        var refMod = """
        {
          "module": "reftest", "version": "1.0.0", "imports": [],
          "space": {
            "name": "refSpace",
            "sources": [{"name": "a", "adapter": "record", "rows": "ARow"}, {"name": "b", "adapter": "record", "rows": "BRow"}],
            "graphs": [
              {"name": "master", "master": true, "projection": "ing", "inputs": {"a": "a", "b": "b"}},
              {"name": "view", "projection": "view", "inputs": {"master": "master"}}
            ]
          },
          "identities": [
            {"name": "aId", "type": "A", "components": [{"name": "k", "type": "Text"}]},
            {"name": "bId", "type": "B", "components": [{"name": "k", "type": "Text"}]}
          ],
          "entities": [
            {"name": "A", "properties": [{"name": "k", "type": "Text", "label": true}]},
            {"name": "B", "properties": [{"name": "k", "type": "Text", "label": true}]}
          ],
          "relationships": [{"name": "Link", "from": "A", "to": "B"}],
          "rows": [
            {"name": "ARow", "fields": [{"name": "k", "type": "Text"}]},
            {"name": "BRow", "fields": [{"name": "k", "type": "Text"}]}
          ]
        }
        """;
        var refIng = """
        {
          "graph": "ing", "ontology": "reftest", "description": "ingest", "history": 1,
          "inputs": [{"name": "a", "rows": "reftest.ARow"}, {"name": "b", "rows": "reftest.BRow"}],
          "parameters": [],
          "verbs": [
            {"id": "sa", "verb": "rows", "source": "a"},
            {"id": "sb", "verb": "rows", "source": "b"},
            {"id": "ea", "verb": "nodes", "rule": "ra", "target": {"nodes": [{"var": "x", "label": "A", "id": {"identity": "aId", "args": [{"ref": "k"}]}, "props": {"k": {"ref": "k"}}}]}},
            {"id": "eb", "verb": "nodes", "rule": "rb", "target": {"nodes": [{"var": "y", "label": "B", "id": {"identity": "bId", "args": [{"ref": "k"}]}, "props": {"k": {"ref": "k"}}}]}}
          ],
          "wires": [{"from": "sa", "to": "ea"}, {"from": "sb", "to": "eb"}]
        }
        """;
        var refView = """
        {
          "graph": "view", "ontology": "reftest", "description": "view", "history": 1,
          "inputs": [{"name": "master", "ontology": "reftest"}],
          "parameters": [],
          "verbs": [
            {"id": "ma", "verb": "graph-match", "graph": "master", "pattern": {"nodes": [{"var": "a", "label": "A"}]}},
            {"id": "ea", "verb": "nodes", "rule": "va", "target": {"nodes": [{"var": "x", "label": "A", "id": {"identity": "aId", "args": [{"ref": "a.k"}]}, "props": {"k": {"ref": "a.k"}}}]}},
            {"id": "el", "verb": "edges", "rule": "vl", "target": {"nodes": [{"var": "x", "label": "A", "id": {"identity": "aId", "args": [{"ref": "a.k"}]}}, {"var": "y", "label": "B", "id": {"identity": "bId", "args": [{"ref": "a.k"}]}}], "edges": [{"var": "e", "label": "Link", "from": "x", "to": "y"}]}}
          ],
          "wires": [{"from": "ma", "to": "ea"}, {"from": "ma", "to": "el"}]
        }
        """;
        using var host = new SpaceHost([
            new("reftest.module.gkql.json", refMod),
            new("reftest.ing.gkql.json", refIng),
            new("reftest.view.gkql.json", refView),
        ], new HostOptions { Projections = Repo.Projections, RetainPatches = keep });
        host.StartLive(new ReplayOptions { LatenessNs = 0 });
        host.LiveEnvelope("src", """{"v":1,"source":"records:ARow","capturedAt":"2026-11-25T10:00:00Z","key":"a1","payload":{"key":"a1","values":{"k":"x"}}}""", "1");
        host.LiveFlush();
        var refsBefore = host.References("view", 1, run: host.Instance);
        host.LiveEnvelope("src", """{"v":1,"source":"records:BRow","capturedAt":"2026-11-25T10:01:00Z","key":"b1","payload":{"key":"b1","values":{"k":"x"}}}""", "2");
        host.LiveFlush();
        host.LiveEnvelope("src", """{"v":1,"source":"records:ARow","capturedAt":"2026-11-25T10:02:00Z","key":"a2","payload":{"key":"a2","values":{"k":"y"}}}""", "3");
        host.LiveFlush();
        Assert.Equal(2, host.Head("view"));
        if (keep == 1) Assert.Equal(410, Assert.Throws<HostError>(() => host.References("view", 0)).Status);
        var refsAfter = host.References("view", 1, run: host.Instance);
        Assert.Equal("absent", refsBefore["references"]![0]!["state"]!.GetValue<string>());
        Assert.True(JsonNode.DeepEquals(refsBefore, refsAfter));
        Assert.True(JsonNode.DeepEquals(refsBefore["references"], host.Snapshot("view", 1)["extent"]!["references"]));
        Assert.Contains(host.References("view", null)["references"]!.AsArray(), r => r!["state"]!.GetValue<string>() == "inOtherGraph");
    }

    [Fact]
    public void An_aggregate_extension_keeps_its_group_members()
    {
        var host = OnEstate.Value;
        const string capability = "e:gazs2u5nbyvmam7l4w2womvdjx";
        const string realizes = "r:mzj6vlzc2ogq44ea2sjev2m55d";
        var sources = host.Lineage("capabilities", capability);
        Assert.Contains(sources["sources"]!.AsArray(), s => s!["graph"]!.ToString() == "authored" && s["element"]!.ToString() == realizes);
        var reverse = host.LineageReverse("authored", realizes);
        Assert.Contains(reverse["partOf"]!.AsArray(), s => s!["graph"]!.ToString() == "capabilities" && s["element"]!.ToString() == capability);
    }

    static string Estate => EstateTests.EstateDir;
    static List<SourceFile> EstateFiles() => Catalog.ReadDirectory(Repo.Definitions).ToList();

    static SpaceHost Serve(string dir)
    {
        var h = new SpaceHost(EstateFiles(), new HostOptions { Projections = Repo.Projections });
        new Replay(h, h.Space, h.Adapters, new ReplayOptions { ChunkRows = 200, AdvanceEveryNs = 60_000_000_000, LatenessNs = 60_000_000_000}).Run(dir);
        h.Finish();
        return h;
    }

    internal static readonly Lazy<SpaceHost> OnEstate = new(() => Serve(Estate));

    static JsonNode LiftedEdge(SpaceHost h, string graph, string from, string to)
    {
        var snap = h.Snapshot(graph, null)["extent"]!;
        var names = snap["entities"]!.AsArray().ToDictionary(e => e!["id"]!["value"]!.GetValue<string>(), e => e!["properties"]!.AsArray().First(p => p!["property"]!["value"]!.GetValue<string>().EndsWith("name", StringComparison.Ordinal))!["value"]!["value"]!.GetValue<string>());
        return snap["relationships"]!.AsArray().Single(r => names[r!["source"]!["value"]!.GetValue<string>()] == from && names[r["target"]!["value"]!.GetValue<string>()] == to && r["type"]!["value"]!.GetValue<string>().EndsWith("DependsOn", StringComparison.Ordinal))!;
    }

    static List<string> Sources(JsonNode lineage) => lineage["sources"]!.AsArray().Select(s => s!["role"]!.GetValue<string>() + "@" + s["graph"]!.GetValue<string>()).ToList();

    /// <summary>The services a capability is realized by are ends of `Realizes` in `authored`, references there; the view reads no graph that holds them, so the lineage names them as the service nodes of the tree.</summary>
    [Fact]
    public void A_lifted_capability_edge_names_the_service_edge_the_services_and_the_capabilities_it_is_made_of()
    {
        var h = OnEstate.Value;
        var edge = LiftedEdge(h, "capabilities", "Storefront", "Ordering");
        var l = h.Lineage("capabilities", edge["id"]!["value"]!.GetValue<string>());
        Assert.True(l["complete"]!.GetValue<bool>());
        Assert.Equal("lifted", l["rule"]!.GetValue<string>());
        Assert.Equal(["dependency@serviceTree", "fromCapability@authored", "fromNode@serviceTree", "toCapability@authored", "toNode@serviceTree"], Sources(l));
        Assert.Equal("1", l["contributions"]!.GetValue<string>());
        // the service edge it stands for is web to api of the service tree
        var d = l["sources"]!.AsArray().Single(s => s!["role"]!.GetValue<string>() == "dependency")!["element"]!.GetValue<string>();
        Assert.Equal("relationship", l["sources"]!.AsArray().Single(s => s!["role"]!.GetValue<string>() == "dependency")!["kind"]!.GetValue<string>());
        Assert.Contains(h.Snapshot("serviceTree", null)["extent"]!["relationships"]!.AsArray(), r => r!["id"]!["value"]!.GetValue<string>() == d);
    }

    [Fact]
    public void A_group_node_names_every_service_it_is_made_of()
    {
        var h = OnEstate.Value;
        var group = h.Snapshot("serviceTree", null)["extent"]!["entities"]!.AsArray().Single(e => e!["type"]!["value"]!.GetValue<string>() == "ServiceGroup")!["id"]!["value"]!.GetValue<string>();
        var l = h.Lineage("serviceTree", group);
        Assert.True(l["complete"]!.GetValue<bool>());
        Assert.Equal(["service@master", "service@master", "service@master"], Sources(l));
        Assert.Equal("3", l["sourceCount"]!.GetValue<string>());
    }

    /// <summary>web to api and web to db both lift to Storefront to Ordering (api and db in one capability): the edge stands for both, and the api to db call is a self-loop.</summary>
    [Fact]
    public void A_lifted_edge_of_parallel_edges_names_all_of_them_and_the_pages_give_the_same_list()
    {
        var dir = ProjectionEdgesTests.CopyEstate(["storefront", "ordering", "ordering"], extraWebToDb: true, retired: null);
        try
        {
            using var h = Serve(dir);
            var edge = LiftedEdge(h, "capabilities", "Storefront", "Ordering")["id"]!["value"]!.GetValue<string>();
            var full = h.Lineage("capabilities", edge, int.MaxValue - 1);
            Assert.Equal("2", full["contributions"]!.GetValue<string>());
            Assert.Equal(2, full["sources"]!.AsArray().Count(s => s!["role"]!.GetValue<string>() == "dependency"));
            Assert.Null(full["next"]);
            var paged = new List<string>(); string? after = null; var pages = 0;
            do
            {
                var page = h.Lineage("capabilities", edge, 3, after);
                Assert.True(page["sources"]!.AsArray().Count <= 3);
                paged.AddRange(page["sources"]!.AsArray().Select(s => s!["role"]!.GetValue<string>() + "/" + s["element"]!.GetValue<string>()));
                after = page["next"]?.GetValue<string>(); pages++;
            } while (after is not null);
            Assert.True(pages > 1);
            Assert.Equal(full["sources"]!.AsArray().Select(s => s!["role"]!.GetValue<string>() + "/" + s["element"]!.GetValue<string>()).ToList(), paged);
        }
        finally { Directory.Delete(dir, true); }
    }

    [Fact]
    public void A_lower_element_names_the_higher_elements_it_is_part_of()
    {
        var h = OnEstate.Value;
        var lifted = LiftedEdge(h, "capabilities", "Storefront", "Ordering")["id"]!["value"]!.GetValue<string>();
        var forward = h.Lineage("capabilities", lifted);
        foreach (var s in forward["sources"]!.AsArray())
        {
            var rev = h.LineageReverse(s!["graph"]!.GetValue<string>(), s["element"]!.GetValue<string>());
            Assert.Contains(rev["partOf"]!.AsArray(), p => p!["graph"]!.GetValue<string>() == "capabilities" && p["element"]!.GetValue<string>() == lifted && p["role"]!.GetValue<string>() == s["role"]!.GetValue<string>());
        }
        // an instance is part of the service dependency it calls through, and that one of the capability edge
        var tree = h.Snapshot("serviceTree", null)["extent"]!["relationships"]!.AsArray().First(r => r!["type"]!["value"]!.GetValue<string>().EndsWith("DependsOn", StringComparison.Ordinal))!["id"]!["value"]!.GetValue<string>();
        Assert.NotEmpty(h.LineageReverse("serviceTree", tree)["partOf"]!.AsArray());
        Assert.Equal("0", h.LineageReverse("capabilities", lifted)["count"]!.GetValue<string>());     // nothing is built on the capability edge
    }

    /// <summary>Code review 2, defect 22: on the estate every instance of the master has a lineage, also the instances whose first id a link forwarded to the id of their name. Before, 1 instance in 5 had none.</summary>
    [Fact]
    public void Every_instance_of_the_master_has_a_lineage_also_one_that_a_link_forwarded_to_another_id()
    {
        var h = OnEstate.Value;
        Assert.True(long.Parse(h.Liveness()["counters"]!["identity"]!["merged"]!.GetValue<string>()) > 0, "no identity merged on the estate");
        var instances = h.Entities("master", "Instance");
        var without = instances.Count(p => h.Lineage("master", p["id"].Id())["rule"] is null);
        Assert.True(instances.Count > 0 && without == 0, $"{without} of {instances.Count} instances have no lineage");
    }

    /// <summary>Code review 2: every block of a report that counts or lists elements names them. Before, the count blocks of the reports named no source. The two blocks without a source are the heading and the table header, which the projection gives as values.</summary>
    [Theory]
    [InlineData("readinessReport")]
    public void Every_block_of_a_report_that_counts_or_lists_elements_names_them(string graph)
    {
        var h = OnEstate.Value;
        var blocks = h.Entities(graph);
        Assert.Contains(blocks, b => b.Prop("kind") == "stat");
        Assert.Contains(blocks, b => b.Prop("kind") == "row");
        var without = blocks.Where(b => h.Lineage(graph, b["id"].Id())["sources"]!.AsArray().Count == 0).Select(b => b.Prop("kind")).Order(StringComparer.Ordinal).ToList();
        Assert.Equal(["header", "heading"], without);
    }

    [Fact]
    public void An_unknown_element_is_a_404_for_both_directions()
    {
        var h = OnEstate.Value;
        Assert.Equal(404, Assert.Throws<HostError>(() => h.Lineage("capabilities", "e:nothing")).Status);
        Assert.Equal(404, Assert.Throws<HostError>(() => h.LineageReverse("capabilities", "e:nothing")).Status);
    }

    // ---- replay --out writes what the host serves -------------------------------------------------------------------------------------

    [Fact]
    public void The_static_files_hold_every_graph_with_its_edges_and_the_lineage_and_the_documents_the_host_serves()
    {
        var run = Scenarios.Run(Estate);
        var dir = Path.Combine(Path.GetTempPath(), "sattle-out-" + Guid.NewGuid().ToString("N"));
        try
        {
            run.Read(x => { x.WriteFiles(dir, Repo.LoadExamples(out _).Spaces.Values.Single()); return 0; });
            var h = OnEstate.Value;
            var manifest = JsonNode.Parse(File.ReadAllText(Path.Combine(dir, "manifest.json")))!["graphs"]!.AsObject();
            // every graph of the space is there with what it is, in the words of its projection, and with its edges in the final snapshot and in the patches
            Assert.Equal(Repo.LoadExamples(out _).Spaces.Values.Single().Graphs.Select(g => g.Name).Append("master").Distinct().Order().ToList(), manifest.Select(g => g.Key).Order().ToList());
            Assert.All(manifest, g => Assert.False(string.IsNullOrWhiteSpace(g.Value!["description"]!.GetValue<string>()), $"graph {g.Key} has no description"));
            foreach (var g in manifest.Select(g => g.Key).Where(n => !ProjectionEdgesTests.Exempt.ContainsKey(n)))
            {
                var final = JsonNode.Parse(File.ReadAllText(Path.Combine(dir, $"{g}.final.snapshot.json")))!["extent"]!;
                var inPatches = JsonNode.Parse(File.ReadAllText(Path.Combine(dir, $"{g}.patches.json")))!.AsArray().SelectMany(p => p!["edits"]!.AsArray()).Count(x => x!["kind"]!.GetValue<string>() == "relationship");
                Assert.True(final["entities"]!.AsArray().Count > 0, $"{g}: no entities in the final snapshot");
                Assert.True(final["relationships"]!.AsArray().Count > 0, $"{g}: no relationships in the final snapshot");
                Assert.True(inPatches > 0, $"{g}: no relationship edit in the patches");
            }
            Assert.All(manifest, g =>
            {
                var name = g.Key;
                var forward = File.ReadAllLines(Path.Combine(dir, g.Value!["lineage"]!.GetValue<string>())).Select(l => JsonNode.Parse(l)!).ToList();
                var ids = h.Snapshot(name, null)["extent"]!; var expected = ids["entities"]!.AsArray().Count + ids["relationships"]!.AsArray().Count;
                Assert.Equal(expected, forward.Count);                                                                                       // every element of the graph has its lineage
                Assert.All(forward.Take(50), f => Assert.Equal(h.Lineage(name, f["element"]!.GetValue<string>(), int.MaxValue - 1).ToJsonString(), f.ToJsonString()));
                var reverse = File.ReadAllLines(Path.Combine(dir, g.Value["lineageReverse"]!.GetValue<string>())).Select(l => JsonNode.Parse(l)!).ToList();
                Assert.All(reverse.Take(50), r => Assert.Equal(h.LineageReverse(name, r["element"]!.GetValue<string>(), int.MaxValue - 1).ToJsonString(), r.ToJsonString()));
            });
            var doc = h.Document("readinessReport", null);
            Assert.Equal(doc.Markdown, File.ReadAllText(Path.Combine(dir, manifest["readinessReport"]!["document"]!.GetValue<string>())));
            Assert.Equal(doc.Json["digest"]!.GetValue<string>(), JsonNode.Parse(File.ReadAllText(Path.Combine(dir, manifest["readinessReport"]!["documentJson"]!.GetValue<string>())))!["digest"]!.GetValue<string>());
            Assert.Null(manifest["serviceTree"]!["document"]);
            var meters = JsonNode.Parse(File.ReadAllText(Path.Combine(dir, manifest["serviceTree"]!["meters"]!.GetValue<string>())))!;
            Assert.Contains(meters["meters"]!.AsArray(), m => m!["id"]!.GetValue<string>() == "dropRatio" && m["temporality"]!.GetValue<string>() == "gauge" && m["periodSeconds"]!.GetValue<long>() == 60);
            Assert.Null(meters["thresholds"]);                                                    // a status is folded in gkql, no threshold operator to list (PROTOCOL 3.67, #151)
        }
        finally { if (Directory.Exists(dir)) Directory.Delete(dir, true); }
    }

    // ---- elements emitted from a group ----------------------------------------------------------------------------------------------

    /// <summary>The service dependencies of the master written as a quotient through `summarize`: one edge per pair of services, made of every instance call between them.</summary>
    const string ByGroup = """
        {"module": "acme.bygroup", "version": "1.0.0",
         "imports": [{"module": "sattle.infra", "alias": "infra", "version": "1.0.0", "digest": null},
                     {"module": "acme.ops", "alias": "ops", "version": "1.0.0", "digest": null},
                     {"module": "acme.svc", "alias": "svc", "version": "1.0.0", "digest": null}]}
        """;

    const string Pairs = """
        {"graph": "pairs", "ontology": "acme.svc", "history": 4, "inputs": [{"name": "master", "ontology": "acme.ops"}], "parameters": [],
         "verbs": [
           {"id": "backing", "verb": "graph-match", "graph": "master", "pattern": {"nodes": [{"var": "p", "label": "Instance"}, {"var": "v", "label": "Service"}], "edges": [{"var": "k", "label": "Backs", "from": "p", "to": "v"}]}},
           {"id": "backed", "verb": "project", "columns": {"instance": {"ref": "p"}, "service": {"ref": "v"}}},
           {"id": "calls", "verb": "graph-match", "graph": "master", "pattern": {"nodes": [{"var": "a", "label": "Instance"}, {"var": "b", "label": "Instance"}], "edges": [{"var": "c", "label": "Calls", "from": "a", "to": "b"}]}},
           {"id": "called", "verb": "project", "columns": {"c": {"ref": "c"}, "fromInstance": {"ref": "a"}, "toInstance": {"ref": "b"}}},
           {"id": "sources", "verb": "project", "columns": {"fromInstance1": {"ref": "instance"}, "s": {"ref": "service"}}},
           {"id": "bySource", "verb": "join", "kind": "inner", "on": [{"left": "fromInstance", "right": "fromInstance1"}]},
           {"id": "targets", "verb": "project", "columns": {"toInstance1": {"ref": "instance"}, "t": {"ref": "service"}}},
           {"id": "byTarget", "verb": "join", "kind": "inner", "on": [{"left": "toInstance", "right": "toInstance1"}]},
           {"id": "apart", "verb": "where", "condition": {"fn": "!=", "args": [{"ref": "s"}, {"ref": "t"}]}},
           {"id": "grouped", "verb": "summarize", "by": {"s": {"ref": "s"}, "t": {"ref": "t"}}, "aggregates": {"n": {"fn": "count"}}},
           {"id": "ends", "verb": "project", "columns": {"s": {"ref": "s"}, "t": {"ref": "t"}}},
           {"id": "emit", "verb": "edges", "target": {
             "nodes": [{"var": "x", "label": "ServiceNode", "id": {"ref": "s"}}, {"var": "y", "label": "ServiceNode", "id": {"ref": "t"}}],
             "edges": [{"var": "e", "label": "DependsOn", "from": "x", "to": "y", "key": "pair"}]}}],
         "wires": [{"from": "backing", "to": "backed"}, {"from": "calls", "to": "called"}, {"from": "backed", "to": "sources"}, {"from": "backed", "to": "targets"},
                   {"from": "called", "to": "bySource", "port": "left"}, {"from": "sources", "to": "bySource", "port": "right"},
                   {"from": "bySource", "to": "byTarget", "port": "left"}, {"from": "targets", "to": "byTarget", "port": "right"},
                   {"from": "byTarget", "to": "apart"}, {"from": "apart", "to": "grouped"}, {"from": "grouped", "to": "ends"}, {"from": "ends", "to": "emit"}]}
        """;

    [Fact]
    public void An_edge_emitted_from_a_group_names_every_row_of_the_group_forward_and_reverse_like_a_row_level_emit()
    {
        var files = EstateFiles();
        var i = files.FindIndex(f => f.Path.EndsWith("acme.space.module.gkql.json", StringComparison.Ordinal));
        var space = JsonNode.Parse(files[i].Text)!;
        space["imports"]!.AsArray().Add(new JsonObject { ["module"] = "acme.bygroup", ["alias"] = "bg", ["version"] = "1.0.0", ["digest"] = null });
        space["space"]!["graphs"]!.AsArray().Add(new JsonObject { ["name"] = "byGroup", ["projection"] = "bg.pairs", ["inputs"] = new JsonObject { ["master"] = "master" } });
        files[i] = files[i] with { Text = space.ToJsonString() };
        files.AddRange([new SourceFile("acme.bygroup.module.gkql.json", ByGroup), new SourceFile("acme.bygroup.pairs.gkql.json", Pairs)]);
        var h = new SpaceHost(files, new HostOptions { Projections = Repo.Projections });
        using (h)
        {
            new Replay(h, h.Space, h.Adapters, new ReplayOptions { ChunkRows = 200, AdvanceEveryNs = 60_000_000_000, LatenessNs = 60_000_000_000}).Run(Estate);
            h.Finish();
            var grouped = h.Snapshot("byGroup", null)["extent"]!["relationships"]!.AsArray();
            var rowLevel = h.Snapshot("serviceTree", null)["extent"]!["relationships"]!.AsArray().Where(r => r!["type"]!["value"]!.GetValue<string>().EndsWith("DependsOn", StringComparison.Ordinal)).ToList();
            Assert.Single(grouped); Assert.Single(rowLevel);                                                       // web to api
            foreach (var edge in grouped)
            {
                var id = edge!["id"]!["value"]!.GetValue<string>();
                var l = h.Lineage("byGroup", id);
                Assert.True(l["complete"]!.GetValue<bool>());
                Assert.Equal("3", l["contributions"]!.GetValue<string>());                                         // three instance calls make up the service dependency
                Assert.Equal(3, l["sources"]!.AsArray().Count(s => s!["role"]!.GetValue<string>() == "c"));      // the three Calls relationships of the master
                var peer = rowLevel.Single(r => r!["source"]!["value"]!.GetValue<string>() == edge["source"]!["value"]!.GetValue<string>() && r["target"]!["value"]!.GetValue<string>() == edge["target"]!["value"]!.GetValue<string>());
                var rl = h.Lineage("serviceTree", peer!["id"]!["value"]!.GetValue<string>());
                Assert.Equal(rl["sources"]!.AsArray().Select(s => s!["element"]!.GetValue<string>()).Distinct().Order().ToList(),
                    l["sources"]!.AsArray().Select(s => s!["element"]!.GetValue<string>()).Distinct().Order().ToList());     // the same elements as the lift of the service tree (the roles are the variables of each statement)
                foreach (var s in l["sources"]!.AsArray())
                    Assert.Contains(h.LineageReverse("master", s!["element"]!.GetValue<string>())["partOf"]!.AsArray(), p => p!["graph"]!.GetValue<string>() == "byGroup" && p["element"]!.GetValue<string>() == id);
            }
        }
    }

    // ---- lineage through the steps of a projection, on a small world of items and tags ----------------------------------------------

    const string MiniBase = """
        {"module": "t.base", "version": "1.0.0", "imports": [],
         "entities": [{"name": "Item", "properties": [{"name": "key", "type": "Text"}, {"name": "group", "type": "Text"}, {"name": "score", "type": "Text"}]},
                      {"name": "Tag", "properties": [{"name": "key", "type": "Text"}, {"name": "label", "type": "Text"}]}],
         "identities": [{"name": "item", "type": "Item", "components": [{"name": "key", "type": "Text"}]},
                        {"name": "tag", "type": "Tag", "components": [{"name": "key", "type": "Text"}]}],
         "rows": [{"name": "CapabilityRow", "fields": [{"name": "capId", "type": "Text"}, {"name": "name", "type": "Text"}, {"name": "owner", "type": "Text"}, {"name": "status", "type": "Text"}, {"name": "parentId", "type": "Text", "optional": true}]},
                  {"name": "RealizesRow", "fields": [{"name": "capId", "type": "Text"}, {"name": "site", "type": "Text"}, {"name": "namespace", "type": "Text"}, {"name": "service", "type": "Text"}]}]}
        """;

    /// <summary>The row types CapabilityRow and RealizesRow, the rows a host takes from a test: an item is a capability row (its name the group, its owner the score), a tag a realizes row (its site the label).</summary>
    const string MiniIngest = """
        {"graph": "ingest", "ontology": "t.base", "inputs": [{"name": "items", "rows": "t.base.CapabilityRow"}, {"name": "tags", "rows": "t.base.RealizesRow"}], "parameters": [],
         "verbs": [
           {"id": "items", "verb": "rows", "source": "items"},
           {"id": "tags", "verb": "rows", "source": "tags"},
           {"id": "item", "verb": "nodes", "rule": "observed", "target": {"nodes": [
             {"var": "i", "label": "Item", "id": {"identity": "item", "args": [{"ref": "capId"}]}, "props": {"key": {"ref": "capId"}, "group": {"ref": "name"}, "score": {"ref": "owner"}}}]}},
           {"id": "tag", "verb": "nodes", "rule": "observed", "target": {"nodes": [
             {"var": "t", "label": "Tag", "id": {"identity": "tag", "args": [{"ref": "capId"}]}, "props": {"key": {"ref": "capId"}, "label": {"ref": "site"}}}]}}],
         "wires": [{"from": "items", "to": "item"}, {"from": "tags", "to": "tag"}]}
        """;

    const string Rolled = """{"name": "rolled", "projection": "v.roll", "inputs": {"master": "master"}}""";

    /// <summary>A host over the small world: items and tags as authored rows in the master, the module `t.view` with the members `view` (its entities, relationships and identities) and its projection `roll` with `verbs` (its verbs and wires), the space with `graphs`; `imports` and `more` add a module.</summary>
    static SpaceHost Mini(string view, string verbs, string graphs = Rolled, string imports = "", params SourceFile[] more) =>
        new(
        [
            new("t.base.module.gkql.json", MiniBase), new("t.base.ingest.gkql.json", MiniIngest),
            new("t.view.module.gkql.json", """{"module": "t.view", "version": "1.0.0", "imports": [{"module": "t.base", "alias": "base", "version": "1.0.0", "digest": null}], """ + view + "}"),
            new("t.view.roll.gkql.json", """{"graph": "roll", "ontology": "t.view", "inputs": [{"name": "master", "ontology": "t.base"}], "parameters": [], """ + verbs + "}"),
            .. more,
            new("t.space.module.gkql.json", """
                {"module": "t.space", "version": "1.0.0",
                 "imports": [{"module": "t.base", "alias": "base", "version": "1.0.0", "digest": null}, {"module": "t.view", "alias": "v", "version": "1.0.0", "digest": null}
                """ + imports + """
                 ],
                 "space": {"name": "s",
                   "sources": [{"name": "items", "adapter": "record", "rows": "base.CapabilityRow"}, {"name": "tags", "adapter": "record", "rows": "base.RealizesRow"}],
                   "graphs": [{"name": "master", "projection": "base.ingest", "master": true, "inputs": {"items": "items", "tags": "tags"}},
                """ + graphs + "]}}"),
        ], new HostOptions { Projections = Repo.Projections});

    static void Items(SpaceHost h, long seq, params (string Key, string Group, string Score, long W)[] rows)
    {
        var rw = new RowWriter(h.RowLayout("items"), h.Interner);
        foreach (var (key, group, score, w) in rows) { rw.Begin(w); rw.Text("capId", key); rw.Text("name", group); rw.Text("owner", score); rw.Text("status", "live"); }
        h.Ingest("items", rw.Build()!, seq);
    }

    const string Summary = """
        "entities": [{"name": "Summary", "properties": [{"name": "group", "type": "Text"}, {"name": "best", "type": "Integer", "optional": true}]}],
        "identities": [{"name": "summary", "type": "Summary", "components": [{"name": "group", "type": "Text"}]}]
        """;

    /// <summary>The items of the master with their properties, then `steps` one after the other: the verbs of a projection whose wires run in their order.</summary>
    static string Matched(string steps)
    {
        var verbs = new JsonArray(
            JsonNode.Parse("""{"verb": "graph-match", "graph": "master", "pattern": {"nodes": [{"var": "i", "label": "Item"}]}}"""),
            JsonNode.Parse("""{"verb": "project", "columns": {"key": {"ref": "i.key"}, "group": {"ref": "i.group"}, "score": {"ref": "i.score"}}}"""));
        foreach (var step in JsonNode.Parse(steps)!.AsArray().ToList()) verbs.Add(step!.DeepClone());
        var wires = new JsonArray();
        for (var n = 0; n < verbs.Count; n++)
        {
            verbs[n]!["id"] = "s" + n;
            if (n > 0) wires.Add(new JsonObject { ["from"] = "s" + (n - 1), ["to"] = "s" + n });
        }
        return $"\"verbs\": {verbs.ToJsonString()}, \"wires\": {wires.ToJsonString()}";
    }

    /// <summary>Code review 2, defect 16: an element names the elements it is made of also when a `project` or a `where` stands between the match and the summary, between the summary and the step, or between the match and the step. Before, only the first shape named anything.</summary>
    [Theory]
    [InlineData("the summary read directly",
            """
            [{"verb": "summarize", "by": {"group": {"ref": "group"}}, "aggregates": {"best": {"fn": "count"}}},
             {"verb": "nodes", "target": {"nodes": [{"var": "x", "label": "Summary", "id": {"identity": "summary", "args": [{"ref": "group"}]}, "props": {"group": {"ref": "group"}, "best": {"ref": "best"}}}]}}]
            """,
        "a=a1+a2 b=b1", "a=a1 b=b1")]
    [InlineData("a project and a where before the summary",
            """
            [{"verb": "project", "columns": {"grp": {"ref": "group"}, "s": {"ref": "score"}}},
             {"verb": "where", "condition": {"fn": "!=", "args": [{"ref": "s"}, {"lit": "0"}]}},
             {"verb": "summarize", "by": {"group": {"ref": "grp"}}, "aggregates": {"best": {"fn": "count"}}},
             {"verb": "nodes", "target": {"nodes": [{"var": "x", "label": "Summary", "id": {"identity": "summary", "args": [{"ref": "group"}]}, "props": {"group": {"ref": "group"}, "best": {"ref": "best"}}}]}}]
            """,
        "a=a1+a2 b=b1", "a=a1 b=b1")]
    [InlineData("a project and a where after the summary",
            """
            [{"verb": "summarize", "by": {"group": {"ref": "group"}}, "aggregates": {"best": {"fn": "count"}}},
             {"verb": "project", "columns": {"name": {"ref": "group"}, "n": {"ref": "best"}}},
             {"verb": "where", "condition": {"fn": ">", "args": [{"ref": "n"}, {"lit": 0}]}},
             {"verb": "nodes", "target": {"nodes": [{"var": "x", "label": "Summary", "id": {"identity": "summary", "args": [{"ref": "name"}]}, "props": {"group": {"ref": "name"}, "best": {"ref": "n"}}}]}}]
            """,
        "a=a1+a2 b=b1", "a=a1 b=b1")]
    [InlineData("projects on both sides, the second without the key as it was",
            """
            [{"verb": "project", "columns": {"grp": {"ref": "group"}}},
             {"verb": "summarize", "by": {"group": {"ref": "grp"}}, "aggregates": {"best": {"fn": "count"}}},
             {"verb": "project", "columns": {"name": {"fn": "concat", "args": [{"ref": "group"}, {"lit": "!"}]}, "n": {"ref": "best"}}},
             {"verb": "project", "columns": {"name": {"ref": "name"}, "n": {"ref": "n"}}},
             {"verb": "nodes", "target": {"nodes": [{"var": "x", "label": "Summary", "id": {"identity": "summary", "args": [{"ref": "name"}]}, "props": {"group": {"ref": "name"}, "best": {"ref": "n"}}}]}}]
            """,
        "a!=a1+a2 b!=b1", "a!=a1 b!=b1")]
    [InlineData("row by row through a project",
            """
            [{"verb": "project", "columns": {"k": {"ref": "key"}, "s": {"ref": "score"}}},
             {"verb": "where", "condition": {"fn": "!=", "args": [{"ref": "s"}, {"lit": "0"}]}},
             {"verb": "nodes", "target": {"nodes": [{"var": "x", "label": "Summary", "id": {"identity": "summary", "args": [{"ref": "k"}]}, "props": {"group": {"ref": "k"}}}]}}]
            """,
        "a1=a1 a2=a2 b1=b1", "a1=a1 b1=b1")]
    public void An_element_names_what_it_is_made_of_through_project_and_where(string shape, string steps, string named, string afterOneWent)
    {
        using var h = Mini(Summary, Matched(steps));
        string Named()
        {
            var keyOf = h.Entities("master").ToDictionary(x => x["id"].Id(), x => x.Prop("key")!);
            return string.Join(' ', h.Entities("rolled").Select(x => x.Prop("group") + "="
                + string.Join('+', h.Lineage("rolled", x["id"].Id())["sources"]!.AsArray().Select(s => keyOf[s!["element"]!.GetValue<string>()]).Order(StringComparer.Ordinal))).Order(StringComparer.Ordinal));
        }
        Items(h, 1, ("a1", "a", "1", 1), ("a2", "a", "2", 1), ("b1", "b", "3", 1));
        Assert.True(named == Named(), $"{shape}: {Named()}");
        Items(h, 2, ("a2", "a", "2", -1));
        Assert.True(afterOneWent == Named(), $"{shape}, after a2 went: {Named()}");
    }

    /// <summary>The lineage of a row that binds a reference (Def. 3.14): the graph `rolled` holds only relationships between items and tags of the master, so both ends are references there. A reference is an entity of another graph: it is named in the input of the projection whose graph holds its type, and not at all when the projection reads no such graph. The relationship is named in the graph it was matched in.</summary>
    [Theory]
    [InlineData(true, "i@master p@rolled t@master")]
    [InlineData(false, "p@rolled")]
    public void A_reference_is_named_in_the_graph_that_holds_it(bool masterToo, string named)
    {
        const string top = """
            {"module": "t.top", "version": "1.0.0",
             "imports": [{"module": "t.base", "alias": "base", "version": "1.0.0", "digest": null}, {"module": "t.view", "alias": "v", "version": "1.0.0", "digest": null}],
             "relationships": [{"name": "Seen", "from": "base.Item", "to": "base.Tag"}]}
            """;
        const string paired = """
            "verbs": [
              {"id": "items", "verb": "graph-match", "graph": "master", "pattern": {"nodes": [{"var": "i", "label": "Item"}]}},
              {"id": "byGroup", "verb": "project", "columns": {"item": {"ref": "i"}, "g": {"ref": "i.group"}}},
              {"id": "tags", "verb": "graph-match", "graph": "master", "pattern": {"nodes": [{"var": "t", "label": "Tag"}]}},
              {"id": "byKey", "verb": "project", "columns": {"t": {"ref": "t"}, "tk": {"ref": "t.key"}}},
              {"id": "matched", "verb": "join", "kind": "inner", "on": [{"left": "g", "right": "tk"}]},
              {"id": "ends", "verb": "project", "columns": {"item": {"ref": "item"}, "t": {"ref": "t"}}},
              {"id": "paired", "verb": "edges", "target": {
                "nodes": [{"var": "a", "label": "Item", "id": {"ref": "item"}}, {"var": "b", "label": "Tag", "id": {"ref": "t"}}],
                "edges": [{"var": "e", "label": "Paired", "from": "a", "to": "b"}]}}],
            "wires": [{"from": "items", "to": "byGroup"}, {"from": "tags", "to": "byKey"}, {"from": "byGroup", "to": "matched", "port": "left"}, {"from": "byKey", "to": "matched", "port": "right"},
                      {"from": "matched", "to": "ends"}, {"from": "ends", "to": "paired"}]
            """;
        var seenOf = """
            {"graph": "top", "ontology": "t.top", "parameters": [],
             "verbs": [
               {"id": "pairs", "verb": "graph-match", "graph": "rolled", "pattern": {"nodes": [{"var": "i", "label": "Item"}, {"var": "t", "label": "Tag"}], "edges": [{"var": "p", "label": "Paired", "from": "i", "to": "t"}]}},
               {"id": "ends", "verb": "project", "columns": {"i": {"ref": "i"}, "t": {"ref": "t"}}},
               {"id": "seen", "verb": "edges", "target": {
                 "nodes": [{"var": "a", "label": "Item", "id": {"ref": "i"}}, {"var": "b", "label": "Tag", "id": {"ref": "t"}}],
                 "edges": [{"var": "e", "label": "Seen", "from": "a", "to": "b"}]}}],
             "wires": [{"from": "pairs", "to": "ends"}, {"from": "ends", "to": "seen"}],
             "inputs": [{"name": "rolled", "ontology": "t.view"}
            """ + (masterToo ? """, {"name": "master", "ontology": "t.base"}""" : "") + "]}";
        using var h = Mini(Summary + """, "relationships": [{"name": "Paired", "from": "base.Item", "to": "base.Tag"}]""", paired,
            Rolled + """, {"name": "top", "projection": "t2.top", "inputs": {"rolled": "rolled" """ + (masterToo ? """, "master": "master" """ : "") + "}}",
            """, {"module": "t.top", "alias": "t2", "version": "1.0.0", "digest": null}""",
            new SourceFile("t.top.module.gkql.json", top),
            new SourceFile("t.top.top.gkql.json", seenOf));
        var tags = new RowWriter(h.RowLayout("tags"), h.Interner);
        tags.Begin(1); tags.Text("capId", "g1"); tags.Text("site", "L"); tags.Text("namespace", "n"); tags.Text("service", "s");
        h.Ingest("tags", tags.Build()!, 1);
        Items(h, 2, ("a1", "g1", "1", 1));
        var seen = h.Relationships("top", "Seen").Single()["id"].Id();
        var lineage = h.Lineage("top", seen);
        Assert.Equal(named, string.Join(' ', Sources(lineage).Order(StringComparer.Ordinal)));
        foreach (var s in lineage["sources"]!.AsArray())                                // each named element is in the graph it is named in, and knows what it is part of
            Assert.Contains(h.LineageReverse(s!["graph"]!.GetValue<string>(), s["element"]!.GetValue<string>())["partOf"]!.AsArray(), p => p!["element"]!.GetValue<string>() == seen);
    }
}
