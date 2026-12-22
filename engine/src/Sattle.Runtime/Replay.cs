using System.Buffers;
using System.Diagnostics;
using System.Globalization;
using System.Text.Json;
using Sattle.Core;
using Sattle.Language;

namespace Sattle.Runtime;

public sealed record ReplayOptions
{
    public int ChunkRows { get; init; } = 2000;
    /// <summary>Logical time advances in steps of this many nanoseconds of capture time.</summary>
    public long AdvanceEveryNs { get; init; } = 60_000_000_000;
    /// <summary>Allowed lateness: the frontier trails the capture clock by this much.</summary>
    public long LatenessNs { get; init; } = 60_000_000_000;
    public bool FlushAtEnd { get; init; } = true;
    /// <summary>Capture seconds per wall second. 0 means as fast as possible.</summary>
    public double Speed { get; init; }
    public long? UntilNs { get; init; }
}

/// <summary>Replay refused a capture because it contained no usable input.</summary>
public sealed class ReplayRefusedException(string message) : InvalidOperationException(message);

public sealed class ReplayStats
{
    public Dictionary<string, long> Records { get; } = new(StringComparer.Ordinal);
    public Dictionary<string, long> Rows { get; } = new(StringComparer.Ordinal);
    /// <summary>The rows of a type that the adapter delivers and no source of the space binds (Def. 5.8): dropped, counted by `adapter|RowType`.</summary>
    public Dictionary<string, long> Dropped { get; } = new(StringComparer.Ordinal);
    public long Skipped, Rejected, Advances, Chunks, LostEvents;
    /// <summary>Non-empty lines that were not capture envelopes, included in `Rejected` and `RejectionSamples`.</summary>
    public long Malformed;
    public List<string> RejectionSamples { get; } = [];
    public TimeSpan Elapsed;
    public long FirstCaptureNs, LastCaptureNs;
}

/// <summary>Reads a capture directory (or lab/fixtures) in capture-time order and feeds the engine: adapters make rows, chunks go in order, explicit Advance controls are inserted at data-defined positions.</summary>
public static class CaptureReader
{
    /// <summary>All envelopes of the capture, merged by (capturedAt, file order, line). Streaming: one line per file in memory. An envelope is valid until the next one is read (`Envelope`). A malformed line is passed over, as `Replay.Run` passes over it; `Read(dir, rejected)` reports each.</summary>
    public static IEnumerable<Envelope> Read(string dir) => Read(dir, static (_, _) => { });

    /// <summary>Reads a capture and reports each malformed non-empty line at `file:line` while continuing with every valid envelope.</summary>
    public static IEnumerable<Envelope> Read(string dir, Action<string, string> rejected)
    {
        var files = Directory.EnumerateFiles(dir, "*.ndjson", SearchOption.AllDirectories)
            .Order(StringComparer.Ordinal).ToList();
        var its = files.Select((f, i) => (Index: i, It: ReadFile(f, rejected).GetEnumerator())).ToList();
        try
        {
            var pq = new PriorityQueue<(int File, Envelope E), (long, int, long)>();
            foreach (var (i, it) in its) if (it.MoveNext()) pq.Enqueue((i, it.Current), (it.Current.CapturedNs, i, it.Current.Seq));
            while (pq.TryDequeue(out var top, out _))
            {
                yield return top.E;
                var it = its[top.File].It;
                if (it.MoveNext()) pq.Enqueue((top.File, it.Current), (it.Current.CapturedNs, top.File, it.Current.Seq));
            }
        }
        finally { foreach (var (_, it) in its) it.Dispose(); }
    }

    /// <summary>The envelopes of one file. Each line is read as UTF-8 bytes into one buffer of the file and indexed where it lies; the envelope of a line is disposed, and the buffer reused, when the next line is asked for.</summary>
    static IEnumerable<Envelope> ReadFile(string path, Action<string, string> rejected)
    {
        using var lines = new Utf8Lines(path);
        long line = 0;
        while (lines.Next() is { } bytes)
        {
            line++;
            using var e = Parse(bytes, path, line, out var reason);
            if (e is not null) yield return e;
            else if (reason is not null) rejected($"{path}:{line}", reason);
        }
    }

    /// <summary>The lines of a file as UTF-8 bytes, without `\n` or `\r\n` and without a byte order mark. One buffer, grown to the longest line; a line is valid until the next one is read.</summary>
    sealed class Utf8Lines(string path) : IDisposable
    {
        readonly FileStream file = new(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite, 1, FileOptions.SequentialScan);
        byte[] buf = ArrayPool<byte>.Shared.Rent(1 << 16);
        int start, end; bool eof, first = true;
        public ReadOnlyMemory<byte>? Next()
        {
            while (true)
            {
                var nl = buf.AsSpan(start, end - start).IndexOf((byte)'\n');
                if (nl >= 0 || (eof && end > start))
                {
                    var len = nl >= 0 ? nl : end - start; var at = start;
                    start += nl >= 0 ? nl + 1 : len;
                    if (first) { first = false; if (buf.AsSpan(at, len).StartsWith("\uFEFF"u8)) { at += 3; len -= 3; } }
                    if (len > 0 && buf[at + len - 1] == (byte)'\r') len--;
                    return buf.AsMemory(at, len);
                }
                if (eof) return null;
                if (start > 0) { buf.AsSpan(start, end - start).CopyTo(buf); end -= start; start = 0; }
                if (end == buf.Length) { var bigger = ArrayPool<byte>.Shared.Rent(buf.Length * 2); buf.AsSpan(0, end).CopyTo(bigger); ArrayPool<byte>.Shared.Return(buf); buf = bigger; }
                var n = file.Read(buf, end, buf.Length - end);
                if (n == 0) eof = true; else end += n;
            }
        }
        public void Dispose() { file.Dispose(); ArrayPool<byte>.Shared.Return(buf); }
    }

    /// <summary>One envelope line of lab/CAPTURE-FORMAT.md; null when it is empty, not JSON or not an envelope. The envelope owns the token index of the line (to be disposed); the index points into `utf8`, which must stay unchanged until then.</summary>
    public static Envelope? Parse(ReadOnlyMemory<byte> utf8, string file, long line) => Parse(utf8, file, line, out _);
    static Envelope? Parse(ReadOnlyMemory<byte> utf8, string file, long line, out string? rejection)
    {
        rejection = null;
        if (utf8.IsEmpty) return null;
        JsonDocument doc;
        try { doc = JsonDocument.Parse(utf8); }
        catch (JsonException e) { rejection = $"not valid JSON ({e.Message})"; return null; }
        return Of(doc, file, line, journaled: false, out rejection);
    }

    /// <summary>One envelope text (live input, the journal); see `Parse` of bytes. The text is copied to UTF-8 into a rented buffer that the envelope returns.</summary>
    public static Envelope? Parse(string text, string file, long line) => Parse(text, file, line, journaled: false, out _);

    /// <summary>An envelope the journal holds. It was accepted when it was written, so it is read as it was accepted then: a journal from before envelopes needed a source and an integer seq may hold one without a source (no adapter reads it) or with a seq that is no number (read as 0). A journal entry that was never an envelope is refused.</summary>
    public static Envelope Journaled(string text, string file) =>
        Parse(text, file, 0, journaled: true, out var rejection) ?? throw new InvalidDataException($"{file}: the journal holds an envelope that is none ({rejection ?? "empty"})");

    static Envelope? Parse(string text, string file, long line, bool journaled, out string? rejection)
    {
        rejection = null;
        if (text.Length == 0) return null;
        JsonDocument doc;
        try { doc = JsonDocument.Parse(text); }
        catch (JsonException e) { rejection = $"not valid JSON ({e.Message})"; return null; }
        return Of(doc, file, line, journaled, out rejection);
    }

    static Envelope? Of(JsonDocument doc, string file, long line, bool journaled, out string? rejection)
    {
        rejection = null;
        var r = doc.RootElement;
        if (r.ValueKind != JsonValueKind.Object) { rejection = "expected a JSON object capture envelope"; doc.Dispose(); return null; }
        var source = r.S("source");
        if (string.IsNullOrWhiteSpace(source) && !journaled) { rejection = "source is missing or is not a nonempty string"; doc.Dispose(); return null; }
        if (!J.Instant(r.P("capturedAt"), out var ns)) { rejection = "capturedAt is missing or is not an RFC 3339 instant"; doc.Dispose(); return null; }
        if (r.P("payload") is not { } payload) { rejection = "payload is missing or null"; doc.Dispose(); return null; }
        var seq = line;
        if (r.P("seq") is { } s && (s.ValueKind != JsonValueKind.Number || !s.TryGetInt64(out seq)))
        {
            if (!journaled) { rejection = "seq is not an integer"; doc.Dispose(); return null; }
            seq = line;
        }
        var meta = r.P("meta");
        return new Envelope(source ?? "", ns, seq, file, payload, meta ?? default, meta is not null).Owning(doc);
    }
}

/// <summary>What the replay driver and the live input need from the engine: row layouts, ordered inputs, logical time, loss marks.</summary>
public interface IEngineInput
{
    Interner Interner { get; }
    Layout RowLayout(string source);
    void Ingest(string source, Batch rows, long seq);
    void IngestGroup(EngineInput.Group group) => throw new NotSupportedException("This input cannot apply a receipt group.");
    void Advance(long lambdaNs, long seq);
    void RecordLoss(long timeNs, long count, string reason = "sourceLoss", string? source = null, long? untilNs = null);
    void Coverage(string source, long fromNs, long untilNs);
    void Receipt(string body) { }
    /// <summary>The progress of a source (Def. 10.9): it has reported up to `untilNs`. A recorded input.</summary>
    void Progress(string source, long untilNs, long seq);
    /// <summary>Whether a graph of the space reads source progress (a Series that fills or has a time to live). Without one the progress of the sources is not recorded, and the inputs are those of a space without it.</summary>
    bool WantsProgress { get; }
}

public sealed class Replay : IRowSink
{
    readonly IEngineInput engine; readonly ReplayOptions opt; readonly IReadOnlyList<ISourceAdapter> adapters;
    readonly Dictionary<string, string> sourceOfRowType = new(StringComparer.Ordinal);
    /// <summary>The sources of the space an adapter feeds, and how far each source has reported since its progress was last recorded: the capture time of its newest envelope less the lateness.</summary>
    readonly Dictionary<string, List<string>> sourcesOfAdapter = new(StringComparer.Ordinal);
    readonly Dictionary<string, long> reported = new(StringComparer.Ordinal);       // a plain dictionary: it is part of the state a live host seals
    /// <summary>The writer of each (adapter, row type) the adapters wrote, its name `adapter|RowType` (the key of the statistics) and the source it feeds (null: unbound).</summary>
    readonly Dictionary<(string Adapter, string RowType), Out> writers = [];
    sealed class Out(RowWriter w, string name, string? source) { public readonly RowWriter W = w; public readonly string Name = name; public readonly string? Source = source; }
    /// <summary>The unbound row types the record being consumed wrote rows of: counted and emptied once it is consumed.</summary>
    readonly List<Out> unbound = [];
    string curAdapter = ""; Out? current; long seq; long lastLambda = long.MinValue;
    readonly List<string> group = [];
    string? groupId;
    int groupSize;
    long groupTime;
    List<Out>? collecting;
    long? groupClock;
    public ReplayStats Stats { get; } = new();
    public event Action<long>? Progress;

    /// <summary>Records the progress the sources made since the last advance, before the next one: coverage is then a function of the envelopes and the advances, not of where a chunk was cut.</summary>
    void RecordProgress()
    {
        foreach (var (source, until) in reported.OrderBy(x => x.Key, StringComparer.Ordinal)) engine.Progress(source, until, ++seq);
        reported.Clear();
    }

    public long LogicalTime => lastLambda;
    /// <summary>Added to the event times of the rows written from now on (see `RowWriter.InstantOffset`).</summary>
    public long TimeShiftNs { get; set; }
    /// <summary>Rows read from envelopes that have not been sent to the engine yet (the current chunk).</summary>
    public int PendingRows => current?.W.Rows ?? 0;
    readonly object gate;
    /// <summary>`gate`: the lock of the engine input when other threads use it too (a served host). Adapters intern text and write rows into the input's tables, so each envelope is consumed while the lock is held.</summary>
    public Replay(IEngineInput engine, TypedSpace space, IReadOnlyList<ISourceAdapter> adapters, ReplayOptions options, object? gate = null)
    {
        this.engine = engine; this.adapters = adapters; opt = options; this.gate = gate ?? new object();
        Bind(space);
    }

    void Bind(TypedSpace space)
    {
        sourceOfRowType.Clear(); sourcesOfAdapter.Clear();
        foreach (var s in space.Sources) sourceOfRowType[s.Adapter + "|" + Ids.Name(s.RowTypeId)] = s.Name;   // the same row type can come from two adapters into two sources
        // a record envelope is progress of the sources of its row type only; an envelope of any other adapter of all the sources of that adapter
        foreach (var s in space.Sources)
        {
            var by = s.Adapter == RecordAdapter.AdapterId ? s.Adapter + "|" + Ids.Name(s.RowTypeId) : s.Adapter;
            if (!sourcesOfAdapter.TryGetValue(by, out var names)) sourcesOfAdapter[by] = names = [];
            names.Add(s.Name);
        }
    }

    /// <summary>Follows the bindings of an activated space from now on: each (adapter, row type) feeds the source the space names for it. The adapters stay (activation checks their contracts against the space), so the rows in hand and the progress not yet recorded move to the new name of their source; those of a source the space no longer has are dropped, as the rows of an unbound type are.</summary>
    public void Rebind(TypedSpace space)
    {
        var before = sourceOfRowType.ToList();
        Bind(space);
        var now = before.ToDictionary(kv => kv.Value, kv => sourceOfRowType.GetValueOrDefault(kv.Key), StringComparer.Ordinal);
        var progress = reported.ToList(); reported.Clear();
        foreach (var (source, until) in progress)
            if (now.GetValueOrDefault(source) is { } name) reported[name] = Math.Max(reported.GetValueOrDefault(name, long.MinValue), until);
        foreach (var (key, o) in writers.ToList())
        {
            var source = sourceOfRowType.GetValueOrDefault(o.Name);
            if (source == o.Source) continue;
            Out? moved = o.Source is not null && source is not null ? new(o.W, o.Name, source) : null;   // a writer that becomes bound or unbound is made again at its next row
            if (moved is null) { o.W.Dispose(); writers.Remove(key); } else writers[key] = moved;
            if (current == o) current = moved;
        }
    }

    // ---- IRowSink ----
    public RowWriter Begin(string rowType)
    {
        if (!writers.TryGetValue((curAdapter, rowType), out var o)) writers[(curAdapter, rowType)] = o = Writer(rowType);
        if (o.Source is null) { if (!unbound.Contains(o)) unbound.Add(o); return o.W; }       // never joins a chunk and never cuts one: the space sees the input of an adapter that does not deliver the type
        if (collecting is not null)
        {
            if (!collecting.Contains(o)) collecting.Add(o);
            o.W.InstantOffset = TimeShiftNs;
            return o.W;
        }
        if (current is not null && current != o) FlushCurrent();
        current = o;
        o.W.InstantOffset = TimeShiftNs;
        return o.W;
    }
    /// <summary>The writer of a row type of the current adapter. Rows of a type no source of the space binds get a writer without a text table: they are counted and never read.</summary>
    Out Writer(string rowType)
    {
        var name = curAdapter + "|" + rowType;
        if (sourceOfRowType.TryGetValue(name, out var source)) return new(new RowWriter(engine.RowLayout(source), engine.Interner), name, source);
        var c = adapters.First(a => a.Id == curAdapter).Contracts.First(x => x.RowType == rowType);
        return new(new RowWriter(new Layout([.. c.Fields.Select(f => f.Name)], [.. c.Fields.Select(f => f.Kind == "Decimal")]), null), name, null);
    }

    public void Rejected(string source, string reason)
    {
        Stats.Rejected++;
        if (Stats.RejectionSamples.Count < 10) Stats.RejectionSamples.Add($"{source}: {reason}");
    }

    internal void InvalidEnvelope()
    {
        if (group.Count > 0) Incomplete();
        FlushPending();
        engine.RecordLoss(last, 0, "unlocatedInput");
    }

    void Malformed(string where, string reason)
    {
        InvalidEnvelope();
        Stats.Rejected++;
        Stats.Malformed++;
        if (Stats.RejectionSamples.Count < 10) Stats.RejectionSamples.Add($"{where}: {reason}");
    }
    string? recordSource;
    long pendingCapture;
    bool accepted;
    bool lateChange;

    bool lossReported;
    public void SourceLoss(long timeNs, long count, string reason = "sourceLoss", long? untilNs = null)
    {
        lossReported = true;
        FlushPending();
        Stats.LostEvents += count;
        engine.RecordLoss(timeNs, count, reason, recordSource, untilNs);
    }

    public void Coverage(long fromNs, long untilNs)
    {
        FlushPending();
        if (recordSource is not null) engine.Coverage(recordSource, fromNs, untilNs);
    }

    long Grid(long time, long offset)
    {
        var remainder = time % opt.AdvanceEveryNs;
        var floor = (Int128)time - remainder - (remainder < 0 ? opt.AdvanceEveryNs : 0);
        return (long)Int128.Clamp(floor + offset, long.MinValue, long.MaxValue);
    }

    public void Replacement(bool withdrawal, Int128? deadline)
    {
        if (!withdrawal && collecting is null && Grid(pendingCapture, -opt.LatenessNs) > lastLambda)
        {
            FlushPending();
            collecting = [];
        }
        Accepted();
        lateChange = deadline < lastLambda;
    }

    public void Accepted()
    {
        accepted = true;
        if (!started) { started = true; first = last = pendingCapture; wallStart = wall.ElapsedTicks; }
        last = Math.Max(last, pendingCapture);
        var lambda = Grid(pendingCapture, -opt.LatenessNs);
        if (lambda <= lastLambda) return;
        FlushPending();
        RecordProgress();
        if (collecting is null) engine.Advance(lambda, ++seq);
        else groupClock = lambda;
        Stats.Advances++;
        lastLambda = lambda;
        Progress?.Invoke(pendingCapture);
    }

    void PublishGroup()
    {
        if (collecting is null) return;
        var members = new List<EngineInput.Rows>();
        foreach (var output in collecting)
        {
            if (output.W.Build() is not { } batch) continue;
            var source = output.Source!;
            Stats.Rows[source] = Stats.Rows.GetValueOrDefault(source) + batch.Rows;
            members.Add(new EngineInput.Rows(source, batch, seq + 1));
        }
        if (members.Count > 0)
        {
            Stats.Chunks++;
            seq++;
            if (members.Count == 1 && groupClock is null) engine.Ingest(members[0].Source, members[0].Batch, seq);
            else engine.IngestGroup(new EngineInput.Group([.. members], groupClock));
        }
        else if (groupClock is { } clock) engine.Advance(clock, ++seq);
        collecting = null;
        groupClock = null;
    }

    void FlushCurrent()
    {
        if (current is null) return;
        var w = current.W;
        if (w.Rows == 0) return;
        var b = w.Build();
        if (b is null) return;
        var src = current.Source!;
        Stats.Rows[src] = Stats.Rows.GetValueOrDefault(src) + b.Rows;
        Stats.Chunks++;
        engine.Ingest(src, b, ++seq);
    }

    bool started;
    long first, last, wallStart;
    readonly Stopwatch wall = Stopwatch.StartNew();

    /// <summary>One envelope: adapter routing, explicit logical-time control (a function of the capture clock), optional pacing, rows into the current chunk. Shared by replay and the live input.</summary>
    public bool Process(Envelope e, bool pace = true)
    {
        if (opt.UntilNs is { } until && e.CapturedNs > until) return false;
        if (group.Count > 0 && groupId != e.Meta.S("receiptGroup")) Incomplete();
        var rejected = Stats.Rejected;
        Repeated = false;
        var result = Admit(e, pace);
        RejectedCurrent = Stats.Rejected > rejected;
        return result;
    }

    readonly HashSet<string> completed = new(StringComparer.Ordinal);
    readonly Queue<string> completionOrder = [];

    bool Delivered(Envelope item) => item.Delivery is { } key && completed.Contains(key)
        && !(adapters.FirstOrDefault(a => a.Handles(item.Source)) is IRedelivery again && again.Counts(item));
    internal bool Repeated { get; private set; }
    internal bool RejectedCurrent { get; private set; }

    bool Admit(Envelope e, bool pace)
    {
        if (!e.HasReceipt) return ProcessOne(e, pace, true);
        var id = e.Meta.S("receiptGroup");
        Repeated = Delivered(e);
        if (Repeated && group.Count == 0 && e.Meta.P("index") is { ValueKind: JsonValueKind.Number } previous
            && previous.TryGetInt32(out var earlier) && earlier > 0) return true;
        if (e.Meta.P("index") is not { ValueKind: JsonValueKind.Number } item || !item.TryGetInt32(out var index)
            || e.Meta.P("size") is not { ValueKind: JsonValueKind.Number } total || !total.TryGetInt32(out var size)
            || size < 1 || index < 0 || index > group.Count || index >= size || string.IsNullOrWhiteSpace(id)
            || group.Count > 0 && (groupSize != size || groupTime != e.CapturedNs))
        {
            group.Add(e.Text); groupTime = e.CapturedNs;
            Incomplete();
            return true;
        }
        if (index < group.Count)
        {
            using var prior = CaptureReader.Journaled(group[index], e.File);
            if (prior.Source == e.Source && prior.Key == e.Key && JsonElement.DeepEquals(prior.Payload, e.Payload)
                && JsonElement.DeepEquals(prior.Meta, e.Meta)) Repeated = true;
            else
            {
                group.Add(e.Text);
                Incomplete();
            }
            return true;
        }
        if (size == 1) return ProcessOne(e, pace, true);
        groupId = id; groupTime = e.CapturedNs; groupSize = size;
        group.Add(e.Text);
        if (group.Count < size) return true;
        lock (gate)
        {
            FlushPending();
            Dictionary<(string Source, string Key), List<object?[]?>> proposed = [];
            var adapter = adapters.OfType<RecordAdapter>().SingleOrDefault();
            foreach (var text in group)
            {
                using var row = CaptureReader.Journaled(text, e.File);
                if (Delivered(row) || adapter is not null && adapter.Handles(row.Source) && adapter.ReadRecord(row, null, proposed)) continue;
                Incomplete();
                return true;
            }
            collecting = [];
            if (proposed.Values.Any(choices => choices.Count > 1))
            {
                curAdapter = adapter!.Id;
                foreach (var (key, choices) in proposed.Where(x => x.Value.Count > 1))
                {
                    recordSource = sourceOfRowType[curAdapter + "|" + key.Source[RecordAdapter.Prefix.Length..]];
                    adapter.Withhold(key, groupTime, choices, this);
                }
                PublishGroup();
                Incomplete(conflict: true);
                return true;
            }
            var acceptedKeys = new List<string>();
            for (int i = 0; i < group.Count; i++)
            {
                using var member = CaptureReader.Journaled(group[i], e.File);
                if (Delivered(member)) continue;
                ProcessOne(member, pace && i == 0, i + 1 == size);
                if (member.Delivery is { } key) acceptedKeys.Add(key);
            }
            PublishGroup();
            foreach (var key in acceptedKeys)
            {
                if (!completed.Add(key)) continue;
                completionOrder.Enqueue(key);
                if (completionOrder.Count > SpaceHost.LiveKeyWindow) completed.Remove(completionOrder.Dequeue());
            }
            group.Clear();
            groupId = null;
        }
        return true;
    }

    internal void Complete()
    {
        if (group.Count > 0) Incomplete();
        FlushPending();
    }

    void Incomplete(bool conflict = false)
    {
        FlushPending();
        HashSet<(string? Source, long Time)> missing = [];
        foreach (var text in group)
        {
            using var row = CaptureReader.Journaled(text, "receipt");
            if (!conflict && Delivered(row)) continue;
            Stats.Records[row.Source] = Stats.Records.GetValueOrDefault(row.Source) + 1;
            Rejected(row.Source, conflict ? "Disputed receipt group." : "Incomplete receipt group.");
            if (adapters.FirstOrDefault(a => a.Handles(row.Source)) is RecordAdapter record)
            {
                var source = sourceOfRowType.GetValueOrDefault(record.Id + "|" + row.Source[RecordAdapter.Prefix.Length..]);
                Receipt(row, source, false);
                if (!conflict)
                    foreach (var at in record.AffectedTimes(row).DefaultIfEmpty(row.CapturedNs)) missing.Add((source, at));
            }
            else missing.Add((null, row.CapturedNs));
        }
        foreach (var (source, at) in missing) engine.RecordLoss(at, 0, "incompleteReceipt", source);
        group.Clear();
        groupId = null;
    }

    void Receipt(Envelope e, string? source, bool accepted)
    {
        if (source is not null && engine is not Engine && e.Payload.S("key") is { } key)
        {
            var receipt = new System.Text.Json.Nodes.JsonObject
            {
                ["source"] = source, ["key"] = key, ["delivery"] = e.Key,
                ["version"] = Norm.Instant(e.CapturedNs), ["accepted"] = accepted,
                ["withdrawal"] = e.Payload.P("deleted") is { ValueKind: JsonValueKind.True },
            };
            if (accepted && lateChange) receipt["lateChange"] = true;
            if (e.HasMeta)
                foreach (var field in new[] { "receiptGroup", "index", "size", "sourceId", "sourceVersion", "listVersion", "position" })
                    if (e.Meta.P(field) is { } value) receipt[field] = System.Text.Json.Nodes.JsonNode.Parse(value.GetRawText());
            engine.Receipt(receipt.ToJsonString());
        }
    }

    bool ProcessOne(Envelope e, bool pace, bool boundary)
    {
        Stats.Records[e.Source] = Stats.Records.GetValueOrDefault(e.Source) + 1;
        ISourceAdapter? adapter = null;
        foreach (var a in adapters) if (a.Handles(e.Source)) { adapter = a; break; }
        if (adapter is null) { Stats.Skipped++; return true; }
        if (pace && opt.Speed > 0 && started)
        {
            var target = TimeSpan.FromSeconds((e.CapturedNs - first) / 1e9 / opt.Speed);
            var wait = target - wall.Elapsed;
            if (wait > TimeSpan.FromMilliseconds(5)) { FlushCurrent(); current = null; Thread.Sleep(wait); }
        }
        lock (gate)
        {
            curAdapter = adapter.Id;
            recordSource = adapter is RecordAdapter ? sourceOfRowType.GetValueOrDefault(adapter.Id + "|" + e.Source[RecordAdapter.Prefix.Length..]) : null;
            pendingCapture = e.CapturedNs;
            accepted = false;
            lateChange = false;
            if (adapter is not RecordAdapter)
            {
                if (engine.WantsProgress && sourcesOfAdapter.TryGetValue(adapter.Id, out var fed))
                    foreach (var source in fed) reported[source] = Math.Max(reported.GetValueOrDefault(source, long.MinValue), e.CapturedNs - opt.LatenessNs);
                Accepted();
            }
            var (writer, written) = (current, current?.W.Rows ?? 0);
            var consumed = true;
            var beforeRejection = Stats.Rejected;
            lossReported = false;
            try { adapter.Consume(e, this); } // the rows of one record are never split across chunks, so a retraction and its insertion stay together
            catch (Exception x) when ((!accepted || adapter is not RecordAdapter) && (x is InvalidOperationException or FormatException or KeyNotFoundException or ArgumentException or IndexOutOfRangeException or System.Text.Json.JsonException or OverflowException))
            {
                // A record whose values have another JSON type than its adapter reads (a number written as text) is that record's fault: it is rejected and counted, and the records around it go on.
                // An exception here would stop a replay, and a live space could never start again, because the record is in its journal. The rows the record wrote into the current chunk are taken back.
                consumed = false;
                Rejected(e.Source, $"malformed record ({x.GetType().Name}: {x.Message})");
                current?.W.Truncate(current == writer ? written : 0);
            }
            if (Stats.Rejected > beforeRejection && !lossReported)
            {
                var lostAt = e.Payload.S("time");
                if (lostAt is not null && Norm.TryParseInstant(lostAt, out var ns)) SourceLoss(ns, 0, "recordRejected");
                else SourceLoss(e.CapturedNs, 0, "unlocatedInput");
            }
            foreach (var o in unbound) { if (consumed) Stats.Dropped[o.Name] = Stats.Dropped.GetValueOrDefault(o.Name) + o.W.Rows; o.W.Truncate(0); }
            unbound.Clear();
            if (boundary && !accepted && Stats.Rejected == beforeRejection) Repeated = true;
            Receipt(e, recordSource, accepted);
            if (boundary && collecting is not null) PublishGroup();
            else if (boundary && current is not null && current.W.Rows >= opt.ChunkRows) FlushCurrent();
        }
        return true;
    }

    /// <summary>Sends the pending chunk to the engine (live input calls this when the stream pauses).</summary>
    public void FlushPending() { FlushCurrent(); current = null; }
    /// <summary>Drops the pending chunk without sending it (a re-derivation that ends where the live run had not flushed).</summary>
    public void DropPending() { current?.W.Dispose(); current = null; }

    /// <summary>Refuses a capture with no usable record, whether its lines were malformed, skipped by every adapter, or all rejected by one.</summary>
    public void RequireRead()
    {
        var records = Stats.Records.Values.Sum();
        var adapterRejected = Math.Min(records - Stats.Skipped, Math.Max(0, Stats.Rejected - Stats.Malformed));
        if (records == 0 && Stats.Malformed > 0)
            throw new ReplayRefusedException($"no valid envelope of the capture was read ({Stats.Malformed} malformed non-empty line(s)): {string.Join("; ", Stats.RejectionSamples.Take(3))}");
        if (records > 0 && Stats.Skipped + adapterRejected >= records)
        {
            var counts = $"{Stats.Skipped} skipped, {adapterRejected} adapter-rejected, {Stats.Malformed} malformed";
            if (Stats.Skipped == records)
                throw new ReplayRefusedException($"no envelope of the capture was read ({counts}): its sources {string.Join(", ", Stats.Records.Keys.Order(StringComparer.Ordinal))} are no record envelopes");
            throw new ReplayRefusedException($"no envelope of the capture was usable ({counts})");
        }
    }

    public ReplayStats Run(string captureDir) => Run(CaptureReader.Read(captureDir, Malformed));

    public ReplayStats Run(IEnumerable<Envelope> envelopes)
    {
        var sw = Stopwatch.StartNew();
        (engine as SpaceHost)?.CaptureBoundary(true);
        foreach (var e in envelopes) if (!Process(e)) break;
        Complete();
        Stats.FirstCaptureNs = first; Stats.LastCaptureNs = last;
        Stats.Elapsed = sw.Elapsed;
        RequireRead();
        if (opt.FlushAtEnd && started)
        {
            RecordProgress();
            engine.Advance(Grid(last, checked(opt.AdvanceEveryNs + opt.LatenessNs)), ++seq);
            Stats.Advances++;
        }
        Stats.Elapsed = sw.Elapsed;
        (engine as SpaceHost)?.CaptureBoundary(false);
        return Stats;
    }
}
