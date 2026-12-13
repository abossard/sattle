using Sattle.Language;
using Sattle.Cli;
using Sattle.Core;
using Sattle.Runtime;

namespace Sattle.Tests;

/// <summary>Proposition 10.7 and 10.8, the live input. A live run killed and restarted from its store resumes its source after the last position the space saw: nothing is processed twice (the position is journaled with the envelope, before it is processed), nothing is lost, an envelope delivered again is dropped by its key, and the state is the state of a run that was never interrupted. A kill at each step between receiving an envelope and having processed it leaves a state and a recording the next start makes whole. A replay of the recording ends in the digest of the live run. Tested with a fake source that has the contract of Event Hubs (positions, at least once delivery); against real Event Hubs only the source adapter differs and it is not exercised here.</summary>
[Trait("Category", "Slow")]
public class LiveResumeTests
{
    const long Min = 60_000_000_000;
    internal sealed class Crash : Exception;

    /// <summary>A source over a list of envelope lines. Positions are `{"n":i}`. It goes idle (null) every `idleEvery` events, crashes when it reaches `crashAt`, and delivers the last `redeliver` events again after a resume.</summary>
    internal sealed class FakeSource(IReadOnlyList<string> lines, int crashAt = -1, int redeliver = 0, int idleEvery = 25) : ILiveSource
    {
        public string Id => "eventhub:fake";
        public IEnumerable<LiveEvent?> Read(string? after, CancellationToken ct)
        {
            var start = after is null ? 0 : System.Text.Json.JsonDocument.Parse(after).RootElement.GetProperty("n").GetInt32() + 1;
            start = Math.Max(0, start - redeliver);
            for (var i = start; i < lines.Count; i++)
            {
                if (i == crashAt) throw new Crash();
                yield return new LiveEvent(lines[i], $"{{\"n\":{i}}}");
                if ((i + 1) % idleEvery == 0) yield return null;
            }
        }
    }

    /// <summary>The envelope lines of a capture, in capture-time order, then moved around: every line may arrive up to `distance` places away from its time position (a hub delivers per partition, sources are not synchronized).</summary>
    internal static List<string> Arrival(string dir, int seed, int distance)
    {
        var lines = new List<(long Ns, string Text)>();
        foreach (var f in Directory.EnumerateFiles(dir, "*.ndjson", SearchOption.AllDirectories).Where(f => !Path.GetRelativePath(dir, f).StartsWith("eventhub", StringComparison.Ordinal)).Order(StringComparer.Ordinal))
            foreach (var text in File.ReadLines(f))
                if (CaptureReader.Parse(text, f, 0) is { } e) lines.Add((e.CapturedNs, text));
        var ordered = lines.OrderBy(l => l.Ns).Select(l => l.Text).ToList();
        var rnd = new Random(seed);
        for (var i = 0; i < ordered.Count; i++) { var j = Math.Min(ordered.Count - 1, i + rnd.Next(distance + 1)); (ordered[i], ordered[j]) = (ordered[j], ordered[i]); }
        return ordered;
    }

    static IReadOnlyList<string> Events() => Arrival(EstateTests.EstateDir, seed: 4, distance: 12);
    /// <summary>The definitions as shipped: their space binds the workload of the estate.</summary>
    static List<SourceFile> Files => EstateTests.Files(demo: false);
    static ReplayOptions Ro => new() { ChunkRows = 40, AdvanceEveryNs = Min, LatenessNs = Min, FlushAtEnd = false };
    static HostOptions Options(long sealEvery) => new() { Projections = Repo.Projections, SealEvery = sealEvery };

    /// <summary>The digest and input rows of the run that was never interrupted, computed once for the class (every case uses the same events).</summary>
    static readonly Lazy<(string Digest, long Rows)> Uninterrupted = new(() =>
    {
        using var d = new RestartTests.Durable("memory");
        using var h = SpaceHost.OpenDurable(d.Open(), Files, Options(0));
        LiveInput.Run(h, new FakeSource(Events()), Ro, CancellationToken.None, flushEvery: TimeSpan.FromHours(1));
        return (h.StateDigest(), h.InputRows);
    });

    /// <summary>Every durable store kind without seals and with a seal every 30 envelopes, plus seals every 13 and every 7; each case its own generated position.</summary>
    public static IEnumerable<object[]> Cases()
    {
        var seed = 0;
        foreach (var kind in RestartTests.Stores().Select(x => (string)x[0]))
            foreach (var sealEvery in new[] { 0L, 30L })
                yield return [kind, sealEvery, ++seed];
        yield return ["sqlite", 13L, ++seed];
        yield return ["memory", 7L, ++seed];
    }

    /// <summary>T-RESTART on the live path: the stand-in source kills the run at a generated position (between flushes, with rows of envelopes pending in the chunk), the run restores from its store, resumes after the last position it saw and ends in the uninterrupted state; restarted again, it is still in that state.</summary>
    [Theory, MemberData(nameof(Cases))]
    public void A_live_run_killed_at_a_generated_position_resumes_from_its_store_to_the_uninterrupted_state(string kind, long sealEvery, int seed)
    {
        var events = Events();
        var (digest, rows) = Uninterrupted.Value;
        var killedAt = new Random(seed).Next(1, events.Count - 1);
        using var d = new RestartTests.Durable(kind);
        using (var h = SpaceHost.OpenDurable(d.Open(), Files, Options(sealEvery)))
            Assert.Throws<Crash>(() => LiveInput.Run(h, new FakeSource(events, crashAt: killedAt), Ro, CancellationToken.None, flushEvery: TimeSpan.FromHours(1)));
        d.Close();
        using var r = RestartTests.Reopen(d.Open(), Options(sealEvery));
        Assert.NotNull(r.Restart);
        Assert.Equal($"{{\"n\":{killedAt - 1}}}", r.SourcePosition("eventhub:fake"));
        var counts = LiveInput.Run(r, new FakeSource(events), Ro, CancellationToken.None, flushEvery: TimeSpan.FromHours(1));
        Assert.Equal(events.Count - killedAt, counts.Consumed);                                 // exactly the events after the last one it had seen
        Assert.Equal(0, counts.Duplicates);
        Assert.Equal((digest, rows), (r.StateDigest(), r.InputRows));
        // and the resumed run restarts again to the same state
        d.Close();
        using var again = RestartTests.Reopen(d.Open(), Options(sealEvery));
        Assert.Equal(digest, again.StateDigest());
        Assert.Equal($"{{\"n\":{events.Count - 1}}}", again.SourcePosition("eventhub:fake"));
    }

    [Theory]
    [InlineData("memory", 0L)] [InlineData("sqlite", 30L)]
    public void An_envelope_delivered_again_after_a_resume_is_dropped_by_its_key(string kind, long sealEvery)
    {
        var events = Events();
        var (digest, rows) = Uninterrupted.Value;
        using var d = new RestartTests.Durable(kind);
        var killedAt = events.Count / 2;
        using (var h = SpaceHost.OpenDurable(d.Open(), Files, Options(sealEvery)))
            Assert.Throws<Crash>(() => LiveInput.Run(h, new FakeSource(events, crashAt: killedAt), Ro, CancellationToken.None, flushEvery: TimeSpan.FromHours(1)));
        d.Close();
        using var r = RestartTests.Reopen(d.Open(), Options(sealEvery));
        var counts = LiveInput.Run(r, new FakeSource(events, redeliver: 9), Ro, CancellationToken.None, flushEvery: TimeSpan.FromHours(1));
        Assert.Equal(9, counts.Duplicates);
        Assert.Equal(events.Count - killedAt, counts.Consumed);
        Assert.Equal(digest, r.StateDigest());
        Assert.Equal(rows, r.InputRows);
    }

    /// <summary>The Node forwarder's Event Hubs SDK encodes the envelope text as a JSON string: the reader takes the envelope out of it, so the state, the input rows and the recording are those of plain envelopes.</summary>
    [Theory]
    [InlineData(false)] [InlineData(true)]
    public void Bodies_sent_as_JSON_strings_end_in_the_state_of_plain_envelopes(bool encoded)
    {
        var events = Events();
        var (digest, rows) = Uninterrupted.Value;
        var bodies = encoded ? events.Select(e => System.Text.Json.JsonSerializer.Serialize(e)).ToList() : events;
        var recording = new Recording();
        using var d = new RestartTests.Durable("memory");
        using var h = SpaceHost.OpenDurable(d.Open(), Files, Options(0));
        var counts = LiveInput.Run(h, new FakeSource(bodies), Ro, CancellationToken.None, recording, flushEvery: TimeSpan.FromHours(1));
        Assert.Equal(new LiveCounts(events.Count, 0, 0), counts);
        Assert.Equal((digest, rows), (h.StateDigest(), h.InputRows));
        Assert.Equal(events, recording.Lines);
    }

    [Theory]
    [InlineData("{\"v\":1}", "{\"v\":1}")]                    // the envelope itself
    [InlineData("\"{\\\"v\\\":1}\"", "{\"v\":1}")]          // the envelope as a JSON string
    [InlineData("\"not closed", "\"not closed")]               // no JSON string: kept, the host rejects it
    [InlineData("not json at all", "not json at all")]
    public void The_envelope_text_of_a_body(string body, string envelope) => Assert.Equal(envelope, LiveInput.EnvelopeText(body));

    /// <summary>A source over `lines`; with `idle` it marks idle after each event.</summary>
    sealed class ObservedSource(IReadOnlyList<string> lines, bool idle = false) : ILiveSource
    {
        public string Id => "eventhub:observed";
        public int ReadEvents { get; private set; }
        public IEnumerable<LiveEvent?> Read(string? after, CancellationToken ct)
        {
            var start = after is null ? 0 : System.Text.Json.JsonDocument.Parse(after).RootElement.GetProperty("n").GetInt32() + 1;
            for (var i = start; i < lines.Count; i++)
            {
                ReadEvents++;
                yield return new LiveEvent(lines[i], $"{{\"n\":{i}}}");
                if (idle) yield return null;
            }
        }
    }

    sealed class StoreFailure : Exception;

    sealed class FailingStore : IDurableStore
    {
        readonly IDurableStore inner = new InMemoryGraphStore();
        /// <summary>Whether the next commit fails (once).</summary>
        public bool FailNext { get; set; } = true;
        public bool FailAdapterState { get; init; }
        public HeadInfo Head(GraphKey g) => inner.Head(g);
        public CommitResult Commit(CommitBatch batch)
        {
            if (FailNext) { FailNext = false; throw new StoreFailure(); }
            return inner.Commit(batch);
        }
        public IReadOnlyList<ReadResult> Read(GraphKey g, long revision, IReadOnlyList<ElementKey> keys) => inner.Read(g, revision, keys);
        public AdjacencyPage ScanAdjacency(GraphKey g, long revision, string endpoint, Direction dir, string? type, int pageSize, string? continuation) => inner.ScanAdjacency(g, revision, endpoint, dir, type, pageSize, continuation);
        public IEnumerable<CommittedPatch> Follow(GraphKey g, long after) => inner.Follow(g, after);
        public SealInfo Seal(GraphKey g, long revision) => inner.Seal(g, revision);
        public IEnumerable<Element> OpenSnapshot(GraphKey g, long revision) => inner.OpenSnapshot(g, revision);
        public long JournalCount => inner.JournalCount;
        public void JournalAppend(string body)
        {
            if (FailAdapterState && Entry.KindOf(body) == 'b') throw new StoreFailure();
            inner.JournalAppend(body);
        }
        public IEnumerable<string> JournalRead(long after = 0) => inner.JournalRead(after);
        public void SealPut(long position, string meta, byte[] data) => inner.SealPut(position, meta, data);
        public SealRecord? SealLatest() => inner.SealLatest();
        public void Dispose() => inner.Dispose();
    }

    sealed class RecordingFailure : Exception;

    sealed class FailingRecording : ILiveRecording
    {
        bool fail = true;
        public List<string> Lines { get; } = [];
        public long Count => Lines.Count;
        public void Append(string text)
        {
            if (fail) { fail = false; throw new RecordingFailure(); }
            Lines.Add(text);
        }
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void An_interrupted_capture_cannot_receive_live_withdrawals(bool seal)
    {
        using var store = new FailingStore { FailNext = false, FailAdapterState = true };
        var dir = Directory.CreateTempSubdirectory();
        try
        {
            File.WriteAllLines(Path.Combine(dir.FullName, "input.ndjson"), First.Value.Take(2));
            using (var h = SpaceHost.OpenDurable(store, Files, Options(0)))
            {
                Assert.Throws<StoreFailure>(() => h.RunCapture(dir.FullName, Ro));
                Assert.True(h.Head("master") > 0);
                if (seal) h.Seal();
            }
            using var restored = SpaceHost.OpenDurable(store, null, Options(0) with { UseSeal = seal });
            Assert.Equal(seal, restored.Restart!.FromSeal);
            Assert.False(restored.Evidence()["complete"]!.GetValue<bool>());
            Assert.Equal("IncompleteCapture", Assert.Throws<HostError>(() => restored.StartLive(Ro)).Code);
        }
        finally { dir.Delete(true); }
    }

    [Fact]
    public void A_store_failure_escapes_without_retrying_or_reading_later_source_events()
    {
        var events = First.Value.Take(2).ToList();
        var source = new ObservedSource(events);
        var retries = 0;
        using var store = new FailingStore();
        using var h = SpaceHost.OpenDurable(store, Files, Options(0));

        Assert.Throws<StoreFailure>(() => LiveInput.Run(h, source, Ro, CancellationToken.None,
            flushEvery: TimeSpan.Zero, retry: (_, _) => { retries++; return TimeSpan.Zero; }));
        Assert.Equal(0, retries);
        Assert.Equal(1, source.ReadEvents);
    }

    [Fact]
    public void A_recording_failure_is_not_retried_or_journaled_twice()
    {
        var events = First.Value.Take(2).ToList();
        var source = new ObservedSource(events);
        var recording = new FailingRecording();
        var retries = 0;
        using var h = SpaceHost.OpenDurable(new InMemoryGraphStore(), Files, Options(0));

        Assert.Throws<RecordingFailure>(() => LiveInput.Run(h, source, Ro, CancellationToken.None, recording,
            TimeSpan.FromHours(1), retry: (_, _) => { retries++; return TimeSpan.Zero; }));
        Assert.Equal(0, retries);
        Assert.Equal(1, source.ReadEvents);
        Assert.Equal([events[0]], h.LiveEnvelopeTexts());
        Assert.Empty(recording.Lines);
    }

    /// <summary>A store failure in the flush when the source goes idle, or in the periodic flush, stops the run before a later event; the next start recovers from the journal to the state and sequence of a run without the failure.</summary>
    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void A_failed_flush_stops_the_run_and_the_next_start_recovers_the_same_state(bool idle)
    {
        var events = First.Value.Take(6).ToList();
        var flushEvery = idle ? TimeSpan.FromHours(1) : TimeSpan.Zero;
        var retries = 0; var journaled = 0;
        using var store = new FailingStore { FailNext = false };
        var source = new ObservedSource(events, idle);
        using (var h = SpaceHost.OpenDurable(store, Files, Options(0)))
        {
            h.LiveStep = step => { if (step == "processed") store.FailNext = true; };   // the envelope is in; the flush after it fails
            Assert.Throws<StoreFailure>(() => LiveInput.Run(h, source, Ro, CancellationToken.None,
                flushEvery: flushEvery, retry: (_, _) => { retries++; return TimeSpan.Zero; }));
            journaled = h.LiveEnvelopeTexts().Count;
        }
        Assert.Equal(0, retries);
        Assert.Equal(journaled, source.ReadEvents);       // no event after the one whose flush failed was read
        Assert.InRange(journaled, 1, events.Count - 1);

        using var restarted = SpaceHost.OpenDurable(store, null, Options(0));
        LiveInput.Run(restarted, new ObservedSource(events, idle), Ro, CancellationToken.None, flushEvery: flushEvery);
        using var clean = SpaceHost.OpenDurable(new InMemoryGraphStore(), Files, Options(0));
        LiveInput.Run(clean, new ObservedSource(events, idle), Ro, CancellationToken.None, flushEvery: flushEvery);

        Assert.Equal(events, restarted.LiveEnvelopeTexts());
        Assert.Equal(clean.StateDigest(), restarted.StateDigest());
        Assert.Equal(clean.Seq, restarted.Seq);
    }

    /// <summary>A source over the events that, on its k-th read, throws when it reaches the event at `crashes[k]` (0: before it yields anything, -1: never), and records what happened in order.</summary>
    sealed class FlakySource(IReadOnlyList<string> lines, int[] crashes, List<string> log) : ILiveSource
    {
        int reads;
        public string Id => "eventhub:fake";
        public IEnumerable<LiveEvent?> Read(string? after, CancellationToken ct)
        {
            var crashAt = reads < crashes.Length ? crashes[reads] : -1; reads++;
            var start = after is null ? 0 : System.Text.Json.JsonDocument.Parse(after).RootElement.GetProperty("n").GetInt32() + 1;
            log.Add("read");
            for (var i = start; i < lines.Count; i++)
            {
                if (i - start == crashAt) { log.Add("crash"); throw new InvalidOperationException("the hub went away"); }
                if (i == start) log.Add("first yield");
                yield return new LiveEvent(lines[i], $"{{\"n\":{i}}}");
            }
        }
    }

    /// <summary>Review show stopper 1: the input says it is ready only after the source yielded, that is after its first read (Event Hubs resolves `latest` when the link opens on it), so a forwarder started on the ready line is not missed. Show stopper 2: a source that fails is read again from the position the space has seen, with the backoff counting failures in a row, until the run ends in the state of a run that never failed. The counts add up over the failed reads (#102).</summary>
    [Theory]
    [InlineData("never fails", new int[0], "")]
    [InlineData("fails once after reading", new[] { 30 }, "1")]
    [InlineData("fails twice before reading, then after", new[] { 0, 0, 25 }, "1,2,1")]
    [InlineData("fails after reading, twice", new[] { 20, 40 }, "1,1")]
    public void A_failing_source_is_read_again_from_the_saved_position_and_ready_comes_after_each_first_read(string _, int[] crashes, string backoffs)
    {
        var events = Events();
        var (digest, rows) = Uninterrupted.Value;
        var log = new List<string>(); var waits = new List<int>();
        using var d = new RestartTests.Durable("memory");
        using var h = SpaceHost.OpenDurable(d.Open(), Files, Options(0));
        var counts = LiveInput.Run(h, new FlakySource(events, crashes, log), Ro, CancellationToken.None,
            retry: (e, n) => { Assert.IsType<InvalidOperationException>(e); waits.Add(n); return TimeSpan.Zero; },
            ready: () => log.Add("ready"), flushEvery: TimeSpan.FromHours(1));
        Assert.Equal((digest, rows), (h.StateDigest(), h.InputRows));
        Assert.Equal(new LiveCounts(events.Count, 0, 0), counts);
        Assert.Equal(backoffs, string.Join(",", waits));
        Assert.Equal(crashes.Length + 1, log.Count(x => x == "read"));
        Assert.All(log.Select((x, i) => (x, i)).Where(t => t.x == "ready"), t => Assert.Equal("first yield", log[t.i - 1]));
        Assert.Equal(log.Count(x => x == "first yield"), log.Count(x => x == "ready"));
    }

    /// <summary>A source that receives in batches of `size` like Event Hubs, through `LiveInput.Batches`, with the lag of each batch (events left after it). At the end of the events it waits for more, and the run is stopped while it waits (`stop`, the receive throws like `ReceiveBatchAsync`).</summary>
    sealed class Batched(IReadOnlyList<string> lines, int size, CancellationTokenSource stop) : ILiveSource
    {
        public string Id => "eventhub:fake";
        public List<LiveLag> Lags { get; } = [];
        public IEnumerable<LiveEvent?> Read(string? after, CancellationToken ct)
        {
            var next = after is null ? 0 : System.Text.Json.JsonDocument.Parse(after).RootElement.GetProperty("n").GetInt32() + 1;
            (IReadOnlyList<LiveEvent>, LiveLag?) Receive()
            {
                if (next == lines.Count) stop.Cancel();
                ct.ThrowIfCancellationRequested();
                var batch = Enumerable.Range(next, Math.Min(size, lines.Count - next)).Select(i => new LiveEvent(lines[i], $"{{\"n\":{i}}}")).ToList();
                next += batch.Count;
                return (batch, new LiveLag(lines.Count - next, 0));
            }
            return LiveInput.Batches(Receive, Lags.Add);
        }
    }

    /// <summary>#102: a run stopped inside a batch (here by the received hook, as Ctrl-C would between two envelopes) finishes the envelope in hand and returns its counts so far, not the length of the recording; only the batches it processed whole report their lag, after their last envelope; the next start continues after the last envelope and ends in the state of a run that was never stopped.</summary>
    [Theory]
    [InlineData(7, 3)] [InlineData(25, 60)] [InlineData(25, 74)] [InlineData(25, 75)]
    public void A_run_stopped_inside_a_batch_returns_its_counts_and_the_lag_of_whole_batches_and_resumes_to_the_uninterrupted_state(int size, int stopAt)
    {
        var events = Events();
        var (digest, rows) = Uninterrupted.Value;
        using var d = new RestartTests.Durable("memory");
        using (var h = SpaceHost.OpenDurable(d.Open(), Files, Options(0)))
        {
            using var stop = new CancellationTokenSource(); var source = new Batched(events, size, stop); var got = 0;
            var counts = LiveInput.Run(h, source, Ro, stop.Token, flushEvery: TimeSpan.FromHours(1), received: _ => { if (got++ == stopAt) stop.Cancel(); });
            Assert.Equal(new LiveCounts(stopAt + 1, 0, 0), counts);
            Assert.Equal($"{{\"n\":{stopAt}}}", h.SourcePosition("eventhub:fake"));
            Assert.Equal(Enumerable.Range(1, stopAt / size).Select(b => new LiveLag(events.Count - b * size, 0)), source.Lags);
        }
        d.Close();
        using var r = RestartTests.Reopen(d.Open(), Options(0));
        using var end = new CancellationTokenSource(); var rest = new Batched(events, size, end);
        var again = LiveInput.Run(r, rest, Ro, end.Token, flushEvery: TimeSpan.FromHours(1));
        Assert.Equal(new LiveCounts(events.Count - stopAt - 1, 0, 0), again);
        Assert.Equal((digest, rows), (r.StateDigest(), r.InputRows));
        Assert.Equal(new LiveLag(0, 0), rest.Lags[^1]);
    }

    [Fact]
    public void A_record_that_is_not_an_envelope_is_rejected_and_its_position_is_kept()
    {
        var events = Events().ToList();
        events.Insert(40, "this is not json");
        using var d = new RestartTests.Durable("memory");
        using (var h = SpaceHost.OpenDurable(d.Open(), Files, Options(0)))
        {
            var counts = LiveInput.Run(h, new FakeSource(events), Ro, CancellationToken.None, flushEvery: TimeSpan.FromHours(1));
            Assert.Equal(1, counts.Rejected);
            Assert.Equal(events.Count - 1, counts.Consumed);
        }
        d.Close();
        using var r = RestartTests.Reopen(d.Open(), Options(0));
        Assert.Equal($"{{\"n\":{events.Count - 1}}}", r.SourcePosition("eventhub:fake"));
        var again = LiveInput.Run(r, new FakeSource(events), Ro, CancellationToken.None, flushEvery: TimeSpan.FromHours(1));
        Assert.Equal(new LiveCounts(0, 0, 0), again);
    }

    /// <summary>A stand-in source over given lines, idle at given points (where the live input flushes its pending chunk).</summary>
    sealed class Scripted(IReadOnlyList<string> lines, HashSet<int> idleAfter) : ILiveSource
    {
        public string Id => "eventhub:scripted";
        public IEnumerable<LiveEvent?> Read(string? after, CancellationToken ct)
        {
            for (var i = 0; i < lines.Count; i++) { yield return new LiveEvent(lines[i], $"{{\"n\":{i}}}"); if (idleAfter.Contains(i)) yield return null; }
        }
    }

    /// <summary>A recording that keeps its lines, and writes them to `path` when it has one.</summary>
    sealed class Recording(string? path = null) : ILiveRecording
    {
        public readonly List<string> Lines = [];
        public long Count => Lines.Count;
        public void Append(string text) { Lines.Add(text); if (path is not null) File.AppendAllLines(path, [text]); }
    }

    /// <summary>T-LIVE (Proposition 10.7, premises LV1 to LV3): the real reader loop with a stand-in source: envelopes of a capture in a shuffled arrival order, exact duplicates and records that are no envelopes among them, and flushes at random points. The recording holds each consumed envelope once, in arrival order (LV1); replaying it with the live horizon ends in the live digest (LV2, LV3); with another horizon the replay is either equal or reported as different.</summary>
    [Theory]
    [InlineData(1, 0)] [InlineData(2, 8)] [InlineData(3, 30)]
    public void The_reader_loop_of_Live_cs_is_reproduced_by_a_replay_of_its_recording(int seed, int distance) =>
        The_reader_loop_is_reproduced_by_a_replay_of_its_recording(EstateTests.EstateDir, Files, seed, distance);

    void The_reader_loop_is_reproduced_by_a_replay_of_its_recording(string capture, List<SourceFile> files, int seed, int distance)
    {
        static string Payload(string line) { using var d = System.Text.Json.JsonDocument.Parse(line); return d.RootElement.GetProperty("payload").GetRawText(); }
        var rnd = new Random(seed);
        var envelopes = Arrival(capture, seed, distance);
        var known = envelopes.ToHashSet(StringComparer.Ordinal);
        var arrival = new List<string>();
        foreach (var e in envelopes)
        {
            arrival.Add(e);
            if (rnd.Next(25) == 0) arrival.Add(arrival[rnd.Next(arrival.Count)]);                 // delivered again
            if (rnd.Next(40) == 0) arrival.Add(rnd.Next(2) == 0 ? "{\"not\": \"an envelope\"}" : "not json at all");
        }
        var idle = Enumerable.Range(0, arrival.Count).Where(_ => rnd.Next(9) == 0).ToHashSet();
        var dir = Path.Combine(Path.GetTempPath(), "sattle-tlive-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(Path.Combine(dir, "live"));
        try
        {
            var recording = new Recording(Path.Combine(dir, "live", "stream.ndjson"));
            var ro = Ro with { };
            using var h = SpaceHost.OpenDurable(new InMemoryGraphStore(), files, Options(0) with { });
            var counts = LiveInput.Run(h, new Scripted(arrival, idle), ro, CancellationToken.None, recording, flushEvery: TimeSpan.FromHours(1));
            var live = h.StateDigest();
            // LV1: every envelope once, in the order it arrived; duplicates dropped, records that are no envelopes rejected
            var seen = new HashSet<string>(StringComparer.Ordinal);
            var expected = arrival.Where(a => known.Contains(a) && seen.Add(a)).ToList();
            Assert.Equal(expected, recording.Lines);
            Assert.Equal(expected.Count, counts.Consumed);
            Assert.Equal(expected.Select(Payload), CaptureReader.Read(dir).Select(e => e.Payload.GetRawText()));      // and the recording is read in that order, not in capture-time order
            Assert.True(counts.Duplicates > 0 && counts.Rejected > 0, $"duplicates {counts.Duplicates}, rejected {counts.Rejected}");
            // LV2, LV3: the replay of the recording ends in the live digest (both close windows at the lateness the program declares)
            string Replayed()
            {
                var cat = new Catalog(Repo.Projections); Assert.DoesNotContain(cat.Load(files, updatePins: true).Diagnostics, d => d.IsError);
                var space = cat.Spaces.Keys.Single();
                using var engine = new Engine(cat, space, new EngineOptions { Tenant = "lab" });
                new Replay(engine, cat.Spaces[space], AdapterRegistry.Create(cat.Spaces[space], cat), ro).Run(dir);
                return engine.StateDigest();
            }
            Assert.Equal(live, Replayed());
        }
        finally { Directory.Delete(dir, true); }
    }

    /// <summary>T-LIVE on the recording of `serve --live` (Proposition 10.7, premise LV1): a kill cuts the write of the last envelope in half, after the journal took it. Opening the recording counts only whole lines and cuts the torn one away; the next run appends that envelope again, whole, from the journal, and goes on. The recording then holds every envelope once, in arrival order, and its replay ends in the live digest.</summary>
    [Theory]
    [InlineData(1, 0)] [InlineData(4, 8)]
    public void The_file_recording_does_not_count_a_torn_last_line_and_its_replay_reproduces_the_live_run(int seed, int distance)
    {
        var envelopes = Arrival(EstateTests.EstateDir, seed, distance);
        var arrival = new List<string>(envelopes);
        arrival.Insert(arrival.Count / 3, arrival[0]);                                                  // delivered again
        var dir = Path.Combine(Path.GetTempPath(), "sattle-tlive-file-" + Guid.NewGuid().ToString("N"));
        var path = Path.Combine(dir, "live", "stream.ndjson");
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        try
        {
            var files = Files;
            using var h = SpaceHost.OpenDurable(new InMemoryGraphStore(), files, Options(0));
            var first = arrival.Take(arrival.Count / 2).ToList();
            using (var recording = new FileRecording(path)) LiveInput.Run(h, new Scripted(first, []), Ro, CancellationToken.None, recording, flushEvery: TimeSpan.FromHours(1));
            var whole = File.ReadAllLines(path);
            // the kill: the last line is cut in half and loses its end of line
            var text = File.ReadAllText(path);
            var lastStart = text.LastIndexOf('\n', text.Length - 2) + 1;
            File.WriteAllText(path, text[..(lastStart + (text.Length - 1 - lastStart) / 2)]);
            using (var recording = new FileRecording(path))
            {
                Assert.Equal(whole.Length - 1, recording.Count);
                var counts = LiveInput.Run(h, new Scripted(arrival, []), Ro, CancellationToken.None, recording, flushEvery: TimeSpan.FromHours(1));
                Assert.True(counts.Duplicates > 0, "the second run reads the first half again");
            }
            var seen = new HashSet<string>(StringComparer.Ordinal);
            Assert.Equal(arrival.Where(a => seen.Add(a)).ToList(), File.ReadAllLines(path));
            var cat = new Catalog(Repo.Projections); Assert.DoesNotContain(cat.Load(files, updatePins: true).Diagnostics, d => d.IsError);
            var space = cat.Spaces.Keys.Single();
            using var engine = new Engine(cat, space, new EngineOptions { Tenant = "lab" });
            new Replay(engine, cat.Spaces[space], AdapterRegistry.Create(cat.Spaces[space], cat), Ro with { FlushAtEnd = false }).Run(dir);
            Assert.Equal(h.StateDigest(), engine.StateDigest());
        }
        finally { Directory.Delete(dir, true); }
    }

    sealed class Killed : Exception;

    /// <summary>The first 80 envelopes of the estate: enough for a kill at the second, the 26th and the 61st envelope, and short enough for three runs per case.</summary>
    static readonly Lazy<IReadOnlyList<string>> First = new(() => Arrival(EstateTests.EstateDir, seed: 2, distance: 4).Take(80).ToList());
    static readonly Lazy<string> WholeOfFirst = new(() =>
    {
        using var h = SpaceHost.OpenDurable(new InMemoryGraphStore(), Files, Options(0));
        LiveInput.Run(h, new FakeSource(First.Value), Ro, CancellationToken.None, flushEvery: TimeSpan.FromHours(1));
        return h.StateDigest();
    });

    public static IEnumerable<object[]> Points() =>
        from step in new[] { "received", "journaled", "recorded", "processed" }
        from k in new[] { 2, 25, 60 }
        select new object[] { step, k };

    /// <summary>A live run is killed at each step between receiving an envelope and having recorded and processed it, at several envelopes, and started again. The order is receive, journal, record, process. After the next start the space is in the state of a run that was never killed, and the recording holds exactly the envelopes of the space, each once, in order.</summary>
    [Theory, MemberData(nameof(Points))]
    public void A_kill_at_any_step_of_any_envelope_leaves_a_state_and_a_recording_that_the_next_start_makes_whole(string step, int k)
    {
        var events = First.Value; Assert.True(events.Count > k + 3);
        var store = new InMemoryGraphStore(); var recording = new Recording();
        using (var h = SpaceHost.OpenDurable(store, Files, Options(0)))
        {
            int journaled = 0, got = 0;
            h.LiveStep = s => { if (s == "journaled") journaled++; if (s == step && journaled - 1 == k) throw new Killed(); };
            Assert.Throws<Killed>(() => LiveInput.Run(h, new FakeSource(events), Ro, CancellationToken.None, recording, TimeSpan.FromHours(1), received: _ => { if (++got - 1 == k && step == "received") throw new Killed(); }));
        }
        using var r = RestartTests.Reopen(store, Options(0));
        LiveInput.Run(r, new FakeSource(events), Ro, CancellationToken.None, recording, TimeSpan.FromHours(1));
        Assert.Equal(WholeOfFirst.Value, r.StateDigest());
        Assert.Equal(events, recording.Lines);                                                     // every envelope once, in order
        Assert.Equal(events.Count, r.LiveEnvelopeTexts().Count);
        // a second kill-free restart changes nothing
        using var again = RestartTests.Reopen(store, Options(0));
        LiveInput.Run(again, new FakeSource(events), Ro, CancellationToken.None, recording, TimeSpan.FromHours(1));
        Assert.Equal(WholeOfFirst.Value, again.StateDigest());
        Assert.Equal(events, recording.Lines);
    }

    [Fact]
    public void A_recording_that_lost_its_last_envelopes_to_a_kill_is_completed_from_the_journal_before_the_source_is_read()
    {
        var events = First.Value.Take(30).ToList(); var store = new InMemoryGraphStore(); var recording = new Recording();
        using (var h = SpaceHost.OpenDurable(store, Files, Options(0))) LiveInput.Run(h, new FakeSource(events), Ro, CancellationToken.None, recording, TimeSpan.FromHours(1));
        recording.Lines.RemoveRange(25, 5);                                                         // the file lost its last five lines
        using var r = RestartTests.Reopen(store, Options(0));
        LiveInput.Run(r, new FakeSource(events), Ro, CancellationToken.None, recording, TimeSpan.FromHours(1));
        Assert.Equal(events, recording.Lines);
    }
}
