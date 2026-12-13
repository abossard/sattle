using System.Text.Json;
using System.Text.Json.Serialization;
using Sattle.Core;
using Sattle.Language;

namespace Sattle.Gkql;

// ---- data: the program graph, as stored

/// <summary>A program: the graphs it reads, its parameters, its verbs and the wires between them. Wires carry rows with named columns; a pattern
/// variable is a column that holds an element.</summary>
public sealed record ProgramGraph([property: JsonPropertyName("graph")] string GraphId, string Ontology, string? Description, long History, List<Input> Inputs, List<Parameter> Parameters, List<VerbNode> Verbs, List<Wire> Wires, List<RuleSpec>? Rules = null);
/// <summary>A rule the sinks of a program name, and what may be edited through it: none (readonly, the default for a rule only a sink names), create, delete and
/// the properties an update may change. Over the rows of a source an editable rule is written back one for one; over graphs it is a view edited by its stated
/// rules: `create` names the identity domain of a new element and what it sets, `delete` what a delete sets (without it, a delete removes the element).</summary>
public sealed record RuleSpec(string Name, string? Description = null, List<string>? Accept = null, List<string>? Update = null, RuleCreate? Create = null, RuleDelete? Delete = null);
public sealed record RuleCreate(string Key, Dictionary<string, JsonElement>? Set = null);
public sealed record RuleDelete(Dictionary<string, JsonElement> Set);
/// <summary>`Time` and `Lateness`, both or neither: a row of a rows input is late if the clock when it enters is beyond its `Time` plus `Lateness` (Ch. 6, Def. 6.1).</summary>
public sealed record Input(string Name, string? Ontology, string? Rows = null, string? Time = null, string? Lateness = null);
public sealed record Parameter(string Name, string Kind, JsonElement? Default);
/// <summary>A wire from a verb's output to a named input port of another verb: `in`, or `left` and `right` of a join.</summary>
public sealed record Wire(string From, string To, string Port = "in");
public sealed record On(string Left, string Right);
/// <summary>A verb. Which fields it uses depends on `Verb`: graph-match (GraphId, Pattern), where (Condition), project and extend (Columns), union,
/// summarize (Aggregates, By), join (Kind, On), nodes and edges (Target), retain (Retain), traverse (GraphId, Traverse), fixpoint (Fixpoint), link (Link).</summary>
public sealed record VerbNode(string Id, string Verb, [property: JsonPropertyName("graph")] string? GraphId, Drawing? Pattern, JsonElement? Condition, Dictionary<string, JsonElement>? Columns,
    Dictionary<string, JsonElement>? Aggregates, Dictionary<string, JsonElement>? By, string? Kind, List<On>? On, Drawing? Target,
    string? Source = null, WindowSpec? Window = null, SeriesSpec? Series = null, FoldSpec? Fold = null, string? Rule = null, ValuesSpec? Values = null,
    RetainSpec? Retain = null, TraverseSpec? Traverse = null, LinkSpec? Link = null, FixpointSpec? Fixpoint = null);
public sealed record ValuesSpec(Dictionary<string, string> Columns, List<Dictionary<string, JsonElement>> Rows, string? Key = null);
/// <summary>Windows of the rows' own time: `period` wide, one every `hop` (the period when not given), so a row is in period / hop windows.</summary>
public sealed record WindowSpec(string Time, string Period, string? Hop = null);
/// <summary>`fill`: the value of a window in which the element reported nothing.</summary>
public sealed record SeriesSpec(string Element, string Lookback, string? Property = null, string[]? Properties = null, string? Freshness = null, decimal? Fill = null, string? Lateness = null)
{
    /// <summary>The metric properties the series reads: `property` names one, `properties` several of the same element.</summary>
    public string[] Read => Properties ?? (Property is { } p ? [p] : []);
}
/// <summary>The keyed fold over ordered windows (Ch. 6, Def. 6.5), with two wires in: the window rows on `in` and the policy rows on `policy`, both with the
/// columns `by`. `observe`: named count, min or max of a value of the window rows, over the distinct values of a window. `policy`: the columns of a policy row
/// that `start` and `next` read. `state`: per state field its `start` (over the policy) and `next` (over the policy, the state fields and the observed names), in
/// order. `show`: the state field a transition shows.</summary>
public sealed record FoldSpec(string[] By, Dictionary<string, JsonElement>? Observe, string[] Policy, Dictionary<string, FoldStateSpec> State, string Show);
public sealed record FoldStateSpec(JsonElement Start, JsonElement Next);
/// <summary>The rows whose `time` is within `age` before the clock.</summary>
public sealed record RetainSpec(string Time, string Age);
/// <summary>From the element in column `from`, every element reached over `min` to `max` edges of type `edge` (and its sub-types) in `direction` (out, in,
/// either), one row each, in the new column `to`.</summary>
public sealed record TraverseSpec(string Edge, string From, string To, string Direction = "out", long Min = 1, long Max = 1);
/// <summary>The least value of every node: the greatest in `order` (least first) of its own values (column `value` of the rows on `in`, keyed by `key`) and of
/// the values of the nodes it depends on (the `to` of each row on `edges` whose `from` is the node), each sent through the image list of its edge's `by` value
/// when `through` lists one. Cycles are allowed. One row per node with a row on `in` and a value.</summary>
public sealed record FixpointSpec(string Key, string Value, List<JsonElement> Order, FixpointEdges Edges, FixpointThrough? Through = null);
public sealed record FixpointEdges(string From, string To);
/// <summary>`Maps`: per value of the edge column `by`, the image of each value of the order, in the order's positions.</summary>
public sealed record FixpointThrough(string By, Dictionary<string, List<JsonElement>> Maps);
/// <summary>The two identities of a row name the same element, as the equivalence policy `policy` allows, with this confidence.</summary>
public sealed record LinkSpec(string Policy, JsonElement Left, JsonElement Right, decimal Confidence);
/// <summary>A drawn graph: the pattern of a graph-match, or the target of a sink with placeholders (expressions over the rows) for ids and properties.</summary>
public sealed record Drawing(List<DrawnNode>? Nodes, List<DrawnEdge>? Edges);
/// <summary>`Extend`: a sink's node that adds properties to a node another sink makes.</summary>
public sealed record DrawnNode(string Var, string Label, JsonElement? Id, bool Extend, Dictionary<string, JsonElement>? Props);
/// <summary>`Extend`: adds properties to an edge another sink makes. `Key`: the name in the edge's id, the label's when not given.</summary>
public sealed record DrawnEdge(string Var, string Label, string From, string To, Dictionary<string, JsonElement>? Props, bool Extend = false, string? Key = null);

/// <summary>A placeholder: `{"ref": "d.name"}` a column or a property of an element column, `{"lit": 0}`, `{"param": "limit"}`, `{"fn": "iff", "args": [...]}`.</summary>
abstract record Expr;
sealed record Ref(string Path) : Expr;
sealed record Lit(Value V) : Expr;
sealed record Param(string Name) : Expr;
sealed record Fn(string Name, Expr[] Args) : Expr;
sealed record Identity(string Domain, Expr[] Args) : Expr;

/// <summary>Why a program cannot be lowered, and the authored element that makes it so, below the projection id: `verb:ID` (the verb whose operators are `op:ID_1`, `op:ID_2`, ... once it lowers), `wire:FROM>TO.PORT`, `port:NAME` (the input port, a catalog element), or none for the whole program. A refused program lowers to no facts, so the focus names the authored element, not a catalog element.</summary>
sealed class Refused(string at, string message, string? element) : Exception($"{at}: {message}")
{
    /// <summary>Refused at the verb whose id is `verb`.</summary>
    public Refused(string verb, string message) : this(verb, message, "verb:" + verb) { }
    public string? Element => element;
}

/// <summary>The rows on a wire: the port that carries them, their columns, and the element type of each column that holds an element.
/// `Windows`: the rows are windows (of a series, or a summary of them), so a summary of them keeps the windows.</summary>
sealed record Rows(string Port, List<string> Cols, Dictionary<string, string> Types, bool Windows = false);

// ---- calculation: program graph to operator facts

public static class Lowering
{
    internal static readonly JsonSerializerOptions Json = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase, ReadCommentHandling = JsonCommentHandling.Skip, UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow };

    public static ProgramGraph Parse(string text) => JsonSerializer.Deserialize<ProgramGraph>(text, Json) ?? throw new JsonException("empty program");

    /// <summary>The operator facts of `program` as the projection `module/projection:graph`, or why it cannot be lowered and the element that is the cause (`Focus`: the projection, or an authored verb, wire or input of it).</summary>
    public static (string ProjectionId, IReadOnlyList<Element> Facts, string? Fault, string Focus) Lower(ProgramGraph program, Graph catalog, string module)
    {
        var w = new Writer(catalog, module, program);
        try { w.Run(); return (w.Pid, [.. w.B.Elements()], null, w.Pid); }
        catch (Refused e) { return (w.Pid, [], e.Message, e.Element is { } element ? w.Pid + "/" + element : w.Pid); }
        catch (JsonException e) { return (w.Pid, [], e.Message, w.Pid); }
    }

    internal static Value Literal(JsonElement v) => v.ValueKind switch
    {
        JsonValueKind.True => Value.Boolean(true),
        JsonValueKind.False => Value.Boolean(false),
        JsonValueKind.String => Value.Text(v.GetString()!),
        JsonValueKind.Number when v.TryGetInt64(out var l) => Value.Integer(l),
        JsonValueKind.Number when v.TryGetDecimal(out var number) => Value.Decimal(number),
        _ => throw new JsonException($"{v} is not a scalar literal"),
    };

    sealed class Writer(Graph catalog, string module, ProgramGraph p)
    {
        public readonly DefBuilder B = new();
        public string Pid = "";
        readonly Dictionary<string, string> graphPorts = new(StringComparer.Ordinal);
        readonly Dictionary<string, (string Port, string Type)> rowPorts = new(StringComparer.Ordinal);
        readonly Dictionary<string, OntologyView> views = new(StringComparer.Ordinal);
        readonly Dictionary<string, int> opNo = new(StringComparer.Ordinal);
        /// <summary>Per rule, the type of the element its nodes sink is named by: the element a create or a delete through the rule acts on.</summary>
        readonly Dictionary<string, string> masters = new(StringComparer.Ordinal);
        readonly Dictionary<OntologyView, string> owners = new(ReferenceEqualityComparer.Instance);
        /// <summary>The rules with a nodes sink: a create through them makes an element, so they name its identity domain.</summary>
        readonly HashSet<string> nodeRules = new(StringComparer.Ordinal), lenses = new(StringComparer.Ordinal);
        /// <summary>The summaries keyed by `windowStart` of rows that are not a series' windows, by out port: a fold may read one that nothing else reads (#173 D1).</summary>
        readonly Dictionary<string, string> windowSummaries = new(StringComparer.Ordinal);

        public void Run()
        {
            var ingestion = p.Inputs.Any(i => i.Rows is not null);
            var rules = p.Verbs.Select(v => v.Rule).OfType<string>().Distinct(StringComparer.Ordinal).ToList();
            var specs = new Dictionary<string, RuleSpec>(StringComparer.Ordinal);
            foreach (var spec in p.Rules ?? [])
            {
                if (!specs.TryAdd(spec.Name, spec)) throw new Refused(spec.Name, "every rule is listed once", null);
                if (!rules.Contains(spec.Name)) throw new Refused(spec.Name, "a listed rule labels a sink", null);
            }
            Pid = B.Contain(Ids.Module(module), "projection", p.GraphId, "Projection", null,
                [("name", T(p.GraphId)), ("purpose", T(ingestion ? "ingestion" : "view")),
                    ("retain", Value.Integer(p.History)), ("forward", Value.Boolean(rules.Count == 0)), .. p.Description is { } d ? [("description", T(d))] : Array.Empty<(string, Value)>()]);
            B.Edge(Pid, "outputOntology", Ids.Module(p.Ontology));
            foreach (var rule in rules)
                Rule(specs.GetValueOrDefault(rule) ?? new RuleSpec(rule), ingestion);
            foreach (var g in p.Inputs)
            {
                if ((g.Time is null) != (g.Lateness is null) || (g.Time is not null && g.Rows is null))
                    throw new Refused(g.Name, "a rows input names its time column and its lateness together", "port:" + g.Name);
                if (g.Ontology is { } ontology && g.Rows is null)
                {
                    var id = InputPort(g.Name, "graph");
                    B.Edge(id, "expects", Ids.Module(ontology));
                    if (!graphPorts.TryAdd(g.Name, id)) throw new Refused(g.Name, "duplicate graph input", "port:" + g.Name);
                }
                else if (g.Rows is { } rows && g.Ontology is null && rows.LastIndexOf('.') is > 0 and var dot)
                {
                    var type = Ids.Child(Ids.Module(rows[..dot]), "rows", rows[(dot + 1)..]);
                    if (catalog.Entity(type) is null) throw new Refused(g.Name, $"'{rows}' is not a row type", "port:" + g.Name);
                    var id = InputPort(g.Name, "rows", g.Time is { } time ? [("time", T(time)), ("lateness", Value.Integer(Lateness(g)))] : []);
                    B.Edge(id, "rowType", type);
                    if (!rowPorts.TryAdd(g.Name, (id, type))) throw new Refused(g.Name, "duplicate row input", "port:" + g.Name);
                }
                else throw new Refused(g.Name, "an input names either an ontology or a qualified row type", "port:" + g.Name);
            }
            foreach (var q in p.Parameters)
            {
                var id = B.Contain(Pid, "port", q.Name, "Port", null, [("name", T(q.Name)), ("direction", T("in")), ("kind", T("param")), .. q.Default is { } dv ? [("default", Literal(dv))] : Array.Empty<(string, Value)>()]);
                B.Edge(id, "valueKind", Ids.KBuiltin(q.Kind));
            }
            var outs = new Dictionary<string, Rows>(StringComparer.Ordinal);
            foreach (var v in Order())
            {
                var ins = p.Wires.Where(x => x.To == v.Id)
                    .Select(x => (x.Port, Rows: outs.TryGetValue(x.From, out var rows) ? rows : throw new Refused(v.Id, $"'{x.From}' has no output")))
                    .ToList();
                if (Lower(v, ins) is { } rows) outs[v.Id] = rows;
            }
            foreach (var spec in specs.Values) EditDefaults(spec);
        }

        /// <summary>A rule nothing may edit is readonly; an editable rule over the rows of a source is written back one for one (bijective), over graphs it
        /// is a view edited by its stated rules (lens).</summary>
        void Rule(RuleSpec spec, bool ingestion)
        {
            var (accept, update) = (spec.Accept ?? [], spec.Update ?? []);
            if (accept.FirstOrDefault(a => a is not ("create" or "delete")) is { } other) throw new Refused(spec.Name, $"a rule accepts create and delete, not '{other}': an update names its properties in update", null);
            var cls = accept.Count + update.Count == 0 ? "readonly" : ingestion ? "bijective" : "lens";
            if (cls != "lens" && (spec.Create ?? (object?)spec.Delete) is not null) throw new Refused(spec.Name, "create and delete belong to an editable rule of a view", null);
            if (spec.Create is not null && !accept.Contains("create")) throw new Refused(spec.Name, "create says what a create makes, so the rule accepts create", null);
            if (spec.Delete is not null && !accept.Contains("delete")) throw new Refused(spec.Name, "delete says what a delete sets, so the rule accepts delete", null);
            List<(string, Value)> props = [("name", T(spec.Name)), ("class", T(cls)), ("putput", Value.Boolean(false)), .. spec.Description is { } d ? [("reason", T(d))] : Array.Empty<(string, Value)>()];
            if (cls == "lens")
            {
                lenses.Add(spec.Name);
                props.Add(("accept", Value.List([.. accept.Select(Value.Text), .. update.Count > 0 ? [Value.Text("update(" + string.Join(",", update) + ")")] : Array.Empty<Value>()])));
                if (spec.Delete is not null) props.Add(("onDelete", T("set")));
                else if (accept.Contains("delete")) props.Add(("onDelete", T("remove")));
            }
            B.Contain(Pid, "rule", spec.Name, "Rule", null, [.. props]);
        }

        /// <summary>The key and the values of an element a create through the rule makes, and what a delete sets: properties of the element the rule's
        /// nodes sink reads, each a constant or a component of the key (`key.name`).</summary>
        void EditDefaults(RuleSpec spec)
        {
            if (nodeRules.Contains(spec.Name) && (spec.Accept ?? []).Contains("create") && spec.Create is null && lenses.Contains(spec.Name))
                throw new Refused(spec.Name, "a rule whose nodes sink accepts create names the identity domain of a new element in create", null);
            if (spec.Create is null && spec.Delete is null) return;
            if (!masters.TryGetValue(spec.Name, out var type)) throw new Refused(spec.Name, "create and delete belong to a rule whose nodes sink is named by an element of a graph", null);
            var rid = Ids.Child(Pid, "rule", spec.Name);
            var view = View(Ids.ModuleOf(type));
            void Defaults(Dictionary<string, JsonElement>? set, string slot, IReadOnlyList<string> key)
            {
                foreach (var (name, x) in set ?? [])
                {
                    var prop = view.PropsOf(type).Keys.Where(k => view.Props[k].Name == name).ToList() is [var one] ? one : throw new Refused(spec.Name, $"{Ids.Name(type)} has no property {name}", null);
                    var sid = B.Contain(rid, slot, name, "SetProperty");
                    B.Edge(sid, "property", prop);
                    switch (Read(spec.Name, x))
                    {
                        case Lit { V: var v }: B.Contain(sid, "value", "#0", "Literal", null, ("value", v)); break;
                        case Ref { Path: var path } when path.StartsWith("key.", StringComparison.Ordinal) && key.Contains(path[4..]): B.Contain(sid, "value", "#0", "FieldRef", null, ("path", T(path))); break;
                        default: throw new Refused(spec.Name, $"{name} is a constant or a component of the key: {{\"ref\": \"key.{string.Join("|", key)}\"}}", null);
                    }
                }
            }
            if (spec.Create is { } create)
            {
                var defs = new DefView(catalog);
                var domain = ProjectionChecker.Closure(catalog, p.Ontology).Select(m => Ids.Child(Ids.Module(m), "identity", create.Key))
                    .Where(d => catalog.Entity(d) is not null && defs.Target(d, "identifies") == type).ToList() is [var one] ? one
                    : throw new Refused(spec.Name, $"'{create.Key}' is no identity domain of {Ids.Name(type)}", null);
                B.Edge(rid, "createKey", domain);
                Defaults(create.Set, "createDefault", [.. defs.Children(domain, "component").Select(Ids.Name)]);
            }
            if (spec.Delete is { } delete) Defaults(delete.Set, "deleteSet", []);
        }

        string InputPort(string name, string kind, (string, Value)[]? props = null) =>
            B.Contain(Pid, "port", name, "Port", null, [("name", T(name)), ("direction", T("in")), ("kind", T(kind)), .. props ?? []]);

        static long Lateness(Input g)
        {
            try { return Norm.DurationNs(g.Lateness!); }
            catch (Exception e) when (e is ArgumentException or FormatException or OverflowException) { throw new Refused(g.Name, $"'{g.Lateness}' is not a duration", "port:" + g.Name); }
        }

        /// <summary>The verbs in an order in which every verb comes after the verbs wired into it; a program graph has no loops.</summary>
        List<VerbNode> Order()
        {
            var ids = p.Verbs.Select(v => v.Id).ToList();
            if (ids.GroupBy(i => i, StringComparer.Ordinal).FirstOrDefault(g => g.Count() > 1) is { } twice) throw new Refused(twice.Key, "every verb has its own id");
            foreach (var x in p.Wires.Where(x => !ids.Contains(x.From) || !ids.Contains(x.To))) throw new Refused($"{x.From} -> {x.To}", "a wire joins two verbs of the program", $"wire:{x.From}>{x.To}.{x.Port}");
            var order = new List<VerbNode>(); var done = new HashSet<string>(StringComparer.Ordinal);
            while (order.Count < p.Verbs.Count)
            {
                var next = p.Verbs.FirstOrDefault(v => !done.Contains(v.Id) && p.Wires.Where(x => x.To == v.Id).All(x => done.Contains(x.From)))
                    ?? throw new Refused(p.GraphId, "the wires make a loop: a program graph has none, recursion is a fixpoint verb", null);
                order.Add(next); done.Add(next.Id);
            }
            return order;
        }

        Rows? Lower(VerbNode v, List<(string Port, Rows Rows)> ins)
        {
            if (v.Rule is not null && v.Verb is not ("nodes" or "edges" or "link")) throw new Refused(v.Id, "a rule labels a nodes, edges or link sink");
            Rows One() => ins is [("in", var r)] ? r : throw new Refused(v.Id, $"{v.Verb} has one wire in, to its port in");
            return v.Verb switch
            {
                "values" => ins.Count == 0 ? Values(v) : throw new Refused(v.Id, "values has no input wires"),
                "rows" => ins.Count == 0 ? SourceRows(v) : throw new Refused(v.Id, "rows reads a source directly"),
                "graph-match" => ins.Count == 0 ? Match(v) : throw new Refused(v.Id, "graph-match reads its graph, no wire goes in"),
                "where" => Filter(v.Id, One(), Read(v.Id, v.Condition ?? throw new Refused(v.Id, "where has a condition"))),
                "project" => Map(v, One(), keep: false),
                "extend" => Map(v, One(), keep: true),
                "union" => Union(v, ins),
                "summarize" => Summarize(v, One()),
                "window" => Window(v, One()),
                "series" => Series(v, One()),
                "fold" => Fold(v, ins),
                "join" => Join(v, ins),
                "distinct" => Distinct(v, One()),
                "retain" => Retain(v, One()),
                "traverse" => Traverse(v, One()),
                "fixpoint" => Fixpoint(v, ins),
                "link" => Link(v, One()),
                "nodes" => Nodes(v, One()),
                "edges" => Edges(v, One()),
                var other => throw new Refused(v.Id, $"unknown verb '{other}'"),
            };
        }

        // A typed empty table is an empty relation of the same schema. The kernel's Values
        // requires one row, so lower the empty case to a typed witness filtered by false.
        Rows Values(VerbNode v)
        {
            if (v.Values is not { Columns.Count: > 0, Rows: not null } table)
                throw new Refused(v.Id, "values needs column types and an array of rows");
            if (table.Key is { } key)
            {
                if (table.Columns.GetValueOrDefault(key) != "Text") throw new Refused(v.Id, $"key {key} must name a Text column");
                var keys = new HashSet<string>(StringComparer.Ordinal);
                foreach (var cells in table.Rows)
                    if (cells is null || !cells.TryGetValue(key, out var cell) || cell.ValueKind != JsonValueKind.String ||
                        string.IsNullOrWhiteSpace(cell.GetString()) || !keys.Add(cell.GetString()!))
                        throw new Refused(v.Id, $"every row needs a distinct nonempty {key}");
            }
            Value Cell(string column, string type, JsonElement? json) => (type, json?.ValueKind) switch
            {
                ("Text", null or JsonValueKind.String) => T(json?.GetString() ?? ""),
                ("Integer", null) => Value.Integer(0),
                ("Integer", JsonValueKind.Number) when json.Value.TryGetInt64(out var n) => Value.Integer(n),
                ("Decimal", null) => Value.Decimal(0),
                ("Decimal", JsonValueKind.Number) when json.Value.TryGetDecimal(out var n) => Value.Decimal(n),
                ("Boolean", null or JsonValueKind.False or JsonValueKind.True) => Value.Boolean(json?.GetBoolean() ?? false),
                _ => throw new Refused(v.Id, $"column {column} needs a Text, Integer, Decimal or Boolean value of its declared type {type}"),
            };
            var op = Op("Values", v.Id);
            var rows = new Rows(P(op, "out"), [.. table.Columns.Keys.Select(c => Column(v.Id, c))], new(StringComparer.Ordinal));
            for (var index = 0; index < Math.Max(1, table.Rows.Count); index++)
            {
                var cells = table.Rows.Count == 0 ? null : table.Rows[index] ?? throw new Refused(v.Id, $"row {index + 1} needs the declared columns");
                if (cells is not null && !table.Columns.Keys.ToHashSet().SetEquals(cells.Keys))
                    throw new Refused(v.Id, $"row {index + 1} needs the declared columns");
                var row = B.Contain(op, "row", "#" + index, "RowValue", index);
                foreach (var (column, type) in table.Columns)
                {
                    var assign = B.Contain(row, "assign", column, "Assign", null, ("target", T(column)));
                    Write(v.Id, rows, new Lit(Cell(column, type, cells?[column])), assign, "value", 0);
                }
            }
            return table.Rows.Count == 0 ? Filter(v.Id, rows, new Lit(Value.Boolean(false))) : rows;
        }

        Rows SourceRows(VerbNode v)
        {
            if (v.Source is not { } source || !rowPorts.TryGetValue(source, out var input)) throw new Refused(v.Id, "rows names a row input");
            return new Rows(input.Port, [.. new DefView(catalog).Children(input.Type, "field").Select(Ids.Name)], new(StringComparer.Ordinal));
        }

        Rows Window(VerbNode v, Rows r)
        {
            if (v.Window is not { } w || !r.Cols.Contains(w.Time)) throw new Refused(v.Id, "window names a timestamp column and a period");
            var (width, hop) = (Duration(v.Id, w.Period), w.Hop is { } h ? Duration(v.Id, h) : (long?)null);
            var op = Op("Window", v.Id, [("timestampField", T(w.Time)), ("width", Value.Integer(width)), .. hop is { } step && step != width ? new[] { ("hop", Value.Integer(step)) } : [], ("late", T("revise"))]);
            B.Edge(r.Port, "wire", P(op, "in"));
            return r with { Port = P(op, "out"), Cols = [.. r.Cols, "windowStart", "windowEnd"], Windows = false };
        }

        Rows Distinct(VerbNode v, Rows r)
        {
            var op = Op("Distinct", v.Id);
            B.Edge(r.Port, "wire", P(op, "in"));
            return r with { Port = P(op, "out") };
        }

        Rows Retain(VerbNode v, Rows r)
        {
            if (v.Retain is not { } k || !r.Cols.Contains(k.Time)) throw new Refused(v.Id, "retain names a timestamp column and an age");
            var op = Op("Retain", v.Id, ("timestampField", T(k.Time)), ("age", Value.Integer(Duration(v.Id, k.Age))));
            B.Edge(r.Port, "wire", P(op, "in"));
            return r with { Port = P(op, "out") };
        }

        Rows Traverse(VerbNode v, Rows r)
        {
            if (v.Traverse is not { } t || v.GraphId is not { } g || !graphPorts.TryGetValue(g, out var port))
                throw new Refused(v.Id, "traverse names a graph the program reads and an edge type, a start column, a new column, a direction and the bounds of the path");
            if (!r.Types.TryGetValue(t.From, out var start)) throw new Refused(v.Id, $"'{t.From}' is no column that holds an element");
            if (r.Cols.Contains(Column(v.Id, t.To))) throw new Refused(v.Id, $"the rows have a column '{t.To}' already");
            if (t.Direction is not ("out" or "in" or "either")) throw new Refused(v.Id, "a direction is out, in or either");
            if (t.Min < 0 || t.Max < Math.Max(1, t.Min)) throw new Refused(v.Id, "the bounds of a path are 0 <= min <= max, max >= 1");
            var op = Op("Traverse", v.Id, ("direction", T(t.Direction)), ("minDepth", Value.Integer(t.Min)), ("maxDepth", Value.Integer(t.Max)), ("start", T(t.From)), ("target", T(t.To)));
            B.Edge(op, "ofType", TypeOf(v.Id, View(p.Inputs.Single(i => i.Name == g).Ontology!), t.Edge, rel: true));
            B.Edge(port, "wire", P(op, "graph"));
            B.Edge(r.Port, "wire", P(op, "in"));
            return new Rows(P(op, "out"), [.. r.Cols, t.To], new(r.Types) { [t.To] = start }, r.Windows);
        }

        Rows Fixpoint(VerbNode v, List<(string Port, Rows Rows)> ins)
        {
            if (v.Fixpoint is not { } f) throw new Refused(v.Id, "fixpoint names the key and the value of a node row, the order of the values, and the from and to of an edge row");
            if (ins.Count != 2 || ins.FirstOrDefault(i => i.Port == "in").Rows is not { } nodes || ins.FirstOrDefault(i => i.Port == "edges").Rows is not { } edges)
                throw new Refused(v.Id, "a fixpoint has one wire to in, the node rows, and one to edges, the edge rows");
            foreach (var c in new[] { f.Key, f.Value }) if (!nodes.Cols.Contains(c)) throw new Refused(v.Id, $"the node rows have no column '{c}'");
            if (f.Key == f.Value) throw new Refused(v.Id, "the key and the value of a node row are two columns");
            foreach (var c in new[] { f.Edges.From, f.Edges.To, f.Through?.By }) if (c is not null && !edges.Cols.Contains(c)) throw new Refused(v.Id, $"the edge rows have no column '{c}'");
            if (f.Order.Count == 0) throw new Refused(v.Id, "the order lists the values, least first");
            List<(string, Value)> props = [("key", T(f.Key)), ("valueField", T(f.Value)), ("order", Value.List(f.Order.Select(Literal))), ("from", T(f.Edges.From)), ("to", T(f.Edges.To))];
            if (f.Through is { By: var by }) props.Add(("by", T(by)));
            var op = Op("Fixpoint", v.Id, [.. props]);
            var n = 0;
            foreach (var (when, image) in f.Through?.Maps ?? [])
            {
                if (image.Count != f.Order.Count) throw new Refused(v.Id, $"the image list of '{when}' has one value per value of the order");
                B.Contain(op, "map", $"m{n++}", "FixpointMap", null, ("when", T(when)), ("image", Value.List(image.Select(Literal))));
            }
            B.Edge(nodes.Port, "wire", P(op, "in")); B.Edge(edges.Port, "wire", P(op, "edges"));
            return new Rows(P(op, "out"), [f.Key, f.Value], new(nodes.Types.Where(t => t.Key == f.Key), StringComparer.Ordinal));
        }

        /// <summary>A link sink: the identities of a row name the same element, as an equivalence policy of the program's ontology allows.</summary>
        Rows? Link(VerbNode v, Rows r)
        {
            if (v.Link is not { } l) throw new Refused(v.Id, "link names an equivalence policy, two identities and a confidence");
            if (l.Confidence is < 0 or > 1) throw new Refused(v.Id, "a confidence is between 0 and 1");
            var policy = ProjectionChecker.Closure(catalog, p.Ontology).Select(m => Ids.Child(Ids.Module(m), "equivalence", l.Policy)).Where(id => catalog.Entity(id) is not null).ToList() is [var one] ? one
                : throw new Refused(v.Id, $"'{l.Policy}' is no equivalence policy of {p.Ontology}");
            var (left, right) = (Read(v.Id, l.Left), Read(v.Id, l.Right));
            if (left is not Identity || right is not Identity) throw new Refused(v.Id, "a link joins two identities");
            var sink = Op("Link", v.Id);
            Govern(v, sink);
            B.Edge(sink, "policy", policy);
            B.Edge(r.Port, "wire", P(sink, "in"));
            Write(v.Id, r, left, sink, "left", 0);
            Write(v.Id, r, right, sink, "right", 0);
            Write(v.Id, r, new Lit(Value.Decimal(l.Confidence)), sink, "confidence", 0);
            return null;
        }

        Rows Series(VerbNode v, Rows r)
        {
            if (v.Series is not { } s || v.GraphId is not { } g || !graphPorts.TryGetValue(g, out var port)
                || !r.Types.ContainsKey(s.Element) || s.Read.Length == 0 || s.Property is not null && s.Properties is not null)
                throw new Refused(v.Id, "series names a graph, an element column, a metric property (or a list of properties) and a lookback");
            var op = Op("Series", v.Id, [("within", Value.Integer(Duration(v.Id, s.Lookback))),
                .. s.Freshness is { } ttl ? new[] { ("ttl", Value.Integer(Duration(v.Id, ttl))) } : [],
                .. s.Lateness is { } late ? new[] { ("lateness", Value.Integer(Duration(v.Id, late))) } : []]);
            B.Edge(port, "wire", P(op, "graph"));
            B.Edge(r.Port, "wire", P(op, "in"));
            for (var i = 0; i < s.Read.Length; i++)
                B.Contain(op, "read", $"#{i}", "FieldRef", i, [("path", T($"{s.Element}.{s.Read[i]}")), .. s.Fill is { } fill ? new[] { ("fill", Value.Decimal(fill)) } : []]);
            return r with { Port = P(op, "out"), Cols = [.. r.Cols, "windowStart", "windowEnd", .. s.Read, .. s.Freshness is null ? Array.Empty<string>() : [TSeries.NoDataColumn]], Windows = true };
        }

        Rows Fold(VerbNode v, List<(string Port, Rows Rows)> ins)
        {
            if (v.Fold is not { By.Length: > 0, Policy: not null, State.Count: > 0, Show: not null } f)
                throw new Refused(v.Id, "fold names its keys, policy columns, state fields with start and next, and the state it shows");
            if (ins.Count != 2 || ins.FirstOrDefault(i => i.Port == "in").Rows is not { } r || ins.FirstOrDefault(i => i.Port == "policy").Rows is not { } pol)
                throw new Refused(v.Id, "a fold has one wire to in and one to policy");
            if (!r.Windows && !windowSummaries.ContainsKey(r.Port)) throw new Refused(v.Id, "a fold reads windows: a series or a summary of windows on in, or a summary keyed by windowStart");
            // the summary gives a fold its windows from their first row, before their end (#172 D2), so it gives them to nothing else
            if (windowSummaries.TryGetValue(r.Port, out var summary) && p.Wires.Count(x => x.From == summary) > 1)
                throw new Refused(v.Id, $"a fold reads the summary {summary} keyed by windowStart, and nothing else reads it: give the other reader a summarize of its own");
            var op = Op("Fold", v.Id, ("show", T(f.Show)));
            B.Edge(r.Port, "wire", P(op, "in")); B.Edge(pol.Port, "wire", P(op, "policy"));
            foreach (var name in f.By)
            {
                if (!pol.Cols.Contains(name)) throw new Refused(v.Id, $"the policy rows have no key column '{name}'");
                Write(v.Id, r, new Ref(name), B.Contain(op, "key", name, "Assign", null, ("target", T(name))), "value", 0);
            }
            for (var i = 0; i < f.Policy.Length; i++)
            {
                if (!pol.Cols.Contains(f.Policy[i]) || pol.Types.ContainsKey(f.Policy[i])) throw new Refused(v.Id, $"the policy rows have no value column '{f.Policy[i]}'");
                B.Contain(op, "policy", $"#{i}", "FieldRef", i, ("path", T(f.Policy[i])));
            }
            var observed = new List<string>();
            foreach (var (name, x) in f.Observe ?? [])
            {
                Column(v.Id, name);
                if (Read(v.Id, x) is not Fn { Name: "count" or "min" or "max", Args: [var value] } call) throw new Refused(v.Id, "a fold observes count, min or max of one value of the window rows");
                if (value is Ref { Path: var vp } && r.Types.ContainsKey(vp)) throw new Refused(v.Id, $"{call.Name} observes values, and '{vp}' is an element: read its properties or its id");
                Write(v.Id, r, value, B.Contain(op, "observe", name, "Aggregate", null, ("target", T(name)), ("fn", T(call.Name))), "value", 0);
                observed.Add(name);
            }
            var zeta = new Rows("", [.. f.Policy], new(StringComparer.Ordinal));
            var step = zeta with { Cols = [.. f.Policy, .. f.State.Keys, .. observed] };
            var ordinal = 0;
            foreach (var (name, st) in f.State)
            {
                Column(v.Id, name);
                var node = B.Contain(op, "state", name, "FoldState", ordinal++, ("target", T(name)));
                Write(v.Id, zeta, Read(v.Id, st.Start), node, "start", 0);
                Write(v.Id, step, Read(v.Id, st.Next), node, "next", 0);
            }
            return new Rows(P(op, "out"), [.. f.By, "windowStart", "windowEnd", "from", "to", .. observed, .. f.Policy, "since"], r.Types.Where(kv => f.By.Contains(kv.Key)).ToDictionary());
        }

        static long Duration(string at, string duration)
        {
            try { return Norm.DurationNs(duration); }
            catch (Exception e) when (e is ArgumentException or FormatException or OverflowException) { throw new Refused(at, $"'{duration}' is not a duration"); }
        }

        Rows Match(VerbNode v)
        {
            if (v.GraphId is not { } g || !graphPorts.TryGetValue(g, out var port)) throw new Refused(v.Id, "graph-match names a graph the program reads");
            var nodes = v.Pattern?.Nodes ?? []; var edges = v.Pattern?.Edges ?? [];
            if (nodes.Count == 0) throw new Refused(v.Id, "a pattern has at least one node");
            var view = View(p.Inputs.Single(i => i.Name == g).Ontology!);
            var op = Op("Match", v.Id);
            B.Edge(port, "wire", P(op, "graph"));
            var rows = new Rows(P(op, "out"), [], new(StringComparer.Ordinal));
            foreach (var n in nodes)
            {
                if (n.Id is not null || n.Extend) throw new Refused(v.Id, "a pattern node has a label and properties to match, no id");
                rows.Types[Column(v.Id, n.Var)] = TypeOf(v.Id, view, n.Label, rel: false);
                B.Edge(B.Contain(op, "node", n.Var, "PatternNode", null, ("var", T(n.Var))), "ofType", rows.Types[n.Var]);
                rows.Cols.Add(n.Var);
            }
            foreach (var e in edges)
            {
                if (!rows.Types.ContainsKey(e.From) || !rows.Types.ContainsKey(e.To)) throw new Refused(v.Id, $"the ends of {e.Var} are nodes of the pattern");
                if (e.From == e.To) throw new Refused(v.Id, "an edge from a node to itself: match two nodes and say they are equal in a where");
                if (e.Props is { Count: > 0 }) throw new Refused(v.Id, "a pattern edge carries no properties to match");
                var id = B.Contain(op, "edge", e.Var, "PatternEdge", null, ("var", T(e.Var)));
                B.Edge(id, "ofType", rows.Types[Column(v.Id, e.Var)] = TypeOf(v.Id, view, e.Label, rel: true));
                B.Edge(id, "from", Ids.Child(op, "node", e.From));
                B.Edge(id, "to", Ids.Child(op, "node", e.To));
                rows.Cols.Add(e.Var);
            }
            // a property drawn on a pattern node is a value it must have (a property map in a Cypher or GQL node pattern); an element without the
            // property does not match, as in Cypher: an optional property is read with a stand-in that differs from the value
            var must = new List<Expr>();
            foreach (var n in nodes)
                foreach (var (name, x) in n.Props ?? [])
                {
                    if (Read(v.Id, x) is not Lit { V: var want } lit) throw new Refused(v.Id, $"a property drawn on a pattern node is a value: {n.Var}.{name}");
                    var props = view.PropsOf(rows.Types[n.Var]);
                    var prop = props.Keys.Where(k => view.Props[k].Name == name).ToList() is [var one] ? one : throw new Refused(v.Id, $"{n.Label} has no property {name}");
                    Expr read = new Ref($"{n.Var}.{name}");
                    if (!props[prop]) read = new Fn("coalesce", [read, new Lit(Other(want))]);
                    must.Add(new Fn("==", [read, lit]));
                }
            return must.Count == 0 ? rows : Filter(v.Id, rows, must.Aggregate((a, z) => new Fn("and", [a, z])));
        }

        /// <summary>A value of the same kind that is not `v`.</summary>
        static Value Other(Value v) => v switch
        {
            BooleanValue b => Value.Boolean(!b.B),
            IntegerValue i => Value.Integer(i.N + 1),
            DecimalValue d => Value.Decimal(d.Q == decimal.MaxValue ? 0 : d.Q + 1),
            TextValue t => Value.Text(t.S + "\u0001"),
            _ => throw new Refused("pattern", $"{v} is not a value a pattern node can require", null),
        };

        Rows Filter(string at, Rows r, Expr cond)
        {
            var op = Op("Filter", at);
            Write(at, r, cond, op, "predicate", 0);
            B.Edge(r.Port, "wire", P(op, "in"));
            return r with { Port = P(op, "out") };
        }

        Rows Map(VerbNode v, Rows r, bool keep)
        {
            var cols = new List<(string Name, Expr X)>();
            if (keep) cols.AddRange(r.Cols.Select(c => (c, (Expr)new Ref(c))));
            foreach (var (name, x) in v.Columns ?? throw new Refused(v.Id, $"{v.Verb} names its columns"))
            {
                var e = Read(v.Id, x);
                // a window's start passes through under its own name; no other value may take that name
                var i = cols.FindIndex(c => c.Name == (name == "windowStart" && e is Ref { Path: "windowStart" } && r.Cols.Contains(name) ? name : Column(v.Id, name)));
                if (i >= 0) cols[i] = (name, e); else cols.Add((name, e));
            }
            return Assigns(v.Id, r, cols);
        }

        Rows Assigns(string at, Rows r, List<(string Name, Expr X)> cols)
        {
            var op = Op("Map", at);
            for (var k = 0; k < cols.Count; k++) Write(at, r, cols[k].X, B.Contain(op, "assign", cols[k].Name, "Assign", k, ("target", T(cols[k].Name))), "value", 0);
            B.Edge(r.Port, "wire", P(op, "in"));
            return new Rows(P(op, "out"), [.. cols.Select(c => c.Name)],
                cols.Where(c => c.X is Ref { Path: var path } && r.Types.ContainsKey(path)).ToDictionary(c => c.Name, c => r.Types[((Ref)c.X).Path], StringComparer.Ordinal),
                r.Windows && cols.Any(c => c is ("windowStart", Ref { Path: "windowStart" })));
        }

        Rows Union(VerbNode v, List<(string Port, Rows Rows)> ins)
        {
            if (ins.Count < 2 || ins.Any(i => i.Port != "in")) throw new Refused(v.Id, "union has two or more wires in, to its port in");
            var first = ins[0].Rows; var acc = first;
            foreach (var (_, r0) in ins.Skip(1))
            {
                var r = r0;
                if (!r.Cols.ToHashSet().SetEquals(first.Cols)) throw new Refused(v.Id, $"the rows of a union have the same columns: {string.Join(", ", first.Cols)}");
                if (!r.Cols.SequenceEqual(first.Cols)) r = Assigns(v.Id, r, [.. first.Cols.Select(c => (c, (Expr)new Ref(c)))]);
                var op = Op("Union", v.Id);
                B.Edge(acc.Port, "wire", P(op, "in0")); B.Edge(r.Port, "wire", P(op, "in1"));
                acc = acc with { Port = P(op, "out") };
            }
            return acc;
        }

        static readonly string[] Aggregates = ["count", "countif", "count_distinct", "sum", "min", "max", "avg", "arg_max", "arg_min", "percentile"];

        /// <summary>A summary of the rows by keys. Over windows it keeps the windows (a Rollup: `windowStart` is a key, of the window itself);
        /// over other rows `windowStart` is a key like any other. `arg_max(order, value)` is the value of the row with the greatest order; the
        /// arg_max and arg_min aggregates with one order read one row, the row of the first of them. `percentile(value, p)` is the value of nearest rank p, a literal from 0 to 100.</summary>
        Rows Summarize(VerbNode v, Rows r)
        {
            var by = v.By ?? [];
            if (r.Windows && !(by.TryGetValue("windowStart", out var ws) && Read(v.Id, ws) is Ref { Path: "windowStart" }))
                throw new Refused(v.Id, "a summary of windows keeps them: windowStart is a key, {\"ref\": \"windowStart\"}");
            var op = Op(r.Windows ? "Rollup" : "Group", v.Id);
            var next = new Rows(P(op, "out"), [], new(StringComparer.Ordinal), r.Windows);
            if (!r.Windows && by.TryGetValue("windowStart", out var start) && Read(v.Id, start) is Ref { Path: "windowStart" }) windowSummaries[next.Port] = v.Id;
            foreach (var (name, x) in by)
            {
                if (name != "windowStart") Column(v.Id, name);
                var e = Read(v.Id, x);
                if (!(r.Windows && name == "windowStart")) Write(v.Id, r, e, B.Contain(op, "key", name, "Assign", null, ("target", T(name))), "value", 0);
                next.Cols.Add(name);
                if (e is Ref { Path: var path } && r.Types.TryGetValue(path, out var t)) next.Types[name] = t;
            }
            var rows = new List<(string Function, JsonElement Order, string Name)>();
            foreach (var (name, x) in v.Aggregates ?? throw new Refused(v.Id, "summarize names its aggregates"))
            {
                Column(v.Id, name);
                if (Read(v.Id, x) is not Fn { Name: var fn } call || !Aggregates.Contains(fn)) throw new Refused(v.Id, $"an aggregate is {string.Join(", ", Aggregates)} of a value");
                var (engineFn, value, order) = (fn, call.Args) switch
                {
                    ("count", []) => ("count", null, null),
                    ("countif", [var c]) => ("sum", new Fn("iff", [c, new Lit(Value.Integer(1)), new Lit(Value.Integer(0))]), null),
                    ("count_distinct", [var a]) => ("countDistinct", a, null),
                    ("avg", [var a]) => ("mean", a, null),
                    ("sum" or "min" or "max", [var a]) => (fn, a, (Expr?)null),
                    ("arg_max", [var o, var a]) => ("last", a, o),
                    ("arg_min", [var o, var a]) => ("last", a, new Fn("negate", [o])),
                    ("percentile", [var a, _]) => ("percentile", a, null),
                    ("arg_max" or "arg_min", _) => throw new Refused(v.Id, $"{fn} takes the order and a value"),
                    ("percentile", _) => throw new Refused(v.Id, "percentile takes a value and p, a number from 0 to 100"),
                    _ => throw new Refused(v.Id, fn is "count" ? "count takes no value" : $"{fn} takes one value"),
                };
                if (r.Windows && engineFn is not ("count" or "sum" or "min" or "max" or "mean")) throw new Refused(v.Id, $"{fn} does not combine windows: count, sum, min, max or avg");
                List<(string, Value)> props = [("target", T(name)), ("fn", T(engineFn))];
                if (fn == "percentile")
                    props.Add(("percent", Value.Decimal(call.Args[1] switch
                    {
                        Lit { V: IntegerValue { N: var i } } when i >= 0 && i <= 100 => (decimal)i,
                        Lit { V: DecimalValue { Q: var q } } when q >= 0 && q <= 100 => q,
                        _ => throw new Refused(v.Id, "the p of a percentile is a literal number from 0 to 100, {\"lit\": 95}"),
                    })));
                if (order is not null)
                {
                    var expression = x.GetProperty("args")[0];
                    var row = rows.FirstOrDefault(r => r.Function == fn && JsonElement.DeepEquals(r.Order, expression)).Name;
                    if (row is null) rows.Add((fn, expression, name));
                    props.Add(("row", T(row ?? name)));
                }
                var agg = B.Contain(op, "agg", name, "Aggregate", null, [.. props]);
                if (value is not null) Write(v.Id, r, value, agg, "value", 0);
                if (order is not null) Write(v.Id, r, order, agg, "order", 0);
                if (value is Ref { Path: var vp } && r.Types.ContainsKey(vp)) throw new Refused(v.Id, $"{fn} gives values, and '{vp}' is an element: read its properties or its id");
                next.Cols.Add(name);
            }
            B.Edge(r.Port, "wire", P(op, "in"));
            return next;
        }

        Rows Join(VerbNode v, List<(string Port, Rows Rows)> ins)
        {
            if (v.Kind != "inner") throw new Refused(v.Id, "a join is kind inner");
            if (ins.Count != 2 || ins.FirstOrDefault(i => i.Port == "left").Rows is not { } left || ins.FirstOrDefault(i => i.Port == "right").Rows is not { } right)
                throw new Refused(v.Id, "a join has one wire to left and one to right");
            if (left.Cols.Intersect(right.Cols).ToList() is [_, ..] both) throw new Refused(v.Id, $"both sides have {string.Join(", ", both)}: project one side to other names");
            if (v.On is not [_, ..] on) throw new Refused(v.Id, "a join says which columns are equal");
            var eq = new List<Expr>();
            foreach (var o in on)
            {
                if (!left.Cols.Contains(o.Left) || !right.Cols.Contains(o.Right)) throw new Refused(v.Id, $"join on a column of the left side and one of the right: {o.Left}, {o.Right}");
                if (left.Types.GetValueOrDefault(o.Left) != right.Types.GetValueOrDefault(o.Right)) throw new Refused(v.Id, $"{o.Left} and {o.Right} hold different kinds of values");
                eq.Add(new Fn("==", [new Ref(o.Left), new Ref(o.Right)]));
            }
            var op = Op("Join", v.Id);
            B.Edge(left.Port, "wire", P(op, "left")); B.Edge(right.Port, "wire", P(op, "right"));
            var rows = new Rows(P(op, "out"), [.. left.Cols, .. right.Cols], new(left.Types.Concat(right.Types), StringComparer.Ordinal));
            Write(v.Id, rows, eq.Aggregate((a, z) => new Fn("and", [a, z])), op, "on", 0);
            return rows;
        }

        /// <summary>A nodes sink: its target is one node, made (or, marked extend, given more properties), its id and properties placeholders over the rows.</summary>
        Rows? Nodes(VerbNode v, Rows r)
        {
            if (v.Target is not { Nodes: [var n], Edges: null or [] }) throw new Refused(v.Id, "the target of a nodes sink is one node");
            var view = View(p.Ontology);
            var type = TypeOf(v.Id, view, n.Label, rel: false);
            var sink = Op("EmitEntity", v.Id, ("mode", T(n.Extend ? "update" : "create")));
            Govern(v, sink);
            Sink(v.Id, r, sink, type, view, n.Props);
            var id = Read(v.Id, n.Id ?? throw new Refused(v.Id, "a target node has an id: a function of the match"));
            Write(v.Id, r, id, sink, "id", 0);
            if (v.Rule is { } rule && !n.Extend) nodeRules.Add(rule);
            if (v.Rule is { } rule2 && !n.Extend && id is Ref { Path: var path } && !path.Contains('.') && r.Types.TryGetValue(path, out var master)) masters[rule2] = master;
            return null;
        }

        /// <summary>An edges sink: its target is one edge between two nodes, which give only the ids of its ends.</summary>
        Rows? Edges(VerbNode v, Rows r)
        {
            if (v.Target is not { Edges: [var e], Nodes: { } ends }) throw new Refused(v.Id, "the target of an edges sink is one edge and its two end nodes");
            DrawnNode End(string var) => ends.SingleOrDefault(n => n.Var == var) is { Id: not null, Extend: false, Props: null or { Count: 0 } } n ? n
                : throw new Refused(v.Id, $"the end {var} of the edge is a node of the target with an id and nothing else");
            var (src, dst) = (End(e.From), End(e.To));
            if (ends.Count != 2) throw new Refused(v.Id, "the target of an edges sink has the two ends of its edge and no other node");
            var view = View(p.Ontology);
            var type = TypeOf(v.Id, view, e.Label, rel: true);
            if (!view.Types[type].Sources.Contains(TypeOf(v.Id, view, src.Label, rel: false)) || !view.Types[type].Targets.Contains(TypeOf(v.Id, view, dst.Label, rel: false)))
                throw new Refused(v.Id, $"{e.Label} does not go from {src.Label} to {dst.Label}");
            // the key of the relationship's id is the type's name unless the edge names one: two sinks of one type between the same ends name two keys
            var key = e.Key ?? char.ToLowerInvariant(e.Label[0]) + e.Label[1..];
            var sink = Op("EmitRelationship", v.Id, ("mode", T(e.Extend ? "update" : "create")), ("key", T(key)), ("retype", T("reject")));
            Govern(v, sink);
            Sink(v.Id, r, sink, type, view, e.Props);
            Write(v.Id, r, Read(v.Id, src.Id!.Value), sink, "source", 0);
            Write(v.Id, r, Read(v.Id, dst.Id!.Value), sink, "target", 0);
            return null;
        }

        void Govern(VerbNode v, string sink)
        {
            if (v.Rule is { } rule) B.Edge(Ids.Child(Pid, "rule", rule), "governs", sink);
        }

        void Sink(string at, Rows r, string sink, string type, OntologyView view, Dictionary<string, JsonElement>? props)
        {
            B.Edge(sink, "ofType", type);
            B.Edge(r.Port, "wire", P(sink, "in"));
            foreach (var (name, x) in props ?? [])
            {
                var prop = view.PropsOf(type).Keys.Where(k => view.Props[k].Name == name).ToList() is [var one] ? one : throw new Refused(at, $"{view.Types[type].Name} has no property {name}");
                var set = B.Contain(sink, "set", name, "SetProperty");
                B.Edge(set, "property", prop);
                Write(at, r, Read(at, x), set, "value", 0);
            }
        }

        // ---- names, types, expressions

        string Op(string kind, string verb, params (string, Value)[] props)
        {
            var name = $"{verb}_{opNo[verb] = opNo.GetValueOrDefault(verb) + 1}";
            var id = B.Contain(Pid, "op", name, kind, null, [("name", T(name)), .. props]);
            foreach (var (pn, dir, pk) in KernelTable.OperatorPorts(kind)) B.Contain(id, "port", pn, "Port", null, ("name", T(pn)), ("direction", T(dir)), ("kind", T(pk)));
            return id;
        }

        OntologyView View(string m)
        {
            if (views.TryGetValue(m, out var v)) return v;
            var seen = new HashSet<string>(StringComparer.Ordinal) { Ids.KernelModule }; var todo = new Stack<string>([m]); var defs = new DefView(catalog);
            while (todo.Count > 0) { var x = todo.Pop(); if (seen.Add(x)) foreach (var t in defs.Targets(Ids.Module(x), "imports")) todo.Push(Ids.ModuleOf(t)); }
            var built = OntologyView.Build(catalog, seen); owners[built] = m;
            return views[m] = built;
        }

        /// <summary>The type a label names: a type of the view's own module before an imported one of the same name.</summary>
        string TypeOf(string at, OntologyView view, string label, bool rel)
        {
            var hits = view.Types.Values.Where(t => t.Name == label && t.IsRel == rel).Select(t => t.Id).ToList();
            if (hits.Count > 1) hits.RemoveAll(t => Ids.ModuleOf(t) == Ids.KernelModule);
            if (hits.Count > 1 && hits.Where(t => Ids.ModuleOf(t) == owners[view]).ToList() is [var own]) hits = [own];
            return hits is [var one] ? one : throw new Refused(at, $"'{label}' is {(hits.Count == 0 ? "no" : "more than one")} {(rel ? "relationship" : "entity")} type");
        }

        static Expr Read(string at, JsonElement e)
        {
            if (e.ValueKind != JsonValueKind.Object) throw new Refused(at, "an expression is an object");
            var fields = e.EnumerateObject().ToList();
            if (fields.Where(x => x.Name != "args").ToList() is not [var field]) throw new Refused(at, "an expression has one of ref, lit, param, fn or identity");
            var (kind, value) = (field.Name, field.Value);
            if (fields.Count > (kind is "fn" or "identity" ? 2 : 1)) throw new Refused(at, "only fn and identity take args");
            Expr[] Args() => e.TryGetProperty("args", out var args) ? [.. args.EnumerateArray().Select(a => Read(at, a))] : [];
            return kind switch
            {
                "ref" => new Ref(value.GetString()!),
                "lit" => new Lit(Literal(value)),
                "param" => new Param(value.GetString()!),
                "fn" => new Fn(value.GetString()!, Args()),
                "identity" => new Identity(value.GetString()!, Args()),
                var other => throw new Refused(at, $"'{other}' is not a placeholder"),
            };
        }

        // gkql's names for the scalar functions, and the engine's
        static readonly Dictionary<string, string> Functions = new()
        {
            ["=="] = "Equal", ["!="] = "NotEqual", ["<"] = "LessThan", ["<="] = "LessOrEqual", [">"] = "GreaterThan", [">="] = "GreaterOrEqual",
            ["and"] = "And", ["or"] = "Or", ["not"] = "Not", ["iff"] = "If", ["coalesce"] = "Coalesce",
            ["startswith"] = "StartsWith", ["endswith"] = "EndsWith", ["contains"] = "Contains",
            ["concat"] = "Concat", ["lower"] = "LowerInvariant", ["trim"] = "Trim",
            ["+"] = "Add", ["-"] = "Subtract", ["*"] = "Multiply", ["/"] = "Divide", ["negate"] = "Negate", ["todecimal"] = "ToDecimal", ["round"] = "Round", ["toint"] = "ParseInteger",
            ["isnotnull"] = "IsPresent", ["rate"] = "Rate", ["shift"] = "Shift", ["id"] = "EntityId",
        };

        void Write(string at, Rows r, Expr x, string parent, string slot, int ordinal, bool ordered = false)
        {
            var seg = "#" + ordinal; int? ord = ordered ? ordinal : null;
            switch (x)
            {
                case Ref { Path: var path }:
                    if (!r.Cols.Contains(path.Split('.')[0])) throw new Refused(at, $"the rows have no column '{path.Split('.')[0]}'");
                    if (path.Contains('.') && !r.Types.ContainsKey(path.Split('.')[0])) throw new Refused(at, $"'{path.Split('.')[0]}' holds a value, not an element with properties");
                    B.Contain(parent, slot, seg, "FieldRef", ord, ("path", T(path))); break;
                case Param { Name: var name }:
                    if (r.Cols.Contains(name)) throw new Refused(at, $"the column {name} hides the parameter {name}: give one of them another name");
                    if (!p.Parameters.Any(q => q.Name == name)) throw new Refused(at, $"'{name}' is not a parameter of the program");
                    B.Contain(parent, slot, seg, "FieldRef", ord, ("path", T(name))); break;
                case Lit { V: var v }: B.Contain(parent, slot, seg, "Literal", ord, ("value", v)); break;
                case Identity identity:
                    var defs = new DefView(catalog);
                    var domains = ProjectionChecker.Closure(catalog, p.Ontology)
                        .Select(m => Ids.Child(Ids.Module(m), "identity", identity.Domain)).Where(d => catalog.Entity(d) is not null).ToList();
                    if (domains is not [var domain]) throw new Refused(at, $"'{identity.Domain}' does not name one identity domain");
                    var components = defs.Children(domain, "component");
                    if (components.Count != identity.Args.Length) throw new Refused(at, $"'{identity.Domain}' takes {components.Count} identity components");
                    var key = B.Contain(parent, slot, seg, "IdOf", ord);
                    B.Edge(key, "domain", domain);
                    for (var i = 0; i < components.Count; i++)
                    {
                        var component = components[i];
                        var set = B.Contain(key, "component", Ids.Name(component), "SetComponent");
                        B.Edge(set, "component", component);
                        Write(at, r, identity.Args[i], set, "value", 0);
                    }
                    break;
                case Fn { Name: var fn, Args: var args }:
                    if (!Functions.TryGetValue(fn, out var builtin)) throw new Refused(at, $"'{fn}' is not a function here: {string.Join(", ", Functions.Keys)}");
                    // shift moves an instant by a duration: written "90s", the engine reads nanoseconds
                    if (fn == "shift" && args is [var instant, Lit { V: TextValue { S: var span } }]) args = [instant, new Lit(Value.Integer(Duration(at, span)))];
                    var id = B.Contain(parent, slot, seg, "Call", ord);
                    B.Edge(id, "function", Ids.KBuiltin(builtin));
                    for (var i = 0; i < args.Length; i++) Write(at, r, args[i], id, "arg", i, true);
                    break;
            }
        }

        /// <summary>A name the program gives a column: properties read from an element travel as columns `d.name`, and windows as `windowStart`, so neither may be named.</summary>
        static string Column(string at, string name) =>
            name.Contains('.') || name.Contains('#') || name == "windowStart" ? throw new Refused(at, $"'{name}' is not a column name: no . or #, and not windowStart") : name;

        static Value T(string s) => Value.Text(s);
        static string P(string op, string port) => Ids.Child(op, "port", port);
    }
}

// ---- action at the edge: the catalog reads program files beside the module documents

/// <summary>Graph-native projection programs and declarations.</summary>
public sealed partial class GkqlSource : IProjectionSource
{
    public const string Extension = ".gkql.json";

    public ProjectionFacts Lower(Graph catalog, string module, IReadOnlyList<SourceFile> files)
    {
        var projections = new Dictionary<string, IReadOnlyList<Element>>(StringComparer.Ordinal);
        var places = new Dictionary<string, (string File, Pos Pos)>(StringComparer.Ordinal);
        var diags = new List<Diagnostic>();
        foreach (var f in files.Where(f => f.Path.EndsWith(Extension, StringComparison.Ordinal)).OrderBy(f => f.Path, StringComparer.Ordinal))
        {
            var name = Path.GetFileName(f.Path)[..^Extension.Length];
            if (name.LastIndexOf('.') is not (> 0 and var dot) || name[..dot] != module) continue;
            var pid = Ids.Child(Ids.Module(module), "projection", name[(dot + 1)..]);
            try
            {
                var (actual, facts, fault, focus) = Lowering.Lower(Lowering.Parse(f.Text), catalog, module);
                if (fault is null && actual != pid) (fault, focus) = ($"the program names its graph {Ids.Name(actual)}, the file {Ids.Name(pid)}", pid);
                if (fault is not null) { diags.Add(new Diagnostic("Program", "error", focus, fault, f.Path, 1, 1)); continue; }
                projections[pid] = facts;
                places[pid] = (f.Path, new Pos(1, 1));
                foreach (var op in facts.OfType<Entity>().Where(e => e.Id.StartsWith(pid + "/op:", StringComparison.Ordinal)))
                    places[op.Id] = (f.Path, new Pos(1, 1));
            }
            catch (JsonException e)
            {
                diags.Add(new Diagnostic("Program", "error", pid, e.Message, f.Path, (int)(e.LineNumber ?? 0) + 1, (int)(e.BytePositionInLine ?? 0) + 1));
            }
            catch (Exception e) when (e is ArgumentException or InvalidOperationException or NullReferenceException or OverflowException)
            {
                diags.Add(new Diagnostic("Program", "error", pid, $"invalid program shape: {e.Message}", f.Path, 1, 1));
            }
        }
        return new ProjectionFacts(projections, places, diags);
    }

    public string? Language(string fileName) => fileName.EndsWith(Extension, StringComparison.Ordinal) && !IsModuleFile(fileName) ? "gkql" : null;
}
