using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;
using Sattle.Core;
using Sattle.Language;
using Sattle.Runtime;

namespace Sattle.Tests;

/// <summary>A space of graph documents only (#127): a module and its projection in gkql load into the checked catalog, a shared edge lives exactly as long as one of its contributions (#126), a broken document is reported at the element that breaks it and publishes nothing.</summary>
public class GkqlSpaceTests
{
    /// <summary>Mentions link items: a mention row names two items, the master keeps one node per mention, the view `links` makes both items and one link between them for each mention. Two mentions of the same pair support one link.</summary>
    const string Module = """
        {"module": "pairs", "version": "1.0.0", "imports": [],
         "entities": [{"name": "Item", "properties": [{"name": "name", "type": "Text", "label": true}]},
                      {"name": "Mention", "properties": [{"name": "name", "type": "Text", "label": true}, {"name": "from", "type": "Text"}, {"name": "to", "type": "Text"}]}],
         "relationships": [{"name": "Links", "from": "Item", "to": "Item"}],
         "identities": [{"name": "item", "type": "Item", "components": [{"name": "name", "type": "Text"}]},
                        {"name": "mention", "type": "Mention", "components": [{"name": "name", "type": "Text"}]}],
         "rows": [{"name": "Mention", "fields": [{"name": "name", "type": "Text"}, {"name": "from", "type": "Text"}, {"name": "to", "type": "Text"}]}],
         "space": {"name": "pairs", "sources": [{"name": "mentions", "adapter": "record", "rows": "Mention"}],
                   "graphs": [{"name": "master", "projection": "ingest", "master": true, "inputs": {"mentions": "mentions"}},
                              {"name": "links", "projection": "links", "inputs": {"master": "master"}}]}}
        """;

    const string Ingest = """
        {"graph": "ingest", "ontology": "pairs", "inputs": [{"name": "mentions", "rows": "pairs.Mention"}], "parameters": [],
         "verbs": [
           {"id": "rows", "verb": "rows", "source": "mentions"},
           {"id": "mentions", "verb": "nodes", "rule": "mentions", "target": {"nodes": [
             {"var": "m", "label": "Mention", "id": {"identity": "mention", "args": [{"ref": "name"}]}, "props": {"name": {"ref": "name"}, "from": {"ref": "from"}, "to": {"ref": "to"}}}]}}],
         "wires": [{"from": "rows", "to": "mentions"}]}
        """;

    const string View = """
        {"graph": "links", "ontology": "pairs", "inputs": [{"name": "master", "ontology": "pairs"}], "parameters": [],
         "verbs": [
           {"id": "mentioned", "verb": "graph-match", "graph": "master", "pattern": {"nodes": [{"var": "m", "label": "Mention"}]}},
           {"id": "starts", "verb": "nodes", "rule": "starts", "target": {"nodes": [
             {"var": "a", "label": "Item", "id": {"identity": "item", "args": [{"ref": "m.from"}]}, "props": {"name": {"ref": "m.from"}}}]}},
           {"id": "ends", "verb": "nodes", "rule": "ends", "target": {"nodes": [
             {"var": "b", "label": "Item", "id": {"identity": "item", "args": [{"ref": "m.to"}]}, "props": {"name": {"ref": "m.to"}}}]}},
           {"id": "links", "verb": "edges", "rule": "links", "target": {
             "nodes": [{"var": "a", "label": "Item", "id": {"identity": "item", "args": [{"ref": "m.from"}]}},
                       {"var": "b", "label": "Item", "id": {"identity": "item", "args": [{"ref": "m.to"}]}}],
             "edges": [{"var": "l", "label": "Links", "from": "a", "to": "b"}]}}],
         "wires": [{"from": "mentioned", "to": "starts"}, {"from": "mentioned", "to": "ends"}, {"from": "mentioned", "to": "links"}]}
        """;

    static List<SourceFile> Space(string module = Module, string view = View, params SourceFile[] more) =>
        [new("pairs.module.gkql.json", module), new("pairs.ingest.gkql.json", Ingest), new("pairs.links.gkql.json", view), .. more];

    static (string Module, string Ingest) TwoSourceSpace()
    {
        var module = JsonNode.Parse(Module)!;
        var otherRow = module["rows"]![0]!.DeepClone();
        otherRow["name"] = "Other";
        module["rows"]!.AsArray().Add(otherRow);
        var otherSource = module["space"]!["sources"]![0]!.DeepClone();
        otherSource["name"] = "others";
        otherSource["rows"] = "Other";
        module["space"]!["sources"]!.AsArray().Add(otherSource);
        module["space"]!["graphs"]![0]!["inputs"]!["others"] = "others";

        var ingest = JsonNode.Parse(Ingest)!;
        ingest["inputs"]!.AsArray().Add(new JsonObject { ["name"] = "others", ["rows"] = "pairs.Other" });
        var otherRows = new JsonObject { ["id"] = "otherRows", ["verb"] = "rows", ["source"] = "others" };
        var otherMentions = ingest["verbs"]![1]!.DeepClone();
        otherMentions["id"] = "otherMentions";
        otherMentions["rule"] = "otherMentions";
        ingest["verbs"]!.AsArray().Add(otherRows);
        ingest["verbs"]!.AsArray().Add(otherMentions);
        ingest["wires"]!.AsArray().Add(new JsonObject { ["from"] = "otherRows", ["to"] = "otherMentions" });
        return (module.ToJsonString(), ingest.ToJsonString());
    }

    static (string Module, string Ingest) WithoutMentionSource(string moduleText, string ingestText)
    {
        var module = JsonNode.Parse(moduleText)!;
        var sources = module["space"]!["sources"]!.AsArray();
        sources.Remove(sources.Single(s => (string?)s!["name"] == "mentions"));
        module["space"]!["graphs"]![0]!["inputs"]!.AsObject().Remove("mentions");

        var ingest = JsonNode.Parse(ingestText)!;
        var inputs = ingest["inputs"]!.AsArray();
        inputs.Remove(inputs.Single(i => (string?)i!["name"] == "mentions"));
        var verbs = ingest["verbs"]!.AsArray();
        foreach (var verb in verbs.Where(v => (string?)v!["id"] is "rows" or "mentions").ToList()) verbs.Remove(verb);
        var wires = ingest["wires"]!.AsArray();
        foreach (var wire in wires.Where(w => (string?)w!["from"] == "rows" && (string?)w["to"] == "mentions").ToList()) wires.Remove(wire);
        return (module.ToJsonString(), ingest.ToJsonString());
    }

    public sealed class CommitCrashStore : IDurableStore
    {
        readonly InMemoryGraphStore inner = new();
        public bool CrashAfterNextCommit { get; set; }
        public bool RefuseNextCandidateCommit { get; set; }
        public long JournalCount => inner.JournalCount;
        public void JournalAppend(string body)
        {
            inner.JournalAppend(body);
            if (CrashAfterNextCommit && Entry.KindOf(body) == 'c')
            {
                CrashAfterNextCommit = false;
                throw new IOException("simulated crash after the commit journal entry");
            }
        }
        public IEnumerable<string> JournalRead(long after = 0) => inner.JournalRead(after);
        public void SealPut(long position, string meta, byte[] data) => inner.SealPut(position, meta, data);
        public SealRecord? SealLatest() => inner.SealLatest();
        public HeadInfo Head(GraphKey g) => inner.Head(g);
        public CommitResult Commit(CommitBatch batch)
        {
            if (RefuseNextCandidateCommit && batch.Graph.GraphId.Contains('@', StringComparison.Ordinal))
            {
                RefuseNextCandidateCommit = false;
                return new CommitResult.Rejected("simulated transient candidate failure");
            }
            return inner.Commit(batch);
        }
        public IReadOnlyList<ReadResult> Read(GraphKey g, long revision, IReadOnlyList<ElementKey> keys) => inner.Read(g, revision, keys);
        public AdjacencyPage ScanAdjacency(GraphKey g, long revision, string endpoint, Sattle.Runtime.Direction dir, string? type, int pageSize, string? continuation) => inner.ScanAdjacency(g, revision, endpoint, dir, type, pageSize, continuation);
        public IEnumerable<CommittedPatch> Follow(GraphKey g, long after) => inner.Follow(g, after);
        public SealInfo Seal(GraphKey g, long revision) => inner.Seal(g, revision);
        public IEnumerable<Element> OpenSnapshot(GraphKey g, long revision) => inner.OpenSnapshot(g, revision);
        public void Dispose() => inner.Dispose();
    }

    sealed class LegacyGenerationStore(IDurableStore inner) : IDurableStore
    {
        static GraphKey Legacy(GraphKey key) => key with { GraphId = key.GraphId.Replace("@@", "@", StringComparison.Ordinal) };
        public long JournalCount => inner.JournalCount;
        public void JournalAppend(string body)
        {
            var old = JsonNode.Parse(body)!.AsObject();
            old.Remove("keys");
            inner.JournalAppend(old.ToJsonString());
        }
        public IEnumerable<string> JournalRead(long after = 0) => inner.JournalRead(after);
        public void SealPut(long position, string meta, byte[] data) => inner.SealPut(position, meta, data);
        public SealRecord? SealLatest() => inner.SealLatest();
        public HeadInfo Head(GraphKey g) => inner.Head(Legacy(g));
        public CommitResult Commit(CommitBatch batch) => inner.Commit(batch with { Graph = Legacy(batch.Graph) });
        public IReadOnlyList<ReadResult> Read(GraphKey g, long revision, IReadOnlyList<ElementKey> keys) => inner.Read(Legacy(g), revision, keys);
        public AdjacencyPage ScanAdjacency(GraphKey g, long revision, string endpoint, Sattle.Runtime.Direction dir, string? type, int pageSize, string? continuation) => inner.ScanAdjacency(Legacy(g), revision, endpoint, dir, type, pageSize, continuation);
        public IEnumerable<CommittedPatch> Follow(GraphKey g, long after) => inner.Follow(Legacy(g), after);
        public SealInfo Seal(GraphKey g, long revision) => inner.Seal(Legacy(g), revision);
        public IEnumerable<Element> OpenSnapshot(GraphKey g, long revision) => inner.OpenSnapshot(Legacy(g), revision);
        public void Dispose() => inner.Dispose();
    }

    static SpaceHost Open(List<SourceFile> files)
    {
        var host = new SpaceHost(files, new HostOptions { SpaceName = "pairs", Projections = Repo.Projections });
        host.StartLive(new ReplayOptions { LatenessNs = 0 });
        return host;
    }

    static int seq;
    /// <summary>The capture time of the `n`th envelope: one second after the one before, so no envelope is captured before an earlier one.</summary>
    static string CapturedAt(int n) => new DateTimeOffset(2026, 11, 1, 10, 0, 0, TimeSpan.Zero).AddSeconds(n).ToString("yyyy-MM-ddTHH:mm:ssZ", CultureInfo.InvariantCulture);
    static void Send(SpaceHost host, string key, string from, string to, bool deleted = false, bool flush = true, string row = "Mention")
    {
        var n = Interlocked.Increment(ref seq);
        object payload = deleted ? new { key, deleted = true } : new { key, values = new { name = key, from, to } };
        var line = JsonSerializer.Serialize(new { v = 1, source = "records:" + row, capturedAt = CapturedAt(n), seq = n, key = $"records:{row}/{n}", payload });
        Assert.Equal(SpaceHost.LiveResult.Consumed, host.LiveEnvelope("test", line, n.ToString()));
        if (flush) host.LiveFlush();
    }

    static void FeedCapture(SpaceHost host, string key, string from, string to)
    {
        var n = Interlocked.Increment(ref seq);
        var line = JsonSerializer.Serialize(new
        {
            v = 1, source = "records:Mention", capturedAt = CapturedAt(n), seq = n, key = $"records:Mention/{n}",
            payload = new { key, values = new { name = key, from, to } },
        });
        using var envelope = CaptureReader.Parse(line, "capture", n)!;
        var replay = new Replay(host, host.Space, host.Adapters, new ReplayOptions { LatenessNs = 0 });
        Assert.True(replay.Process(envelope, pace: false));
        replay.FlushPending();
    }

    static List<JsonNode> Links(SpaceHost host, string from, string to)
    {
        var extent = host.Snapshot("links", null)["extent"]!;
        var names = extent["entities"]!.AsArray().ToDictionary(e => e!["id"]!["value"]!.GetValue<string>(), e => e!["properties"]![0]!["value"]!["value"]!.GetValue<string>());
        return [.. extent["relationships"]!.AsArray().Select(r => r!).Where(r => names[r["source"]!["value"]!.GetValue<string>()] == from && names[r["target"]!["value"]!.GetValue<string>()] == to)];
    }

    [Fact]
    public void A_space_of_graph_documents_only_loads_into_the_checked_catalog()
    {
        using var host = Open(Space());
        Assert.Equal(["links", "master"], host.Engine.Graphs.Select(g => g.Name).Order(StringComparer.Ordinal));
        var module = host.Definitions().AsArray().Single(m => m!["name"]!.GetValue<string>() == "pairs")!;
        Assert.All(module["projections"]!.AsArray(), p => Assert.Equal("gkql", p!["language"]!.GetValue<string>()));
    }

    static string Mention(SpaceHost host, string name) =>
        host.Snapshot("master", null)["extent"]!["entities"]!.AsArray().Single(e => e!["properties"]!.AsArray().Any(p => p!["value"]!["value"]!.GetValue<string>() == name))!["id"]!["value"]!.GetValue<string>();

    static List<string> Evidence(SpaceHost host, string link) =>
        [.. host.Lineage("links", link)["sources"]!.AsArray().Select(s => s!["element"]!.GetValue<string>()).Distinct().Order(StringComparer.Ordinal)];

    /// <summary>The witness of #126 on gkql: two mentions support one link. The link appears with the first, survives the first withdrawal with the other mention as its evidence, and goes with the last; an unrelated link stays throughout. The patches create it once and delete it once.</summary>
    [Fact]
    public void A_shared_edge_lives_from_its_first_contribution_to_its_last_withdrawal()
    {
        using var host = Open(Space());
        Send(host, "other", "c", "d");
        var head = host.Engine.Graph("links").Head;
        var counts = new List<int> { Links(host, "a", "b").Count };
        Send(host, "first", "a", "b"); counts.Add(Links(host, "a", "b").Count);
        Send(host, "second", "a", "b"); counts.Add(Links(host, "a", "b").Count);
        var id = Links(host, "a", "b").Single()["id"]!["value"]!.GetValue<string>();
        var (first, second) = (Mention(host, "first"), Mention(host, "second"));
        Assert.Equal(new[] { first, second }.Order(StringComparer.Ordinal), Evidence(host, id));
        Send(host, "first", "", "", deleted: true); counts.Add(Links(host, "a", "b").Count);
        Assert.Equal([second], Evidence(host, id));
        Assert.Single(Links(host, "c", "d"));
        Send(host, "second", "", "", deleted: true); counts.Add(Links(host, "a", "b").Count);
        Assert.Equal([0, 1, 1, 1, 0], counts);
        Assert.Single(Links(host, "c", "d"));
        var touches = host.Patches("links", head).SelectMany(p => p["edits"]!.AsArray()).Select(e => e!)
            .Where(e => e["id"]!.ToJsonString().Contains(id, StringComparison.Ordinal)).Select(e => e["before"] is null ? "create" : e["after"] is null ? "delete" : "update").ToList();
        Assert.Equal(["create", "delete"], touches);
    }

    /// <summary>A text field may hold U+001F, the separator of the record adapter's stored values (#189 F05): an update or a deletion still retracts the row as it was sent, so its link goes and nothing else stays.</summary>
    [Theory]
    [InlineData("a\u001fb", "c", true)]
    [InlineData("a\u001fb", "c", false)]
    [InlineData("\u001f", "\u001f\u001f", true)]
    [InlineData("a\u001f", "\u001fb", false)]
    public void A_text_with_the_unit_separator_is_retracted_as_it_was_sent(string from, string to, bool delete)
    {
        using var host = Open(Space());
        Send(host, "m", from, to);
        Assert.Single(Links(host, from, to));
        Send(host, "m", "x", "y", deleted: delete);
        Assert.Empty(Links(host, from, to));
        Assert.Equal(delete ? 0 : 1, Links(host, "x", "y").Count);
    }

    /// <summary>A commit that renames the source of the master activates its new binding for the live input too (#189 F06): a mention sent after the commit reaches the graph, and retracts one sent before it that was still pending at the commit.</summary>
    [Theory]
    [InlineData("feed", false)]
    [InlineData("feed", true)]
    [InlineData("mentions2", true)]
    public void A_renamed_source_feeds_the_live_input_once_activated(string source, bool pendingBefore)
    {
        using var host = Open(Space());
        if (pendingBefore) Send(host, "m", "a", "b", flush: false);
        var renamed = Module.Replace("""[{"name": "mentions",""", $$"""[{"name": "{{source}}",""")
            .Replace("""{"mentions": "mentions"}""", $$"""{"mentions": "{{source}}"}""");
        host.Commit("pairs", renamed, host.CatalogRevision);
        Assert.Equal(source, Assert.Single(host.Space.Sources).Name);
        Send(host, "m", "c", "d");
        Assert.Empty(Links(host, "a", "b"));
        Assert.Single(Links(host, "c", "d"));
    }

    /// <summary>A source renamed after a flush keeps the rows it already supplied and they can still be retracted through its new binding (#190 D1), both from retained memory and from a durable journal.</summary>
    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void A_renamed_source_keeps_flushed_rows_and_they_can_be_retracted(bool durable)
    {
        var files = Space();
        var options = new HostOptions { SpaceName = "pairs", Projections = Repo.Projections };
        var store = new InMemoryGraphStore();
        var host = durable ? SpaceHost.OpenDurable(store, files, options) : Open(files);
        try
        {
            if (durable) host.StartLive(new ReplayOptions { LatenessNs = 0 });
            Send(host, "m", "a", "b");
            var before = host.Snapshot("links", null)["extent"]!.ToJsonString();
            var digest = host.StateDigest();
            var link = Links(host, "a", "b").Single()["id"]!["value"]!.GetValue<string>();
            var evidence = Evidence(host, link);
            var renamed = Module.Replace("""[{"name": "mentions",""", """[{"name": "renamed",""")
                .Replace("""{"mentions": "mentions"}""", """{"mentions": "renamed"}""");

            host.Commit("pairs", renamed, host.CatalogRevision);

            Assert.Equal(digest, host.StateDigest());
            Assert.Equal(before, host.Snapshot("links", null)["extent"]!.ToJsonString());
            Assert.Equal(evidence, Evidence(host, link));
            Assert.Equal("renamed", Assert.Single(host.Space.Sources).Name);
            if (durable)
            {
                host.Dispose();
                host = SpaceHost.OpenDurable(store, null, options);
                Assert.Equal(digest, host.StateDigest());
                Assert.Equal(before, host.Snapshot("links", null)["extent"]!.ToJsonString());
                Assert.Equal(evidence, Evidence(host, link));
            }

            Send(host, "m", "x", "y", deleted: true);
            Assert.Empty(Links(host, "a", "b"));
            Assert.Empty(Links(host, "x", "y"));
            if (durable)
            {
                digest = host.StateDigest();
                host.Dispose();
                host = SpaceHost.OpenDurable(store, null, options);
                Assert.Equal(digest, host.StateDigest());
                Assert.Empty(Links(host, "a", "b"));
            }
        }
        finally { host.Dispose(); }
    }

    /// <summary>A source name can pass to another row type: two names swapped in one commit, or an old name given to another source later. The rows and progress recorded under each binding keep their row type, so every later activation maps them, from memory and from the journal, and they can still be retracted.</summary>
    [Theory]
    [InlineData("swap", false)]
    [InlineData("swap", true)]
    [InlineData("reuse", false)]
    [InlineData("reuse", true)]
    public void A_source_name_that_passes_to_another_row_type_keeps_the_rows_of_each_binding(string scenario, bool durable)
    {
        (string Mention, string Other)[] steps = scenario == "swap"
            ? [("mentions", "others"), ("others", "mentions"), ("mentions", "others")]
            : [("mentions", "others"), ("renamed", "others"), ("renamed", "mentions"), ("again", "mentions")];
        var (module, ingest) = TwoSourceSpace();
        var files = new List<SourceFile> { new("pairs.module.gkql.json", module), new("pairs.ingest.gkql.json", ingest), new("pairs.links.gkql.json", View) };
        var options = new HostOptions { SpaceName = "pairs", Projections = Repo.Projections };
        var store = new InMemoryGraphStore();
        var host = durable ? SpaceHost.OpenDurable(store, files, options) : new SpaceHost(files, options);
        try
        {
            host.StartLive(new ReplayOptions { LatenessNs = 0 });
            for (var i = 0; i < steps.Length; i++)
            {
                if (i > 0) host.Commit("pairs", Bound(module, steps[i]), host.CatalogRevision);
                Send(host, $"m{i}", $"a{i}", $"b{i}");
                Send(host, $"o{i}", $"c{i}", $"d{i}", row: "Other");
                host.Progress(steps[i].Mention, i + 1, 100 + i);
            }
            if (durable)
            {
                var digest = host.StateDigest();
                host.Dispose();
                host = SpaceHost.OpenDurable(store, null, options);
                Assert.Equal(digest, host.StateDigest());
            }

            for (var i = 0; i < steps.Length; i++)
            {
                Assert.Single(Links(host, $"a{i}", $"b{i}"));
                Assert.Single(Links(host, $"c{i}", $"d{i}"));
                Send(host, $"m{i}", "", "", deleted: true);
                Send(host, $"o{i}", "", "", deleted: true, row: "Other");
                Assert.Empty(Links(host, $"a{i}", $"b{i}"));
                Assert.Empty(Links(host, $"c{i}", $"d{i}"));
            }
        }
        finally { host.Dispose(); }

        static string Bound(string moduleText, (string Mention, string Other) names)
        {
            var module = JsonNode.Parse(moduleText)!;
            module["space"]!["sources"]![0]!["name"] = names.Mention;
            module["space"]!["sources"]![1]!["name"] = names.Other;
            module["space"]!["graphs"]![0]!["inputs"] = new JsonObject { ["mentions"] = names.Mention, ["others"] = names.Other };
            return module.ToJsonString();
        }
    }

    /// <summary>A journal written before envelopes needed a source and an integer seq still opens. Its envelopes are read as they were accepted then (without a source no adapter reads one; a seq that is no number reads as 0), on restart and when a later commit derives the inputs again.</summary>
    [Theory]
    [InlineData("""{"v":1,"capturedAt":"2026-11-01T09:00:00Z","seq":1,"key":"legacy/1","payload":{"key":"old","values":{"name":"old","from":"p","to":"q"}}}""", 0)]
    [InlineData("""{"v":1,"source":"records:Mention","capturedAt":"2026-11-01T09:00:00Z","seq":"1","key":"legacy/1","payload":{"key":"old","values":{"name":"old","from":"p","to":"q"}}}""", 1)]
    public void A_journal_envelope_from_before_the_strict_capture_format_is_read_as_it_was_accepted(string envelope, int links)
    {
        var options = new HostOptions { SpaceName = "pairs", Projections = Repo.Projections };
        var store = new InMemoryGraphStore();
        using (var host = SpaceHost.OpenDurable(store, Space(), options)) host.StartLive(new ReplayOptions { LatenessNs = 0 });
        store.JournalAppend(new Entry.Envelope("test", envelope, "legacy").Text(new Interner()));
        store.JournalAppend(new Entry.Flush().Text(new Interner()));

        using var reopened = SpaceHost.OpenDurable(store, null, options);
        Assert.Equal(links, Links(reopened, "p", "q").Count);
        var renamed = Module.Replace("""[{"name": "mentions",""", """[{"name": "renamed",""")
            .Replace("""{"mentions": "mentions"}""", """{"mentions": "renamed"}""");
        reopened.Commit("pairs", renamed, reopened.CatalogRevision);
        Assert.Equal(links, Links(reopened, "p", "q").Count);
    }

    /// <summary>A graph whose generation-0 name looks like another graph's suffixed store key keeps a separate durable history when a definition rename activates the latter.</summary>
    [Fact]
    public void A_graph_name_cannot_alias_the_next_generation_store_key()
    {
        var initial = JsonNode.Parse(Module)!;
        initial["space"]!["graphs"]![0]!["name"] = "foo@1";
        initial["space"]!["graphs"]![1]!["inputs"]!["master"] = "foo@1";
        var renamed = initial.DeepClone();
        renamed["space"]!["graphs"]![0]!["name"] = "foo";
        renamed["space"]!["graphs"]![1]!["inputs"]!["master"] = "foo";
        var options = new HostOptions { SpaceName = "pairs", Projections = Repo.Projections };
        var store = new InMemoryGraphStore();
        string extent;
        using (var host = SpaceHost.OpenDurable(store, Space(initial.ToJsonString()), options))
        {
            host.StartLive(new ReplayOptions { LatenessNs = 0 });
            Send(host, "m", "a", "b");
            extent = host.Snapshot("foo@1", null)["extent"]!.ToJsonString();
            Assert.Single(Links(host, "a", "b"));

            host.Commit("pairs", renamed.ToJsonString(), host.CatalogRevision);

            Assert.Equal(extent, host.Snapshot("foo", null)["extent"]!.ToJsonString());
            Assert.Single(Links(host, "a", "b"));
        }

        using var restarted = SpaceHost.OpenDurable(store, null, options);
        Assert.Equal(extent, restarted.Snapshot("foo", null)["extent"]!.ToJsonString());
        Assert.Single(Links(restarted, "a", "b"));
    }

    /// <summary>A legal graph name that spells the fallback physical key of another graph remains a distinct store after a seal or whole-journal restart.</summary>
    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void A_graph_name_cannot_take_another_graphs_reserved_generation_key(bool fromSeal)
    {
        const string foo = "foo";
        var physical = "sattle:v2:generation:1:" + Convert.ToHexString(System.Text.Encoding.UTF8.GetBytes(foo)) + ":0";
        var definitions = JsonNode.Parse(Module)!;
        definitions["space"]!["graphs"]![0]!["name"] = foo;
        definitions["space"]!["graphs"]![1]!["name"] = physical;
        definitions["space"]!["graphs"]![1]!["inputs"]!["master"] = foo;
        var options = new HostOptions { SpaceName = "pairs", Projections = Repo.Projections };
        var store = new InMemoryGraphStore();
        var reservedGraphKey = new GraphKey(options.Tenant, physical);
        long reservedHead;
        using (var host = SpaceHost.OpenDurable(store, Space(definitions.ToJsonString()), options))
        {
            host.StartLive(new ReplayOptions { LatenessNs = 0 });
            Send(host, "first", "a", "b");
            host.Commit("pairs", definitions.ToJsonString().Replace("\"label\":true", "\"label\":false"), host.CatalogRevision);
            Assert.Single(host.Snapshot(foo, null)["extent"]!["entities"]!.AsArray());
            Assert.Equal(2, host.Snapshot(physical, null)["extent"]!["entities"]!.AsArray().Count);
            reservedHead = store.Head(reservedGraphKey).Head;
            Assert.True(reservedHead > 0);
            host.Seal();
        }

        using var restarted = SpaceHost.OpenDurable(store, null, options with { UseSeal = fromSeal });
        Assert.NotNull(restarted.Restart);
        Assert.Equal(fromSeal, restarted.Restart!.FromSeal);
        Assert.Single(restarted.Snapshot(foo, null)["extent"]!["entities"]!.AsArray());
        Assert.Equal(2, restarted.Snapshot(physical, null)["extent"]!["entities"]!.AsArray().Count);

        Send(restarted, "second", "c", "d");

        Assert.Equal(2, restarted.Snapshot(foo, null)["extent"]!["entities"]!.AsArray().Count);
        Assert.Equal(4, restarted.Snapshot(physical, null)["extent"]!["entities"]!.AsArray().Count);
        Assert.Equal(reservedHead, store.Head(reservedGraphKey).Head);
    }

    /// <summary>A graph name containing an at-sign keeps using its old `name@generation` history after the key spelling is made unambiguous.</summary>
    [Fact]
    public void Legacy_generation_store_keys_are_reused()
    {
        var renamed = JsonNode.Parse(Module)!;
        renamed["space"]!["graphs"]![0]!["name"] = "foo@1";
        renamed["space"]!["graphs"]![1]!["inputs"]!["master"] = "foo@1";
        var options = new HostOptions { SpaceName = "pairs", Projections = Repo.Projections };
        var store = new InMemoryGraphStore();
        var legacyKey = new GraphKey(options.Tenant, "foo@1@1");
        var escapedKey = new GraphKey(options.Tenant, "foo@@1@1");
        string extent;
        using (var host = SpaceHost.OpenDurable(new LegacyGenerationStore(store), Space(), options))
        {
            host.StartLive(new ReplayOptions { LatenessNs = 0 });
            Send(host, "m", "a", "b");
            host.Commit("pairs", renamed.ToJsonString(), host.CatalogRevision);
            extent = host.Snapshot("foo@1", null)["extent"]!.ToJsonString();
            Assert.True(store.Head(legacyKey).Head > 0);
            Assert.Equal(0, store.Head(escapedKey).Head);
        }

        using var restarted = SpaceHost.OpenDurable(store, null, options);
        Assert.Equal(extent, restarted.Snapshot("foo@1", null)["extent"]!.ToJsonString());
        var oldHead = store.Head(legacyKey).Head;
        Send(restarted, "next", "c", "d");
        Assert.True(store.Head(legacyKey).Head > oldHead);
        Assert.Equal(0, store.Head(escapedKey).Head);
    }

    /// <summary>An old generation-0 name can be activated as a store in which that name was once the raw key; the next generation cannot continue writing into it.</summary>
    [Fact]
    public void A_legacy_generation_zero_name_does_not_block_the_next_generation()
    {
        var initial = JsonNode.Parse(Module)!;
        initial["space"]!["graphs"]![0]!["name"] = "foo@1";
        initial["space"]!["graphs"]![1]!["inputs"]!["master"] = "foo@1";
        var renamed = initial.DeepClone();
        renamed["space"]!["graphs"]![0]!["name"] = "foo";
        renamed["space"]!["graphs"]![1]!["inputs"]!["master"] = "foo";
        var options = new HostOptions { SpaceName = "pairs", Projections = Repo.Projections };
        var store = new InMemoryGraphStore();
        var legacyKey = new GraphKey(options.Tenant, "foo@1");
        string extent;
        using (var host = SpaceHost.OpenDurable(new LegacyGenerationStore(store), Space(initial.ToJsonString()), options))
        {
            host.StartLive(new ReplayOptions { LatenessNs = 0 });
            Send(host, "m", "a", "b");
            extent = host.Snapshot("foo@1", null)["extent"]!.ToJsonString();
        }

        using (var host = SpaceHost.OpenDurable(store, null, options))
        {
            Assert.Equal(extent, host.Snapshot("foo@1", null)["extent"]!.ToJsonString());
            host.Commit("pairs", renamed.ToJsonString(), host.CatalogRevision);
            Assert.Equal(extent, host.Snapshot("foo", null)["extent"]!.ToJsonString());
            host.Seal();
        }
        var oldHead = store.Head(legacyKey).Head;
        Assert.True(oldHead > 0);

        using var restarted = SpaceHost.OpenDurable(store, null, options);
        Assert.True(restarted.Restart!.FromSeal);
        Assert.Equal(extent, restarted.Snapshot("foo", null)["extent"]!.ToJsonString());
        Send(restarted, "next", "c", "d");
        Assert.Equal(oldHead, store.Head(legacyKey).Head);
    }

    /// <summary>A seal keeps source identities from before a rename so an activation after a seal restart can replay both sides of the rename and still retract their rows.</summary>
    [Fact]
    public void A_sealed_rename_keeps_source_identity_for_a_later_activation_and_retraction()
    {
        var options = new HostOptions { SpaceName = "pairs", Projections = Repo.Projections };
        var store = new InMemoryGraphStore();
        string digest;
        using (var host = SpaceHost.OpenDurable(store, Space(), options))
        {
            host.StartLive(new ReplayOptions { LatenessNs = 0 });
            FeedCapture(host, "old", "a", "b");
            host.Progress("mentions", 1, 100);
            var firstRename = Module.Replace("""[{"name": "mentions",""", """[{"name": "renamed",""")
                .Replace("""{"mentions": "mentions"}""", """{"mentions": "renamed"}""");
            host.Commit("pairs", firstRename, host.CatalogRevision);
            Send(host, "new", "c", "d");
            host.Progress("renamed", 2, 101);
            digest = host.StateDigest();
            host.Seal();
            Send(host, "third", "e", "f");
            digest = host.StateDigest();
        }

        using (var host = SpaceHost.OpenDurable(store, null, options))
        {
            Assert.NotNull(host.Restart);
            Assert.True(host.Restart!.FromSeal);
            Assert.True(host.Restart.EntriesReplayed > 0);
            Assert.Equal(digest, host.StateDigest());
            var secondRename = Module.Replace("""[{"name": "mentions",""", """[{"name": "renamedAgain",""")
                .Replace("""{"mentions": "mentions"}""", """{"mentions": "renamedAgain"}""");

            host.Commit("pairs", secondRename, host.CatalogRevision);

            Assert.Equal(digest, host.StateDigest());
            Assert.Single(Links(host, "a", "b"));
            Assert.Single(Links(host, "c", "d"));
            Assert.Single(Links(host, "e", "f"));
            Send(host, "old", "", "", deleted: true);
            Assert.Empty(Links(host, "a", "b"));
            Assert.Single(Links(host, "c", "d"));
            Send(host, "new", "", "", deleted: true);
            Assert.Empty(Links(host, "c", "d"));
            Send(host, "third", "", "", deleted: true);
            Assert.Empty(Links(host, "e", "f"));
            digest = host.StateDigest();
        }

        using var restarted = SpaceHost.OpenDurable(store, null, options);
        Assert.NotNull(restarted.Restart);
        Assert.True(restarted.Restart!.FromSeal);
        Assert.True(restarted.Restart.EntriesReplayed > 0);
        Assert.Equal(digest, restarted.StateDigest());
        Assert.Empty(Links(restarted, "a", "b"));
        Assert.Empty(Links(restarted, "c", "d"));
        Assert.Empty(Links(restarted, "e", "f"));
    }

    /// <summary>A failed activation consumes a store generation without changing the active engine; a seal and its later activations use the active generation for heads and the consumed generation for the next namespace.</summary>
    [Fact]
    public void A_failed_activation_does_not_change_the_active_generation_saved_in_a_seal()
    {
        var options = new HostOptions { SpaceName = "pairs", Projections = Repo.Projections };
        var store = new InMemoryGraphStore();
        var (module, ingest) = TwoSourceSpace();
        var files = new List<SourceFile>
        {
            new("pairs.module.gkql.json", module),
            new("pairs.ingest.gkql.json", ingest),
            new("pairs.links.gkql.json", View),
        };
        string digest;
        using (var host = SpaceHost.OpenDurable(store, files, options))
        {
            host.StartLive(new ReplayOptions { LatenessNs = 0 });
            Send(host, "other", "c", "d", row: "Other");
            Send(host, "kept", "a", "b");
            Assert.Single(Links(host, "a", "b"));
            Assert.Single(Links(host, "c", "d"));
            var (badModule, badIngest) = WithoutMentionSource(module, ingest);
            var draft = host.CreateDraft(null)["draft"]!.GetValue<string>();
            Assert.False(host.SetDraftText(draft, "pairs", badModule, 0)["ok"]!.GetValue<bool>());
            Assert.True(host.SetDraftText(draft, "pairs.ingest.gkql.json", badIngest, 1)["ok"]!.GetValue<bool>());

            var error = Assert.Throws<HostError>(() => host.CommitDraft(draft, host.CatalogRevision));

            Assert.Equal("ActivationRejected", error.Code);
            Assert.Contains("retained row input from source 'mentions'", error.Message);
            Assert.Equal(module, host.Definition("pairs"));
            Assert.Equal(ingest, host.Definition("pairs.ingest.gkql.json"));
            Assert.Single(Links(host, "a", "b"));
            Assert.Single(Links(host, "c", "d"));
            digest = host.StateDigest();
            host.Seal();
        }

        using (var host = SpaceHost.OpenDurable(store, null, options))
        {
            Assert.NotNull(host.Restart);
            Assert.True(host.Restart!.FromSeal);
            Assert.Equal(digest, host.StateDigest());
            Assert.Single(Links(host, "a", "b"));
            Assert.Single(Links(host, "c", "d"));
            var renamed = JsonNode.Parse(module)!;
            renamed["space"]!["sources"]![0]!["name"] = "renamed";
            renamed["space"]!["graphs"]![0]!["inputs"]!["mentions"] = "renamed";

            host.Commit("pairs", renamed.ToJsonString(), host.CatalogRevision);

            Assert.Equal(digest, host.StateDigest());
            Send(host, "kept", "", "", deleted: true);
            Assert.Empty(Links(host, "a", "b"));
            Assert.Single(Links(host, "c", "d"));
            digest = host.StateDigest();
        }

        using var restarted = SpaceHost.OpenDurable(store, null, options);
        Assert.NotNull(restarted.Restart);
        Assert.True(restarted.Restart!.FromSeal);
        Assert.Equal(digest, restarted.StateDigest());
        Assert.Empty(Links(restarted, "a", "b"));
        Assert.Single(Links(restarted, "c", "d"));
    }

    /// <summary>A terminal activation journal entry left by a crash is recovered: if it is deterministically rejected, recovery keeps the old catalog/state, writes the refusal marker, and a later activation uses a fresh generation.</summary>
    [Fact]
    public void A_terminal_unmappable_commit_is_refused_durably_during_recovery()
    {
        var options = new HostOptions { SpaceName = "pairs", Projections = Repo.Projections };
        var store = new CommitCrashStore();
        var (module, ingest) = TwoSourceSpace();
        var files = new List<SourceFile>
        {
            new("pairs.module.gkql.json", module),
            new("pairs.ingest.gkql.json", ingest),
            new("pairs.links.gkql.json", View),
        };
        string digest;
        var (badModule, badIngest) = WithoutMentionSource(module, ingest);
        using (var host = SpaceHost.OpenDurable(store, files, options))
        {
            host.StartLive(new ReplayOptions { LatenessNs = 0 });
            Send(host, "other", "c", "d", row: "Other");
            Send(host, "kept", "a", "b");
            digest = host.StateDigest();
            var draft = host.CreateDraft(null)["draft"]!.GetValue<string>();
            Assert.False(host.SetDraftText(draft, "pairs", badModule, 0)["ok"]!.GetValue<bool>());
            Assert.True(host.SetDraftText(draft, "pairs.ingest.gkql.json", badIngest, 1)["ok"]!.GetValue<bool>());
            store.CrashAfterNextCommit = true;

            Assert.Throws<IOException>(() => host.CommitDraft(draft, host.CatalogRevision));

            Assert.Equal(digest, host.StateDigest());
            Assert.Equal(module, host.Definition("pairs"));
            Assert.Equal('c', store.JournalRead().Select(Entry.KindOf).Last());
        }

        using (var host = SpaceHost.OpenDurable(store, null, options))
        {
            Assert.NotNull(host.Restart);
            Assert.False(host.Restart!.FromSeal);
            Assert.Equal(digest, host.StateDigest());
            Assert.Equal(module, host.Definition("pairs"));
            Assert.Single(Links(host, "a", "b"));
            Assert.Single(Links(host, "c", "d"));
            Assert.Equal('x', store.JournalRead().Select(Entry.KindOf).Last());
            var renamed = JsonNode.Parse(module)!;
            renamed["space"]!["sources"]![0]!["name"] = "renamed";
            renamed["space"]!["graphs"]![0]!["inputs"]!["mentions"] = "renamed";

            host.Commit("pairs", renamed.ToJsonString(), host.CatalogRevision);

            Assert.Equal(digest, host.StateDigest());
            Send(host, "kept", "", "", deleted: true);
            Assert.Empty(Links(host, "a", "b"));
            Assert.Single(Links(host, "c", "d"));
            digest = host.StateDigest();
        }

        using var restarted = SpaceHost.OpenDurable(store, null, options);
        Assert.NotNull(restarted.Restart);
        Assert.Equal(digest, restarted.StateDigest());
        Assert.Empty(Links(restarted, "a", "b"));
        Assert.Single(Links(restarted, "c", "d"));
    }

    /// <summary>A durable c,x pair is authoritative even if its candidate failure was transient: recovery consumes the generation without replaying the refused definition.</summary>
    [Fact]
    public void A_durably_refused_commit_is_skipped_during_recovery()
    {
        var options = new HostOptions { SpaceName = "pairs", Projections = Repo.Projections };
        var store = new CommitCrashStore();
        string digest;
        var renamed = Module.Replace("""[{"name": "mentions",""", """[{"name": "renamed",""")
            .Replace("""{"mentions": "mentions"}""", """{"mentions": "renamed"}""");
        using (var host = SpaceHost.OpenDurable(store, Space(), options))
        {
            host.StartLive(new ReplayOptions { LatenessNs = 0 });
            Send(host, "m", "a", "b");
            digest = host.StateDigest();
            store.RefuseNextCandidateCommit = true;

            var error = Assert.Throws<HostError>(() => host.Commit("pairs", renamed, host.CatalogRevision));

            Assert.Equal("ActivationRejected", error.Code);
            Assert.Contains("simulated transient candidate failure", error.Message);
            Assert.Equal(Module, host.Definition("pairs"));
            Assert.Equal("mentions", Assert.Single(host.Space.Sources).Name);
            Assert.Equal(["c", "x"], store.JournalRead().Select(e => Entry.KindOf(e).ToString()).TakeLast(2));
            Assert.Equal(digest, host.StateDigest());
        }

        using (var host = SpaceHost.OpenDurable(store, null, options))
        {
            Assert.NotNull(host.Restart);
            Assert.Equal(digest, host.StateDigest());
            Assert.Equal(Module, host.Definition("pairs"));
            Assert.Equal("mentions", Assert.Single(host.Space.Sources).Name);
            Assert.Single(Links(host, "a", "b"));

            host.Commit("pairs", renamed, host.CatalogRevision);

            Assert.Equal("renamed", Assert.Single(host.Space.Sources).Name);
            Assert.Equal(digest, host.StateDigest());
            Send(host, "m", "", "", deleted: true);
            Assert.Empty(Links(host, "a", "b"));
            digest = host.StateDigest();
        }

        using var restarted = SpaceHost.OpenDurable(store, null, options);
        Assert.Equal(digest, restarted.StateDigest());
        Assert.Equal("renamed", Assert.Single(restarted.Space.Sources).Name);
        Assert.Empty(Links(restarted, "a", "b"));
    }

    /// <summary>A retained input is not reassigned to a source with a different adapter row type: activation refuses that history and leaves the current graph live.</summary>
    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void A_source_without_a_matching_row_type_refuses_retained_rows_clearly(bool durable)
    {
        var original = JsonNode.Parse(Module)!;
        original["rows"]!.AsArray().Add(original["rows"]![0]!.DeepClone());
        original["rows"]![1]!["name"] = "Other";
        var other = original["space"]!["sources"]![0]!.DeepClone();
        other["name"] = "other";
        other["rows"] = "Other";
        original["space"]!["sources"]!.AsArray().Add(other);
        var files = Space(original.ToJsonString());
        var options = new HostOptions { SpaceName = "pairs", Projections = Repo.Projections };
        var store = new InMemoryGraphStore();
        var host = durable ? SpaceHost.OpenDurable(store, files, options) : Open(files);
        try
        {
            if (durable) host.StartLive(new ReplayOptions { LatenessNs = 0 });
            Send(host, "m", "a", "b");
            var candidate = original.DeepClone();
            candidate["space"]!["sources"]!.AsArray().RemoveAt(0);
            candidate["space"]!["graphs"]![0]!["inputs"]!["mentions"] = "other";
            var projection = JsonNode.Parse(Ingest)!;
            projection["inputs"]![0]!["rows"] = "pairs.Other";
            var draft = host.CreateDraft(null)["draft"]!.GetValue<string>();
            Assert.False(host.SetDraftText(draft, "pairs", candidate.ToJsonString(), 0)["ok"]!.GetValue<bool>());
            Assert.True(host.SetDraftText(draft, "pairs.ingest.gkql.json", projection.ToJsonString(), 1)["ok"]!.GetValue<bool>());

            var error = Assert.Throws<HostError>(() => host.CommitDraft(draft, host.CatalogRevision));

            Assert.Equal("ActivationRejected", error.Code);
            Assert.Contains("retained row input from source 'mentions'", error.Message);
            Assert.Contains("adapter 'record'", error.Message);
            Assert.Contains("row type 'Mention'", error.Message);
            Assert.Contains("no candidate source with the same adapter and row type", error.Message);
            Assert.Single(Links(host, "a", "b"));
            Send(host, "m", "", "", deleted: true);
            Assert.Empty(Links(host, "a", "b"));
        }
        finally { host.Dispose(); }
    }

    static string Digest(SpaceHost host) => host.Definitions().AsArray().Single(m => m!["name"]!.GetValue<string>() == "pairs")!["digest"]!.GetValue<string>();

    /// <summary>Documents to catalog to documents and back: the texts come out as they went in, the second catalog has the same digest, and the authored verb and rule ids name its operators (`op:ID_n`) and rules.</summary>
    [Fact]
    public void A_round_trip_keeps_the_authored_ids_and_the_meaning()
    {
        using var host = Open(Space());
        using var again = Open([.. host.DefinitionFiles()]);
        foreach (var name in new[] { "pairs", "pairs.ingest.gkql.json", "pairs.links.gkql.json" }) Assert.Equal(host.Definition(name), again.Definition(name));
        Assert.Equal(Digest(host), Digest(again));
        var ids = again.Catalog.Graph.Entities.Select(e => e.Id).Where(id => id.StartsWith("d:pairs/projection:links/", StringComparison.Ordinal)).ToHashSet();
        Assert.All(new[] { "starts", "ends", "links" }, verb => Assert.Contains($"d:pairs/projection:links/op:{verb}_1", ids));
        Assert.All(new[] { "starts", "ends", "links" }, rule => Assert.Contains($"d:pairs/projection:links/rule:{rule}", ids));
    }

    /// <summary>A release is `d:{module}@{version}` with the digest of its facts. A text change with the same facts (here: the module written on one line) makes no revision and no release; a change of the facts makes a release that supersedes the first.</summary>
    [Fact]
    public void A_text_change_with_the_same_facts_makes_no_release()
    {
        using var host = Open(Space());
        var (revision, digest) = (host.CatalogRevision, Digest(host));
        var release = host.Catalog.Graph.Entity("d:pairs@1.0.0")!;
        Assert.Equal(digest, release.Props.Text(Sattle.Core.Ids.KProp("digest")));
        host.Commit("pairs", JsonNode.Parse(Module)!.ToJsonString(), revision);
        Assert.Equal(revision, host.CatalogRevision);
        Assert.Equal(digest, Assert.Single(host.Releases("pairs").AsArray())!["digest"]!.GetValue<string>());
        host.Commit("pairs", Module.Replace("\"label\": true", "\"label\": false"), revision);
        var releases = host.Releases("pairs").AsArray();
        Assert.Equal(2, releases.Count);
        Assert.Equal(digest, releases[1]!["supersedes"]!.GetValue<string>());
        Assert.NotEqual(digest, Digest(host));
    }

    public static TheoryData<string, string, string, string> Broken() => new()
    {
        { "duplicate verb id", Module, View.Replace("\"id\": \"links\"", "\"id\": \"ends\""), "d:pairs/projection:links/verb:ends" },
        { "dangling wire", Module, View.Replace("{\"from\": \"mentioned\", \"to\": \"links\"}", "{\"from\": \"mentioned\", \"to\": \"nowhere\"}"), "d:pairs/projection:links/wire:mentioned>nowhere.in" },
        { "layout key", Module, View.Replace("\"id\": \"starts\",", "\"id\": \"starts\", \"position\": {\"x\": 120, \"y\": 40},"), "d:pairs/projection:links" },
        { "import cycle", Module.Replace("\"imports\": []", "\"imports\": [{\"module\": \"cycle\", \"version\": \"1.0.0\", \"alias\": \"c\"}]"), View, "d:cycle" },
    };

    /// <summary>A broken document is reported at the element that breaks it, in the file that holds it, and the host does not start on a partial catalog.</summary>
    [Theory, MemberData(nameof(Broken))]
    public void A_broken_document_is_reported_at_its_element_and_publishes_nothing(string why, string module, string view, string focus)
    {
        var cycle = new SourceFile("cycle.module.gkql.json", """
            {"module": "cycle", "version": "1.0.0", "imports": [{"module": "pairs", "version": "1.0.0", "alias": "p"}], "entities": [{"name": "Other", "properties": []}]}
            """);
        var result = new Catalog(Repo.Projections).Load(Space(module, view, cycle));
        var error = result.Diagnostics.First(d => d.IsError);
        Assert.True(focus == error.Focus, $"{why}: {error}");
        Assert.NotNull(error.File);
        Assert.Throws<InvalidOperationException>(() => new SpaceHost(Space(module, view, cycle), new HostOptions { SpaceName = "pairs", Projections = Repo.Projections }));
    }

    /// <summary>A commit of two documents where one is broken publishes neither: the catalog revision and both texts stay as they were.</summary>
    [Fact]
    public void A_commit_with_a_broken_document_publishes_no_part_of_it()
    {
        using var host = Open(Space());
        var revision = host.CatalogRevision;
        var module = host.Definition("pairs");
        var view = host.Definition("pairs.links.gkql.json");
        var draft = host.CreateDraft(null)["draft"]!.GetValue<string>();
        Assert.True(host.SetDraftText(draft, "pairs", module.Replace("\"label\": true", "\"label\": false"), 0)["ok"]!.GetValue<bool>());
        Assert.False(host.SetDraftText(draft, "pairs.links.gkql.json", View.Replace("\"to\": \"links\"", "\"to\": \"nowhere\""), 1)["ok"]!.GetValue<bool>());
        Assert.Equal("Invalid", Assert.Throws<HostError>(() => host.CommitDraft(draft, revision)).Code);
        Assert.Equal(revision, host.CatalogRevision);
        Assert.Equal(module, host.Definition("pairs"));
        Assert.Equal(view, host.Definition("pairs.links.gkql.json"));
    }

    /// <summary>The kiln example space, end to end from graph documents (#128): readings make the instrument hot, a threshold edit makes it ready, both survive a restart, and restoring the previous release makes it hot again.
    /// The fold decides a window three windows after it ends (#151 D5), so the instrument is hot from the tick at 10:05, which closes the window from 10:01.</summary>
    [Fact]
    public void A_space_of_graph_documents_runs_through_an_edit_a_restart_and_a_restore()
    {
        var kiln = Path.Combine(Repo.Root, "engine", "examples", "kiln");
        var options = new HostOptions { SpaceName = "kiln", Projections = Repo.Projections };
        const string rating = "workshop.rating.gkql.json";
        static string State(SpaceHost h) => Assert.Single(h.Entities("rating", "Instrument")).Prop("state")!;
        static string Threshold(string text, int enterAfter)
        {
            var program = JsonNode.Parse(text)!;
            program["verbs"]!.AsArray().Single(v => (string?)v!["id"] == "crossingPolicy")!["columns"]!["enterAfter"] = new JsonObject { ["lit"] = enterAfter };
            return program.ToJsonString();
        }
        static string Described(string module)
        {
            var m = JsonNode.Parse(module)!;
            m["entities"]!.AsArray().Single(e => (string?)e!["name"] == "Batch")!["properties"]!.AsArray().Single(p => (string?)p!["name"] == "completion")!["optional"] = true;
            return m.ToJsonString();
        }
        var store = new InMemoryGraphStore();
        string original, originalModule;
        using (var host = SpaceHost.OpenDurable(store, Catalog.ReadDirectory(kiln), options))
        {
            host.StartLive(new ReplayOptions { LatenessNs = 0 });
            var position = 0;
            foreach (var line in File.ReadLines(Path.Combine(kiln, "capture", "kiln.ndjson")))
            {
                Assert.Equal(SpaceHost.LiveResult.Consumed, host.LiveEnvelope("kiln-feed", line, (++position).ToString()));
                host.LiveFlush();
                if ((string?)JsonNode.Parse(line)!["source"] == "records:Clock" && DateTimeOffset.Parse((string)JsonNode.Parse(line)!["capturedAt"]!).Minute == 5) break;
            }
            Assert.Equal("Hot", State(host));
            original = host.Definition(rating);
            originalModule = host.Definition("workshop");
            var edit = host.CreateDraft(null)["draft"]!.GetValue<string>();
            host.SetDraftText(edit, "workshop", Described(originalModule), 0);
            host.SetDraftText(edit, rating, Threshold(original, 4), 1);
            host.CommitDraft(edit, host.CatalogRevision);
            Assert.Equal("Ready", State(host));
            host.Seal();
        }
        using var restarted = RestartTests.Reopen(store, options);
        Assert.Equal("Ready", State(restarted));
        Assert.Equal(Threshold(original, 4), restarted.Definition(rating));
        Assert.Equal(Described(originalModule), restarted.Definition("workshop"));
        var releases = restarted.Releases("workshop").AsArray();
        var previous = releases.First(r => r!["supersedes"] is null)!["digest"]!.GetValue<string>();
        var draft = restarted.CreateDraft(null)["draft"]!.GetValue<string>();
        restarted.Restore(draft, previous);
        restarted.CommitDraft(draft, restarted.CatalogRevision);
        Assert.Equal("Hot", State(restarted));
        Assert.Equal(original, restarted.Definition(rating));
        Assert.Equal(originalModule, restarted.Definition("workshop"));
        Assert.Equal(originalModule, restarted.ReleaseText(previous));
    }
}
