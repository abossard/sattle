using System.Runtime.CompilerServices;
using Sattle.Gkql;
using Sattle.Language;
using Sattle.Runtime;

namespace Sattle.Tests;

/// <summary>The engine as a library: these tests use `GraphSpace` and no other class of the runtime.</summary>
public class GraphSpaceTests
{
    static readonly DateTimeOffset Start = new(2026, 11, 25, 10, 0, 0, TimeSpan.Zero);

    static GraphSpace Kiln([CallerFilePath] string path = "") =>
        GraphSpace.Load(Catalog.ReadDirectory(Path.GetFullPath("../../examples/kiln", Path.GetDirectoryName(path)!)), new GkqlSource());

    static RowChange Job(string id, string stage, int weight = 1) =>
        new(new Dictionary<string, object?> { ["id"] = id, ["batch"] = "bowls", ["stage"] = stage, ["at"] = Start }, weight);

    [Fact]
    public void A_program_loads_applies_reads_follows_and_explains_a_space()
    {
        using var space = Kiln();
        Assert.Contains("jobs", space.Sources);
        Assert.Equal("master", space.Graphs[0]);
        var seen = new List<string>();
        var subscription = space.Subscribe("progress", changes => seen.AddRange(changes.Where(c => (c.After ?? c.Before)!.Type == "Batch")
            .Select(c => $"{c.Before?.Properties["completion"] ?? "none"} -> {c.After?.Properties["completion"] ?? "none"}")));

        space.Apply("jobs", Job("e1", "accepted"));
        space.Apply("jobs", Job("e2", "cooled"));
        var batch = space.Read("progress").Single(e => e.Type == "Batch");
        Assert.Equal("bowls", batch.Properties["name"]);
        Assert.Equal(Start, space.Read("master").First(e => e.Type == "Event").Properties["at"]);
        Assert.Equal(2, space.Explain("progress", batch.Id)["sources"]!.AsArray().Count);

        space.Apply("jobs", Job("e2", "cooled", weight: -1));
        subscription.Dispose();
        space.Apply("jobs", Job("e1", "accepted", weight: -1));
        Assert.Equal(new[] { "none -> Unknown", "Unknown -> Finished", "Finished -> Unknown" }, seen);
        Assert.Empty(space.Read("progress"));

        using (space.Subscribe("master", _ => throw new InvalidOperationException("from the subscriber")))
            Assert.Throws<InvalidOperationException>(() => space.Apply("jobs", Job("e3", "accepted")));
        Assert.Single(space.Read("progress"), e => e.Type == "Batch");       // the step stays applied, and the space goes on
        space.Apply("jobs", Job("e3", "accepted", weight: -1));
        Assert.Empty(space.Read("progress"));
    }

    [Fact]
    public void Time_moves_only_when_the_program_says_so()
    {
        using var space = Kiln();
        space.Apply("requirements", new RowChange(new Dictionary<string, object?> { ["consumer"] = "line", ["probe"] = "chamber", ["role"] = "controls firing", ["metric"] = "kiln temperature" }));
        space.Apply("readings", Enumerable.Range(0, 4).Select(i => new RowChange(new Dictionary<string, object?> { ["probe"] = "chamber", ["metric"] = "kiln temperature", ["at"] = Start.AddMinutes(i), ["value"] = 1300 })));
        object? State() => space.Read("impact").SingleOrDefault(e => e.Type == "Consumer")?.Properties.GetValueOrDefault("state");
        Assert.Null(State());
        space.Advance(Start.AddMinutes(8));
        Assert.Equal("Hot", State());
    }

    public static TheoryData<string, Dictionary<string, object?>, string> Refused => new()
    {
        { "oven", [], "The space has no source oven." },
        { "jobs", new() { ["colour"] = "red" }, "A row of jobs has no field colour." },
        { "jobs", new() { ["id"] = "e9", ["batch"] = "bowls", ["stage"] = "accepted" }, "The field at needs a value of type Instant. The value is absent." },
        { "jobs", new() { ["id"] = 9, ["batch"] = "bowls", ["stage"] = "accepted", ["at"] = Start }, "The field id needs a value of type Text. The value is of type Int32." },
    };

    [Theory, MemberData(nameof(Refused))]
    public void A_refused_row_names_the_problem_and_changes_nothing(string source, Dictionary<string, object?> row, string message)
    {
        using var space = Kiln();
        Assert.StartsWith(message, Assert.Throws<ArgumentException>(() => space.Apply(source, Job("e1", "accepted"), new RowChange(row))).Message);
        Assert.Empty(space.Read("master"));
    }
}
