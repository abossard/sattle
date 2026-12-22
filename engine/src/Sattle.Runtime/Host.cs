using System.Diagnostics;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Nodes;
using System.Threading.Channels;
using Sattle.Core;
using Sattle.Language;

namespace Sattle.Runtime;

/// <summary>A protocol-level failure with a typed code and an HTTP status (PROTOCOL.md).</summary>
public sealed class HostError(string code, string message, int status = 422, JsonObject? extra = null) : Exception(message)
{
    public string Code { get; } = code;
    public int Status { get; } = status;
    public JsonObject Extra { get; } = extra ?? [];
    internal Exception? ActivationException { get; init; }
    public JsonNode ToJson()
    {
        var e = new JsonObject { ["code"] = Code, ["message"] = Message };
        foreach (var kv in Extra) e[kv.Key] = kv.Value?.DeepClone();
        return new JsonObject { ["error"] = e };
    }
}

public sealed record HostOptions
{
    public string Tenant { get; init; } = "lab";
    public string? SpaceName { get; init; }
    /// <summary>Reads the projections that are written in another language than a module's text, in definition files of their own (one source per language, `ProjectionSources` for several). Every catalog the host builds uses it: at the start, for a definition commit, for a draft, and at a restart. Without one, a definition file that is no module text is an error of the load.</summary>
    public IProjectionSource? Projections { get; init; }
    public long InputRowCap { get; init; } = 40_000_000;
    public Func<string, IGraphStore> StoreFactory { get; init; } = _ => new HeadOnlyGraphStore();
    /// <summary>Journal entries between two seals (a seal is a snapshot of the whole state; a restart loads the latest one and replays only the entries after it). 0 takes none.</summary>
    public long SealEvery { get; init; }
    /// <summary>Use the latest seal when there is one (default). Off: the journal is replayed from its first entry (to measure what a seal saves).</summary>
    public bool UseSeal { get; init; } = true;
    /// <summary>Replay the whole journal from its first entry and check everything that can be checked: every recomputed commit against the stored log, and the state at the position of the latest seal against that seal's digest. A seal is not used (it is only checked). Slower, and it reads the entries a seal lets a restart skip.</summary>
    public bool VerifyJournal { get; init; }
    /// <summary>How many patches per graph the host keeps to serve `/patches` and older revisions (0 keeps all). Older revisions answer `Gap` (410) with the first revision still available; the head and every revision number are unaffected.</summary>
    public int RetainPatches { get; init; } = 2_000;
    /// <summary>How many events of the ordered stream the host keeps for subscribers that resume by `seq`. A subscriber that resumes before the oldest gets `gap` and snapshots.</summary>
    public int RetainEvents { get; init; } = 20_000;
}

public sealed class Subscription
{
    public IReadOnlySet<string>? Graphs { get; init; }
    public bool Drafts { get; init; }
    public bool Evidence { get; init; }
    public Channel<string> Messages { get; } = Channel.CreateUnbounded<string>();
    public bool Closed;
}

/// <summary>What is served of one graph: its patches, and beside each the engine's logical time when it was committed (0 before the first advance).</summary>
sealed class Served
{
    public List<Patch> History = []; public List<long> Times = []; public List<long> Cuts = []; public long Dropped; public long Offset; public long Head => Dropped + History.Count; public long FirstWindow = long.MinValue;
    public void Add(Patch p, long time, long cut) { History.Add(p); Times.Add(time); Cuts.Add(cut); }
    public void DropOldest(int n)
    {
        History.RemoveRange(0, n);
        Times.RemoveRange(0, n);
        Cuts.RemoveRange(0, Cuts.Count - History.Count - 1);
        Dropped += n;
    }
}
/// <summary>What an engine takes, as a value: a batch of rows, an advance of logical time, the progress of a source, a loss. A journal entry of these kinds is one; an envelope of a live source gives several.</summary>
public abstract record EngineInput
{
    public sealed record Rows(string Source, Batch Batch, long Seq) : EngineInput;
    public sealed record Group(Rows[] Members, long? Clock) : EngineInput;
    public sealed record Advance(long Lambda, long Seq) : EngineInput;
    public sealed record Progress(string Source, long Until, long Seq) : EngineInput;
    public sealed record Receipt(string Body) : EngineInput;
    public sealed record Coverage(string Source, long From, long Until) : EngineInput;
    public sealed record Loss(long Time, long Count, string Reason, string? Source = null, long? Until = null) : EngineInput;

    public long RowCount => this switch { Rows r => r.Batch.Rows, Group g => g.Members.Sum(r => (long)r.Batch.Rows), _ => 0 };

    /// <summary>The batches of an input that no engine takes no longer keep the interner from freeing.</summary>
    internal void Release(Interner interner)
    {
        if (this is Rows r) interner.Release(r.Batch);
        else if (this is Group g) foreach (var member in g.Members) interner.Release(member.Batch);
    }

    public void ApplyTo(IEngineInput engine)
    {
        switch (this)
        {
            case Group g: engine.IngestGroup(g); break;
            case Rows r: engine.Ingest(r.Source, r.Batch, r.Seq); break;
            case Advance a: engine.Advance(a.Lambda, a.Seq); break;
            case Progress g: engine.Progress(g.Source, g.Until, g.Seq); break;
            case Coverage v: engine.Coverage(v.Source, v.From, v.Until); break;
            case Loss l: engine.RecordLoss(l.Time, l.Count, l.Reason, l.Source, l.Until); break;
        }
    }

    /// <summary>The engine input that an entry is, null for an entry of another kind.</summary>
    internal static EngineInput? Of(Entry entry) => entry switch
    {
        Entry.Group g => g.Input,
        Entry.Rows r => new Rows(r.Source, r.Batch, r.Seq),
        Entry.Advance a => new Advance(a.Lambda, a.Seq),
        Entry.Progress g => new Progress(g.Source, g.Until, g.Seq),
        Entry.Coverage v => new Coverage(v.Source, v.From, v.Until),
        Entry.Loss l => new Loss(l.Time, l.Count, l.Reason, l.Source, l.Until),
        Entry.Receipt r => new Receipt(r.Body),
        _ => null,
    };

    /// <summary>The engine inputs that journal entries stand for, in order. An `InputRefused` comes before the entry that it is about. Rows, advances, progress and losses are inputs themselves. The envelopes of a live input are run again through `adapters` (a fresh set) with the options the live input was started with, and cut into batches where the recorded flushes cut them: what the live run did, done again. `layoutOf` and `interner` are those the rows are built with.</summary>
    public static IEnumerable<EngineInput> Derive(IEnumerable<Entry> entries, TypedSpace space, IReadOnlyList<ISourceAdapter> adapters, Func<string, Layout> layoutOf, Interner interner, bool wantsProgress)
    {
        var collected = new Collector(layoutOf, interner, wantsProgress); Replay? live = null; List<EngineInput> taken = []; var next = 0;
        void Read(Entry entry)
        {
            switch (entry)
            {
                case Entry.AdapterState state: adapters.OfType<RecordAdapter>().Single().Restore(state.Records); break;
                case Entry.LiveStart start: live = new Replay(collected, space, adapters, start.Options); break;
                case Entry.Envelope e: { using var env = CaptureReader.Journaled(e.Body, "live:" + e.Source); live!.Process(env, pace: false); break; }
                case Entry.Skipped { Invalid: true }: live!.InvalidEnvelope(); break;
                case Entry.Flush: live!.FlushPending(); break;
                case Entry.Finish: live?.Complete(); break;
                default: if (Of(entry) is { } input) collected.Add(input); break;
            }
        }
        try
        {
            foreach (var entry in entries)
            {
                if (entry is Entry.InputRefused refusal) { collected.Refuse(refusal); continue; }
                try { Read(entry); }
                catch (OverflowException) { }       // the live run refused this input
                for (taken = collected.Take(), next = 0; next < taken.Count; next++) yield return taken[next];
            }
        }
        finally
        {
            // what was derived and is not applied: the input in hand when the reader stopped (a row limit, a failure), the ones not given yet, and the rows the live run had not flushed either. Their batches no longer keep the interner from freeing.
            foreach (var input in taken.Skip(next).Concat(collected.Take())) input.Release(interner);
            live?.DropPending();
            foreach (var adapter in adapters.OfType<RecordAdapter>()) adapter.Dispose();
        }
    }

    /// <summary>An engine input that keeps what it is given.</summary>
    sealed class Collector(Func<string, Layout> layoutOf, Interner interner, bool wantsProgress) : IEngineInput
    {
        List<EngineInput> got = []; readonly EntryInputs inputs = new();
        public List<EngineInput> Take() { var taken = got; got = []; inputs.EndEntry(); return taken; }
        public void Refuse(Entry.InputRefused entry) => inputs.Refuse(entry);
        public void Add(EngineInput input) { inputs.Give(input, interner); got.Add(input); }
        public Interner Interner => interner;
        public Layout RowLayout(string source) => layoutOf(source);
        public bool WantsProgress => wantsProgress;
        public void IngestGroup(Group group) => Add(group);
        public void Ingest(string source, Batch rows, long seq) => Add(new Rows(source, rows, seq));
        public void Advance(long lambdaNs, long seq) => Add(new Advance(lambdaNs, seq));
        public void Progress(string source, long untilNs, long seq) => Add(new Progress(source, untilNs, seq));
        public void Receipt(string body) => Add(new Receipt(body));
        public void Coverage(string source, long fromNs, long untilNs) => Add(new Coverage(source, fromNs, untilNs));
        public void RecordLoss(long timeNs, long count, string reason = "sourceLoss", string? source = null, long? untilNs = null) => Add(new Loss(timeNs, count, reason, source, untilNs));
    }
}

/// <summary>What opening a space did on a store that already had its journal: whether a seal was loaded and at which entry, how many entries were replayed after it, how many revisions came from the seal and how many were recomputed and compared with the stored log, whether the state at the seal's entry was checked (`VerifyJournal`), why a seal was not used, and the times.</summary>
public sealed record Restart(bool FromSeal, long SealPosition, long EntriesReplayed, long SealedRevisions, long Recomputed, long Verified, bool SealChecked, string? SealRefusal, long SealLoadMilliseconds, long TailMilliseconds);

/// <summary>The running space as a service: catalog and engine under one lock, served history per graph, definition edits with re-activation, subscriptions. The HTTP layer is a thin skin over this class.</summary>
public sealed partial class SpaceHost : IEngineInput, IDisposable
{
    /// <summary>Where a host is in its life. `Replaying`: it reads its journal back; nothing is written to the journal, no seal is taken, and each commit the engine makes is compared with the stored one. `Running`: what enters is written to the journal first. `Finished`: as `Running`, and the recorded input has ended.</summary>
    enum Phase { Replaying, Running, Finished }

    public object Gate { get; } = new();
    readonly HostOptions options;
    readonly Interner interner = new();
    readonly Dictionary<string, (string Path, string Text)> sources = new(StringComparer.Ordinal);
    /// <summary>The definition files that are no module text (projections in files of their own), as they were given. They go wherever the module texts go: into every catalog, the journal header and a seal.</summary>
    readonly List<SourceFile> others = [];
    /// <summary>Every definition file of the space: the module texts as they are now, and the other files.</summary>
    public List<SourceFile> DefinitionFiles() { lock (Gate) return [.. sources.Values.Select(f => new SourceFile(f.Path, f.Text)), .. others]; }
    /// <summary>A definition file is named by its module (a module text) or by its file name (a projection file that the catalog's source reads). Without a source every name is a module's.</summary>
    bool IsFileName(string name) => options.Projections?.Language(name) is not null;
    /// <summary>The module texts of a map of definition files.</summary>
    IEnumerable<KeyValuePair<string, string>> ModuleTexts(IReadOnlyDictionary<string, string?> texts) => texts.Where(kv => !IsFileName(kv.Key)).Select(kv => KeyValuePair.Create(kv.Key, kv.Value!));
    /// <summary>A name from a request is a plain name: it never reaches a path outside the definitions folder.</summary>
    static void CheckNames(IEnumerable<string> names)
    {
        foreach (var n in names)
            if (n.Length == 0 || Path.GetFileName(n) != n || n is "." or "..") throw new HostError("BadName", $"'{n}' is no module or file name", 400);
    }
    /// <summary>The other files with the given texts in place of the ones of the same name, the new ones added, and those whose text is null left out (removed).</summary>
    List<SourceFile> OthersWith(IReadOnlyDictionary<string, string?> texts, IReadOnlyList<SourceFile>? from = null)
    {
        from ??= others;
        var res = from.Where(f => !texts.TryGetValue(Path.GetFileName(f.Path), out var t) || t is not null).Select(f => texts.TryGetValue(Path.GetFileName(f.Path), out var t) ? new SourceFile(f.Path, t!) : f).ToList();
        foreach (var (n, t) in texts.Where(kv => IsFileName(kv.Key) && kv.Value is not null && !from.Any(f => Path.GetFileName(f.Path) == kv.Key))) res.Add(new SourceFile(DefinitionsDir is null ? n : Path.Combine(DefinitionsDir, n), t!));
        return res;
    }
    readonly Dictionary<string, Served> served = new(StringComparer.Ordinal);
    readonly List<Patch> catalogHistory = [];
    /// <summary>The text of each definition document (a module or a projection file) from the catalog revision on that set it; null when the document was removed. A release of a module is restored from these texts.</summary>
    readonly List<(long Revision, string Module, string Document, string? Text)> documents = [];
    /// <summary>The engine inputs so far, for a space without a journal and up to the row cap. A space with a journal keeps none: the journal holds them, and a copy in memory would grow with the input.</summary>
    List<EngineInput>? kept;
    /// <summary>The adapter and row type of each source name, one table per activation since the journal began (0: its header). An input in the journal names its source as the table of its activation does; kept inputs are renamed at each activation and name the sources of the space now.</summary>
    readonly List<Dictionary<string, SourceIdentity>> bindings = [];
    readonly record struct SourceIdentity(string Adapter, string RowTypeId);
    sealed class RetainedInputMappingException(string message) : Exception(message);
    readonly List<Subscription> subs = [];
    long inputRows, fed, cutNumber;
    readonly EntryInputs inputs = new();
    readonly List<(long Cut, long Inputs, long Catalog, string Text)> evidence = [];
    readonly IDurableStore? durable; IJournalStore? journal => durable; Phase phase = Phase.Running; int generation, activeGeneration; long journalPos, lastSealPosition; readonly List<DurableView> views = [];
    readonly DurableKeyMappings? durableKeys;
    // live input: the envelopes themselves are journaled (the adapters rebuild their state from them), with the position of the source they came from
    Replay? live; string? liveOptions;
    /// <summary>The replay of a capture that feeds this host (`RunCapture`): its counts are part of the state of the input.</summary>
    Replay? capture;
    bool incompleteCapture;
    readonly Dictionary<string, string> sourcePositions = new(StringComparer.Ordinal);
    readonly Queue<string> liveKeyOrder = []; readonly HashSet<string> liveKeys = new(StringComparer.Ordinal);
    internal const int LiveKeyWindow = 20_000;
    long lastTimeEvent; long lambdaSeen;
    string spaceId = "";
    CanvasExport export = null!, catalogExport = null!;

    /// <summary>Identifies this host instance (a run): resources addressed by a revision are immutable within it only.</summary>
    public string Instance { get; } = Guid.NewGuid().ToString("N");
    /// <summary>Changes whenever the content of a head resource may have changed in this run.</summary>
    public string Stamp => $"{Instance}:{mutations}:{Seq}:{CatalogRevision}";
    long mutations;
    public Catalog Catalog { get; private set; } = null!;
    public Engine Engine { get; private set; } = null!;
    public TypedSpace Space => Catalog.Spaces[spaceId];
    public IReadOnlyList<ISourceAdapter> Adapters { get; private set; } = [];
    /// <summary>"live" once a live input was started, else "replay".</summary>
    public string Mode => live is null ? "replay" : "live";
    /// <summary>What opening this space did, when its store already had a journal; null for a space that was started new.</summary>
    public Restart? Restart { get; private set; }
    /// <summary>The recorded input has ended.</summary>
    public bool Done => phase == Phase.Finished;
    public long InputRows => inputRows;
    public long CatalogRevision => catalogHistory.Count;
    public Interner Interner => interner;
    public Func<JsonObject>? LiveStatus { get; set; }
    public string? DefinitionsDir { get; set; }
    public bool WriteDefinitions { get; set; }

    /// <summary>A loaded and checked catalog with the source text after pin repair. Hosts never mutate a catalog (a commit builds a new one), so one instance can seed many hosts.</summary>
    public sealed record LoadedDefinitions(Catalog Catalog, IReadOnlyDictionary<string, string> FixedText);

    public static LoadedDefinitions LoadDefinitions(IReadOnlyList<SourceFile> files, IProjectionSource? projections = null)
    {
        var cat = new Catalog(projections);
        var res = cat.Load(files, updatePins: true);
        if (res.HasErrors) throw new InvalidOperationException(string.Join("\n", res.Diagnostics));
        return new LoadedDefinitions(cat, Catalog.ApplyPinFixes(files, res.PinFixes, projections));
    }

    public SpaceHost(IReadOnlyList<SourceFile> files, HostOptions options) : this(files, options, LoadDefinitions(files, options.Projections)) { }

    public SpaceHost(IReadOnlyList<SourceFile> files, HostOptions options, LoadedDefinitions loaded) : this(files, options, loaded, null, Phase.Running, 0, 0, null, null) { }

    /// <summary>`texts`: the text table of the seal this host will take its state from. The plans are compiled against it, so a text they name has the number it had when the seal was taken.</summary>
    SpaceHost(IReadOnlyList<SourceFile> files, HostOptions options, LoadedDefinitions loaded, IDurableStore? durable, Phase phase, int generation, int activeGeneration, IReadOnlyList<string?>? texts, IReadOnlyList<DurableGraphKeyMapping>? persistedKeys)
    {
        this.options = options;
        if (texts is not null) interner.ReplaceAll(texts);
        this.durable = durable; this.phase = phase; this.generation = generation; this.activeGeneration = activeGeneration;
        kept = durable is null ? [] : null;
        var cat = loaded.Catalog; var fixedText = loaded.FixedText;
        foreach (var m in cat.Modules.Values.Where(m => m.Name != Ids.KernelModule)) sources[m.Name] = (m.File, fixedText.TryGetValue(m.File, out var ft) ? ft : files.First(f => f.Path == m.File).Text);
        others.AddRange(files.Where(f => !sources.Values.Any(m => m.Path == f.Path)));
        spaceId = options.SpaceName is { } sn ? cat.Spaces.Keys.First(k => Ids.Name(k) == sn) : cat.Spaces.Keys.First();
        Catalog = cat;
        if (durable is not null)
        {
            durableKeys = new DurableKeyMappings(options.Tenant);
            durableKeys.Restore(persistedKeys ?? []);
            durableKeys.Restore(durableKeys.Plan(durable, cat.Spaces[spaceId].Graphs.Select(g => g.Name), activeGeneration));
        }
        Adapters = AdapterRegistry.Create(cat.Spaces[spaceId], cat);
        var bad = AdapterRegistry.Verify(cat, cat.Spaces[spaceId], Adapters);
        if (bad.Count > 0) throw new InvalidOperationException(string.Join("\n", bad));
        catalogHistory.AddRange(cat.Log.Commits.Select(c => c.Patch));
        bindings.Add(BindingsOf(cat.Spaces[spaceId]));
        RecordDocuments(0, [.. sources.Keys, .. others.Select(f => Path.GetFileName(f.Path))]);
        Engine = NewEngine(cat);
        Rebuild();
        HookEngine();
    }

    EngineOptions EngineOpts(int gen) => new() { Tenant = options.Tenant, StoreFactory = durable is null ? options.StoreFactory : _ => { var v = new DurableView(durable, gen, () => phase == Phase.Replaying, durableKeys!); views.Add(v); return v; } };

    Engine NewEngine(Catalog cat) => new(cat, spaceId, EngineOpts(activeGeneration), interner);

    /// <summary>Writes an entry to the journal, unless the journal is being read back.</summary>
    void Append(Entry entry) { if (journal is not null && phase != Phase.Replaying) { journal.JournalAppend(entry.Text(interner)); journalPos++; } }

    /// <summary>The one way an input enters: the entry is written to the journal, then applied. `journaled` runs between the two. An engine input that fails is refused before it is written. A restart applies the entries it reads without writing them.</summary>
    void Accept(Entry entry, Action? journaled = null)
    {
        lock (Gate)
        {
            if (EngineInput.Of(entry) is { } input) Engine.Validate(input);
            Append(entry);
            journaled?.Invoke();
            Apply(entry);
            MaybeSeal();
        }
    }

    /// <summary>The phase after an entry.</summary>
    static Phase Next(Phase phase, Entry entry) => entry is Entry.Finish && phase == Phase.Running ? Phase.Finished : phase;

    /// <summary>What an entry does to the space. A definition commit is not applied here: its checks come before its entry is written (`CommitTexts`).</summary>
    void Apply(Entry entry)
    {
        try { Do(entry); }
        finally { inputs.EndEntry(); }
    }

    void Do(Entry entry)
    {
        if (EngineInput.Of(entry) is { } input) { Feed(input); return; }
        switch (entry)
        {
            case Entry.Finish: live?.Complete(); phase = Next(phase, entry); mutations++; Publish(new JsonObject { ["type"] = "end" }, null); break;
            case Entry.Capture c: incompleteCapture = c.Open; break;
            case Entry.AdapterState state: Adapters.OfType<RecordAdapter>().Single().Restore(state.Records); break;
            case Entry.LiveStart start: live = new Replay(new Derived(this), Space, Adapters, start.Options, Gate); liveOptions = Entry.OptionsText(start.Options); break;
            case Entry.Envelope e: LiveApply(e.Source, e.Body, e.After); break;
            case Entry.Skipped p:
                sourcePositions[p.Source] = p.After;
                if (p.Invalid) live!.InvalidEnvelope();
                break;
            case Entry.Flush: live!.FlushPending(); break;
            case Entry.SequenceStep: Seq++; break;
            case Entry.CommitRefused or Entry.InputRefused: break;
            default: throw new InvalidOperationException("the entry " + entry.GetType().Name + " cannot be applied here");
        }
    }

    /// <summary>An engine input reaches the engine. When the engine refuses it, the journal says so after the entry that gave it. A restart that finds a new refusal writes it too, when the entry is the last one.</summary>
    void Feed(EngineInput input)
    {
        try { inputs.Give(input, interner); Take(input); }
        catch (OverflowException)
        {
            var refusal = new Entry.InputRefused(inputs.Given);
            if (phase != Phase.Replaying) Append(refusal);
            else if (Engine.Stopped && journalPos == journal!.JournalCount) journal.JournalAppend(refusal.Text(interner));
            throw;
        }
    }

    /// <summary>An engine input is counted, kept for a later re-activation while the inputs fit, and applied. The rows an envelope gives come here directly; they are no journal entries, the envelope is.</summary>
    void Take(EngineInput input)
    {
        Engine.Validate(input);
        ReleaseLineage();
        mutations++; fed++;
        inputRows += input.RowCount;
        if (kept is not null)
        {
            kept.Add(input);
            if (input is EngineInput.Rows r) interner.Escape(r.Batch);
            if (input is EngineInput.Group g) foreach (var member in g.Members) interner.Escape(member.Batch);
            if (inputRows > options.InputRowCap) kept = null;
        }
        if (input is EngineInput.Group { Clock: { } clock }) lambdaSeen = Math.Max(lambdaSeen, clock);
        if (input is EngineInput.Advance a) lambdaSeen = Math.Max(lambdaSeen, a.Lambda);     // before the engine runs: the revisions an advance commits are at its time
        input.ApplyTo(Engine);
        RecordCut(input);
        if (input is EngineInput.Rows or EngineInput.Group or EngineInput.Advance) Tick();
    }

    /// <summary>The engine inputs so far, in order: what a definition is activated on again. From memory while they are there, else from the journal.</summary>
    IEnumerable<EngineInput> Inputs()
    {
        if (kept is not null) return kept;
        if (journal is null) throw new HostError("InputsNotRetained", "the inputs of this space are beyond the row cap and it has no journal to read them from; activating a changed definition needs a restart", 422);
        return EngineInput.Derive(JournalInputs(), Space, AdapterRegistry.Create(Space, Catalog), RowLayout, interner, WantsProgress);
    }

    /// <summary>The journal's entries up to now, with the source of each row and progress entry named as the space names it now. A commit the next entry refuses activated nothing. The refusal of an input comes before its entry here.</summary>
    IEnumerable<Entry> JournalInputs()
    {
        var activation = 0; string? held = null;
        foreach (var read in journal!.JournalRead(0).Take((int)Math.Min(journalPos, int.MaxValue)).Skip(1).Append(null))
        {
            if (read is not null && Entry.KindOf(read) == 'R') { yield return Entry.Parse(read, RowLayout, interner); continue; }
            var text = held; held = read;
            if (text is null) continue;
            var at = activation;
            var entry = Entry.Parse(text, source => RowLayout(SourceNow(at, source, "row")), interner);
            switch (entry)
            {
                case Entry.Commit: activation++; break;
                case Entry.CommitRefused: activation--; break;
                case Entry.Group g:
                    entry = new Entry.Group(g.Input with { Members = [.. g.Input.Members.Select(m => m with { Source = SourceNow(at, m.Source, "row") })] });
                    break;
                case Entry.Rows r: entry = r with { Source = SourceNow(at, r.Source, "row") }; break;
                case Entry.Coverage v: entry = v with { Source = SourceNow(at, v.Source, "coverage") }; break;
                case Entry.Loss { Source: { } source } l: entry = l with { Source = SourceNow(at, source, "loss") }; break;
                case Entry.Progress p: entry = p with { Source = SourceNow(at, p.Source, "progress") }; break;
            }
            yield return entry;
        }
    }

    static Dictionary<string, SourceIdentity> BindingsOf(TypedSpace space) => space.Sources.ToDictionary(s => s.Name, IdentityOf, StringComparer.Ordinal);

    static SourceIdentity IdentityOf(TSource source) => new(source.Adapter, source.RowTypeId);

    /// <summary>The name the space has now for the source that `activation` named `source`: the one source with the same adapter and row type.</summary>
    string SourceNow(int activation, string source, string kind)
    {
        if (activation >= bindings.Count - 1) return source;
        if (!bindings[activation].TryGetValue(source, out var identity))
            throw new RetainedInputMappingException($"retained {kind} input names unknown source '{source}'; its adapter and row type cannot be recovered");
        var matches = Space.Sources.Where(s => IdentityOf(s) == identity).Take(2).ToArray();
        if (matches.Length != 1)
            throw new RetainedInputMappingException($"retained {kind} input from source '{source}' (adapter '{identity.Adapter}', row type '{Ids.Name(identity.RowTypeId)}') has {(matches.Length == 0 ? "no" : "more than one")} current source with the same adapter and row type");
        return matches[0].Name;
    }

    EngineInput MapInput(EngineInput input, TypedSpace candidate)
    {
        if (input is EngineInput.Group group)
            return group with { Members = [.. group.Members.Select(m => (EngineInput.Rows)MapInput(m, candidate))] };
        string source = input switch { EngineInput.Rows r => r.Source, EngineInput.Progress p => p.Source, EngineInput.Coverage v => v.Source, EngineInput.Loss l => l.Source ?? "", _ => "" };
        if (source.Length == 0) return input;
        var kind = input is EngineInput.Rows ? "row" : "progress";
        var identity = Space.Sources.FirstOrDefault(s => s.Name == source) is { } bound ? IdentityOf(bound)
            : throw new RetainedInputMappingException($"retained {kind} input names unknown source '{source}'; its adapter and row type cannot be recovered");
        var matches = candidate.Sources.Where(s => IdentityOf(s) == identity).Take(2).ToArray();
        if (matches.Length == 0)
            throw new RetainedInputMappingException($"retained {kind} input from source '{source}' (adapter '{identity.Adapter}', row type '{Ids.Name(identity.RowTypeId)}') has no candidate source with the same adapter and row type");
        if (matches.Length > 1)
            throw new RetainedInputMappingException($"retained {kind} input from source '{source}' maps to several candidate sources with adapter '{identity.Adapter}' and row type '{Ids.Name(identity.RowTypeId)}'");
        var name = matches[0].Name;
        if (name == source) return input;
        return input switch
        {
            EngineInput.Rows r => new EngineInput.Rows(name, r.Batch, r.Seq),
            EngineInput.Progress p => p with { Source = name },
            EngineInput.Coverage v => v with { Source = name },
            EngineInput.Loss l => l with { Source = name },
            _ => throw new InvalidOperationException(),
        };
    }

    /// <summary>A fresh engine for a candidate catalog, given every input so far, or as many as hold `rowLimit` rows. Used by a definition commit and by a preview.</summary>
    (Engine Engine, long Rows, bool Complete) Reactivate(Catalog candidate, string space, EngineOptions engineOptions, long rowLimit = long.MaxValue, long? inputLimit = null,
        Action<Engine, long, long>? observe = null)
    {
        var fresh = new Engine(candidate, space, engineOptions, interner) { ConfigurationRevision = CatalogRevision + 1 };
        try
        {
            long rows = 0, consumed = 0;
            observe?.Invoke(fresh, consumed, rows);
            foreach (var input in Inputs())
            {
                if (consumed == inputLimit) break;
                if (input.RowCount > rowLimit - rows) return (fresh, rows, false);
                consumed++;
                var mapped = MapInput(input, candidate.Spaces[space]);
                mapped.ApplyTo(fresh); rows += mapped.RowCount;
                observe?.Invoke(fresh, consumed, rows);
            }
            if (inputLimit is not null && consumed != inputLimit) throw new HostError("Gap", "The input history is incomplete.", 410);
            return (fresh, rows, true);
        }
        catch { fresh.Dispose(); throw; }
    }

    /// <summary>What the live input writes its rows to: the engine, through `Feed`.</summary>
    sealed class Derived(SpaceHost host) : IEngineInput
    {
        public Interner Interner => host.interner;
        public Layout RowLayout(string source) => host.RowLayout(source);
        public bool WantsProgress => host.WantsProgress;
        public void IngestGroup(EngineInput.Group group) => host.Feed(group);
        public void Ingest(string source, Batch rows, long seq) => host.Feed(new EngineInput.Rows(source, rows, seq));
        public void Advance(long lambdaNs, long seq) => host.Feed(new EngineInput.Advance(lambdaNs, seq));
        public void Progress(string source, long untilNs, long seq) => host.Feed(new EngineInput.Progress(source, untilNs, seq));
        public void Receipt(string body) => host.Feed(new EngineInput.Receipt(body));
        public void Coverage(string source, long fromNs, long untilNs) => host.Feed(new EngineInput.Coverage(source, fromNs, untilNs));
        public void RecordLoss(long timeNs, long count, string reason = "sourceLoss", string? source = null, long? untilNs = null) => host.Feed(new EngineInput.Loss(timeNs, count, reason, source, untilNs));
    }

    /// <summary>Opens a space on a durable store. A store without a journal starts a new one (the initial definitions are its first entry); a store with a journal is replayed, and the definitions come from the journal, not from disk. Replaying recomputes every commit and compares it with the stored one.</summary>
    public static SpaceHost OpenDurable(IDurableStore store, IReadOnlyList<SourceFile>? files, HostOptions options)
    {
        var host = Open(store, files, options);
        if (!host.Engine.Stopped) return host;
        host.Dispose();
        return Open(store, files, options);       // the journal now names the input that stopped the engine
    }

    static SpaceHost Open(IDurableStore store, IReadOnlyList<SourceFile>? files, HostOptions options)
    {
        IJournalStore j = store;
        if (j.JournalCount == 0)
        {
            var given = files ?? throw new ArgumentException("definitions are needed to start a new journal");
            var host = new SpaceHost(given, options, LoadDefinitions(given, options.Projections), store, Phase.Running, 0, 0, null, null);
            j.JournalAppend(new Entry.Header(options.Tenant, host.Space.Name, host.Mode, host.DefinitionFiles(), host.durableKeys!.Snapshot()).Text(host.interner));
            host.journalPos = 1;
            return host;
        }
        if (options.Projections is null && ((Entry.Header)Entry.Parse(j.JournalRead().First(), _ => throw new InvalidDataException("the journal does not start with its header"), new Interner())).Files
                .Select(f => Path.GetFileName(f.Path)).ToList() is { Count: > 0 } held)
            throw new InvalidOperationException($"nothing reads the store's definition files ({string.Join(", ", held)}) without a projection source: open it with the projection source it was written with");
        string? refusal = null;
        if (options.UseSeal && !options.VerifyJournal && j.SealLatest() is { } seal)
        {
            var fromSeal = TryRestoreFromSeal(j, store, options, seal, out var rejected);
            if (fromSeal is not null) return fromSeal;
            refusal = $"the seal at journal entry {seal.Position} was not used: {rejected}; replaying the whole journal";
            Console.Error.WriteLine(refusal);
        }
        var entries = j.JournalRead().ToList();
        var h = (Entry.Header)Entry.Parse(entries[0], _ => throw new InvalidDataException("the journal does not start with its header"), new Interner());
        var restored = new SpaceHost(h.Files, options with { Tenant = h.Tenant, SpaceName = h.Space }, LoadDefinitions(h.Files, options.Projections), store, Phase.Replaying, 0, 0, null, h.Keys);
        restored.journalPos = 1;
        var check = options.VerifyJournal ? j.SealLatest() : null;
        var sw = System.Diagnostics.Stopwatch.StartNew();
        string? digest = null;
        if (check is not null)
        {
            try { digest = CheckSeal(j, check)["digest"]!.GetValue<string>(); }
            catch (Exception ex) when (ex is InvalidDataException or System.Text.Json.JsonException or InvalidOperationException or NullReferenceException)
            {
                refusal = ex.Message;
            }
        }
        var (recomputed, verified, sealChecked) = restored.Recover(entries.Skip(1), Phase.Running, check?.Position ?? 0, digest);
        restored.Restart = new Restart(false, check?.Position ?? 0, entries.Count - 1, 0, recomputed, verified, sealChecked, refusal, 0, sw.ElapsedMilliseconds);
        return restored;
    }

    /// <summary>The journal entry of the latest seal, taken or loaded.</summary>
    public long SealPosition => lastSealPosition;
    public int SealsTaken { get; private set; }
    public long LastSealBytes { get; private set; }
    public long SealMilliseconds { get; private set; }

    /// <summary>Feeds the space a capture through the adapters of the host (a served replay), under the lock that request handlers intern under.</summary>
    public ReplayStats RunCapture(string dir, ReplayOptions options) => NewCapture(options).Run(dir);
    /// <summary>The same for files of plain rows.</summary>
    public ReplayStats RunRows(IEnumerable<RowFile> files, ReplayOptions options) => NewCapture(options).Run(RowFile.Read(files, Catalog, Space));

    Replay NewCapture(ReplayOptions options)
    {
        var replay = new Replay(this, Space, Adapters, options, Gate);
        lock (Gate) capture = replay;
        return replay;
    }

    internal void CaptureBoundary(bool open)
    {
        if (journal is null) return;
        lock (Gate)
        {
            if (open) RequireCompleteCapture();
            else
                foreach (var adapter in Adapters.OfType<RecordAdapter>())
                    foreach (var records in adapter.Snapshot()) Append(new Entry.AdapterState(records));
            Accept(new Entry.Capture(open));
        }
    }

    void RequireCompleteCapture()
    {
        if (incompleteCapture)
            throw new HostError("IncompleteCapture", "Capture interrupted. Replay the original input into a new store before accepting more records.", 409);
    }

    // ---- live input ----

    /// <summary>Starts the live input of this space: envelopes handed to `LiveEnvelope` go through the adapters of the host. A host restored from a journal that has a live input has it already.</summary>
    public void StartLive(ReplayOptions o) { lock (Gate) { RequireCompleteCapture(); if (live is null) Accept(new Entry.LiveStart(o)); } }

    public bool LiveStarted => live is not null;

    /// <summary>Test hook: called after each step of one live envelope ("journaled", "recorded", "processed"); an exception thrown from it is a crash at that point.</summary>
    public Action<string>? LiveStep { get; set; }

    /// <summary>The texts of the live envelopes in the journal, in order (for rebuilding a recording that lost its last lines to a kill).</summary>
    public IReadOnlyList<string> LiveEnvelopeTexts()
    {
        lock (Gate)
        {
            var res = new List<string>();
            if (journal is null) return res;
            foreach (var body in journal.JournalRead(0))
                if (Entry.KindOf(body) == 'e') res.Add(((Entry.Envelope)Entry.Parse(body, RowLayout, interner)).Body);
            return res;
        }
    }

    /// <summary>The position of a source (an opaque JSON text the input defined) after the last envelope of it that this space has seen, or null.</summary>
    public string? SourcePosition(string source) { lock (Gate) return sourcePositions.GetValueOrDefault(source); }

    public enum LiveResult { Consumed, Duplicate, Rejected }

    /// <summary>The envelope `LiveEnvelope` parsed, for the apply of its own journal entry (`LiveApply`): one parse serves the duplicate check, the dedup window and the adapter. Null between envelopes and on a restart, which parses each journaled envelope once.</summary>
    Envelope? parsedLive;

    /// <summary>One envelope of a live source, with the position of the source after it. It is journaled before it is processed, together with its position, so a restart resumes after the last envelope the space has seen, and an envelope delivered twice (at least once delivery) is dropped by its key.</summary>
    public LiveResult LiveEnvelope(string source, string text, string position, Action<string>? record = null)
    {
        lock (Gate)
        {
            RequireCompleteCapture();
            if (live is null) throw new InvalidOperationException("the live input has not been started");
            using var env = CaptureReader.Parse(text, "live:" + source, 0);
            if (env is null || (!env.MultiRecord && env.Delivery is { } key && liveKeys.Contains(key) && !(Adapters.FirstOrDefault(x => x.Handles(env.Source)) is IRedelivery again && again.Counts(env))))
            {
                Accept(new Entry.Skipped(source, position, env is null));
                return env is null ? LiveResult.Rejected : LiveResult.Duplicate;
            }
            // the recording is written after the journal and before the engine: it never has an envelope the journal lacks, and a journaled one it lacks is added at the next start
            parsedLive = env;
            try { Accept(new Entry.Envelope(source, text, position), () => { LiveStep?.Invoke("journaled"); record?.Invoke(text); LiveStep?.Invoke("recorded"); }); }
            finally { parsedLive = null; }
            LiveStep?.Invoke("processed");
            return live.RejectedCurrent ? LiveResult.Rejected : live.Repeated ? LiveResult.Duplicate : LiveResult.Consumed;
        }
    }

    /// <summary>Sends the pending chunk to the engine. The flush is journaled, so a restart cuts the chunks where the live run did and the revisions are the same.</summary>
    public void LiveFlush() { lock (Gate) { if (live is not null && live.PendingRows > 0) Accept(new Entry.Flush()); } }

    void LiveApply(string source, string text, string position)
    {
        using var own = parsedLive is null ? CaptureReader.Journaled(text, "live:" + source) : null;
        var env = parsedLive ?? own!;
        sourcePositions[source] = position;
        live!.Process(env, pace: false);
        if (!live.RejectedCurrent && !env.MultiRecord && env.Delivery is { } key && liveKeys.Add(key))
        {
            liveKeyOrder.Enqueue(key);
            if (liveKeyOrder.Count > LiveKeyWindow) liveKeys.Remove(liveKeyOrder.Dequeue());
        }
    }

    // ---- seals ----

    /// <summary>The objects that hold the state of this host and its engine, for a snapshot. Live objects.</summary>
    sealed class HostState
    {
        public Engine.StateRoot Engine = null!;
        public Dictionary<string, Served> Served = null!;
        public List<(long Seq, string? GraphId, string Kind, string Text)> Ring = null!;
        public List<Patch> CatalogHistory = null!;
        public List<(long Revision, string Module, string Document, string? Text)> Documents = null!;
        public Dictionary<string, (string Path, string Text)> Sources = null!;
        public List<Dictionary<string, SourceIdentity>> Bindings = null!;
        public List<DurableGraphKeyMapping> DurableKeys = [];
        public List<(long Cut, long Inputs, long Catalog, string Text)> Evidence = null!;
        public long Fed, CutNumber;
        public long Seq, LambdaSeen, InputRows; public int Generation, ActiveGeneration; public bool Done, IncompleteCapture;
        public IReadOnlyList<ISourceAdapter> Adapters = null!; public Replay? Live; public Dictionary<string, string> SourcePositions = null!; public Queue<string> LiveKeyOrder = null!; public HashSet<string> LiveKeys = null!;
    }

    HostState StateRootOf() => new() { IncompleteCapture = incompleteCapture, Evidence = evidence, Fed = fed, CutNumber = cutNumber, Engine = Engine.StateRootOf(), Served = served, Ring = ring, CatalogHistory = catalogHistory, Documents = documents, Sources = sources, Bindings = bindings, DurableKeys = durableKeys?.Snapshot() ?? [], Seq = Seq, LambdaSeen = lambdaSeen, InputRows = inputRows, Generation = generation, ActiveGeneration = activeGeneration, Done = Done, Adapters = Adapters, Live = live, SourcePositions = sourcePositions, LiveKeyOrder = liveKeyOrder, LiveKeys = liveKeys };

    static string BuildId => typeof(SpaceHost).Assembly.ManifestModule.ModuleVersionId.ToString();

    /// <summary>The format of a seal's content. 2: windows of `mean` and `last` carry their pair, and sinks keep the support of windows written under more than one own id (Law 7.5 item 3). 3: the sink table. 4: tables with one index on the whole key. 5: the text table has free slots. 6: a Series keeps the windows of the elements with a row only, in a sorted list. 7: a join keeps a key part that is a column once, with 4-byte codes. 8: a group stores integers and codes as themselves, and text and decimal keys as 4-byte codes. 9: a served revision keeps its commit time. 10: a Series keeps no windows (it reads them from the store), and the store keeps a series as its starts and values, without input ids. 11: a sink keeps the kinds of its elements and the touched ones as bitmaps. 12: lineage rows keep handles in 4 bytes, -1 for absent, with no absent bits. 13: a sink keeps the endpoints of a relationship only where its graph does not hold it. 14: a sink keeps an element whose one row is a create its graph holds as its sink and weight. 15: the joins of a graph keep an input they share as one table, with one table of decimal codes. 16: a traverse stores a column of codes in 4 bytes, -1 when absent. 17: a column grows in segments of 4,096 entries. 18: a column of 8 bytes and the weight of a row take 4 bytes per entry until a value needs 8. 19: the rows of an `arg_max` or `arg_min` are reached through their key, and a table with no key columns has no index. 20: a key row keeps no emitted flag and no count accumulator. 21: a row for an element of `ones` that leaves its graph unchanged goes to its weight, and the sink keeps the graph the last flush wrote to check it. 22: a series keeps a window start in 4 bytes and a value in 8 until one needs more. 23: a Series keeps the oldest window start it wrote. 24: a join on the start rows of a traverse below it runs before the walk, as `<join>.starts`. 25: a threshold keeps the windows of a key in a sorted list. 26: it retains the window that established the emitted state. 27: silence and resumption evidence derive from the ordered supported windows. 28: the adapter and row type of each source name, per activation, and seals distinguish the last consumed activation generation from the active engine's. 29: durable graph-key mappings are restored before the engine is built. 33: the state counts the copies that the weights of its rows add. A seal of another format is refused with both versions named, and the journal is replayed.</summary>
    public const int SealFormat = 33;

    static string PrefixDigest(IJournalStore store, long position)
    {
        using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        long count = 0;
        foreach (var entry in store.JournalRead())
        {
            hash.AppendData(Encoding.UTF8.GetBytes(entry));
            hash.AppendData("\n"u8);
            if (++count == position) break;
        }
        if (position <= 0 || count != position) throw new InvalidDataException("The journal does not contain the sealed prefix.");
        return Convert.ToHexString(hash.GetHashAndReset());
    }

    static JsonNode CheckSeal(IJournalStore store, SealRecord seal)
    {
        var m = JsonNode.Parse(seal.Meta) ?? throw new InvalidDataException("Missing seal metadata.");
        var format = m["format"]?.GetValue<int>() ?? 1;
        if (format != SealFormat) throw new InvalidDataException($"seal format {format}, this build reads seal format {SealFormat}");
        if (m["build"]?.GetValue<string>() != BuildId || m["kernel"]?.GetValue<string>() != Kernel.CompiledDigest)
            throw new InvalidDataException("written by another build");
        if (m["position"]?.GetValue<long>() != seal.Position || m["prefix"]?.GetValue<string>() != PrefixDigest(store, seal.Position))
            throw new InvalidDataException("The seal does not match the journal prefix.");
        if (m["data"]?.GetValue<string>() != Convert.ToHexString(SHA256.HashData(seal.Data)))
            throw new InvalidDataException("The seal data do not match the recorded digest.");
        return m;
    }

    long skippedSealPosition;
    void MaybeSeal() { if (options.SealEvery > 0 && journal is not null && phase != Phase.Replaying && journalPos - Math.Max(lastSealPosition, skippedSealPosition) >= options.SealEvery) Seal(); }

    /// <summary>Takes a seal now: the state after the journal entries so far, stored with the journal. Called by the host every `SealEvery` entries.</summary>
    public void Seal()
    {
        lock (Gate)
        {
            if (journal is null || phase == Phase.Replaying || Engine.Stopped) return;
            if (Adapters.OfType<RecordAdapter>().Any(a => !a.CanSeal))
            {
                skippedSealPosition = journalPos;
                return;
            }
            var sw = System.Diagnostics.Stopwatch.StartNew();
            var data = StateSnapshot.Save(StateRootOf());
            var meta = new JsonObject
            {
                ["data"] = Convert.ToHexString(SHA256.HashData(data)), ["prefix"] = PrefixDigest(journal, journalPos),
                ["position"] = journalPos, ["format"] = SealFormat, ["build"] = BuildId, ["kernel"] = Kernel.CompiledDigest, ["digest"] = Engine.StateDigest(), ["catalogDigest"] = Catalog.Graph.Digest(), ["generation"] = generation, ["activeGeneration"] = activeGeneration,
                ["tenant"] = options.Tenant, ["space"] = Space.Name, ["mode"] = Mode, ["seq"] = Seq,
                ["live"] = liveOptions,
                ["sources"] = Entry.FilesText(DefinitionFiles()),
                ["keys"] = DurableGraphKeyMapping.Json(durableKeys?.Snapshot() ?? []),
                ["heads"] = new JsonObject(Engine.Graphs.Select(g => KeyValuePair.Create(g.Name, (JsonNode?)g.Head))),
            }.ToJsonString();
            journal.SealPut(journalPos, meta, data);
            skippedSealPosition = 0;
            lastSealPosition = journalPos; SealsTaken++; LastSealBytes = data.Length; SealMilliseconds += sw.ElapsedMilliseconds;
        }
    }

    /// <summary>Loads the latest seal into a host built from the definitions the seal names, checks the state digest and the catalog digest against the seal, and replays the journal after it. Null (and a reason) when the seal cannot be used: another build wrote it, the definitions no longer give the same catalog, a digest differs. The journal is the truth; a refused seal costs time, not correctness.</summary>
    static SpaceHost? TryRestoreFromSeal(IJournalStore j, IDurableStore store, HostOptions options, SealRecord seal, out string? rejected)
    {
        rejected = null; SpaceHost? host = null;
        try
        {
            var m = CheckSeal(j, seal);
            var files = Entry.ParseFiles(m["sources"]!);
            var sw = System.Diagnostics.Stopwatch.StartNew();
            var snapshot = StateSnapshot.Open(seal.Data);
            var loadMs = sw.ElapsedMilliseconds;
            var generation = m["generation"]!.GetValue<int>();
            var activeGeneration = m["activeGeneration"]!.GetValue<int>();
            var durableKeys = DurableGraphKeyMapping.Parse(m["keys"]) ?? throw new InvalidDataException("the seal has no durable graph key mappings");
            host = new SpaceHost(files, options with { Tenant = m["tenant"]!.GetValue<string>(), SpaceName = m["space"]!.GetValue<string>() }, LoadDefinitions(files, options.Projections), store, Phase.Replaying, generation, activeGeneration, snapshot.Texts, durableKeys);
            if (host.Catalog.Graph.Digest() != m["catalogDigest"]!.GetValue<string>()) { rejected = "the definitions give another catalog than the one sealed"; host.Dispose(); return null; }
            if (m["live"]?.GetValue<string>() is { } liveJson) host.Apply(new Entry.LiveStart(Entry.ParseOptions(liveJson)));
            var root = host.StateRootOf();
            sw.Restart();
            StateSnapshot.Load(snapshot, root);
            loadMs += sw.ElapsedMilliseconds;
            if (root.Generation != generation || root.ActiveGeneration != activeGeneration)
            {
                rejected = $"the snapshot generations {root.Generation}/{root.ActiveGeneration} differ from the seal generations {generation}/{activeGeneration}";
                host.Dispose();
                return null;
            }
            if (!root.DurableKeys.SequenceEqual(durableKeys))
            {
                rejected = "the snapshot durable graph key mappings differ from the seal metadata";
                host.Dispose();
                return null;
            }
            host.Engine.AdoptState(root.Engine);
            host.Engine.ConfigurationRevision = host.CatalogRevision;
            host.incompleteCapture = root.IncompleteCapture;
            host.fed = root.Fed; host.cutNumber = root.CutNumber;
            host.Seq = root.Seq; host.lambdaSeen = root.LambdaSeen; host.inputRows = root.InputRows; host.generation = root.Generation; host.activeGeneration = root.ActiveGeneration;
            if (host.Engine.StateDigest() != m["digest"]!.GetValue<string>()) { rejected = "the restored state digest differs from the sealed one"; host.Dispose(); return null; }
            var sealedRevisions = host.Engine.Graphs.Sum(g => g.Head);
            host.kept = null; host.lastSealPosition = seal.Position; host.journalPos = seal.Position;
            var tail = j.JournalRead(seal.Position).ToList();
            sw.Restart();
            var (recomputed, verified, _) = host.Recover(tail, root.Done ? Phase.Finished : Phase.Running, 0, null);
            host.Restart = new Restart(true, seal.Position, tail.Count, sealedRevisions, recomputed, verified, false, null, loadMs, sw.ElapsedMilliseconds);
            return host;
        }
        catch (Exception e) when (e is InvalidDataException or System.Text.Json.JsonException or KeyNotFoundException or InvalidCastException or ArgumentException or IOException or TypeLoadException or NullReferenceException or InvalidOperationException)
        {
            rejected = e.GetType().Name + ": " + e.Message; host?.Dispose(); return null;
        }
    }

    /// <summary>What a restart loaded and what it recomputed, in words.</summary>
    public string RestoreSummary() => Restart is not { } r ? "started new" : r.FromSeal
        ? $"loaded from the seal at journal entry {r.SealPosition}: state digest and catalog digest checked against the seal; {r.SealedRevisions:N0} revisions of {Engine.Graphs.Count} graphs came from the seal and were not recomputed; replayed the {r.EntriesReplayed:N0} entries after it and recomputed {r.Recomputed:N0} revisions, each compared with the stored log; the {r.SealPosition:N0} entries through the seal were hashed (--verify-journal replays and checks them)"
        : $"replayed all {r.EntriesReplayed + 1:N0} journal entries and recomputed {r.Recomputed:N0} revisions of {Engine.Graphs.Count} graphs, each compared with the stored log" + (r.SealChecked ? $"; the state at the seal (entry {r.SealPosition}) equals the seal's digest" : "");

    /// <summary>Applies the entries read back from the journal, then leaves `Replaying` for `then` (or `Finished`, if the entries end the input). With `verifyDigest`: the state after entry `verifyAt` must have that digest. Returns the revisions recomputed and compared with the stored log, the sum of the heads, and whether the digest was checked.</summary>
    (long Recomputed, long Verified, bool SealChecked) Recover(IEnumerable<string> entries, Phase then, long verifyAt, string? verifyDigest)
    {
        var sealChecked = false;
        try
        {
            var all = entries.ToList();
            for (var i = 0; i < all.Count; i++)
            {
                journalPos++;
                var entry = Entry.Parse(all[i], RowLayout, interner);
                var terminalRefused = false;
                if (entry is Entry.Commit c)
                {
                    var failedBefore = i + 1 < all.Count && Entry.KindOf(all[i + 1]) == 'x';   // the attempt was refused in the live run too and consumed its generation
                    if (failedBefore)
                    {
                        var failedGeneration = generation + 1;
                        var failedKeys = c.Keys;
                        if (failedKeys is null)
                        {
                            var failedCatalog = Candidate(c.Texts, out var failedResult, out _);
                            var failedSpace = failedCatalog.Spaces.Keys.FirstOrDefault(k => Ids.Name(k) == Space.Name);
                            if (failedResult.HasErrors || failedSpace is null) throw new InvalidDataException("a refused definition commit cannot be loaded during journal recovery");
                            failedKeys = durableKeys!.Plan(durable!, failedCatalog.Spaces[failedSpace].Graphs.Select(g => g.Name), failedGeneration);
                        }
                        durableKeys!.Restore(failedKeys);
                        generation++;
                    }
                    else
                    {
                        try { CommitTexts(c.Texts, c.Expected, c.Keys); }
                        catch (HostError e) when (i == all.Count - 1 && e.ActivationException is RetainedInputMappingException)
                        {
                            journal!.JournalAppend(new Entry.CommitRefused().Text(interner));
                            terminalRefused = true;
                        }
                    }
                }
                else
                {
                    for (var next = i + 1; next < all.Count && Entry.KindOf(all[next]) == 'R'; next++) inputs.Refuse((Entry.InputRefused)Entry.Parse(all[next], RowLayout, interner));
                    try { Apply(entry); }
                    catch (OverflowException) { }       // the live run refused an input of this entry too
                }
                then = Next(then, entry);
                if (verifyDigest is not null && journalPos == verifyAt)
                {
                    var now = Engine.StateDigest();
                    if (now != verifyDigest) throw new InvalidOperationException($"the journal up to entry {verifyAt} reproduces state {now}, the seal at that entry says {verifyDigest}");
                    sealChecked = true;
                }
                if (terminalRefused) journalPos++;
            }
        }
        finally { phase = then; }
        if (Engine.Stopped) return (0, 0, false);
        var view = new DurableView(durable!, activeGeneration, () => false, durableKeys!);
        foreach (var g in Engine.Graphs)
            if (view.Head(new GraphKey(options.Tenant, g.Name)).Head is var stored && stored != g.Head)
                throw new InvalidOperationException($"the store has revision {stored} of {g.Name}, the journal reproduces {g.Head}");
        return (views.Sum(v => v.Verified), Engine.Graphs.Sum(g => g.Head), sealChecked);
    }

    void Rebuild()
    {
        export = new CanvasExport(Engine, Catalog);
        catalogExport = new CanvasExport(null!, Catalog, plain: true);
        foreach (var g in Engine.Graphs) if (!served.ContainsKey(g.Name)) served[g.Name] = new Served();
    }

    void HookEngine() => Engine.Committed += OnCommit;

    // ---- engine input ----
    public Layout RowLayout(string source) => Engine.RowLayout(source);

    public void IngestGroup(EngineInput.Group group) => Accept(new Entry.Group(group));
    public void Ingest(string source, Batch rows, long seq) => Accept(new Entry.Rows(source, seq, rows));
    public void Advance(long lambdaNs, long seq) => Accept(new Entry.Advance(lambdaNs, seq));
    public bool WantsProgress => Engine.WantsProgress;
    public void Progress(string source, long untilNs, long seq) => Accept(new Entry.Progress(source, untilNs, seq));
    public void Receipt(string body) => Accept(new Entry.Receipt(body));
    public void Coverage(string source, long fromNs, long untilNs) => Accept(new Entry.Coverage(source, fromNs, untilNs));
    public void RecordLoss(long timeNs, long count, string reason = "sourceLoss", string? source = null, long? untilNs = null) => Accept(new Entry.Loss(timeNs, count, reason, source, untilNs));
    public void Finish() => Accept(new Entry.Finish());

    void Tick()
    {
        var now = Stopwatch.GetTimestamp();
        if ((now - lastTimeEvent) * 1.0 / Stopwatch.Frequency < 1) return;
        lastTimeEvent = now;
        Publish(new JsonObject { ["type"] = "time", ["logicalTime"] = lambdaSeen == 0 ? null : Norm.Instant(lambdaSeen), ["rows"] = inputRows.ToString(CultureInfo.InvariantCulture) }, null);
    }

    // ---- commit events ----
    void OnCommit(CommitEvent e)
    {
        var sg = served[e.GraphId];
        if (e.Patch is not null)
        {
            var p = new Patch(e.GraphId, e.Patch.From + sg.Offset, e.Patch.To + sg.Offset, e.Patch.Edits, e.Patch.Cause);
            sg.Add(p, lambdaSeen, cutNumber + 1); Trim(sg);
            Publish(new JsonObject { ["type"] = "patch", ["graph"] = e.GraphId, ["patch"] = export.Patch(p), ["time"] = TimeJson(lambdaSeen) }, e.GraphId, windows: false);
        }
        // Def. 6.4: a conflict is reported with the commit it appeared, changed or ended in
        if (e.Conflicts.Count > 0)
            Publish(new JsonObject
            {
                ["type"] = "conflicts", ["graph"] = e.GraphId,
                ["conflicts"] = new JsonArray([.. e.Conflicts.Select(c => (JsonNode)new JsonObject
                {
                    ["kind"] = c.Kind, ["element"] = c.Element, ["property"] = c.Property is null ? null : export.PropNameOf(c.Property), ["windowStart"] = c.WindowStart is { } ws ? Norm.Instant(ws) : null,
                    ["values"] = new JsonArray([.. c.Values.Select(v => (JsonNode)v)]),
                })]),
            }, e.GraphId);
        if (e.Windows.Count > 0)
            foreach (var grp in e.Windows.GroupBy(c => (c.Key.WindowStart, c.Key.Prop)))
                Publish(new JsonObject { ["type"] = "windows", ["graph"] = e.GraphId, ["batch"] = WindowBatch(e.GraphId, grp.Key.WindowStart, grp.Key.Prop, grp.Where(c => c.New is not null).Select(c => (c.Key.Element, c.New!.Value)), grp.Where(c => c.New is null).Select(c => c.Key.Element)) }, e.GraphId, windows: true);
    }

    /// <summary>Drops the oldest patches of a graph when the retained ones are 10 percent over the declared retention (in one cut, not one at a time).</summary>
    void Trim(Served sg)
    {
        var cap = options.RetainPatches;
        if (cap <= 0 || sg.History.Count <= cap + cap / 10) return;
        sg.DropOldest(sg.History.Count - cap);
    }

    /// <summary>One window of one property: the elements with a (new) value, and under `removed` the elements whose window was retracted.</summary>
    JsonNode WindowBatch(string graphId, long ws, int prop, IEnumerable<(int Element, decimal Value)> items, IEnumerable<int>? removed = null)
    {
        var gone = (removed ?? []).Select(interner.Get).ToList();
        var sg = served[graphId];
        if (sg.FirstWindow == long.MinValue || ws < sg.FirstWindow) sg.FirstWindow = ws;
        var list = items.ToList();
        var propId = interner.Get(prop);
        var period = Period(graphId, propId);
        var ids = list.Select(i => interner.Get(i.Element)).ToList();
        var batch = new JsonObject
        {
            ["graph"] = graphId, ["tick"] = (ws - sg.FirstWindow) / Math.Max(period, 1) + 1, ["t"] = (ws - sg.FirstWindow) / 1e9, ["windowStart"] = Norm.Instant(ws),
            ["target"] = ids.Concat(gone).FirstOrDefault()?.StartsWith("r:", StringComparison.Ordinal) == true ? "edge" : "node", ["property"] = export.PropNameOf(propId),
            ["ids"] = new JsonArray([.. ids.Select(i => (JsonNode)i)]), ["values"] = new JsonArray([.. list.Select(i => (JsonNode)(double)i.Value)]),
        };
        if (gone.Count > 0) batch["removed"] = new JsonArray([.. gone.Select(i => (JsonNode)i)]);
        return batch;
    }

    long Period(string graphId, string propId) => Catalog.OntologyOf(Engine.Graph(graphId).Typed.OutputModule).Props.TryGetValue(propId, out var p) ? p.Period : 60_000_000_000;

    // ---- subscriptions: one ordered event stream (PROTOCOL.md v3) ----
    readonly List<(long Seq, string? GraphId, string Kind, string Text)> ring = [];
    public long Seq { get; private set; }

    /// <summary>Appends an event to the ordered log and delivers it to matching subscriptions. Events of type time are delivered but not logged.</summary>
    void Publish(JsonNode msg, string? graphId, bool windows = false)
    {
        var kind = msg["type"]!.GetValue<string>();
        if (kind == "draft") Append(new Entry.SequenceStep());   // drafts are not stored; the sequence number they consumed is
        if (kind != "time") { msg["seq"] = (++Seq).ToString(CultureInfo.InvariantCulture); }
        var text = msg.ToJsonString();
        if (kind != "time") { ring.Add((Seq, graphId, kind, text)); if (options.RetainEvents > 0 && ring.Count > options.RetainEvents + options.RetainEvents / 10) ring.RemoveRange(0, ring.Count - options.RetainEvents); }
        foreach (var s in subs.ToList()) if (!s.Closed && Matches(s, graphId, kind)) Enqueue(s, text);
    }

    static bool Matches(Subscription s, string? graphId, string kind) =>
        kind is "time" or "end" || (kind == "draft" ? s.Drafts : graphId is null ? kind is "activation" : s.Graphs is null || s.Graphs.Contains(graphId));

    void Enqueue(Subscription s, string text)
    {
        if (s.Messages.Reader.Count >= 10_000)       // messages written and not yet read
        {
            s.Closed = true; s.Messages.Writer.TryWrite(new JsonObject { ["type"] = "error", ["code"] = "SlowConsumer", ["message"] = "queue exceeded 10000 messages" }.ToJsonString()); s.Messages.Writer.TryComplete(); subs.Remove(s); return;
        }
        s.Messages.Writer.TryWrite(text);
    }
    public void Unsubscribe(Subscription s) { lock (Gate) { s.Closed = true; subs.Remove(s); s.Messages.Writer.TryComplete(); } }

    /// <summary>Snapshots (or the missed events after a sequence number), then live, in order and without gaps: registration and history read happen under one lock.</summary>
    public Subscription Subscribe(IReadOnlyCollection<string>? graphs, bool drafts, long? after, string? run = null)
    {
        lock (Gate)
        {
            var all = new[] { "catalog" }.Concat(Engine.Graphs.Select(g => g.Name)).ToList();
            foreach (var g in graphs ?? []) if (!all.Contains(g)) throw new HostError("UnknownGraph", $"no graph {g}", 404);
            var s = new Subscription { Evidence = run is not null, Graphs = graphs is null || graphs.Count == 0 ? null : new HashSet<string>(graphs), Drafts = drafts };
            var wanted = s.Graphs is null ? all : all.Where(s.Graphs.Contains).ToList();
            var changed = run is not null && run != Instance;
            if (!changed && after is > 0 && after > Seq) { Enqueue(s, new JsonObject { ["type"] = "error", ["code"] = "AheadOfHead" }.ToJsonString()); return s; }
            var covered = !changed && after is not null && after >= 0 && (ring.Count == 0 ? after >= Seq : ring[0].Seq <= after + 1);
            if (!covered)
            {
                if (after is >= 0) Enqueue(s, new JsonObject { ["type"] = "gap", ["firstSeq"] = (ring.Count == 0 ? Seq + 1 : ring[0].Seq).ToString(CultureInfo.InvariantCulture) }.ToJsonString());
                foreach (var g in wanted) Enqueue(s, new JsonObject { ["type"] = "snapshot", ["graph"] = g, ["seq"] = Seq.ToString(CultureInfo.InvariantCulture), ["snapshot"] = Snapshot(g, null) }.ToJsonString());
            }
            else foreach (var e in ring.Where(e => e.Seq > after && Matches(s, e.GraphId, e.Kind))) Enqueue(s, e.Text);
            subs.Add(s);
            return s;
        }
    }

    // ---- reads ----
    public long Head(string g) { lock (Gate) return HeadOf(g); }
    long HeadOf(string g) => g == "catalog" ? catalogHistory.Count : served.TryGetValue(g, out var s) ? s.Head : throw new HostError("UnknownGraph", $"no graph {g}", 404);
    IReadOnlyList<Patch> History(string g) => g == "catalog" ? catalogHistory : served.TryGetValue(g, out var s) ? s.History : throw new HostError("UnknownGraph", $"no graph {g}", 404);
    JsonNode PatchJson(string g, Patch p) => g == "catalog" ? catalogExport.Patch(p) : export.Patch(p);

    static string Rev(long r) => r.ToString(CultureInfo.InvariantCulture);

    public JsonNode SpaceInfo()
    {
        lock (Gate)
        {
            var graphs = new JsonArray
            {
                new JsonObject { ["id"] = "catalog", ["role"] = "catalog", ["head"] = Rev(catalogHistory.Count), ["ontology"] = Ids.KernelModule, ["inputs"] = new JsonArray(), ["direction"] = "readonly", ["editable"] = false, ["descriptor"] = catalogExport.CatalogDescriptor(catalogHistory.Count) },
            };
            foreach (var g in Engine.Graphs)
            {
                var graphInputs = g.Typed.Ports.Where(p => p.Kind == "graph").ToDictionary(p => p.Name, p => g.PortSources[p.Name]);
                var projectionFile = Catalog.FileOf.TryGetValue(g.Typed.Id, out var path) ? Path.GetFileName(path) : null;
                var rules = g.Typed.Rules;
                var dir = rules.Count == 0 ? "forward" : rules.All(r => r.Class == "readonly") ? "readonly" : rules.All(r => r.Class == "lens") ? "lens" : "mixed";
                graphs.Add(new JsonObject
                {
                    ["id"] = g.Name, ["role"] = g.IsMaster ? "master" : g.Ingests ? "input" : "projection", ["head"] = Rev(served[g.Name].Head), ["ontology"] = g.Typed.OutputModule,
                    ["inputs"] = new JsonArray([.. graphInputs.Values.Distinct().Select(v => (JsonNode)v)]),
                    ["inputPorts"] = new JsonObject(graphInputs.Select(kv => KeyValuePair.Create(kv.Key, (JsonNode?)kv.Value))),
                    ["projectionFile"] = projectionFile is not null && IsFileName(projectionFile) ? projectionFile : null,
                    ["direction"] = dir, ["editable"] = rules.Any(r => r.Class is "lens" or "bijective"), ["document"] = g.Typed.OutputModule == Documents.Module, ["description"] = export.DescriptionOf(g), ["dangling"] = Rev(g.State.Rels.Count(r => g.State.Entity(r.Source) is null || g.State.Entity(r.Target) is null)), ["danglingBy"] = DanglingBy(g), ["descriptor"] = export.Descriptor(g, served[g.Name].Head), ["projection"] = g.Typed.Name,
                });
            }
            var dropped = new JsonArray([.. ((this.live ?? capture)?.Stats.Dropped ?? new()).OrderBy(x => x.Key, StringComparer.Ordinal)
                .Select(x => (JsonNode)new JsonObject { ["adapter"] = x.Key[..x.Key.IndexOf('|')], ["rowType"] = x.Key[(x.Key.IndexOf('|') + 1)..], ["rows"] = Rev(x.Value) })]);
            var input = new JsonObject { ["mode"] = Mode, ["logicalTime"] = lambdaSeen == 0 ? null : Norm.Instant(lambdaSeen), ["rows"] = Rev(inputRows), ["dropped"] = dropped };
            if (skippedSealPosition > 0) input["sealSkippedAt"] = Rev(skippedSealPosition);
            if (LiveStatus?.Invoke() is { } live) foreach (var kv in live) input[kv.Key] = kv.Value?.DeepClone();
            return new JsonObject { ["run"] = Instance, ["space"] = Space.Name, ["protocol"] = "3", ["seq"] = Rev(Seq), ["catalogRevision"] = Rev(catalogHistory.Count), ["kernelDigest"] = Kernel.CompiledDigest, ["graphs"] = graphs, ["input"] = input };
        }
    }

    /// <summary>The liveness of the process and its store (the server serves it at its liveness route). The state digest, per graph its head and dig(G) from the same pass, and the counters of the run (`Engine.Counters`).</summary>
    public JsonNode Liveness()
    {
        lock (Gate)
        {
            var info = SpaceInfo();
            var (state, perGraph) = Engine.StateDigests();
            var digestOf = perGraph.ToDictionary(x => x.GraphId, x => x.Digest);
            var c = Engine.Counters();
            return new JsonObject
            {
                ["mode"] = Mode, ["done"] = Done, ["seq"] = Seq.ToString(CultureInfo.InvariantCulture), ["digest"] = state, ["catalogRevision"] = info["catalogRevision"]?.DeepClone(),
                ["graphs"] = new JsonArray([.. info["graphs"]!.AsArray().Select(g => g!["id"]!.GetValue<string>()).Select(name => (JsonNode)new JsonObject
                {
                    ["name"] = name, ["head"] = Rev(HeadOf(name)), ["digest"] = name == "catalog" ? Catalog.Graph.Digest() : digestOf[name],
                })]),
                ["lag"] = info["input"]!["lag"]?.DeepClone(),
                ["counters"] = new JsonObject
                {
                    ["identity"] = new JsonObject { ["minted"] = Rev(c.Minted), ["aliased"] = Rev(c.Aliased), ["merged"] = Rev(c.Merged), ["conflicts"] = Rev(c.Conflicts) },
                    ["lateRows"] = Rev(c.LateRows),
                    ["faults"] = new JsonObject { ["divisionByZero"] = Rev(c.DivisionByZero), ["overflow"] = Rev(c.Overflow), ["invalidParameter"] = Rev(c.InvalidParameter) },
                },
            };
        }
    }

    HostError Gap(string g, long first) => new("Gap", $"history of {g} before revision {first} is not available", 410, new JsonObject { ["graph"] = g, ["lastAvailable"] = Rev(first) });

    Graph StateAt(string g, long revision)
    {
        if (g != "catalog" && served.TryGetValue(g, out var sg) && sg.Dropped > 0)
        {
            if (revision < sg.Dropped) throw Gap(g, sg.Dropped);
            // the oldest patches are gone: walk back from the head state by the inverses of the patches after the revision
            var back = Engine.Graph(g).State.Clone();
            foreach (var p in Enumerable.Reverse(sg.History.Where(p => p.To > revision).ToList())) if (back.Apply(p.Inverse().Edits) is { } err) throw new InvalidOperationException(err);
            return back;
        }
        var gr = new Graph();
        foreach (var p in History(g).Where(p => p.To <= revision)) if (gr.Apply(p.Edits) is { } e) throw new InvalidOperationException(e);
        return gr;
    }

    /// <summary>The document of a document graph at a revision (default: head): Markdown, its digest, the revision and the blocks.</summary>
    public (string Markdown, string Digest, long Revision, JsonNode Json) Document(string g, long? revision)
    {
        lock (Gate)
        {
            var head = HeadOf(g);
            if (g == "catalog" || Engine.Graph(g).Typed.OutputModule != Documents.Module) throw new HostError("NotADocument", $"graph {g} does not have the {Documents.Module} ontology", 404);
            var r = revision ?? head;
            if (r < 0 || r > head) throw new HostError("UnknownRevision", $"head of {g} is {head}", 404);
            var blocks = Documents.BlocksOf(r == head ? Engine.Graph(g).State : StateAt(g, r));
            var md = Documents.Markdown(blocks); var digest = Documents.Digest(md);
            return (md, digest, r, Documents.Json(r, blocks, digest));
        }
    }

    long ReferenceCut(string g, long? revision, long? cut)
    {
        if (cut is { } selected)
        {
            CutAt(selected);
            if (selected == cutNumber && (revision ?? HeadOf(g)) == HeadOf(g)) return selected;
            var at = evidence.Count - (int)(cutNumber - selected) - 1;
            if (at < 0 || JsonNode.Parse(evidence[at].Text)!["revisions"]?[g]?.GetValue<string>() != Rev(revision ?? HeadOf(g)))
                throw new HostError("StaleRevision", "The revision does not belong to this cut.", 409);
            return selected;
        }
        if (revision is null or 0) return cutNumber;
        var s = served[g];
        var index = s.Cuts.Count - 1 - (s.Head - revision.Value);
        if (index < 0 || index >= s.Cuts.Count) throw new HostError("Gap", "The reference history is unavailable.", 410);
        return s.Cuts[(int)index];
    }

    (Engine Engine, Catalog Catalog) InspectAt(long cut)
    {
        var (inputs, revision) = CutAt(cut);
        var catalog = revision == CatalogRevision ? Catalog : CatalogAt(revision);
        var space = catalog.Spaces.Keys.Single(k => Ids.Name(k) == Space.Name);
        var restored = Reactivate(catalog, space, new EngineOptions { Tenant = options.Tenant }, inputLimit: inputs).Engine;
        return (restored, catalog);
    }

    JsonArray ReferenceItems(string g, Graph graph, long? revision, long? cut)
    {
        var selected = ReferenceCut(g, revision, cut);
        if (!graph.Rels.Any(r => graph.Entity(r.Source) is null || graph.Entity(r.Target) is null)) return [];
        var (view, catalog) = selected == cutNumber ? (Engine, Catalog) : InspectAt(selected);
        try
        {
            var reader = view == Engine ? export : new CanvasExport(view, catalog);
            return new JsonArray([.. reader.Unresolved(graph, view.Graph(g)).Select(x => x.ToJson(reader.TypeLabelOrNull))]);
        }
        finally { if (view != Engine) view.Dispose(); }
    }

    /// <summary>The references of a graph at a revision (default: head), alone and paged by id: `limit` entries after the id `after`. The same entries as `extent.references` of the snapshot.</summary>
    public JsonNode References(string g, long? revision, int limit = 1000, string? after = null, string? run = null, long? cut = null)
    {
        lock (Gate)
        {
            if (run is not null && run != Instance) throw new HostError("DifferentRun", "The run changed.", 409);
            var head = HeadOf(g);
            if (g == "catalog")
            {
                if (cut is { } c && CutAt(c).Catalog != (revision ?? head))
                    throw new HostError("StaleRevision", "The catalog revision does not belong to this cut.", 409);
                return new JsonObject { ["run"] = Instance, ["graph"] = g, ["revision"] = Rev(revision ?? head),
                    ["cut"] = cut is null ? null : Rev(cut.Value), ["references"] = new JsonArray(), ["count"] = "0", ["next"] = null };
            }
            var r = revision ?? head;
            if (r > head || r < 0) throw new HostError("UnknownRevision", $"graph {g} has head {head}", 404);
            var rt = Engine.Graph(g);
            var all = ReferenceItems(g, r == head ? rt.State : StateAt(g, r), revision, cut);
            var page = all.Where(x => after is null || string.CompareOrdinal(x!["id"]!["value"]!.ToString(), after) > 0).Take(Math.Clamp(limit, 1, int.MaxValue - 1) + 1).ToList();
            var more = page.Count > Math.Max(limit, 1);
            if (more) page.RemoveAt(page.Count - 1);
            return new JsonObject { ["run"] = Instance, ["graph"] = g, ["revision"] = Rev(r), ["cut"] = cut is null ? null : Rev(cut.Value),
                ["references"] = new JsonArray([.. page.Select(x => x!.DeepClone())]), ["count"] = Rev(all.Count),
                ["next"] = more ? page[^1]!["id"]!["value"]!.ToString() : null };
        }
    }

    public JsonNode Snapshot(string g, long? revision, bool references = true)
    {
        lock (Gate)
        {
            var head = HeadOf(g);
            var r = revision ?? head;
            if (r > head || r < 0) throw new HostError("UnknownRevision", $"graph {g} has head {head}", 404);
            if (g == "catalog") return catalogExport.SnapshotOf(r == head ? Catalog.Graph : StateAt(g, r), catalogExport.CatalogDescriptor(r));
            var rt = Engine.Graph(g);
            var graph = r == head ? rt.State : StateAt(g, r);
            var result = export.SnapshotOf(graph, export.Descriptor(rt, r));
            if (references) result["extent"]!["references"] = ReferenceItems(g, graph, revision, null);
            return result;
        }
    }

    public JsonNode Descriptor(string g) { lock (Gate) { return g == "catalog" ? catalogExport.CatalogDescriptor(catalogHistory.Count) : export.Descriptor(Engine.Graph(g), served[g].Head); } }
    public JsonNode Ontology(string g) { lock (Gate) { return g == "catalog" ? catalogExport.KernelOntology() : export.Ontology(Engine.Graph(g)); } }

    /// <summary>A logical time as served: an instant, or null before the first advance.</summary>
    static JsonNode? TimeJson(long t) => t == 0 ? null : Norm.Instant(t);

    /// <summary>The revisions of a graph after `after`, each with its commit time: the engine's logical time when the revision was committed. The catalog's revisions have none.</summary>
    public IReadOnlyList<JsonNode> Revisions(string g, long after, int limit = int.MaxValue)
    {
        lock (Gate)
        {
            HeadOf(g);
            if (g == "catalog") return [.. catalogHistory.Where(p => p.To > after).Take(limit).Select(p => (JsonNode)new JsonObject { ["revision"] = Rev(p.To), ["time"] = null })];
            var sg = served[g];
            if (after < sg.Dropped) throw Gap(g, sg.Dropped);
            return [.. sg.History.Select((p, i) => (p, i)).Where(x => x.p.To > after).Take(limit).Select(x => (JsonNode)new JsonObject { ["revision"] = Rev(x.p.To), ["time"] = TimeJson(sg.Times[x.i]) })];
        }
    }

    public IReadOnlyList<JsonNode> Patches(string g, long after, int limit = int.MaxValue)
    {
        lock (Gate)
        {
            HeadOf(g);
            if (g != "catalog" && served.TryGetValue(g, out var sg) && after < sg.Dropped) throw Gap(g, sg.Dropped);
            return [.. History(g).Where(p => p.To > after).Take(limit).Select(p => PatchJson(g, p))];
        }
    }

    /// <summary>The text of a definition file: a module document or a projection file, as it is.</summary>
    public string Definition(string name)
    {
        lock (Gate)
        {
            if (IsFileName(name)) return others.FirstOrDefault(f => Path.GetFileName(f.Path) == name)?.Text ?? throw new HostError("UnknownModule", $"no definition file {name}", 404);
            return sources.TryGetValue(name, out var source) ? source.Text : throw new HostError("UnknownModule", $"no module {name}", 404);
        }
    }
    /// <summary>The modules, each with its projections from files of their own: the projection (`module.name`), its file and the language the file is written in, so a client can pick the editor for it.</summary>
    public JsonNode Definitions() { lock (Gate) { return new JsonArray([.. Catalog.Modules.Values.Where(m => m.Name != Ids.KernelModule).Select(m => (JsonNode)new JsonObject { ["name"] = m.Name, ["version"] = m.Version, ["digest"] = m.Digest, ["revision"] = Rev(Catalog.Graph.Entity(m.ReleaseId)?.Props.Text(Ids.KProp("revision")) is { } r ? long.Parse(r, CultureInfo.InvariantCulture) : 0), ["projections"] = ProjectionFiles(m.Name) })]); } }
    JsonArray ProjectionFiles(string module) => new([.. Catalog.Projections.Keys.Where(p => Ids.ModuleOf(p) == module && Catalog.FileOf.TryGetValue(p, out var f) && IsFileName(Path.GetFileName(f))).Order(StringComparer.Ordinal)
        .Select(p => (JsonNode)new JsonObject { ["projection"] = module + "." + Ids.Name(p), ["file"] = Path.GetFileName(Catalog.FileOf[p]), ["language"] = options.Projections!.Language(Path.GetFileName(Catalog.FileOf[p])) })]);

    // ---- windows ----
    /// <summary>The relationships of a graph that name an endpoint it does not hold, by cause: relationship type, the end, the type of the missing entity and whether another graph holds it (`inOtherGraph`, with the graph) or no graph does (`absent`). Empty when every endpoint is in the graph.</summary>
    JsonArray DanglingBy(GraphRuntime g)
    {
        var rows = export.Unresolved(g).SelectMany(u => u.Uses.Select(x => (u, x))).GroupBy(t => (t.x.RelType, t.x.End, t.u.EntityType, t.u.State, t.u.GraphId))
            .OrderBy(t => t.Key.RelType, StringComparer.Ordinal).ThenBy(t => t.Key.End, StringComparer.Ordinal).ThenBy(t => t.Key.EntityType, StringComparer.Ordinal);
        return new JsonArray([.. rows.Select(t => (JsonNode)new JsonObject
        {
            ["relationshipType"] = t.Key.RelType, ["end"] = t.Key.End, ["entityType"] = t.Key.EntityType is null ? null : export.TypeLabel(t.Key.EntityType), ["state"] = t.Key.State, ["graph"] = t.Key.GraphId,
            ["relationships"] = Rev(t.Sum(x => x.x.N)), ["endpoints"] = Rev(t.Count()),
        })]);
    }

    public JsonNode Windows(string g, long? from, long? to, string? property, string? element, bool batches)
    {
        lock (Gate)
        {
            HeadOf(g);
            var rt = Engine.Graph(g);
            var view = Catalog.OntologyOf(rt.Typed.OutputModule);
            var dump = new List<(int Element, int Prop, long Ws, decimal Value)>();
            Engine.Windows.ScanGraph(rt.Key, (e, p, ws, v) => dump.Add((e, p, ws, v)), from ?? long.MinValue, to ?? long.MaxValue);
            dump.Sort();          // by element, property, window: the order of the ids in a batch
            var marks = Engine.Windows.PartialWindows(rt.Key);
            var partial = marks.Where(kv => (from is null || kv.Key >= from || kv.Value.Until > from) && (to is null || kv.Key < to)).OrderBy(kv => kv.Key).ToList();
            var gaps = new JsonArray([.. partial.Select(kv => (JsonNode)new JsonObject
                { ["windowStart"] = Norm.Instant(kv.Key), ["until"] = kv.Value.Until is { } end ? Norm.Instant(end) : null,
                  ["reason"] = kv.Value.Reason, ["count"] = Rev(kv.Value.Count) })]);
            if (property is not null) dump = [.. dump.Where(x => interner.Get(x.Prop) == property || export.PropNameOf(interner.Get(x.Prop)) == property)];
            if (element is not null) dump = [.. dump.Where(x => interner.Get(x.Element) == element)];
            if (batches)
            {
                var batchesAtCut = new JsonArray([.. dump.GroupBy(x => (x.Ws, x.Prop)).OrderBy(x => x.Key.Ws)
                    .ThenBy(x => interner.Get(x.Key.Prop), StringComparer.Ordinal)
                    .Select(x => WindowBatch(g, x.Key.Ws, x.Key.Prop, x.Select(y => (y.Element, y.Value))))]);
                if (gaps.Count != 0)
                {
                    if (batchesAtCut.Count == 0) batchesAtCut.Add(new JsonObject { ["graph"] = g, ["type"] = "coverage" });
                    batchesAtCut[0]!["partialWindows"] = gaps;
                }
                return batchesAtCut;
            }
            var reasons = partial.Select(x => x.Value.Reason).Distinct().Order(StringComparer.Ordinal).ToList();
            var starts = marks.Keys.Order().ToArray();
            var intervals = marks.Where(kv => kv.Value.Until is not null).ToArray();
            string PointCoverage(long start, long period)
            {
                var i = Array.BinarySearch(starts, start);
                if (i < 0) i = ~i;
                if (intervals.Length == 0 && (i == starts.Length || starts[i] >= (Int128)start + period)) return "Complete";
                var affected = new SortedSet<string>(StringComparer.Ordinal);
                foreach (var interval in intervals)
                    if (interval.Key < start && interval.Value.Until > start) affected.Add(interval.Value.Reason);
                for (; i < starts.Length && starts[i] < (Int128)start + period; i++) affected.Add(marks[starts[i]].Reason);
                return affected.Count == 0 ? "Complete" : $"Partial({string.Join(",", affected)})";
            }
            var series = dump.GroupBy(x => (x.Element, x.Prop)).OrderBy(x => interner.Get(x.Key.Element), StringComparer.Ordinal).ThenBy(x => interner.Get(x.Key.Prop), StringComparer.Ordinal).Select(x =>
            {
                var pid = interner.Get(x.Key.Prop); var period = view.Props.TryGetValue(pid, out var pi) ? pi.Period : 60_000_000_000;
                var pts = x.OrderBy(y => y.Ws).ToList();
                return (JsonNode)new JsonObject
                {
                    ["element"] = interner.Get(x.Key.Element), ["target"] = interner.Get(x.Key.Element).StartsWith("r:", StringComparison.Ordinal) ? "edge" : "node", ["property"] = export.PropNameOf(pid),
                    ["periodSeconds"] = period % 1_000_000_000 == 0 ? (JsonNode)(period / 1_000_000_000) : period / 1_000_000_000m,
                    ["coverageScope"] = "graphInterval",
                    ["completeness"] = reasons.Count == 0 ? "Complete" : $"Partial({string.Join(",", reasons)})",
                    ["points"] = new JsonArray([.. pts.Select(y => (JsonNode)new JsonObject { ["windowStart"] = Norm.Instant(y.Ws),
                        ["completeness"] = PointCoverage(y.Ws, period), ["value"] = (double)y.Value, ["valueText"] = Norm.Decimal(y.Value) })]),
                };
            });
            return new JsonObject
            {
                ["graph"] = g, ["from"] = from is null ? null : Norm.Instant(from.Value), ["to"] = to is null ? null : Norm.Instant(to.Value), ["series"] = new JsonArray([.. series]),
                // Def. 7.13: windows that ended at or before `retainedFrom` are no longer kept; a range that lies wholly before it is not an empty series but one that is not retained
                ["retainedFrom"] = Engine.Windows.RetainedFrom(rt.Key) is { } kept ? Norm.Instant(kept) : null, ["notRetained"] = Engine.Windows.RetainedFrom(rt.Key) is { } edge && to is { } end && end <= edge,
                ["partialWindows"] = gaps,
            };
        }
    }

    public JsonNode Meters(string g)
    {
        lock (Gate)
        {
            if (g == "catalog") return new JsonObject { ["meters"] = new JsonArray(), ["defaults"] = new JsonObject() };
            HeadOf(g);
            return export.MetersDocument(Engine.Graph(g));
        }
    }

    // ---- lineage ----
    (long Cut, Engine? Restored, LineageReader Reader)? lineageReader;

    void ReleaseLineage()
    {
        var restored = lineageReader?.Restored;
        lineageReader = null;
        restored?.Dispose();
    }

    LineageReader Lineages(long cut)
    {
        if (lineageReader is { } saved && saved.Cut == cut) return saved.Reader;
        ReleaseLineage();
        var restored = cut == cutNumber ? null : InspectAt(cut).Engine;
        var reader = new LineageReader(restored ?? Engine);
        lineageReader = (cut, restored, reader);
        return reader;
    }

    void RecordCut(EngineInput? input)
    {
        ReleaseLineage();
        var cut = new JsonObject
        {
            ["cut"] = Rev(++cutNumber), ["logicalTime"] = Engine.LogicalTime == long.MinValue ? null : Norm.Instant(Engine.LogicalTime),
            ["rows"] = Rev(inputRows), ["lateRows"] = Rev(Engine.Counters().LateRows), ["catalogRevision"] = Rev(CatalogRevision),
            ["input"] = input?.GetType().Name ?? "Activation", ["sequence"] = Rev(Seq),
            ["source"] = input switch { EngineInput.Rows r => r.Source, EngineInput.Loss l => l.Source,
                EngineInput.Progress p => p.Source, EngineInput.Coverage c => c.Source, _ => null },
            ["revisions"] = new JsonObject(Engine.Graphs.Select(g => KeyValuePair.Create(g.Name, (JsonNode?)Rev(HeadOf(g.Name))))),
            ["partialWindows"] = new JsonArray([.. Engine.Graphs.SelectMany(g => Engine.Windows.PartialWindows(g.Key)
                .OrderBy(x => x.Key).Select(x => (JsonNode)new JsonObject { ["graph"] = g.Name,
                    ["windowStart"] = Norm.Instant(x.Key), ["until"] = x.Value.Until is { } end ? Norm.Instant(end) : null,
                    ["count"] = Rev(x.Value.Count), ["reason"] = x.Value.Reason }))]),
        };
        if (input is EngineInput.Group group) cut["sources"] = new JsonArray([.. group.Members.Select(m => (JsonNode)m.Source)]);
        if (input is EngineInput.Receipt receipt)
        {
            var record = JsonNode.Parse(receipt.Body)!;
            cut["receipt"] = record;
            cut["source"] = record["source"]?.DeepClone();
        }
        if (input is EngineInput.Loss loss)
        {
            if (loss.Reason == "unlocatedInput") cut["timeKnown"] = false;
            else cut["time"] = Norm.Instant(loss.Time);
            if (loss.Until is { } until) cut["until"] = Norm.Instant(until);
            cut["reason"] = loss.Reason;
            cut["count"] = Rev(loss.Count);
        }
        if (input is EngineInput.Coverage coverage)
        {
            cut["from"] = Norm.Instant(coverage.From);
            cut["until"] = Norm.Instant(coverage.Until);
        }
        evidence.Add((cutNumber, fed, CatalogRevision, cut.ToJsonString()));
        if (options.RetainEvents > 0 && evidence.Count > options.RetainEvents + options.RetainEvents / 10)
            evidence.RemoveRange(0, evidence.Count - options.RetainEvents);
        if (subs.Count == 0) return;
        var text = new JsonObject { ["type"] = "evidence", ["run"] = Instance, ["evidence"] = cut }.ToJsonString();
        foreach (var sub in subs.Where(x => x.Evidence && !x.Closed).ToArray()) Enqueue(sub, text);
    }

    public JsonNode Evidence()
    {
        lock (Gate) return new JsonObject
        {
            ["run"] = Instance, ["complete"] = !incompleteCapture && evidence.Count == cutNumber, ["incompleteCapture"] = incompleteCapture,
            ["cuts"] = new JsonArray([.. evidence.Select(x => JsonNode.Parse(x.Text))]),
        };
    }

    (long Inputs, long Catalog) CutAt(long cut)
    {
        if (cut == cutNumber) return (fed, CatalogRevision);
        var i = evidence.Count - (cutNumber - cut) - 1;
        if (cut < 1 || i < 0 || i >= evidence.Count) throw new HostError("Gap", "The evidence cut is not available.", 410);
        var record = evidence[(int)i];
        return (record.Inputs, record.Catalog);
    }

    public JsonNode Lineage(string g, string element, int limit = LineageReader.DefaultLimit, string? after = null, string? run = null, long? cut = null) =>
        ReadLineage(g, element, limit, after, run, cut, false);

    public JsonNode LineageReverse(string g, string element, int limit = LineageReader.DefaultLimit, string? after = null, string? run = null, long? cut = null) =>
        ReadLineage(g, element, limit, after, run, cut, true);

    JsonNode ReadLineage(string g, string element, int limit, string? after, string? run, long? requested, bool reverse)
    {
        lock (Gate)
        {
            if (g == "catalog") throw new HostError("NoLineage", "the catalog has no lineage", 404);
            if (run is not null && run != Instance) throw new HostError("DifferentRun", "The run changed.", 409);
            var cut = requested ?? cutNumber;
            var prefix = $"{Instance}:{cut}:{reverse}:{g.Length}:{g}:{element.Length}:{element}:";
            if (after is not null && !after.StartsWith(prefix, StringComparison.Ordinal))
                throw new HostError("StaleCursor", "The selection changed. Read the first page again.", 409);
            var cursor = after?[prefix.Length..];
            var (_, revision) = CutAt(cut);
            var reader = Lineages(cut);
            var result = reverse ? reader.Reverse(g, element, limit, cursor) : reader.Forward(g, element, limit, cursor);
            if (result["next"] is { } next) result["next"] = prefix + next.GetValue<string>();
            if (run is not null || requested is not null)
            {
                result["run"] = Instance;
                result["cut"] = Rev(cut);
                result["catalogRevision"] = Rev(revision);
            }
            return result;
        }
    }

    // ---- definitions ----
    (string Path, string Text)[] SourceList(IReadOnlyDictionary<string, string?> texts, IReadOnlyDictionary<string, string>? baseModules)
    {
        var list = sources.Where(kv => baseModules is null || baseModules.ContainsKey(kv.Key))
            .ToDictionary(kv => kv.Key, kv => kv.Value);
        foreach (var (module, text) in ModuleTexts(texts)) list[module] = (list.TryGetValue(module, out var old) ? old.Path : module + ".module.gkql.json", text);
        return [.. list.Values];
    }

    /// <summary>The version a module document declares, or null when the text is not one.</summary>
    static string? VersionOf(string text)
    {
        try { return JsonNode.Parse(text) is JsonObject o && o["version"] is JsonValue v && v.TryGetValue<string>(out var version) ? version : null; }
        catch (System.Text.Json.JsonException) { return null; }
    }

    /// <summary>The candidate updates the import versions (the pins are re-sealed by the loader), so a version bump commits as one change.</summary>
    Dictionary<string, string?> WithImportVersions(IReadOnlyDictionary<string, string?> texts)
    {
        var res = new Dictionary<string, string?>(texts);
        foreach (var (module, text) in ModuleTexts(texts))
        {
            if (VersionOf(text) is not { } version || !sources.TryGetValue(module, out var old) || VersionOf(old.Text) is not { } oldVersion || oldVersion == version) continue;
            foreach (var (dep, src) in sources)
            {
                if (dep == module || texts.ContainsKey(dep)) continue;
                var document = JsonNode.Parse(res.GetValueOrDefault(dep, src.Text)!);
                if (document?["imports"] is not JsonArray imports) continue;
                var changed = false;
                foreach (var item in imports.OfType<JsonObject>())
                    if (item["module"]?.GetValue<string>() == module && item["version"]?.GetValue<string>() == oldVersion)
                    {
                        item["version"] = version;
                        changed = true;
                    }
                if (changed) res[dep] = document.ToJsonString(new System.Text.Json.JsonSerializerOptions { WriteIndented = true }) + "\n";
            }
        }
        return res;
    }

    /// <summary>`baseOthers`: the projection files the texts are read with, the space's by default.</summary>
    Catalog Candidate(IReadOnlyDictionary<string, string?> texts, out LoadResult res, out Dictionary<string, string> fixedTexts, IReadOnlyList<SourceFile>? baseOthers = null, IReadOnlyDictionary<string, string>? baseModules = null)
    {
        var all = WithImportVersions(texts);
        if (baseModules is not null)
            foreach (var added in sources.Keys.Except(baseModules.Keys)) all.Remove(added);
        List<SourceFile> files = [.. SourceList(all, baseModules).Select(f => new SourceFile(f.Path, f.Text)), .. OthersWith(texts, baseOthers)];
        var cat = new Catalog(options.Projections);
        res = cat.Load(files, updatePins: true);
        fixedTexts = Catalog.ApplyPinFixes(files, res.PinFixes, options.Projections);
        foreach (var kv in all.Where(kv => !texts.ContainsKey(kv.Key)))      // dependents whose import version was rewritten
            if (sources.TryGetValue(kv.Key, out var s) && !fixedTexts.ContainsKey(s.Path)) fixedTexts[s.Path] = kv.Value!;
        return cat;
    }

    void RecordDocuments(long revision, IEnumerable<string> names)
    {
        foreach (var n in names)
        {
            if (!IsFileName(n)) { documents.Add((revision, n, n, sources[n].Text)); continue; }
            var text = others.FirstOrDefault(f => Path.GetFileName(f.Path) == n)?.Text;
            // a file the catalog holds was read by a module (else it fails to load as unread); a removed one was recorded before
            var module = (text is null ? documents.LastOrDefault(x => x.Document == n).Module
                : Catalog.FileOf.Where(kv => Path.GetFileName(kv.Value) == n).Select(kv => Ids.ModuleOf(kv.Key)).FirstOrDefault())
                ?? throw new InvalidOperationException($"definition document {n} belongs to no module");
            documents.Add((revision, module, n, text));
        }
    }

    /// <summary>The documents of `module` as they were at catalog revision `revision`: every document it ever had, null for one it did not have then.</summary>
    Dictionary<string, string?> DocumentsAt(string module, long revision) =>
        documents.Where(x => x.Module == module).GroupBy(x => x.Document)
            .ToDictionary(g => g.Key, g => g.LastOrDefault(x => x.Revision <= revision).Text);

    Catalog CatalogAt(long revision)
    {
        var files = documents.Where(x => x.Revision <= revision).GroupBy(x => x.Document).Select(g => g.Last())
            .Where(x => x.Text is not null).Select(x => new SourceFile(sources.TryGetValue(x.Document, out var module) ? module.Path : x.Document, x.Text!)).ToList();
        return LoadDefinitions(files, options.Projections).Catalog;
    }

    string ModuleOfPath(string? path) => sources.FirstOrDefault(kv => kv.Value.Path == path).Key ?? (path is null ? "" : Path.GetFileNameWithoutExtension(path));

    JsonNode DiagJson(Diagnostic d) => new JsonObject
    {
        ["code"] = d.Code, ["severity"] = d.Severity, ["message"] = d.Message, ["line"] = d.Line, ["column"] = d.Col, ["element"] = d.Focus.Length > 0 && d.Focus.StartsWith("d:", StringComparison.Ordinal) ? d.Focus : null,
        ["module"] = ModuleOfPath(d.File), ["file"] = FileNameOf(d.File),
    };

    /// <summary>The name of the definition file a path is: its module for a module text, its file name for another file.</summary>
    string? FileNameOf(string? path) => path is null ? null : sources.FirstOrDefault(kv => kv.Value.Path == path).Key ?? Path.GetFileName(path);

    /// <summary>The module a text declares: a gkql module document sent under its own `module` name. A text that starts as a JSON object and breaks is left to the
    /// loader, which reports where it breaks; any other text is no gkql module document (`ModuleText`).</summary>
    static string ParseModuleName(string module, string text)
    {
        JsonNode? doc;
        try { doc = JsonNode.Parse(text); }
        catch (System.Text.Json.JsonException) when (text.AsSpan().TrimStart().StartsWith("{")) { return module; }
        catch (System.Text.Json.JsonException) { throw new HostError("ModuleText", $"module {module} is not a gkql module document", 422); }
        if (doc is not JsonObject o || o["module"] is not JsonValue v || !v.TryGetValue<string>(out var name))
            throw new HostError("ModuleText", $"module {module} is not a gkql module document", 422);
        if (name != module) throw new HostError("ModuleMismatch", $"text declares module {name}, not {module}", 422);
        return name;
    }

    public JsonNode Check(string module, string text) => CheckTexts(new Dictionary<string, string?> { [module] = text });

    JsonNode CheckTexts(IReadOnlyDictionary<string, string?> texts)
    {
        lock (Gate)
        {
            CheckNames(texts.Keys);
            foreach (var (module, text) in ModuleTexts(texts))
            {
                if (module == Ids.KernelModule) throw new HostError("KernelFrozen", "the kernel is compiled into the engine", 422);
                ParseModuleName(module, text);
            }
            var cand = Candidate(texts, out var res, out _);
            var diags = new JsonArray([.. res.Diagnostics.Select(DiagJson)]);
            var ok = !res.HasErrors;
            JsonNode? patch = null; var affectedModules = new List<string>(); var affectedGraphs = new List<string>();
            if (ok)
            {
                var head = catalogHistory.Count;
                var edits = Graph.Diff(Catalog.Graph, cand.Graph);
                patch = catalogExport.Patch(new Patch("catalog", head, head + 1, edits));
                affectedModules = [.. cand.Modules.Values.Where(m => !Catalog.Modules.TryGetValue(m.Name, out var o) || o.Digest != m.Digest).Select(m => m.Name).Where(n => n != Ids.KernelModule).Order()];
                foreach (var g in Space.Graphs)
                {
                    var proj = cand.Projections.GetValueOrDefault(g.ProjectionId);
                    if (proj is null) continue;
                    if (ProjectionChecker.Closure(cand.Graph, proj.Module).Intersect(affectedModules).Any()) affectedGraphs.Add(g.Name);
                }
            }
            return new JsonObject
            {
                ["ok"] = ok, ["baseRevision"] = Rev(catalogHistory.Count), ["diagnostics"] = diags, ["patch"] = patch,
                ["affected"] = new JsonObject { ["modules"] = new JsonArray([.. affectedModules.Select(m => (JsonNode)m)]), ["graphs"] = new JsonArray([.. affectedGraphs.Select(m => (JsonNode)m)]) },
                ["schemas"] = Schemas(cand),
            };
        }
    }

    /// <summary>The row schema after each operator of the projections of the given modules, as the check typed them (also when the module has errors: the operators that typed are listed). Per projection id, in plan order: the operator's id, name and kind, its window (or null), and its columns with their kind, element type, unit, whether the value is always present, and its role (data, or events with temporality and period).</summary>
    /// <summary>The row schema after each operator of every projection of a catalog, by projection id.</summary>
    internal static JsonObject Schemas(Catalog cand)
    {
        static JsonNode Column(Col c) => new JsonObject
        {
            ["name"] = c.Name,
            ["kind"] = c.T.Ty.Tag switch { Tag.Ent => "Entity", Tag.Rel => "Relationship", var t => t.ToString() },
            ["type"] = c.T.Ty.TypeId, ["unit"] = c.T.Ty.IsNumeric && c.T.Ty.Unit != "1" ? c.T.Ty.Unit : null, ["item"] = c.T.Ty.Item?.ToString(),
            ["required"] = c.T.Req,
            ["role"] = c.T.Role.IsData ? "data" : "events", ["temporality"] = c.T.Role.Temporality, ["period"] = c.T.Role.IsData ? null : Norm.DurationText(c.T.Role.Period),
        };
        var res = new JsonObject();
        foreach (var (pid, ops) in cand.OperatorTypes.OrderBy(kv => kv.Key, StringComparer.Ordinal))
            res[pid] = new JsonArray([.. ops.Select(op => (JsonNode)new JsonObject
            {
                ["op"] = op.Id, ["name"] = op.Name, ["kind"] = op.Kind, ["window"] = op.Out.Window == 0 ? null : Norm.DurationText(op.Out.Window),
                ["columns"] = new JsonArray([.. op.Out.Cols.Select(Column)]),
            })]);
        return res;
    }

    /// <summary>A configuration edit: commit the catalog patch, rebuild the plan, replay the retained inputs once in order into fresh state, emit only the final difference per graph (ADR-064 to 071).</summary>
    public JsonNode Commit(string module, string text, long expectedRevision) => CommitTexts(new Dictionary<string, string?> { [module] = text }, expectedRevision);

    /// <summary>`texts`: module texts and projection files by name; a projection file whose text is null is removed.</summary>
    JsonNode CommitTexts(IReadOnlyDictionary<string, string?> texts, long expectedRevision, IReadOnlyList<DurableGraphKeyMapping>? replayKeys = null)
    {
        lock (Gate)
        {
            var module = string.Join("+", texts.Keys.Order());
            CheckNames(texts.Keys);
            foreach (var (m, t) in ModuleTexts(texts))
            {
                if (m == Ids.KernelModule) throw new HostError("KernelFrozen", "the kernel is compiled into the engine", 422);
                ParseModuleName(m, t);
            }
            if (Engine.Stopped) throw new HostError("SpaceStopped", "An earlier step failed after a part of the state changed. Start the space again.", 409);
            if (expectedRevision != catalogHistory.Count) throw new HostError("StaleRevision", $"catalog head is {catalogHistory.Count}", 409, new JsonObject { ["actual"] = Rev(catalogHistory.Count) });
            var cand = Candidate(texts, out var res, out var fixedTexts);
            if (res.HasErrors) throw new HostError("Invalid", "the definitions do not check", 422, new JsonObject { ["diagnostics"] = new JsonArray([.. res.Diagnostics.Select(DiagJson)]) });
            if (!cand.Spaces.Keys.Any(k => Ids.Name(k) == Space.Name)) throw new HostError("ActivationRejected", $"graph space {Space.Name} no longer activates", 422);
            var newSpaceId = cand.Spaces.Keys.First(k => Ids.Name(k) == Space.Name);
            var bad = AdapterRegistry.Verify(cand, cand.Spaces[newSpaceId], Adapters);
            if (bad.Count > 0) throw new HostError("ActivationRejected", string.Join("; ", bad.Select(b => b.Message)), 422);
            if (Graph.Diff(Catalog.Graph, cand.Graph).Count == 0)
                return new JsonObject { ["catalogRevision"] = Rev(catalogHistory.Count), ["activation"] = new JsonObject { ["graphs"] = new JsonArray(), ["replayedRows"] = "0", ["milliseconds"] = "0" } }; // no change, no revision
            Inputs();                                   // refused here, before anything is journaled, when the inputs are not to be had

            ReleaseLineage();
            var sw = Stopwatch.StartNew(); mutations++;
            var activationGeneration = generation + 1;
            var activationKeys = durableKeys is null ? null : replayKeys ?? durableKeys.Plan(durable!, cand.Spaces[newSpaceId].Graphs.Select(g => g.Name), activationGeneration);
            Append(new Entry.Commit(expectedRevision, texts, activationKeys));
            if (durableKeys is not null) durableKeys.Restore(activationKeys!);
            generation = activationGeneration;
            var oldSpace = spaceId; spaceId = newSpaceId;
            Engine fresh;
            List<EngineInput>? remappedKept;
            try
            {
                fresh = Reactivate(cand, newSpaceId, EngineOpts(activationGeneration)).Engine;
                remappedKept = kept?.Select(input => MapInput(input, cand.Spaces[newSpaceId])).ToList();
            }
            catch (Exception e)
            {
                spaceId = oldSpace;
                Append(new Entry.CommitRefused());
                throw new HostError("ActivationRejected", e.Message, 422) { ActivationException = e };
            }

            // final difference per graph, numbered after the served head
            var changed = new List<(string Id, long From, long To, int Edits)>();
            var old = Engine; var oldNames = old.Graphs.Select(g => g.Name).ToHashSet();
            old.Committed -= OnCommit;
            var newPatches = new List<(string GraphId, Patch Patch)>();
            foreach (var g in fresh.Graphs)
            {
                if (!served.TryGetValue(g.Name, out var sg)) served[g.Name] = sg = new Served();
                var oldState = oldNames.Contains(g.Name) ? old.Graph(g.Name).State : new Graph();
                var edits = Graph.Diff(oldState, g.State);
                if (edits.Count > 0)
                {
                    var p = new Patch(g.Name, sg.Head, sg.Head + 1, edits, new Cause([$"definition:{module}"], (catalogHistory.Count + 1).ToString(CultureInfo.InvariantCulture)));
                    newPatches.Add((g.Name, p)); changed.Add((g.Name, sg.Head, sg.Head + 1, edits.Count));
                }
            }
            // catalog patch
            var catPatch = new Patch("catalog", catalogHistory.Count, catalogHistory.Count + 1, Graph.Diff(Catalog.Graph, cand.Graph));
            // swap
            Engine = fresh; Catalog = cand; activeGeneration = activationGeneration;
            if (remappedKept is not null) kept = remappedKept;
            bindings.Add(BindingsOf(Space));
            live?.Rebind(Space);
            foreach (var (m, t) in ModuleTexts(texts)) sources[m] = (sources.TryGetValue(m, out var oldSrc) ? oldSrc.Path : m + ".module.gkql.json", t);
            foreach (var kv in fixedTexts) { var m = ModuleOfPath(kv.Key); if (m.Length > 0) sources[m] = (kv.Key, kv.Value); }
            var withFiles = OthersWith(texts); var removed = others.Where(f => texts.TryGetValue(Path.GetFileName(f.Path), out var t) && t is null).ToList(); others.Clear(); others.AddRange(withFiles);
            if (WriteDefinitions && DefinitionsDir is not null && phase != Phase.Replaying)
            {
                foreach (var e in sources.Values) if (File.Exists(e.Path)) File.WriteAllText(e.Path, e.Text);
                foreach (var f in others) if (texts.ContainsKey(Path.GetFileName(f.Path))) File.WriteAllText(f.Path, f.Text);
                foreach (var f in removed) File.Delete(f.Path);
            }
            if (catPatch.Edits.Length > 0) catalogHistory.Add(catPatch); else catalogHistory.Add(new Patch("catalog", catalogHistory.Count, catalogHistory.Count + 1, []));
            RecordDocuments(catalogHistory.Count, texts.Keys.Union(fixedTexts.Keys.Select(ModuleOfPath)));
            Rebuild();
            foreach (var (g, p) in newPatches) { served[g].Add(p, lambdaSeen, cutNumber + 1); Trim(served[g]); }
            foreach (var g in fresh.Graphs) served[g.Name].Offset = served[g.Name].Head - g.Head;
            HookEngine();
            Publish(new JsonObject { ["type"] = "patch", ["graph"] = "catalog", ["patch"] = catalogExport.Patch(catalogHistory[^1]) }, "catalog");
            foreach (var (g, p) in newPatches) Publish(new JsonObject { ["type"] = "patch", ["graph"] = g, ["patch"] = export.Patch(p), ["time"] = TimeJson(lambdaSeen) }, g);
            Publish(new JsonObject { ["type"] = "activation", ["catalogRevision"] = Rev(catalogHistory.Count), ["graphs"] = new JsonArray([.. changed.Select(c => (JsonNode)new JsonObject { ["id"] = c.Id, ["from"] = Rev(c.From), ["to"] = Rev(c.To) })]) }, null);
            RecordCut(null);
            old.Dispose();
            return new JsonObject
            {
                ["catalogRevision"] = Rev(catalogHistory.Count),
                ["activation"] = new JsonObject
                {
                    ["graphs"] = new JsonArray([.. changed.Select(c => (JsonNode)new JsonObject { ["id"] = c.Id, ["from"] = Rev(c.From), ["to"] = Rev(c.To), ["edits"] = Rev(c.Edits) })]),
                    ["replayedRows"] = Rev(inputRows), ["milliseconds"] = Rev(sw.ElapsedMilliseconds),
                },
            };
        }
    }

    public JsonNode Editability(string g)
    {
        lock (Gate)
        {
            HeadOf(g);
            if (g == "catalog") return new JsonObject { ["graph"] = g, ["rules"] = new JsonArray() };
            var rt = Engine.Graph(g);
            return new JsonObject
            {
                ["graph"] = g,
                ["rules"] = new JsonArray([.. rt.Typed.Rules.Select(r => (JsonNode)new JsonObject
                {
                    ["name"] = r.Name, ["class"] = r.Class, ["accept"] = new JsonArray([.. (r.Policy?.Accept ?? []).Select(a => (JsonNode)a)]), ["reason"] = r.Reason,
                    ["owns"] = new JsonArray([.. Owned(rt.Typed, r.Name).Select(a => (JsonNode)a)]),
                })]),
            };
        }
    }

    public string StateDigest() { lock (Gate) return Engine.StateDigest(); }
    public void Dispose()
    {
        lock (Gate)
        {
            foreach (var adapter in Adapters.OfType<RecordAdapter>()) adapter.Dispose();
            ReleaseLineage();
            Engine.Dispose();
        }
    }
}
