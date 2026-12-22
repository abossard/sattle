using System.Diagnostics;
using System.Globalization;
using System.Text.Json.Nodes;
using Sattle.Core;
using Sattle.Language;

namespace Sattle.Runtime;

sealed class Draft
{
    public required string Id; public required long Base; public required Graph Graph; public List<Patch> Patches = [];
    public long Revision => Patches.Count;
    /// <summary>The projection files the draft changed, by name: the text (null for a file the draft removes), and the head's text when the draft first changed it (null for a new file).</summary>
    public Dictionary<string, (string? Base, string? Text)> Files = new(StringComparer.Ordinal);
    /// <summary>The space's projection files when the draft was made: a draft's text is read with them, so a commit elsewhere after it does not enter the draft.</summary>
    public required IReadOnlyList<SourceFile> Others;
    /// <summary>The module documents when the draft was made, by module name.</summary>
    public required IReadOnlyDictionary<string, string> Modules;
    public Dictionary<string, string?> FileTexts() => Files.ToDictionary(kv => kv.Key, kv => kv.Value.Text);
    public Dictionary<string, string?> ChangedFiles() => Files.Where(kv => kv.Value.Base != kv.Value.Text).ToDictionary(kv => kv.Key, kv => kv.Value.Text);
}

/// <summary>Drafts (an overlay on the catalog), releases and previews (PROTOCOL.md v3). Every definition is a gkql document: a draft changes texts, and its graph holds the facts they lower to.</summary>
public sealed partial class SpaceHost
{
    readonly Dictionary<string, Draft> drafts = new(StringComparer.Ordinal);

    Draft GetDraft(string id) => drafts.TryGetValue(id, out var d) ? d : throw new HostError("UnknownDraft", $"no draft {id}", 404);

    bool IsModule(string name) => sources.ContainsKey(name);

    bool DraftFile(string name) => IsFileName(name) || IsModule(name);

    string? DraftBaseText(Draft d, string file) =>
        d.Modules.GetValueOrDefault(file) ?? d.Others.FirstOrDefault(o => Path.GetFileName(o.Path) == file)?.Text;

    string? HeadDraftFile(string name) => IsModule(name) ? sources[name].Text : others.FirstOrDefault(o => Path.GetFileName(o.Path) == name)?.Text;

    // ---- patch decoding (catalog graph, kernel names) ----
    static string TypeId(string name, bool rel) => rel ? Ids.KRel(name) : Ids.KEntity(name);
    static Element DecodeCatalog(JsonNode n)
    {
        var rel = n["source"] is not null;
        var type = TypeId(n["type"]!["value"]!.GetValue<string>(), rel);
        var props = Props.Of((n["properties"]?.AsArray() ?? []).Select(x => KeyValuePair.Create(Ids.KProp(x!["property"]!["value"]!.GetValue<string>()), DecodeValue(x["value"]!))));
        var id = n["id"]!["value"]!.GetValue<string>();
        return rel ? new Rel(id, n["source"]!["value"]!.GetValue<string>(), n["target"]!["value"]!.GetValue<string>(), type, props) : new Entity(id, type, props);
    }
    static Patch DecodePatch(JsonNode p, long from)
    {
        var edits = (p["edits"]?.AsArray() ?? []).Select(e =>
        {
            var b = e!["before"] is { } bb ? DecodeCatalog(bb) : null; var a = e["after"] is { } aa ? DecodeCatalog(aa) : null;
            return new Edit((a ?? b)!.Key, b, a);
        }).ToList();
        // one edit per element: a remove followed by a create of the same id is one change from the first before to the last after
        var net = new List<Edit>(); var at = new Dictionary<ElementKey, int>();
        foreach (var e in edits)
        {
            if (at.TryGetValue(e.Key, out var i)) net[i] = new Edit(e.Key, net[i].Before, e.After);
            else { at[e.Key] = net.Count; net.Add(e); }
        }
        return new Patch("catalog", from, from + 1, [.. net.Where(e => e.Effective)]);
    }

    // ---- lifecycle ----
    public JsonNode CreateDraft(long? baseRevision)
    {
        lock (Gate)
        {
            var b = baseRevision ?? catalogHistory.Count;
            if (b < 0 || b > catalogHistory.Count) throw new HostError("UnknownRevision", $"catalog head is {catalogHistory.Count}", 404);
            var atBase = documents.Where(x => x.Revision <= b).GroupBy(x => x.Document).Select(g => g.Last())
                .Where(x => x.Text is not null).ToList();
            var d = new Draft
            {
                Id = "d" + Guid.NewGuid().ToString("N"), Base = b,
                Graph = b == catalogHistory.Count ? Catalog.Graph.Clone() : StateAt("catalog", b),
                Others = [.. atBase.Where(x => x.Document != x.Module).Select(x => new SourceFile(x.Document, x.Text!))],
                Modules = atBase.Where(x => x.Document == x.Module).ToDictionary(x => x.Module, x => x.Text!),
            };
            drafts.Add(d.Id, d);
            return DraftInfo(d.Id);
        }
    }
    public JsonNode DraftInfo(string id) { lock (Gate) { var d = GetDraft(id); return new JsonObject { ["draft"] = d.Id, ["baseRevision"] = Rev(d.Base), ["revision"] = Rev(d.Revision) }; } }
    public JsonNode ListDrafts() { lock (Gate) return new JsonArray([.. drafts.Values.Select(d => DraftInfo(d.Id))]); }
    public void DiscardDraft(string id) { lock (Gate) { GetDraft(id); drafts.Remove(id); } }
    public JsonNode DraftSnapshot(string id) { lock (Gate) { var d = GetDraft(id); return catalogExport.SnapshotOf(d.Graph, catalogExport.CatalogDescriptor(d.Revision)); } }
    public IReadOnlyList<JsonNode> DraftPatches(string id, long after) { lock (Gate) { var d = GetDraft(id); return [.. d.Patches.Where(p => p.To > after).Select(p => catalogExport.Patch(p))]; } }
    /// <summary>The text of a projection file in the draft: the draft's text when it changed the file, else the head's. A file the draft removes is not found.</summary>
    public string DraftText(string id, string file)
    {
        lock (Gate)
        {
            var d = GetDraft(id);
            if (!DraftFile(file)) throw new HostError("BadRequest", $"{file} is no editable definition file", 400);
            return (d.Files.TryGetValue(file, out var f) ? f.Text : DraftBaseText(d, file))
                ?? throw new HostError("UnknownModule", $"the draft has no definition {file}", 404);
        }
    }

    /// <summary>Sets the text of a projection file in the draft; a null text removes the file. The draft's graph takes the facts the texts lower to, as one draft patch; a text that does not lower is kept with the facts it had, and the check result says why.</summary>
    public JsonNode SetDraftText(string id, string file, string? text, long expectedRevision)
    {
        lock (Gate)
        {
            CheckNames([file]);
            var d = GetDraft(id);
            if (expectedRevision != d.Revision) throw new HostError("StaleRevision", $"draft {id} is at revision {d.Revision}", 409, new JsonObject { ["actual"] = Rev(d.Revision) });
            if (!DraftFile(file)) throw new HostError("BadRequest", $"{file} is no editable definition file", 400);
            if (text is null && IsModule(file)) throw new HostError("BadRequest", $"a module cannot be removed from this draft", 400);
            if (text is not null && IsModule(file)) ParseModuleName(file, text);
            var baseText = d.Files.TryGetValue(file, out var had) ? had.Base : DraftBaseText(d, file);
            if (text is null && (had.Text ?? baseText) is null) throw new HostError("UnknownModule", $"no definition file {file} in the draft", 404);
            // the draft's own state: its texts, and the projection files as they were when it was made
            var texts = DraftChanges(d); texts[file] = text;
            var cand = Candidate(texts, out var res, out _, d.Others, d.Modules);
            var edits = res.HasErrors ? [] : Graph.Diff(d.Graph, cand.Graph);
            var err = d.Graph.Apply(edits);
            if (err is not null) throw new HostError("BadPatch", "the text's facts cannot be applied: " + err, 422);
            d.Patches.Add(new Patch("catalog", d.Revision, d.Revision + 1, [.. edits]));
            d.Files[file] = (baseText, text);
            var check = CheckDraftLocked(d);
            Publish(new JsonObject { ["type"] = "draft", ["draft"] = id, ["revision"] = Rev(d.Revision), ["file"] = file, ["ok"] = check["ok"]!.DeepClone(), ["diagnostics"] = check["diagnostics"]!.DeepClone() }, null);
            return check;
        }
    }

    /// <summary>A projection is a projection file: a structural edit of it would be lost at the next commit, which is made from text. Refused, with the file to edit (the one the catalog read it from).</summary>
    void RefuseProjections(IEnumerable<string> touched)
    {
        const string Slot = "/projection:";
        foreach (var id in touched)
            if (id.IndexOf(Slot, StringComparison.Ordinal) is >= 0 and var at && id.IndexOf('/', at + Slot.Length) is var end)
            {
                var p = end < 0 ? id : id[..end];
                var file = Catalog.FileOf.TryGetValue(p, out var f) ? Path.GetFileName(f) : null;
                throw new HostError("ProjectionText", $"projection {Ids.Name(p)} is written in a projection file: edit {file ?? "its text"}", 422, new JsonObject { ["element"] = id, ["file"] = file });
            }
    }

    /// <summary>A structural edit is refused: every definition is a gkql document, edited as text (`ProjectionText` with the file of a projection, else `ModuleText`). An empty patch is a revision of the draft.</summary>
    public JsonNode ApplyDraftPatch(string id, JsonNode patch, long expectedRevision)
    {
        lock (Gate)
        {
            var d = GetDraft(id);
            if (expectedRevision != d.Revision) throw new HostError("StaleRevision", $"draft {id} is at revision {d.Revision}", 409, new JsonObject { ["actual"] = Rev(d.Revision) });
            Patch p;
            try { p = DecodePatch(patch, d.Revision); }
            catch (Exception e) when (e is KeyNotFoundException or NullReferenceException or InvalidOperationException or FormatException) { throw new HostError("BadRequest", "malformed patch: " + e.Message, 400); }
            RefuseProjections(p.Edits.Select(e => (e.Before ?? e.After) is Rel r ? r.Source : e.Key.Id));     // an edge from outside into the projection (a graph produced by it) belongs to the other text
            if (p.Edits.Any()) throw new HostError("ModuleText", "edit the gkql module in the draft text", 422);
            d.Patches.Add(p);
            var res = CheckDraftLocked(d);
            Publish(new JsonObject { ["type"] = "draft", ["draft"] = id, ["revision"] = Rev(d.Revision), ["ok"] = res["ok"]!.DeepClone(), ["diagnostics"] = res["diagnostics"]!.DeepClone() }, null);
            return res;
        }
    }

    public JsonNode CheckDraft(string id) { lock (Gate) return CheckDraftLocked(GetDraft(id)); }

    Dictionary<string, string?> DraftChanges(Draft d)
    {
        var edits = d.FileTexts();
        foreach (var (module, text) in d.Modules)
            if (sources[module].Text != text) edits.TryAdd(module, text);
        return edits;
    }

    JsonObject CheckDraftLocked(Draft d)
    {
        var changed = d.ChangedFiles();
        var texts = d.Modules.ToDictionary(StringComparer.Ordinal);
        foreach (var f in d.Others) texts.TryAdd(Path.GetFileName(f.Path), f.Text);
        foreach (var (n, t) in d.FileTexts()) if (t is null) texts.Remove(n); else texts[n] = t;
        var diags = new JsonArray();
        var ok = true;
        JsonNode schemas = Schemas(Catalog);
        if (changed.Count > 0 || d.Base != CatalogRevision)
        {
            var candidate = Candidate(DraftChanges(d), out var result, out _, d.Others, d.Modules);
            foreach (var x in result.Diagnostics) diags.Add(DiagJson(x));
            ok = !result.HasErrors;
            schemas = ok ? Schemas(candidate) : new JsonObject();
        }
        var modules = new JsonObject();
        foreach (var (m, t) in texts) modules[m] = new JsonObject { ["text"] = t, ["changed"] = changed.ContainsKey(m) };
        foreach (var (n, t) in d.FileTexts()) if (t is null) modules[n] = new JsonObject { ["text"] = null, ["changed"] = changed.ContainsKey(n) };
        return new JsonObject { ["revision"] = Rev(d.Revision), ["ok"] = ok, ["diagnostics"] = diags, ["modules"] = modules, ["schemas"] = schemas };
    }

    public JsonNode CommitDraft(string id, long expectedCatalogRevision)
    {
        lock (Gate)
        {
            var d = GetDraft(id);
            var touched = new Dictionary<string, string?>(StringComparer.Ordinal);
            foreach (var (n, t) in d.ChangedFiles())
            {
                if (HeadDraftFile(n) != d.Files[n].Base)
                    throw new HostError("StaleRevision", $"{n} changed after the draft first changed it", 409, new JsonObject { ["actual"] = Rev(catalogHistory.Count), ["file"] = n });
                touched[n] = t;
            }
            if (touched.Count == 0) return new JsonObject { ["catalogRevision"] = Rev(catalogHistory.Count), ["modules"] = new JsonArray(), ["activation"] = new JsonObject { ["graphs"] = new JsonArray(), ["replayedRows"] = "0", ["milliseconds"] = "0" } };
            var res = (JsonObject)CommitTexts(touched, expectedCatalogRevision);
            res["modules"] = new JsonArray([.. touched.Keys.Order().Select(m => (JsonNode)m)]);
            drafts.Remove(id);
            return res;
        }
    }

    // ---- releases ----
    sealed record Release(string Module, string Version, string Digest, long Revision, string? Supersedes);

    List<Release> ReleaseList()
    {
        var res = new List<Release>(); var last = new Dictionary<string, string>();
        foreach (var p in catalogHistory)
            foreach (var e in p.Edits)
                if (e.After is Entity en && Ids.Name(en.Type) == "Release" && e.Key.Id.StartsWith("d:", StringComparison.Ordinal))
                {
                    var module = Ids.ModuleOf(e.Key.Id);
                    var digest = en.Props.Text(Ids.KProp("digest"))!;
                    if (last.TryGetValue(module, out var prev) && prev == digest) continue;
                    res.Add(new Release(module, en.Props.Text(Ids.KProp("version"))!, digest, p.To, last.GetValueOrDefault(module)));
                    last[module] = digest;
                }
        return res;
    }

    public JsonNode Releases(string? module)
    {
        lock (Gate) return new JsonArray([.. ReleaseList().Where(r => module is null || r.Module == module).Select(r => (JsonNode)new JsonObject
        {
            ["module"] = r.Module, ["version"] = r.Version, ["digest"] = r.Digest, ["catalogRevision"] = Rev(r.Revision), ["supersedes"] = r.Supersedes,
        })]);
    }

    Release FindRelease(string digest) => ReleaseList().FirstOrDefault(r => r.Digest == digest) ?? throw new HostError("UnknownRelease", $"no release {digest}", 404);

    /// <summary>The definition facts of one module: its nodes, and the edges that leave them.</summary>
    static Graph ModuleFacts(Graph g, string module)
    {
        var res = new Graph(); var prefix = "d:" + module + "/"; var mid = "d:" + module;
        var edits = new List<Edit>();
        foreach (var e in g.Entities.Where(e => e.Id == mid || e.Id.StartsWith(prefix, StringComparison.Ordinal))) edits.Add(Edit.Create(e));
        foreach (var r in g.Rels.Where(r => r.Source == mid || r.Source.StartsWith(prefix, StringComparison.Ordinal))) edits.Add(Edit.Create(r));
        res.Apply(edits);
        return res;
    }

    Graph FactsAt(Release r) => ModuleFacts(StateAt("catalog", r.Revision), r.Module);

    public JsonNode ReleaseSnapshot(string digest) { lock (Gate) { var r = FindRelease(digest); return catalogExport.SnapshotOf(FactsAt(r), catalogExport.CatalogDescriptor(r.Revision)); } }
    public string ReleaseText(string digest) { lock (Gate) { var r = FindRelease(digest); return DocumentsAt(r.Module, r.Revision).GetValueOrDefault(r.Module) ?? throw new HostError("UnknownRelease", $"no text of release {digest}", 404); } }
    public JsonNode ReleaseDiff(string from, string to)
    {
        lock (Gate)
        {
            var a = FindRelease(from); var b = FindRelease(to);
            return catalogExport.Patch(new Patch("catalog", a.Revision, b.Revision, Graph.Diff(FactsAt(a), FactsAt(b))));
        }
    }

    public JsonNode Restore(string id, string digest)
    {
        lock (Gate)
        {
            var d = GetDraft(id); var r = FindRelease(digest);
            var before = d.Graph.Clone();
            var revision = d.Revision;
            JsonNode check = CheckDraftLocked(d);
            foreach (var (doc, text) in DocumentsAt(r.Module, r.Revision))
                if (text != (d.Files.TryGetValue(doc, out var f) ? f.Text : DraftBaseText(d, doc))) check = SetDraftText(id, doc, text, d.Revision);
            check["patch"] = catalogExport.Patch(new Patch("catalog", revision, d.Revision, Graph.Diff(before, d.Graph)));
            return check;
        }
    }

    // ---- preview ----
    static JsonNode? Cell(object? v) => v switch { null => null, decimal dv => JsonValue.Create(Norm.Decimal(dv)), long lv => JsonValue.Create(lv.ToString(CultureInfo.InvariantCulture)), var x => JsonValue.Create(x.ToString()) };

    public JsonNode Preview(string id, JsonNode body)
    {
        lock (Gate)
        {
            var d = GetDraft(id);
            var cand = Candidate(DraftChanges(d), out var res, out _, d.Others, d.Modules);
            var diags = res.Diagnostics.Select(DiagJson).ToList();
            if (res.HasErrors) throw new HostError("Invalid", "the draft does not check", 422, new JsonObject { ["diagnostics"] = new JsonArray([.. diags]) });
            var newSpace = cand.Spaces.Keys.FirstOrDefault(k => Ids.Name(k) == Space.Name) ?? throw new HostError("ActivationRejected", $"graph space {Space.Name} no longer activates", 422);
            var bad = AdapterRegistry.Verify(cand, cand.Spaces[newSpace], Adapters);
            if (bad.Count > 0) throw new HostError("ActivationRejected", string.Join("; ", bad.Select(b => b.Message)), 422);
            var maxRows = long.TryParse(body["scope"]?["maxRows"]?.GetValue<string>(), out var mr) ? mr : 500_000;
            long? requested = null;
            if (body["scope"]?["cut"] is { } selected)
            {
                if (!long.TryParse(selected.GetValue<string>(), out var c)) throw new HostError("BadRequest", "Invalid evidence cut.", 400);
                if (body["scope"]?["run"]?.GetValue<string>() != Instance) throw new HostError("DifferentRun", "The run changed.", 409);
                requested = c;
            }
            if (maxRows < 0 || maxRows > 5_000_000) throw new HostError("ScopeTooLarge", "maxRows is capped at 5,000,000", 422);
            var sw = Stopwatch.StartNew();
            var include = (body["include"]?.AsArray().Select(x => x!.GetValue<string>()).ToHashSet()) ?? ["counts", "diff"];
            var want = (body["graphs"]?.AsArray().Select(x => x!.GetValue<string>()).ToHashSet()) ?? cand.Spaces[newSpace].Graphs.Select(g => g.Name).ToHashSet();
            // own in-memory stores: the live ones are not touched
            var settings = new EngineOptions
            {
                Tenant = options.Tenant, TraceGraphs = include.Contains("rows") ? want : null,
                TraceWrites = include.Contains("writes") ? want : null,
            };
            var limit = int.TryParse(body["limit"]?.GetValue<string>(), out var lm) ? Math.Max(0, lm) : 5000;
            var history = new JsonArray();
            Action<Engine, long, long>? observe = null;
            if (include.Contains("history"))
            {
                if (body["scope"]?["run"]?.GetValue<string>() != Instance) throw new HostError("DifferentRun", "The run changed.", 409);
                if (body["scope"]?["cuts"] is not JsonArray { Count: > 0 and <= 256 } cuts)
                    throw new HostError("BadRequest", "Supply 1 to 256 cuts in time order.", 400);
                var pending = new Queue<(long Cut, long Inputs)>();
                long last = 0;
                foreach (var entry in cuts)
                {
                    if (entry is not JsonValue v || !v.TryGetValue<string>(out var key) || !long.TryParse(key, out var cut) || cut <= last || cut > (requested ?? cutNumber))
                        throw new HostError("BadRequest", "Each cut must follow the previous cut and be in the preview interval.", 400);
                    pending.Enqueue((cut, CutAt(cut).Inputs));
                    last = cut;
                }
                long remaining = limit;
                observe = (engine, count, rowCount) =>
                {
                    while (pending.TryPeek(out var next) && next.Inputs == count)
                    {
                        pending.Dequeue();
                        var export = new CanvasExport(engine, cand);
                        var snapshots = new JsonArray();
                        foreach (var graph in engine.Graphs.Where(g => want.Contains(g.Name)))
                        {
                            remaining -= graph.State.EntityCount + graph.State.RelCount;
                            if (remaining < 0) throw new HostError("ScopeTooLarge", "The selected history exceeds the element limit.", 422);
                            snapshots.Add(new JsonObject { ["id"] = graph.Name, ["snapshot"] = export.Snapshot(graph) });
                        }
                        history.Add(new JsonObject { ["cut"] = Rev(next.Cut), ["rows"] = Rev(rowCount),
                            ["logicalTime"] = engine.LogicalTime == long.MinValue ? null : Norm.Instant(engine.LogicalTime), ["graphs"] = snapshots });
                    }
                };
            }
            var (activated, rows, complete) = Reactivate(cand, newSpace, settings, maxRows, requested is null ? null : CutAt(requested.Value).Inputs, observe);
            using var fresh = activated;
            var exp = new CanvasExport(fresh, cand);
            var graphs = new JsonArray();
            foreach (var g in fresh.Graphs.Where(g => want.Contains(g.Name)))
            {
                var o = new JsonObject
                {
                    ["id"] = g.Name, ["digest"] = g.State.Digest(),
                    ["counts"] = new JsonObject { ["entities"] = Rev(g.State.EntityCount), ["relationships"] = Rev(g.State.RelCount), ["windows"] = Rev(fresh.Windows.ScanGraph(g.Key, null)) },
                };
                if (include.Contains("diff"))
                {
                    var cur = Engine.Graphs.FirstOrDefault(x => x.Name == g.Name);
                    o["diff"] = complete && (requested is null || requested == cutNumber) ? exp.Patch(new Patch(g.Name, served.TryGetValue(g.Name, out var sg) ? sg.Head : 0, (served.TryGetValue(g.Name, out var sg2) ? sg2.Head : 0) + 1, Graph.Diff(cur?.State ?? new Graph(), g.State))) : null;
                }
                var truncated = false;
                if (include.Contains("snapshots"))
                {
                    var snap = (JsonObject)exp.Snapshot(g);
                    var ents = snap["extent"]!["entities"]!.AsArray(); var rels = snap["extent"]!["relationships"]!.AsArray();
                    if (ents.Count + rels.Count > limit) { truncated = true; while (ents.Count > limit) ents.RemoveAt(ents.Count - 1); while (rels.Count > Math.Max(0, limit - ents.Count)) rels.RemoveAt(rels.Count - 1); }
                    o["snapshot"] = snap;
                }
                if (include.Contains("rows"))
                {
                    // the rows each operator holds after the replay: how many, and the first `rowLimit` of them (ordered by their text), with the operator's columns
                    var rowLimit = int.TryParse(body["rowLimit"]?.GetValue<string>(), out var rl) ? Math.Clamp(rl, 0, 1000) : 20;
                    var traced = fresh.Traced.GetValueOrDefault(g.Name) ?? [];
                    o["operators"] = new JsonArray([.. g.Plan.Ops.Select(op =>
                    {
                        var held = traced.GetValueOrDefault(op.Name) ?? [];
                        var names = op.OutLayout.Names;
                        var sample = held.OrderBy(kv => kv.Key, StringComparer.Ordinal).Take(rowLimit).Select(kv => (JsonNode)new JsonObject
                        {
                            ["weight"] = kv.Value.Weight.ToString(CultureInfo.InvariantCulture),
                            ["cells"] = new JsonObject(names.Select((n, i) => KeyValuePair.Create(n, Cell(kv.Value.Cells[i])))),
                        });
                        return (JsonNode)new JsonObject
                        {
                            ["op"] = op.Typed.Id, ["name"] = op.Name, ["kind"] = op.Typed.Kind, ["columns"] = new JsonArray([.. names.Select(n => (JsonNode)n)]),
                            ["rows"] = Rev(held.Count), ["weight"] = Rev(held.Values.Sum(x => x.Weight)), ["sample"] = new JsonArray([.. sample]), ["truncated"] = held.Count > rowLimit,
                        };
                    })]);
                }
                if (include.Contains("windows")) { var tb = exp.WindowBatches(g).Take(limit).ToList(); truncated |= tb.Count == limit; o["windows"] = new JsonArray([.. tb]); }
                if (g.Writes is { } writes)
                {
                    truncated |= !complete || writes.Count > limit || g.State.EntityCount + g.State.RelCount > limit;
                    if (!truncated)
                    {
                        string End(int h) => fresh.Interner.Get(g.Ingests ? fresh.Identities.Rep(h) : h);
                        var active = writes.Where(x => x.Value.Weight > 0).Select(x => (
                            Element: x.Key.B < 0 ? End(x.Key.A) : IdentityCatalog.RelationshipId(fresh.Tenant, g.Cx.ProjectionId,
                                ((TEmitRel)x.Key.Sink).Key, End(x.Key.A), End(x.Key.B)),
                            Sink: x.Key.Sink.Name, x.Key.Key, x.Value));
                        var lineage = new LineageReader(fresh).AllForward(g.Name).ToArray();
                        var visible = lineage.Select(l => l["element"]!.GetValue<string>()).ToHashSet(StringComparer.Ordinal);
                        o["lineage"] = new JsonArray(lineage);
                        o["writes"] = new JsonArray([.. active.Where(x => visible.Contains(x.Element))
                            .OrderBy(x => x.Element, StringComparer.Ordinal).ThenBy(x => x.Sink, StringComparer.Ordinal).ThenBy(x => x.Key, StringComparer.Ordinal)
                            .Select(x => (JsonNode)new JsonObject
                            {
                                ["element"] = x.Element, ["sink"] = x.Sink, ["weight"] = Rev(x.Value.Weight),
                                ["cells"] = new JsonObject(x.Value.Names.Select((n, i) => KeyValuePair.Create(n, Cell(x.Value.Cells[i]))).Where(c => c.Value is not null)),
                            })]);
                    }
                }
                o["truncated"] = truncated;
                graphs.Add(o);
            }
            foreach (var g in Engine.Graphs.Where(g => !fresh.Graphs.Any(x => x.Name == g.Name) && want.Contains(g.Name))) graphs.Add(new JsonObject { ["id"] = g.Name, ["removed"] = true });
            var result = new JsonObject
            {
                ["scope"] = new JsonObject { ["run"] = Instance, ["cut"] = complete ? Rev(requested ?? cutNumber) : null, ["rows"] = Rev(rows), ["totalRows"] = Rev(inputRows), ["complete"] = complete, ["logicalTime"] = fresh.LogicalTime == long.MinValue ? null : Norm.Instant(fresh.LogicalTime) },
                ["diagnostics"] = new JsonArray([.. diags]), ["graphs"] = graphs, ["milliseconds"] = Rev(sw.ElapsedMilliseconds),
                ["identity"] = IdentityEffects(fresh.Identities, Engine.Identities, complete),
            };
            if (observe is not null && complete) result["history"] = history;
            return result;
        }
    }

    /// <summary>The identity effects of a preview: how many identities the previewed space minted, aliased through links, merged, and refused as conflicts, next to the live space's counts. Identities are resolved once per space, not per graph, so the counters are the space's; `difference` (preview minus live) is the effect of the draft when `comparable` (the preview saw every retained input). A draft that adds a `Link` shows it as more `aliased` or `merged`.</summary>
    static JsonObject IdentityEffects(IdentityCatalog preview, IdentityCatalog live, bool comparable)
    {
        JsonObject Of(IdentityCatalog c) => new() { ["minted"] = Rev(c.Minted), ["aliased"] = Rev(c.Aliased), ["merged"] = Rev(c.Merges), ["conflicts"] = Rev(c.Conflicts) };
        var diff = new JsonObject { ["minted"] = Rev(preview.Minted - live.Minted), ["aliased"] = Rev(preview.Aliased - live.Aliased), ["merged"] = Rev(preview.Merges - live.Merges), ["conflicts"] = Rev(preview.Conflicts - live.Conflicts) };
        return new JsonObject { ["preview"] = Of(preview), ["live"] = Of(live), ["comparable"] = comparable, ["difference"] = comparable ? diff : null };
    }
}

