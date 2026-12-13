using System.Text.Json.Nodes;
using Sattle.Core;
using Sattle.Language;

namespace Sattle.Runtime;

/// <summary>Lineage of the elements of a space: which elements of the graph below an element is made of (forward), and which elements of the graphs above a lower element is part of (reverse). Both read the rows that hold an element up (`LineageLayer`), so a lifted edge names every lower edge it stands for and a lifted node every lower node, not the last row. An element emitted from an aggregate (`Group`, `Rollup`) has only the elements its group key names. Used by the host for the routes and by `replay --out` for the static files, so both give the same answers.</summary>
public sealed class LineageReader(Engine engine)
{
    public const int DefaultLimit = 100;

    sealed record Source(string Role, bool IsRel, string GraphId, string Element);
    sealed record Part(string GraphId, string Element, bool IsRel, string Role, string? Sink, string? Rule);

    static string Rev(long r) => r.ToString(System.Globalization.CultureInfo.InvariantCulture);
    Interner It => engine.Interner;

    GraphRuntime GraphOf(string g) => engine.Graphs.FirstOrDefault(x => x.Name == g) ?? throw new HostError("UnknownGraph", $"no graph {g}", 404);

    string UpstreamName(GraphRuntime rt, string port) => rt.PortSources.GetValueOrDefault(port) ?? port;

    (string? Source, bool Version) RecordOrigin(GraphRuntime rt, Src input)
    {
        var typed = rt.Typed;
        var unions = new Dictionary<(string Op, string Key, string? Version), (string? Source, bool Version)>();
        Schema? Rows(Src src) => src.IsPort ? typed.Port(src.Name).Rows : typed.Ops.First(o => o.Name == src.Name).Out;
        (string? Source, bool Version) Trace(Src src, string key, string? version)
        {
            if (src.IsPort)
                return key == "$recordKey" && Rows(src)?.Has(key) == true
                    ? (UpstreamName(rt, src.Name), version == "$recordVersion" && Rows(src)!.Has(version)) : default;
            var op = typed.Ops.First(o => o.Name == src.Name);
            if (!op.Out.Has(key)) return default;
            if (op is TJoin)
            {
                var left = op.Inputs["left"];
                var side = Rows(left)!.Has(key) ? left : op.Inputs["right"];
                return Trace(side, key, version is not null && Rows(side)!.Has(version) ? version : null);
            }
            if (op is TUnion)
            {
                var id = (src.Name, key, version);
                if (unions.TryGetValue(id, out var saved)) return saved;
                var a = Trace(op.Inputs["in0"], key, version);
                var b = Trace(op.Inputs["in1"], key, version);
                return unions[id] = (a.Source == b.Source ? a.Source : null, a.Version && b.Version);
            }
            if (!op.Inputs.TryGetValue("in", out var prior)) return default;
            if (op is TFilter or TDistinct or TRetain or TWindow or TTraverse or TSeries)
                return Trace(prior, key, version);
            var fields = op switch { TMap m => m.Assigns, TGroup g => g.Keys, TRollup r => r.Keys, _ => null };
            if (fields is null || fields.FirstOrDefault(c => c.Name == key).Value is not TField field) return default;
            var stamp = fields.FirstOrDefault(c => c.Name == version).Value as TField;
            return Trace(prior, field.Name, stamp?.Name);
        }
        return Trace(input, "$recordKey", "$recordVersion");
    }

    /// <summary>The input elements of one emitted element: the complete set when its rows are known, else the group-key elements of its last row.</summary>
    (List<Source> Sources, bool Complete, long Contributions) SourcesOf(GraphRuntime rt, ElementLineage? l)
    {
        if (l is null) return ([], false, 0);
        var list = l.Sources.Select(s => new Source(s.Role, s.IsRel, UpstreamName(rt, s.GraphPort), It.Get(s.Handle)));
        var last = list.Distinct().OrderBy(s => s.Role, StringComparer.Ordinal).ThenBy(s => s.Element, StringComparer.Ordinal)
            .ThenBy(s => s.GraphId, StringComparer.Ordinal).ThenBy(s => s.IsRel).ToList();
        if (l.FromRows) return (last, true, l.Contributions);
        return (last, l.Total == 0 ? rt.Ingests : last.Count > 0, last.Count);
    }

    static JsonNode SourceJson(Source s) => new JsonObject { ["graph"] = s.GraphId, ["element"] = s.Element, ["kind"] = s.IsRel ? "relationship" : "entity", ["role"] = s.Role };

    /// <summary>`GET /graphs/{g}/lineage`: where the element comes from. `limit` sources per page after the cursor `after` (the `next` of the previous page).</summary>
    public JsonNode Forward(string g, string element, int limit = DefaultLimit, string? after = null) => ForwardOf(GraphOf(g), element, limit, after);

    JsonNode ForwardOf(GraphRuntime rt, string element, int limit, string? after)
    {
        var isRel = element.StartsWith("r:", StringComparison.Ordinal);
        if (rt.State.Get(isRel ? ElementKey.Rel(element) : ElementKey.Entity(element)) is not { } current || !It.TryFind(element, out var h)) throw new HostError("UnknownElement", $"{element} is not in {rt.Name}", 404);
        var l = rt.Out.Lineage.Of(h);
        var info = l?.Sink is null ? null : l;
        var typed = rt.Typed;
        var ops = new List<string>(); var inputRows = new List<string>();
        var properties = new JsonArray();
        var records = new JsonArray();
        if (info is not null)
        {
            var path = new List<string>();
            var seen = new HashSet<string>();
            void Walk(TOp o)
            {
                if (!seen.Add(o.Name)) return;
                foreach (var (_, src) in o.Inputs)
                    if (!src.IsPort) Walk(typed.Ops.First(x => x.Name == src.Name));
                    else if (typed.Port(src.Name) is { Kind: "rows" } port) inputRows.Add(Ids.Name(port.RowTypeId!));
                path.Add(o.Name);
            }
            var actual = rt.Out.Lineage.PropertySources(h, current is Entity node ? node.Props : ((Rel)current).Props);
            foreach (var origin in info.Origins.Union(actual.Select(g => g.Key).OrderBy(x => x.Sink, StringComparer.Ordinal)))
            {
                var cur = typed.Ops.First(o => o.Name == origin.Sink);
                seen.Clear(); path.Clear();
                Walk(cur);
                if (origin.Sink == info.Sink) ops.AddRange(path);
                var fields = cur switch { TEmitEntity e => e.Sets, TEmitRel r => r.Sets, _ => [] };
                foreach (var set in fields)
                {
                    if (!set.Events && !actual[origin].Contains(set.PropId)) continue;
                    var source = new JsonObject { ["property"] = set.PropId, ["rule"] = origin.Rule, ["sink"] = origin.Sink, ["extension"] = origin.Update,
                        ["operators"] = new JsonArray([.. path.Select(x => (JsonNode)x)]) };
                    if (set.Events) source["windowRule"] = true;
                    properties.Add(source);
                }
                if (origin.RecordKey < 0) continue;
                var record = RecordOrigin(rt, cur.Inputs["in"]);
                foreach (var r in info.Records.Where(x => x.Sink == origin.Sink).OrderBy(x => It.Get(x.Key), StringComparer.Ordinal).ThenBy(x => x.Version))
                    records.Add(new JsonObject { ["source"] = record.Source ?? "unknown", ["sink"] = r.Sink,
                        ["key"] = It.Get(r.Key), ["version"] = !record.Version || r.Version == long.MinValue ? "unknown" : Norm.Instant(r.Version) });
            }
        }
        var (all, complete, contributions) = SourcesOf(rt, l);
        var start = after is null ? 0 : all.FindIndex(s => Cursor(s) == after) + 1;
        if (after is not null && start == 0) throw new HostError("StaleCursor", "The source is not in this cut.", 409);
        var page = all.Skip(start).Take(Math.Clamp(limit, 1, int.MaxValue - 1) + 1).ToList();
        var more = page.Count > Math.Max(limit, 1);
        if (more) page.RemoveAt(page.Count - 1);
        var rule = info?.Rule;
        var cls = rule is null ? null : typed.Rules.FirstOrDefault(r => r.Name == rule)?.Class;
        return new JsonObject
        {
            ["graph"] = rt.Name, ["element"] = element, ["kind"] = isRel ? "relationship" : "entity", ["projection"] = typed.Name, ["sink"] = info?.Sink, ["rule"] = rule,
            ["direction"] = cls ?? (typed.Forward ? "forward" : null), ["operators"] = new JsonArray([.. ops.Distinct().Select(o => (JsonNode)o)]), ["sources"] = new JsonArray([.. page.Select(SourceJson)]),
            ["sourceCount"] = Rev(all.Count), ["contributions"] = Rev(contributions), ["complete"] = info is not null && complete,
            ["next"] = more ? Cursor(page[^1]) : null,
            ["projectionDigest"] = rt.Plan.Info.Digest, ["propertySources"] = properties, ["records"] = records,
            ["rules"] = new JsonArray([.. (info?.Origins ?? []).Select(x => x.Rule ?? x.Sink).Distinct().Order(StringComparer.Ordinal).Select(x => (JsonNode)x)]),
            ["inputs"] = new JsonArray([.. inputRows.Distinct().Select(x => (JsonNode)x)]), ["groupKey"] = null,
        };
    }

    static string Cursor(Source s) => System.Text.Json.JsonSerializer.Serialize(s);

    // ---- reverse ----

    (long Version, Dictionary<string, Dictionary<string, List<Part>>> ByGraph, Dictionary<string, HashSet<string>> Incomplete) reverse = (-1, [], []);

    /// <summary>For every graph, the elements of the other graphs that name one of its elements as a source: graph, element id, then the parts.</summary>
    (Dictionary<string, Dictionary<string, List<Part>>> ByGraph, Dictionary<string, HashSet<string>> Incomplete) ReverseIndex()
    {
        var version = engine.Epochs;
        if (reverse.Version == version) return (reverse.ByGraph, reverse.Incomplete);
        var by = new Dictionary<string, Dictionary<string, List<Part>>>(StringComparer.Ordinal);
        var incomplete = new Dictionary<string, HashSet<string>>(StringComparer.Ordinal);
        foreach (var rt in engine.Graphs)
        {
            foreach (var h in rt.Out.Lineage.Elements)
            {
                var info = rt.Out.Lineage.Of(h)!;
                var elem = It.Get(h); var isRel = elem.StartsWith("r:", StringComparison.Ordinal);
                if (rt.State.Get(isRel ? ElementKey.Rel(elem) : ElementKey.Entity(elem)) is null) continue;
                var (sources, complete, _) = SourcesOf(rt, info);
                foreach (var s in sources)
                {
                    if (!by.TryGetValue(s.GraphId, out var byElem)) by[s.GraphId] = byElem = new Dictionary<string, List<Part>>(StringComparer.Ordinal);
                    if (!byElem.TryGetValue(s.Element, out var parts)) byElem[s.Element] = parts = [];
                    parts.Add(new Part(rt.Name, elem, isRel, s.Role, info.Sink, info.Rule));
                    if (!complete) { if (!incomplete.TryGetValue(s.GraphId, out var set)) incomplete[s.GraphId] = set = []; set.Add(rt.Name); }
                }
            }
        }
        reverse = (version, by, incomplete);
        return (by, incomplete);
    }

    /// <summary>`GET /graphs/{g}/lineage/reverse`: the elements of the graphs above that the element of `g` is part of. `incompleteIn` names the graphs that read `g` through an aggregate, where only the group-key elements are known.</summary>
    public JsonNode Reverse(string g, string element, int limit = DefaultLimit, string? after = null)
    {
        var rt = GraphOf(g);
        var isRel = element.StartsWith("r:", StringComparison.Ordinal);
        if (rt.State.Get(isRel ? ElementKey.Rel(element) : ElementKey.Entity(element)) is null) throw new HostError("UnknownElement", $"{element} is not in {g}", 404);
        return ReverseOf(rt, element, isRel, limit, after);
    }

    JsonNode ReverseOf(GraphRuntime rt, string element, bool isRel, int limit, string? after)
    {
        var (by, incomplete) = ReverseIndex();
        var parts = by.GetValueOrDefault(rt.Name)?.GetValueOrDefault(element) ?? [];
        var ordered = parts.OrderBy(p => p.GraphId, StringComparer.Ordinal).ThenBy(p => p.Element, StringComparer.Ordinal).ThenBy(p => p.Role, StringComparer.Ordinal).ThenBy(p => p.IsRel).ThenBy(p => p.Sink, StringComparer.Ordinal).ThenBy(p => p.Rule, StringComparer.Ordinal)
            .Select(p => (Key: System.Text.Json.JsonSerializer.Serialize(p), P: p)).ToList();
        var start = after is null ? 0 : ordered.FindIndex(x => x.Key == after) + 1;
        if (after is not null && start == 0) throw new HostError("StaleCursor", "The result is not in this cut.", 409);
        var page = ordered.Skip(start).Take(Math.Clamp(limit, 1, int.MaxValue - 1) + 1).ToList();
        var more = page.Count > Math.Max(limit, 1);
        if (more) page.RemoveAt(page.Count - 1);
        return new JsonObject
        {
            ["graph"] = rt.Name, ["element"] = element, ["kind"] = isRel ? "relationship" : "entity",
            ["partOf"] = new JsonArray([.. page.Select(x => (JsonNode)new JsonObject { ["graph"] = x.P.GraphId, ["element"] = x.P.Element, ["kind"] = x.P.IsRel ? "relationship" : "entity", ["role"] = x.P.Role, ["sink"] = x.P.Sink, ["rule"] = x.P.Rule })]),
            ["count"] = Rev(ordered.Count), ["next"] = more ? page[^1].Key : null,
            ["incompleteIn"] = new JsonArray([.. (incomplete.GetValueOrDefault(rt.Name) ?? []).Order(StringComparer.Ordinal).Select(x => (JsonNode)x)]),
        };
    }

    // ---- everything, for the static files ----

    /// <summary>The forward lineage of every element of a graph, complete (no paging), in id order.</summary>
    public IEnumerable<JsonNode> AllForward(string g)
    {
        var rt = GraphOf(g);
        foreach (var id in rt.State.Entities.Select(e => e.Id).Concat(rt.State.Rels.Select(r => r.Id)).Order(StringComparer.Ordinal))
            yield return ForwardOf(rt, id, int.MaxValue - 1, null);
    }

    /// <summary>The reverse lineage of every element of a graph that is part of something, complete, in id order.</summary>
    public IEnumerable<JsonNode> AllReverse(string g)
    {
        var rt = GraphOf(g);
        var (by, _) = ReverseIndex();
        var byElem = by.GetValueOrDefault(g);
        if (byElem is null) yield break;
        foreach (var id in byElem.Keys.Order(StringComparer.Ordinal))
            if (rt.State.Get(id.StartsWith("r:", StringComparison.Ordinal) ? ElementKey.Rel(id) : ElementKey.Entity(id)) is not null)
                yield return ReverseOf(rt, id, id.StartsWith("r:", StringComparison.Ordinal), int.MaxValue - 1, null);
    }
}
