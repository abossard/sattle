using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Sattle.Core;
using Sattle.Language;

namespace Sattle.Runtime;

/// <summary>The ordered journal of everything that entered a served space: input batches, logical-time advances, losses, definition commits, the end marker. It is written before the engine sees an input, so a crash leaves at most one entry the stores have not caught up with. Restart replays it (paper Ch. 9: the input log is the durable source of the derived state).</summary>
public interface IJournalStore
{
    long JournalCount { get; }
    void JournalAppend(string body);
    /// <summary>The entries with a position above `after` (1-based positions, in order); 0 reads the whole journal.</summary>
    IEnumerable<string> JournalRead(long after = 0);
    /// <summary>Stores a seal: the state of the space after the first `position` journal entries (a compressed snapshot) with its description. The latest two are kept.</summary>
    void SealPut(long position, string meta, byte[] data);
    SealRecord? SealLatest();
}

public sealed record SealRecord(long Position, string Meta, byte[] Data);

/// <summary>The durable-store graph selected for one logical graph in one activation generation.</summary>
public sealed record DurableGraphKeyMapping(string Tenant, int Generation, string GraphId, string StoreGraphId)
{
    internal static JsonArray Json(IEnumerable<DurableGraphKeyMapping> mappings) =>
        new([.. mappings.Select(x => (JsonNode)new JsonObject { ["tenant"] = x.Tenant, ["generation"] = x.Generation, ["graph"] = x.GraphId, ["store"] = x.StoreGraphId })]);

    internal static List<DurableGraphKeyMapping>? Parse(JsonNode? node) =>
        node is null ? null : [.. node.AsArray().Select(x => new DurableGraphKeyMapping(
            x!["tenant"]!.GetValue<string>(), x["generation"]!.GetValue<int>(), x["graph"]!.GetValue<string>(), x["store"]!.GetValue<string>()))];
}

/// <summary>One entry of the journal, as a value. The journal is the ordered list of these, and everything that enters a space is one of them. `Text` is the stored form and `Parse` reads it back; the stored form of every kind is the one journals have always had.</summary>
public closed record Entry
{
    /// <summary>The first entry: what the space was started with.</summary>
    public sealed record Header(string Tenant, string Space, string Mode, IReadOnlyList<SourceFile> Files, IReadOnlyList<DurableGraphKeyMapping>? Keys = null) : Entry;
    /// <summary>A batch of source rows.</summary>
    public sealed record Rows(string Source, long Seq, Batch Batch) : Entry;
    public sealed record Group(EngineInput.Group Input) : Entry;
    /// <summary>Logical time moves on to `Lambda`.</summary>
    public sealed record Advance(long Lambda, long Seq) : Entry;
    /// <summary>A source has reported everything up to `Until`.</summary>
    public sealed record Progress(string Source, long Until, long Seq) : Entry;
    /// <summary>A source lost `Count` records at `Time`.</summary>
    public sealed record Coverage(string Source, long From, long Until) : Entry;
    public sealed record Loss(long Time, long Count, string Reason, string? Source = null, long? Until = null) : Entry;
    /// <summary>The input has ended.</summary>
    public sealed record Finish : Entry;
    /// <summary>A live input starts, with the options its envelopes are read with.</summary>
    public sealed record Receipt(string Body) : Entry;
    public sealed record Capture(bool Open) : Entry;
    public sealed record AdapterState(string Records) : Entry;
    public sealed record LiveStart(ReplayOptions Options) : Entry;
    /// <summary>One envelope of a live source, and the position of the source after it.</summary>
    public sealed record Envelope(string Source, string Body, string After) : Entry;
    /// <summary>An envelope of a live source that was not consumed (a duplicate, or not an envelope): only the position of the source after it.</summary>
    public sealed record Skipped(string Source, string After, bool Invalid = false) : Entry;
    /// <summary>The pending rows of the live input go to the engine here.</summary>
    public sealed record Flush : Entry;
    /// <summary>An event that is not stored used a sequence number (a draft event).</summary>
    public sealed record SequenceStep : Entry;
    /// <summary>A definition commit: the new text of each module, against the catalog revision it expects.</summary>
    public sealed record Commit(long Expected, IReadOnlyDictionary<string, string?> Texts, IReadOnlyList<DurableGraphKeyMapping>? Keys = null) : Entry;
    /// <summary>The definition commit before this entry was refused when it was activated.</summary>
    public sealed record CommitRefused : Entry;
    /// <summary>The engine refused an input of the entry before this one: the `Input`-th that the entry gave, counted from 1. A restart and a new definition leave it out.</summary>
    public sealed record InputRefused(int Input) : Entry;

    /// <summary>The options of a live input as stored (in a `LiveStart` and in a seal).</summary>
    public static string OptionsText(ReplayOptions o) => new JsonObject { ["c"] = o.ChunkRows, ["a"] = o.AdvanceEveryNs, ["l"] = o.LatenessNs, ["f"] = o.FlushAtEnd }.ToJsonString();
    public static ReplayOptions ParseOptions(string text) { var n = JsonNode.Parse(text)!; return new ReplayOptions { ChunkRows = n["c"]!.GetValue<int>(), AdvanceEveryNs = n["a"]!.GetValue<long>(), LatenessNs = n["l"]!.GetValue<long>(), FlushAtEnd = n["f"]!.GetValue<bool>() }; }

    static JsonArray FilesJson(IEnumerable<SourceFile> files) => new([.. files.Select(f => (JsonNode)new JsonObject { ["p"] = f.Path, ["t"] = f.Text })]);
    /// <summary>Definition files as a header and a seal store them.</summary>
    public static JsonArray FilesText(IEnumerable<SourceFile> files) => FilesJson(files);
    public static List<SourceFile> ParseFiles(JsonNode files) => [.. files.AsArray().Select(f => new SourceFile(f!["p"]!.GetValue<string>(), f["t"]!.GetValue<string>()))];

    /// <summary>The stored form. Rows carry their texts, so the interner that numbered them is needed.</summary>
    public string Text(Interner it) => this switch
    {
        Header h => WithKeys(new JsonObject { ["k"] = "h", ["tenant"] = h.Tenant, ["space"] = h.Space, ["mode"] = h.Mode, ["generation"] = 0, ["files"] = FilesJson(h.Files) }, h.Keys).ToJsonString(),
        Rows r => BatchCodec.Encode(r.Source, r.Seq, r.Batch, it),
        Group g => new JsonObject { ["k"] = "m", ["clock"] = g.Input.Clock,
            ["members"] = new JsonArray([.. g.Input.Members.Select(r => JsonNode.Parse(BatchCodec.Encode(r.Source, r.Seq, r.Batch, it)))]) }.ToJsonString(),
        Advance a => $"{{\"k\":\"a\",\"l\":{a.Lambda.ToString(CultureInfo.InvariantCulture)},\"q\":{a.Seq.ToString(CultureInfo.InvariantCulture)}}}",
        Progress g => new JsonObject { ["k"] = "g", ["s"] = g.Source, ["u"] = g.Until, ["q"] = g.Seq }.ToJsonString(),
        Coverage v => new JsonObject { ["k"] = "v", ["s"] = v.Source, ["f"] = v.From, ["u"] = v.Until }.ToJsonString(),
        Loss { Until: { } until } l => new JsonObject { ["k"] = "l", ["t"] = l.Time, ["n"] = l.Count, ["r"] = l.Reason, ["s"] = l.Source, ["u"] = until }.ToJsonString(),
        Loss { Source: null } l => new JsonObject { ["k"] = "l", ["t"] = l.Time, ["n"] = l.Count, ["r"] = l.Reason }.ToJsonString(),
        Loss l => new JsonObject { ["k"] = "l", ["t"] = l.Time, ["n"] = l.Count, ["r"] = l.Reason, ["s"] = l.Source }.ToJsonString(),
        Finish => "{\"k\":\"f\"}",
        Receipt r => new JsonObject { ["k"] = "i", ["receipt"] = r.Body }.ToJsonString(),
        Capture c => new JsonObject { ["k"] = "C", ["open"] = c.Open }.ToJsonString(),
        AdapterState a => new JsonObject { ["k"] = "b", ["records"] = a.Records }.ToJsonString(),
        LiveStart s => new JsonObject { ["k"] = "L", ["o"] = OptionsText(s.Options) }.ToJsonString(),
        Envelope e => new JsonObject { ["k"] = "e", ["s"] = e.Source, ["t"] = e.Body, ["p"] = e.After }.ToJsonString(),
        Skipped { Invalid: true } p => new JsonObject { ["k"] = "p", ["s"] = p.Source, ["p"] = p.After, ["invalid"] = true }.ToJsonString(),
        Skipped p => new JsonObject { ["k"] = "p", ["s"] = p.Source, ["p"] = p.After }.ToJsonString(),
        Flush => "{\"k\":\"F\"}",
        SequenceStep => "{\"k\":\"s\"}",
        Commit c => WithKeys(new JsonObject { ["k"] = "c", ["e"] = c.Expected, ["t"] = new JsonObject(c.Texts.Select(kv => KeyValuePair.Create(kv.Key, (JsonNode?)kv.Value))) }, c.Keys).ToJsonString(),
        CommitRefused => "{\"k\":\"x\"}",
        InputRefused r => $"{{\"k\":\"R\",\"i\":{r.Input.ToString(CultureInfo.InvariantCulture)}}}",
    };

    /// <summary>The kind letter of a stored entry, without reading the rest of it.</summary>
    public static char KindOf(string text) => text.StartsWith("{\"k\":\"", StringComparison.Ordinal) && text.Length > 6 ? text[6] : throw new InvalidDataException("no journal entry: " + text[..Math.Min(40, text.Length)]);

    static JsonObject WithKeys(JsonObject body, IReadOnlyList<DurableGraphKeyMapping>? keys)
    {
        if (keys is { Count: > 0 }) body["keys"] = DurableGraphKeyMapping.Json(keys);
        return body;
    }

    /// <summary>Reads a stored entry. Rows are read with the layout their source has now, and their texts get their numbers from `it`.</summary>
    public static Entry Parse(string text, Func<string, Layout> layoutOf, Interner it)
    {
        var kind = KindOf(text);
        if (kind == 'r') { var (source, seq, rows) = BatchCodec.Decode(text, layoutOf, it); return new Rows(source, seq, rows); }
        using var d = JsonDocument.Parse(text); var r = d.RootElement;
        string S(string name) => r.GetProperty(name).GetString()!;
        long N(string name) => r.GetProperty(name).GetInt64();
        return kind switch
        {
            'h' => new Header(S("tenant"), S("space"), S("mode"), ParseFiles(JsonNode.Parse(text)!["files"]!), DurableGraphKeyMapping.Parse(JsonNode.Parse(text)!["keys"])),
            'm' => new Group(new EngineInput.Group([.. r.GetProperty("members").EnumerateArray().Select(member =>
            {
                var (source, seq, rows) = BatchCodec.Decode(member.GetRawText(), layoutOf, it);
                return new EngineInput.Rows(source, rows, seq);
            })], r.GetProperty("clock").ValueKind == JsonValueKind.Null ? null : N("clock"))),
            'a' => new Advance(N("l"), N("q")),
            'g' => new Progress(S("s"), N("u"), N("q")),
            'v' => new Coverage(S("s"), N("f"), N("u")),
            'l' => new Loss(N("t"), N("n"), S("r"), r.S("s"), r.P("u")?.GetInt64()),
            'f' => new Finish(),
            'i' => new Receipt(S("receipt")),
            'C' => new Capture(r.GetProperty("open").GetBoolean()),
            'b' => new AdapterState(S("records")),
            'L' => new LiveStart(ParseOptions(S("o"))),
            'e' => new Envelope(S("s"), S("t"), S("p")),
            'p' => new Skipped(S("s"), S("p"), r.P("invalid") is { ValueKind: JsonValueKind.True }),
            'F' => new Flush(),
            's' => new SequenceStep(),
            'c' => new Commit(N("e"), r.GetProperty("t").EnumerateObject().ToDictionary(x => x.Name, x => x.Value.GetString()), DurableGraphKeyMapping.Parse(JsonNode.Parse(text)!["keys"])),
            'x' => new CommitRefused(),
            'R' => new InputRefused((int)N("i")),
            _ => throw new InvalidDataException("unknown journal entry " + text[..Math.Min(40, text.Length)]),
        };
    }
}

/// <summary>A row batch as JSON, independent of the process: interned columns carry their strings, other columns their numbers. Weights and presence are written only when they are not the default.</summary>
public static class BatchCodec
{
    public static string Encode(string source, long seq, Batch b, Interner it)
    {
        using var ms = new MemoryStream();
        using (var w = new Utf8JsonWriter(ms))
        {
            w.WriteStartObject();
            w.WriteString("k", "r"); w.WriteString("s", source); w.WriteNumber("q", seq); w.WriteNumber("n", b.Rows);
            if (b.W is not null) { w.WriteStartArray("w"); for (var k = 0; k < b.Rows; k++) w.WriteNumberValue(b.Weight(b.RowAt(k))); w.WriteEndArray(); }
            w.WriteStartArray("c");
            for (var c = 0; c < b.Layout.Count; c++)
            {
                var col = b.Cols[c]; var interned = b.Layout.Interned?[c] ?? false;
                w.WriteStartObject();
                var absent = false;
                for (var k = 0; k < b.Rows; k++) if (!col.Present(b.RowAt(k))) { absent = true; break; }
                if (absent) { w.WriteStartArray("p"); for (var k = 0; k < b.Rows; k++) w.WriteNumberValue(col.Present(b.RowAt(k)) ? 1 : 0); w.WriteEndArray(); }
                w.WriteStartArray("v");
                for (var k = 0; k < b.Rows; k++)
                {
                    var r = b.RowAt(k);
                    if (!col.Present(r)) { w.WriteNullValue(); continue; }
                    if (col.IsDec) w.WriteNumberValue(col.D[r]);
                    else if (interned) w.WriteStringValue(it.Get((int)col.L[r]));
                    else w.WriteNumberValue(col.L[r]);
                }
                w.WriteEndArray();
                w.WriteEndObject();
            }
            w.WriteEndArray();
            w.WriteEndObject();
        }
        return Encoding.UTF8.GetString(ms.GetBuffer(), 0, (int)ms.Length);
    }

    public static (string Source, long Seq, Batch Rows) Decode(string body, Func<string, Layout> layoutOf, Interner it)
    {
        using var d = JsonDocument.Parse(body);
        var r = d.RootElement; var source = r.GetProperty("s").GetString()!; var n = r.GetProperty("n").GetInt32();
        var layout = layoutOf(source);
        var b = new Batch(layout, n) { N = n };
        if (r.TryGetProperty("w", out var ws)) { b.W = new long[Math.Max(n, 1)]; var i = 0; foreach (var x in ws.EnumerateArray()) b.W[i++] = x.GetInt64(); }
        var ci = 0;
        foreach (var cj in r.GetProperty("c").EnumerateArray())
        {
            var col = b.Cols[ci]; var interned = layout.Interned?[ci] ?? false;
            if (cj.TryGetProperty("p", out var ps)) { col.P = new bool[Math.Max(n, 1)]; var i = 0; foreach (var x in ps.EnumerateArray()) col.P[i++] = x.GetInt32() != 0; }
            var k = 0;
            foreach (var x in cj.GetProperty("v").EnumerateArray())
            {
                if (x.ValueKind != JsonValueKind.Null)
                {
                    if (col.IsDec) col.D[k] = x.GetDecimal();
                    else if (interned) col.L[k] = it.Intern(x.GetString()!);
                    else col.L[k] = x.GetInt64();
                }
                k++;
            }
            ci++;
        }
        return (source, r.GetProperty("q").GetInt64(), b);
    }
}

/// <summary>The selected physical keys of durable graph histories. Journal entries and seals persist these choices, while an old journal without them deterministically migrates its generation keys in replay order.</summary>
sealed class DurableKeyMappings(string tenant)
{
    readonly Dictionary<(int Generation, string GraphId), GraphKey> selected = [];
    readonly Dictionary<GraphKey, (int Generation, string GraphId)> owners = [];

    public List<DurableGraphKeyMapping> Snapshot() =>
        [.. selected.OrderBy(x => x.Key.Generation).ThenBy(x => x.Key.GraphId, StringComparer.Ordinal)
            .Select(x => new DurableGraphKeyMapping(tenant, x.Key.Generation, x.Key.GraphId, x.Value.GraphId))];

    public void Restore(IEnumerable<DurableGraphKeyMapping> mappings)
    {
        foreach (var x in mappings)
        {
            if (x.Tenant != tenant || x.Generation < 0 || x.GraphId.Length == 0 || x.StoreGraphId.Length == 0)
                throw new InvalidDataException($"invalid durable graph key mapping {x}");
            var logical = (x.Generation, x.GraphId);
            var physical = new GraphKey(tenant, x.StoreGraphId);
            if (selected.TryGetValue(logical, out var had) && had != physical)
                throw new InvalidDataException($"durable graph {x.GraphId} generation {x.Generation} has both store graphs {had.GraphId} and {x.StoreGraphId}");
            if (owners.TryGetValue(physical, out var owner) && owner != logical)
                throw new InvalidDataException($"durable store graph {x.StoreGraphId} belongs to {owner.GraphId}@{owner.Generation} and {x.GraphId}@{x.Generation}");
            selected[logical] = physical;
            owners[physical] = logical;
        }
    }

    static string Escape(string id) => id.Replace("@", "@@", StringComparison.Ordinal);

    static GraphKey Legacy(GraphKey g, int generation) =>
        generation == 0 ? g : g with { GraphId = g.GraphId + "@" + generation.ToString(CultureInfo.InvariantCulture) };

    static GraphKey Escaped(GraphKey g, int generation)
    {
        var id = Escape(g.GraphId);
        return generation == 0 ? g with { GraphId = id } : g with { GraphId = id + "@" + generation.ToString(CultureInfo.InvariantCulture) };
    }

    static GraphKey Reserved(GraphKey g, int generation, int attempt) =>
        g with { GraphId = $"sattle:v2:generation:{generation.ToString(CultureInfo.InvariantCulture)}:{Convert.ToHexString(Encoding.UTF8.GetBytes(g.GraphId))}:{attempt.ToString(CultureInfo.InvariantCulture)}" };

    public List<DurableGraphKeyMapping> Plan(IGraphHistory store, IEnumerable<string> graphIds, int generation)
    {
        var local = new Dictionary<(int Generation, string GraphId), GraphKey>(selected);
        var claimed = new Dictionary<GraphKey, (int Generation, string GraphId)>(owners);
        var result = new List<DurableGraphKeyMapping>();
        foreach (var graphId in graphIds.Distinct(StringComparer.Ordinal).Order(StringComparer.Ordinal))
        {
            var logical = (Generation: generation, GraphId: graphId);
            var g = new GraphKey(tenant, graphId);
            if (!local.TryGetValue(logical, out var physical))
            {
                var legacy = Legacy(g, generation);
                var escaped = Escaped(g, generation);
                if (!claimed.ContainsKey(legacy) && store.Head(legacy).Head > 0) physical = legacy;
                else if (!claimed.ContainsKey(escaped) && store.Head(escaped).Head == 0) physical = escaped;
                else
                {
                    for (var attempt = 0; ; attempt++)
                    {
                        var reserved = Reserved(g, generation, attempt);
                        if (!claimed.ContainsKey(reserved) && store.Head(reserved).Head == 0) { physical = reserved; break; }
                    }
                }
                local[logical] = physical;
                claimed[physical] = logical;
            }
            result.Add(new DurableGraphKeyMapping(tenant, generation, graphId, physical.GraphId));
        }
        return result;
    }

    public GraphKey Map(IGraphHistory store, GraphKey logical, int generation)
    {
        if (logical.Tenant != tenant) throw new InvalidDataException($"durable graph tenant {logical.Tenant} differs from {tenant}");
        if (selected.TryGetValue((generation, logical.GraphId), out var physical)) return physical;
        var planned = Plan(store, [logical.GraphId], generation);
        Restore(planned);
        return new GraphKey(tenant, planned[0].StoreGraphId);
    }
}

/// <summary>The inputs that one journal entry gives, counted. When the entry is read back, an input that the engine refused then is refused again, before it reaches an engine.</summary>
sealed class EntryInputs
{
    readonly HashSet<int> refused = [];
    public int Given { get; private set; }
    public void Refuse(Entry.InputRefused entry) => refused.Add(entry.Input);
    public void Give(EngineInput input, Interner interner)
    {
        if (!refused.Contains(++Given)) return;
        input.Release(interner);
        throw new OverflowException("The journal says that the engine refused this input.");
    }
    public void EndEntry() { Given = 0; refused.Clear(); }
}

/// <summary>The view of a durable store that one engine generation sees. A graph name's `@` characters are doubled before a generation suffix is added, so a name cannot stand for another generation's store key. Existing legacy keys are reused while the escaped key has no history. Persisted mappings decide every read, including after a seal restore. While the journal is replayed (`recovering`), the engine starts from head 0 and each commit it makes is compared with the stored commit at that revision: equal means the commit already happened (nothing is written), different means the log and the recomputation diverge (refused). Past the stored head a commit is written as usual. The commits of one step are written together at its end, so a step that fails in a later graph writes nothing.</summary>
public sealed class DurableView : IGraphStore
{
    sealed record StoredLog(long Base, List<CommittedPatch> Patches);
    readonly IGraphHistory inner;
    readonly int generation;
    readonly Func<bool> recovering;
    DurableKeyMappings? keys;
    readonly Dictionary<string, StoredLog> stored = new(StringComparer.Ordinal);
    readonly List<CommitBatch> step = [];
    public long Verified { get; private set; }

    public DurableView(IGraphHistory inner, int generation, Func<bool> recovering)
    {
        this.inner = inner; this.generation = generation; this.recovering = recovering;
    }
    internal DurableView(IGraphHistory inner, int generation, Func<bool> recovering, DurableKeyMappings keys)
    {
        this.inner = inner; this.generation = generation; this.recovering = recovering; this.keys = keys;
    }

    GraphKey Map(GraphKey g) => (keys ??= new DurableKeyMappings(g.Tenant)).Map(inner, g, generation);

    /// <summary>The revision interval and the edits; the graph name differs between generations, the cause is a label.</summary>
    static bool SameChange(Patch stored, Patch recomputed) => stored.From == recomputed.From && stored.To == recomputed.To && stored.Edits.AsSpan().SequenceEqual(recomputed.Edits.AsSpan());

    public HeadInfo Head(GraphKey g) { var key = Map(g); return recovering() ? new HeadInfo(0, 0) : inner.Head(key); }

    public CommitResult Commit(CommitBatch b)
    {
        var key = Map(b.Graph);
        if (recovering())
        {
            // the stored commits after the head the engine starts from (the whole log after a restart from nothing, the tail after a seal)
            if (!stored.TryGetValue(key.GraphId + "|" + key.Tenant, out var log)) stored[key.GraphId + "|" + key.Tenant] = log = new StoredLog(b.ExpectedHead, [.. inner.Follow(key, b.ExpectedHead)]);
            if (b.ExpectedHead - log.Base < log.Patches.Count)
            {
                for (var i = 0; i < b.Patches.Count; i++)
                {
                    var at = b.ExpectedHead + i - log.Base;
                    if (at >= log.Patches.Count) return new CommitResult.Rejected($"the stored log of {key.GraphId} ends at revision {log.Base + log.Patches.Count}, the recomputation commits {b.ExpectedHead + b.Patches.Count}");
                    if (!SameChange(log.Patches[(int)at].Patch, b.Patches[i])) return new CommitResult.Rejected($"the commit at revision {b.ExpectedHead + i + 1} of {key.GraphId} differs from the stored one");
                }
                Verified += b.Patches.Count;
                return new CommitResult.Committed(b.ExpectedHead + b.Patches.Count);
            }
        }
        step.Add(b with { Graph = key, Bindings = [.. b.Bindings] });
        return new CommitResult.Committed(b.ExpectedHead + b.Patches.Count);
    }

    public void EndStep()
    {
        foreach (var b in step)
            if (inner.Commit(b) is not CommitResult.Committed and var refusal) throw new InvalidOperationException($"graph {b.Graph.GraphId}: store did not commit: {refusal}");
        step.Clear();
    }

    public void Dispose() { }   // the host owns the durable store
}

public sealed class InMemoryJournal : IJournalStore
{
    readonly List<string> entries = [];
    public long JournalCount { get { lock (entries) return entries.Count; } }
    public void JournalAppend(string body) { lock (entries) entries.Add(body); }
    public IEnumerable<string> JournalRead(long after = 0) { lock (entries) return [.. entries.Skip((int)after)]; }
    readonly List<SealRecord> seals = [];
    public void SealPut(long position, string meta, byte[] data) { lock (entries) { seals.Add(new SealRecord(position, meta, data)); while (seals.Count > 2) seals.RemoveAt(0); } }
    public SealRecord? SealLatest() { lock (entries) return seals.Count == 0 ? null : seals[^1]; }
}
