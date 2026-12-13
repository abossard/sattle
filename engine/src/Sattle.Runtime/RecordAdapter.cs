using System.Text.Json;
using System.Text.Json.Nodes;
using Sattle.Core;
using Sattle.Language;

namespace Sattle.Runtime;

/// <summary>Reads keyed JSON records against the row fields declared by the space.</summary>
public sealed class RecordAdapter : ISourceAdapter, IRedelivery
{
    public const string AdapterId = "record";
    public const string Prefix = "records:";
    readonly Dictionary<string, RowContract> rows = new(StringComparer.Ordinal);
    /// <summary>Per record its capture time and the values of its row as text (`Encode`): plain data, so a seal holds it as it holds any text.</summary>
    readonly Dictionary<(string Type, string Key), (long At, string? Values)> current = [];
    readonly HashSet<(string Type, string Key)> disputed = [];
    readonly Dictionary<string, int[]> eventColumns = new(StringComparer.Ordinal);
    public string Id => AdapterId;
    public IReadOnlyList<RowContract> Contracts { get; }

    public RecordAdapter(Catalog? catalog, TypedSpace? space)
    {
        if (catalog is not null && space is not null)
        {
            var view = new DefView(catalog.Graph);
            foreach (var row in space.Sources.Where(s => s.Adapter == Id).Select(s => s.RowTypeId).Distinct())
            {
                var name = Ids.Name(row);
                var fields = view.Children(row, "field").Select(f => new RowField(view.Text(f, "name")!,
                    Ids.Name(view.Target(f, "valueKind")!), view.Bool(f, "optional"))).ToArray();
                rows.Add(name, new(name, fields));
                var inputTimes = space.Graphs.SelectMany(g => (g.Instance ?? catalog.Projections[g.ProjectionId]).Ports)
                    .Where(p => p.RowTypeId == row && p.TimeField is not null).Select(p => p.TimeField).ToHashSet();
                eventColumns[name] = [.. fields.Select((field, i) => inputTimes.Contains(field.Name) ? i : -1).Where(i => i >= 0)];
            }
        }
        Contracts = [.. rows.Values];
    }

    internal IEnumerable<string> Snapshot()
    {
        foreach (var part in current.Chunk(1024))
            yield return new JsonArray([.. part.Select(pair => (JsonNode)new JsonArray(pair.Key.Type, pair.Key.Key,
                pair.Value.At, pair.Value.Values, disputed.Contains(pair.Key)))]).ToJsonString();
    }

    internal void Restore(string records)
    {
        foreach (var item in JsonNode.Parse(records)!.AsArray())
        {
            var id = (item![0]!.GetValue<string>(), item[1]!.GetValue<string>());
            current[id] = (item[2]!.GetValue<long>(), item[3]?.GetValue<string>());
            if (item[4]!.GetValue<bool>()) disputed.Add(id);
            else disputed.Remove(id);
        }
    }

    public bool Handles(string source) => source.StartsWith(Prefix, StringComparison.Ordinal);

    public bool Counts(Envelope envelope)
    {
        if (envelope.Payload.S("key") is not { } key) return false;
        var id = (envelope.Source, key);
        if (!current.TryGetValue(id, out var old) || envelope.CapturedNs > old.At) return true;
        if (old.At > envelope.CapturedNs || disputed.Contains(id)) return false;
        if (envelope.Payload.P("deleted") is { ValueKind: JsonValueKind.True }) return old.Values is not null;
        if (old.Values is null || !rows.TryGetValue(envelope.Source[Prefix.Length..], out var row)) return true;
        return !TryValues(envelope, key, row, out var values, out _) || !SameValues(row, Decode(old.Values, row), values);
    }

    static bool SameValues(RowContract row, object?[] a, object?[] b)
    {
        for (var i = 0; i < a.Length; i++)
            if (row.Fields[i].Name != "$recordVersion" && !Equals(a[i], b[i])) return false;
        return true;
    }

    static bool TryValues(Envelope envelope, string key, RowContract row, out object?[] next, out string? error)
    {
        next = new object?[row.Fields.Length];
        if (envelope.Payload.P("values") is not { ValueKind: JsonValueKind.Object } values)
        {
            error = $"Expected values for {row.RowType}";
            return false;
        }
        for (var i = 0; i < row.Fields.Length; i++)
        {
            var field = row.Fields[i];
            if (field is { Name: "$recordKey", Kind: "Text" }) next[i] = key;
            else if (field is { Name: "$recordVersion", Kind: "Instant" }) next[i] = envelope.CapturedNs;
            else if (!Read(field, values.P(field.Name), out next[i]))
            {
                error = $"Expected {field.Kind} at {row.RowType}.{field.Name}";
                return false;
            }
        }
        error = null;
        return true;
    }

    public void Consume(Envelope envelope, IRowSink sink)
    {
        var type = envelope.Source[Prefix.Length..];
        if (!rows.TryGetValue(type, out var row) || envelope.Payload.ValueKind != JsonValueKind.Object)
        {
            sink.Rejected(Id, $"Expected a declared row type and an object for {type}");
            return;
        }
        if (envelope.Payload.P("key") is null)
        {
            if (envelope.Payload.P("lost") is { } lost)
            {
                if (envelope.Payload.EnumerateObject().Any(p => p.Name switch
                    {
                        "lost" => false,
                        "time" or "reason" => p.Value.ValueKind != JsonValueKind.String,
                        _ => true,
                    }))
                {
                    sink.Rejected(Id, $"Invalid loss fields for {type}");
                    return;
                }
                if (lost.ValueKind != JsonValueKind.Number || !lost.TryGetInt64(out var count) || count < 0) { sink.Rejected(Id, $"Expected a count of lost records for {type}"); return; }
                var at = envelope.Payload.S("time") is { } time ? Norm.TryParseInstant(time, out var ns) ? ns : (long?)null : envelope.CapturedNs;
                if (at is null) { sink.Rejected(Id, $"Expected an instant as the time of a loss for {type}"); return; }
                sink.Accepted();
                sink.SourceLoss(at.Value, count, envelope.Payload.S("reason") ?? "sourceLoss");
            }
            else if (envelope.Payload.P("coverage") is { ValueKind: JsonValueKind.Object } interval
                && interval.S("from") is { } start && Norm.TryParseInstant(start, out var from)
                && interval.S("until") is { } end && Norm.TryParseInstant(end, out var until)
                && from < until && until <= envelope.CapturedNs && envelope.Payload.EnumerateObject().Count() == 1)
            {
                sink.Coverage(from, until);
                sink.Accepted();
            }
            else if (envelope.Payload.EnumerateObject().Any()) sink.Rejected(Id, $"Expected a key, a count of lost records, a coverage interval or an empty heartbeat for {type}");
            else sink.Accepted();
            return;
        }
        if (envelope.Payload.S("key") is not { Length: > 0 } key)
        {
            sink.Rejected(Id, $"Expected a declared row type and a nonempty key for {type}");
            return;
        }
        var id = (envelope.Source, key);
        var exists = current.TryGetValue(id, out var previous);
        if (exists && (previous.At > envelope.CapturedNs || previous.At == envelope.CapturedNs && disputed.Contains(id))) return;
        object?[]? next = null;
        if (envelope.Payload.P("deleted") is not { ValueKind: JsonValueKind.True }
            && !TryValues(envelope, key, row, out next, out var error))
        {
            sink.Rejected(Id, error!);
            return;
        }
        var old = previous.Values is { } text ? Decode(text, row) : null;
        var same = old is null ? next is null : next is not null && SameValues(row, old, next);
        if (exists && previous.At == envelope.CapturedNs && !same)
        {
            sink.Rejected(Id, $"Conflicting values for {type}/{key} at one checkpoint");
            if (old is not null) Write(sink, row, old, -1);
            current[id] = (previous.At, null);
            disputed.Add(id);
            var times = eventColumns[type].SelectMany(i => new[] { old?[i], next?[i] }).OfType<long>().Distinct();
            foreach (var time in times.DefaultIfEmpty(envelope.CapturedNs)) sink.SourceLoss(time, 0, "recordConflict");
            return;
        }
        sink.Accepted();
        if (!same)
        {
            if (old is not null) Write(sink, row, old, -1);
            if (next is not null) Write(sink, row, next, 1);
        }
        disputed.Remove(id);
        current[id] = (envelope.CapturedNs, same ? previous.Values : next is null ? null : Encode(next));
    }

    /// <summary>The values of a row as one text: per field a tag and the value (`-` absent, `s` text, `b` boolean, `i` integer or instant, `d` decimal with its digits), separated by U+001F. A U+001F inside a text is written twice; a tag is never U+001F, so `Decode` reads back exactly the values written, and a text without U+001F is written as before.</summary>
    static string Encode(object?[] values) => string.Join('\u001f', values.Select(v => v switch
    {
        null => "-",
        string t => "s" + t.Replace("\u001f", "\u001f\u001f", StringComparison.Ordinal),
        bool b => b ? "b1" : "b0",
        decimal d => "d" + d.ToString(System.Globalization.CultureInfo.InvariantCulture),
        long n => "i" + n.ToString(System.Globalization.CultureInfo.InvariantCulture),
        _ => throw new InvalidOperationException($"a record value of type {v.GetType().Name}"),
    }));

    static object?[] Decode(string text, RowContract row)
    {
        var parts = Fields(text);
        var values = new object?[row.Fields.Length];
        for (var i = 0; i < values.Length; i++)
            values[i] = parts[i][0] switch
            {
                '-' => null,
                's' => parts[i][1..],
                'b' => parts[i][1] == '1',
                'd' => decimal.Parse(parts[i][1..], System.Globalization.CultureInfo.InvariantCulture),
                _ => long.Parse(parts[i][1..], System.Globalization.CultureInfo.InvariantCulture),
            };
        return values;
    }

    /// <summary>The fields of an encoded row: a single U+001F ends a field, a doubled one is a U+001F of the text.</summary>
    static List<string> Fields(string text)
    {
        var parts = new List<string>();
        var field = new System.Text.StringBuilder();
        for (var i = 0; i < text.Length; i++)
        {
            if (text[i] != '\u001f') field.Append(text[i]);
            else if (i + 1 < text.Length && text[i + 1] == '\u001f') { field.Append('\u001f'); i++; }
            else { parts.Add(field.ToString()); field.Clear(); }
        }
        parts.Add(field.ToString());
        return parts;
    }

    static bool Read(RowField field, JsonElement? json, out object? value)
    {
        value = null;
        if (json is not { } token) return field.Optional;
        switch (field.Kind, token.ValueKind)
        {
            case ("Text", JsonValueKind.String): value = token.GetString(); return true;
            case ("Boolean", JsonValueKind.True or JsonValueKind.False): value = token.GetBoolean(); return true;
            case ("Integer", JsonValueKind.Number) when token.TryGetInt64(out var n): value = n; return true;
            case ("Decimal", JsonValueKind.Number) when token.TryGetDecimal(out var d): value = d; return true;
            case ("Instant", JsonValueKind.String) when Norm.TryParseInstant(token.GetString()!, out var ns): value = ns; return true;
            default: return false;
        }
    }

    static void Write(IRowSink sink, RowContract row, object?[] values, long weight)
    {
        var writer = sink.Begin(row.RowType);
        writer.Begin(weight);
        for (var i = 0; i < values.Length; i++)
        {
            switch (values[i])
            {
                case null: writer.Absent(i); break;
                case string text: writer.Text(i, text); break;
                case bool flag: writer.Code(i, flag ? 1 : 0); break;
                case decimal number: writer.Dec(i, number); break;
                case long instant when row.Fields[i].Kind == "Instant": writer.Instant(i, instant); break;
                case long integer: writer.Int(i, integer); break;
            }
        }
    }
}
