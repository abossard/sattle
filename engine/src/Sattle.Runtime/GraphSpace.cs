using System.Text.Json.Nodes;
using Sattle.Core;
using Sattle.Language;

namespace Sattle.Runtime;

/// <summary>A row of a source with a weight. Weight 1 adds the row. Weight -1 withdraws a row that was added with the same values.</summary>
public sealed record RowChange(IReadOnlyDictionary<string, object?> Row, long Weight = 1);

/// <summary>A node or an edge of a graph. For an edge, `Source` and `Target` are the ids of the two nodes. For a node, both are null.</summary>
public sealed record GraphElement(string Id, string Type, string? Source, string? Target, IReadOnlyDictionary<string, object?> Properties);

/// <summary>An element before and after a step. `Before` is null for a new element. `After` is null for a removed element.</summary>
public sealed record ElementChange(GraphElement? Before, GraphElement? After);

/// <summary>
/// The engine for a program that uses it as a library. Load a graph space from its definitions, apply rows, advance the time, and read the graphs.
/// Each `Apply` and each `Advance` is one step. A step changes every graph that depends on it before the call returns.
/// A step that throws changes no graph, with two exceptions. If a subscriber throws, the step stays applied (`Subscribe`). If a step fails after a part of the state changed, the graphs can have a part of that step. The space then refuses each later step.
/// A Text value is a `string`, an Integer a `long`, a Decimal a `decimal`, a Boolean a `bool` and an Instant a `DateTimeOffset`.
/// The space keeps its state in memory only. For a journal and a restart, use `SpaceHost`.
/// </summary>
public sealed class GraphSpace : IDisposable
{
    readonly Lock gate = new();
    readonly Engine engine;
    readonly Dictionary<string, string> names;
    readonly Dictionary<string, List<Action<IReadOnlyList<ElementChange>>>> subscribers = new(StringComparer.Ordinal);
    readonly List<CommitEvent> committed = [];
    long steps;

    GraphSpace(Catalog catalog)
    {
        engine = new Engine(catalog, catalog.Spaces.Keys.Single());
        engine.Committed += committed.Add;
        // two modules can use one name: then the module comes before it
        names = catalog.Graph.Entities.Where(e => Ids.ModuleOf(e.Id) != Ids.KernelModule && Ids.Name(e.Type) is "EntityType" or "RelationshipType" or "PropertyType")
            .GroupBy(e => (e.Type, Ids.Name(e.Id)))
            .SelectMany(g => g.Select(e => (e.Id, Name: g.Skip(1).Any() ? Ids.ModuleOf(e.Id) + "." + g.Key.Item2 : g.Key.Item2)))
            .ToDictionary(x => x.Id, x => x.Name, StringComparer.Ordinal);
    }

    /// <summary>Loads the definitions of one graph space. `Catalog.ReadDirectory` reads the files of a folder. `language` reads the projections (`GkqlSource`).</summary>
    public static GraphSpace Load(IEnumerable<SourceFile> definitions, IProjectionSource language)
    {
        var loaded = SpaceHost.LoadDefinitions([.. definitions], language);
        if (loaded.Catalog.Spaces.Count != 1) throw new ArgumentException($"The definitions must have one graph space. They have {loaded.Catalog.Spaces.Count}.");
        return new GraphSpace(loaded.Catalog);
    }

    /// <summary>The names of the sources that take rows.</summary>
    public IReadOnlyList<string> Sources => [.. engine.Sources];
    /// <summary>The names of the graphs, each one after the graphs that it reads.</summary>
    public IReadOnlyList<string> Graphs => [.. engine.Graphs.Select(g => g.Name)];

    /// <summary>Adds and withdraws rows of one source in one step.</summary>
    public void Apply(string source, params IEnumerable<RowChange> changes) => Step(() =>
    {
        var graph = engine.Graphs.FirstOrDefault(g => g.Ingests && g.PortSources.ContainsValue(source)) ?? throw new ArgumentException($"The space has no source {source}. It has {string.Join(", ", engine.Sources)}.");
        var columns = graph.Typed.Port(graph.PortSources.First(p => p.Value == source).Key).Rows!.Cols;
        using var rows = new RowWriter(engine.RowLayout(source), engine.Interner);
        foreach (var (row, weight) in changes)
        {
            if (row.Keys.FirstOrDefault(k => !rows.Layout.Has(k)) is { } unknown) throw new ArgumentException($"A row of {source} has no field {unknown}. Its fields are {string.Join(", ", rows.Layout.Names)}.");
            rows.Begin(weight);
            for (var c = 0; c < columns.Count; c++) Write(rows, c, columns[c], row.GetValueOrDefault(columns[c].Name));
        }
        if (rows.Build() is { } batch) engine.Ingest(source, batch, ++steps);
    });

    static void Write(RowWriter rows, int c, Col column, object? value)
    {
        switch (column.T.Ty.Tag, value)
        {
            case (_, null) when !column.T.Req: rows.Absent(c); break;
            case (Tag.Text, string text): rows.Text(c, text); break;
            case (Tag.Integer, int or long): rows.Int(c, Convert.ToInt64(value, System.Globalization.CultureInfo.InvariantCulture)); break;
            case (Tag.Decimal, int or long or decimal): rows.Dec(c, Convert.ToDecimal(value, System.Globalization.CultureInfo.InvariantCulture)); break;
            case (Tag.Boolean, bool flag): rows.Code(c, flag ? 1 : 0); break;
            case (Tag.Instant, DateTimeOffset time): rows.Instant(c, Nanoseconds(time)); break;
            default: throw new ArgumentException($"The field {column.Name} needs a value of type {column.T.Ty.Tag}. The value is {(value is null ? "absent" : $"of type {value.GetType().Name}")}.");
        }
    }

    /// <summary>Moves the time of the space to `time`: windows that end at or before it close, and rows that are too old leave. An earlier time than the present one changes nothing.</summary>
    public void Advance(DateTimeOffset time) => Step(() => engine.Advance(Nanoseconds(time), ++steps));

    /// <summary>The nodes and edges of a graph now. Values of event properties are in windows and are not part of this list.</summary>
    public IReadOnlyList<GraphElement> Read(string graph)
    {
        lock (gate) return [.. GraphOf(graph).State.Entities.Cast<Element>().Concat(GraphOf(graph).State.Rels).Select(e => Element(e)!)];
    }

    /// <summary>Calls `changed` after each step that changed elements of a graph, when every graph of the space has the step. Dispose the result to stop the calls. An exception from `changed` goes to the caller of the step, and the step stays applied.</summary>
    public IDisposable Subscribe(string graph, Action<IReadOnlyList<ElementChange>> changed)
    {
        lock (gate)
        {
            _ = GraphOf(graph);
            if (!subscribers.TryGetValue(graph, out var calls)) subscribers[graph] = calls = [];
            calls.Add(changed);
            return new Subscribed(() => { lock (gate) calls.Remove(changed); });
        }
    }

    /// <summary>Where an element comes from: the rules that wrote it and the elements of the graphs below that it needs. It is the answer of `GET /graphs/{g}/lineage` (`PROTOCOL.md`).</summary>
    public JsonNode Explain(string graph, string element) { lock (gate) return new LineageReader(engine).Forward(GraphOf(graph).Name, element); }

    public void Dispose() => engine.Dispose();

    void Step(Action step)
    {
        lock (gate)
        {
            committed.Clear();
            step();
            foreach (var commit in committed.ToArray())
                if (commit.Patch is { } patch && subscribers.TryGetValue(commit.GraphId, out var calls))
                {
                    IReadOnlyList<ElementChange> changes = [.. patch.Edits.Select(e => new ElementChange(Element(e.Before), Element(e.After)))];
                    foreach (var call in calls.ToArray()) call(changes);
                }
        }
    }

    GraphRuntime GraphOf(string name) => engine.Graphs.FirstOrDefault(g => g.Name == name) ?? throw new ArgumentException($"The space has no graph {name}. It has {string.Join(", ", Graphs)}.");

    GraphElement? Element(Element? e) => e switch
    {
        Entity n => new(n.Id, names[n.Type], null, null, Properties(n.Props)),
        Rel r => new(r.Id, names[r.Type], r.Source, r.Target, Properties(r.Props)),
        _ => null,
    };

    Dictionary<string, object?> Properties(Props props) => props.Items.ToDictionary(p => names[p.Key], p => Plain(p.Value), StringComparer.Ordinal);

    static object? Plain(Value value) => value switch
    {
        TextValue t => t.S,
        IntegerValue i => (long)i.N,
        DecimalValue d => d.Q,
        BooleanValue b => b.B,
        InstantValue t => DateTimeOffset.UnixEpoch.AddTicks(t.Ns / 100),
        EntityValue e => e.Id,
        ListValue l => l.Items.Select(Plain).ToArray(),
        _ => null,
    };

    static long Nanoseconds(DateTimeOffset time) => checked((time - DateTimeOffset.UnixEpoch).Ticks * 100);

    sealed class Subscribed(Action stop) : IDisposable { public void Dispose() => stop(); }
}
