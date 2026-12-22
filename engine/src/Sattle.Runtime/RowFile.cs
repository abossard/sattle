using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.VisualBasic.FileIO;
using Sattle.Core;
using Sattle.Language;

namespace Sattle.Runtime;

/// <summary>
/// A file of plain rows for one source: CSV with the field names in its first line, or JSON lines with one object for each row (`.jsonl`, `.ndjson`).
/// `Key` names the fields that identify a row. A later line with the same key corrects the row. A line whose `deleted` is true withdraws it, when the row type has no field of that name.
/// The record adapter reads the rows: `Read` gives each line the envelope of a capture. The capture time of a line is the latest event time so far, so the same files give the same graphs.
/// </summary>
public sealed record RowFile(string Source, IReadOnlyList<string> Key, string Path)
{
    const string Deleted = "deleted";

    /// <summary>`SOURCE:KEY[,KEY]=PATH`.</summary>
    public static RowFile Parse(string text) => text.Split('=', 2) is [var left, { Length: > 0 } path] && left.Split(':', 2) is [{ Length: > 0 } source, { Length: > 0 } key]
        ? new(source, key.Split(','), path) : throw new ArgumentException($"--rows {text}: expected SOURCE:KEY=FILE");

    /// <summary>The rows of the files as envelopes, one file after the other. An envelope is valid until the next one is read. A line that does not fit its row type ends the read with its place and the reason.</summary>
    public static IEnumerable<Envelope> Read(IEnumerable<RowFile> files, Catalog catalog, TypedSpace space)
    {
        using var adapter = new RecordAdapter(catalog, space);
        var clock = -1L;
        foreach (var file in files)
        {
            var source = space.Sources.FirstOrDefault(s => s.Name == file.Source && s.Adapter == RecordAdapter.AdapterId)
                ?? throw new ArgumentException($"The space has no source {file.Source} that reads records. It has {string.Join(", ", space.Sources.Where(s => s.Adapter == RecordAdapter.AdapterId).Select(s => s.Name))}.");
            var type = adapter.Contracts.First(r => r.RowType == Ids.Name(source.RowTypeId));
            var fields = type.Fields.ToDictionary(f => f.Name, StringComparer.Ordinal);
            foreach (var name in file.Key) if (!fields.ContainsKey(name)) throw new ArgumentException($"The key field {name} is not a field of {type.RowType}. Its fields are {string.Join(", ", fields.Keys)}.");
            foreach (var (line, row) in System.IO.Path.GetExtension(file.Path).Equals(".csv", StringComparison.OrdinalIgnoreCase) ? Csv(file.Path, fields) : JsonLines(file.Path))
            {
                ArgumentException Bad(string reason) => new($"{file.Path}, line {line}: {reason}");
                var deleted = false;
                if (!fields.ContainsKey(Deleted) && row.Remove(Deleted, out var mark)) deleted = mark is JsonValue flag && flag.TryGetValue(out bool set) ? set : throw Bad("deleted must be true or false.");
                foreach (var (name, _) in row) if (!fields.ContainsKey(name)) throw Bad($"{type.RowType} has no field {name}. Its fields are {string.Join(", ", fields.Keys)}.");
                var parts = file.Key.Select(k => row[k]?.ToString() is { Length: > 0 } part ? part : throw Bad($"The key field {k} is absent.")).ToArray();
                foreach (var time in adapter.EventFields(type.RowType)) if (!deleted && Norm.TryParseInstant(row[time]?.ToString() ?? "", out var ns)) clock = Math.Max(clock, ns - 1);
                var payload = new JsonObject { ["key"] = parts is [var one] ? one : JsonSerializer.Serialize(parts) };
                if (deleted) payload[Deleted] = true; else payload["values"] = row;
                var text = new JsonObject { ["source"] = RecordAdapter.Prefix + type.RowType, ["capturedAt"] = Norm.Instant(++clock), ["payload"] = payload }.ToJsonString();
                using var envelope = CaptureReader.Parse(text, file.Path, line) ?? throw Bad("The row cannot be read.");
                if (!deleted && adapter.Refusal(envelope) is { } refusal) throw Bad(refusal + ".");
                yield return envelope;
            }
        }
    }

    static IEnumerable<(long Line, JsonObject Row)> JsonLines(string path)
    {
        var line = 0L;
        foreach (var text in File.ReadLines(path))
        {
            line++;
            if (string.IsNullOrWhiteSpace(text)) continue;
            JsonObject? row;
            try { row = JsonNode.Parse(text, documentOptions: new() { AllowDuplicateProperties = false }) as JsonObject; }
            catch (JsonException e) { throw new ArgumentException($"{path}, line {line}: not valid JSON ({e.Message})"); }
            yield return (line, row ?? throw new ArgumentException($"{path}, line {line}: expected a JSON object."));
        }
    }

    /// <summary>An empty cell is an empty text in a required Text field, and no value in any other field.</summary>
    static IEnumerable<(long Line, JsonObject Row)> Csv(string path, Dictionary<string, RowField> fields)
    {
        using var csv = new TextFieldParser(path) { TextFieldType = FieldType.Delimited, Delimiters = [","], HasFieldsEnclosedInQuotes = true, TrimWhiteSpace = false };
        string[]? Next()
        {
            try { return csv.ReadFields(); }
            catch (MalformedLineException e) { throw new ArgumentException($"{path}, line {e.LineNumber}: the quotes of this line do not match."); }
        }
        // the parser passes over empty lines and does not count them for the row that it reads next
        using var lines = File.ReadLines(path).GetEnumerator(); var at = 0L;
        long Place()
        {
            var from = csv.LineNumber;
            while ((at < from || string.IsNullOrWhiteSpace(lines.Current)) && lines.MoveNext()) at++;
            return at;
        }
        var header = Place();
        var names = Next() ?? throw new ArgumentException($"{path}: the first line must have the field names.");
        if (names.GroupBy(n => n).FirstOrDefault(g => g.Count() > 1) is { Key: var repeated }) throw new ArgumentException($"{path}, line {header}: The field {repeated} occurs more than one time.");
        while (true)
        {
            var line = Place();
            if (Next() is not { } cells) yield break;
            if (cells.Length != names.Length) throw new ArgumentException($"{path}, line {line}: expected {names.Length} values, found {cells.Length}.");
            var row = new JsonObject();
            for (var i = 0; i < cells.Length; i++)
            {
                var field = fields.GetValueOrDefault(names[i], new(names[i], names[i] == Deleted ? "Boolean" : "Text", true));
                if (cells[i].Length > 0 || field is { Kind: "Text", Optional: false }) row[names[i]] = Cell(field.Kind, cells[i]);
            }
            yield return (line, row);
        }
    }

    /// <summary>The JSON value of a cell. A cell that is no value of its type stays a text, and the record adapter refuses it.</summary>
    static JsonNode Cell(string kind, string cell) => kind switch
    {
        "Integer" when long.TryParse(cell, NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out var n) => n,
        "Decimal" when decimal.TryParse(cell, NumberStyles.Float, CultureInfo.InvariantCulture, out var d) => d,
        "Boolean" when bool.TryParse(cell, out var b) => b,
        _ => cell,
    };
}
