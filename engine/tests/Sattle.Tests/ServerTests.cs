using System.Net;
using System.Text;
using System.Text.Json.Nodes;
using Sattle.Cli;
using Sattle.Runtime;

namespace Sattle.Tests;

/// <summary>The HTTP form of PROTOCOL.md on a real listener: who may call it from a browser, what a bad body and an unknown graph answer, and that a served replay adapts its input under the host's lock (the one test here that looks inside, at the lock and the interner). The requests only read or are refused, so they share one host.</summary>
public class ServerTests
{
    static readonly Lazy<SpaceHost> Shared = new(HostTests.NewHost);
    static Task<T> Serving<T>(Func<HttpClient, Task<T>> call) => Serving(Shared.Value, call);

    /// <summary>`call` against `host` behind the HTTP skin on a free port of this machine.</summary>
    internal static async Task<T> Serving<T>(SpaceHost host, Func<HttpClient, Task<T>> call)
    {
        await using var app = Server.Build(host, 0);
        await app.StartAsync();
        using var http = new HttpClient { BaseAddress = new Uri(app.Urls.First()), Timeout = Timeout.InfiniteTimeSpan };      // no time limit of the client: on a loaded machine a call is slow, not failed (the default gives up after 100 s)
        try { return await call(http); } finally { await app.StopAsync(); }
    }

    static HttpRequestMessage Request(HttpMethod method, string path, string? origin, string? body = null)
    {
        var r = new HttpRequestMessage(method, path);
        if (origin is not null) r.Headers.Add("Origin", origin);
        if (body is not null) r.Content = new StringContent(body, Encoding.UTF8, "text/plain");      // a simple request: a browser sends it across origins without a preflight
        return r;
    }

    public static TheoryData<string, string, string?, int, string?> Origins => new()
    {
        { "GET", "/space", null, 200, null },                                                    // no browser: curl, the CLI
        { "GET", "/space", "http://localhost:5173", 200, "http://localhost:5173" },              // the canvas in development
        { "GET", "/space", "https://elsewhere.example", 403, null },                             // a foreign page may not read
        { "OPTIONS", "/drafts/example/text/file", "http://localhost:5173", 204, "http://localhost:5173" },
        { "OPTIONS", "/drafts/example/text/file", "https://elsewhere.example", 403, null },
        { "POST", "/drafts", "https://elsewhere.example", 403, null },                           // nor change
        { "POST", "/check", "https://elsewhere.example", 403, null },
    };

    [Theory, MemberData(nameof(Origins))]
    public async Task A_request_is_served_to_this_machine_and_refused_to_a_foreign_origin(string method, string path, string? origin, int status, string? allowOrigin)
    {
        using var request = Request(new HttpMethod(method), path, origin, method == "POST" ? "{}" : null);
        if (method == "OPTIONS") request.Headers.Add("Access-Control-Request-Method", "PUT");
        var response = await Serving(http => http.SendAsync(request));
        if (method == "OPTIONS" && status == 204)
            Assert.Contains("PUT", response.Headers.GetValues("Access-Control-Allow-Methods").SelectMany(v => v.Split(',')).Select(m => m.Trim()));
        Assert.Equal(status, (int)response.StatusCode);
        Assert.Equal(allowOrigin, response.Headers.TryGetValues("Access-Control-Allow-Origin", out var v) ? v.Single() : null);
    }

    [Theory]
    [InlineData("/check")]
    [InlineData("/drafts")]
    [InlineData("/graphs/serviceTree/edits")]
    public async Task A_body_that_is_not_JSON_is_a_bad_request(string path)
    {
        var (status, body) = await Serving(async http => { var r = await http.SendAsync(Request(HttpMethod.Post, path, null, "{ not json")); return ((int)r.StatusCode, await r.Content.ReadAsStringAsync()); });
        Assert.Equal(400, status);
        Assert.Equal("BadRequest", JsonNode.Parse(body)!["error"]!["code"]!.GetValue<string>());
    }

    [Theory]
    [InlineData("/graphs/nope/descriptor", 404, "UnknownGraph")]
    [InlineData("/graphs/nope/meters", 404, "UnknownGraph")]
    [InlineData("/graphs/serviceTree/descriptor", 200, null)]
    [InlineData("/drafts/nope", 404, "UnknownDraft")]                                            // another missing key keeps its own code
    public async Task Only_an_unknown_graph_is_reported_as_one(string path, int expected, string? code)
    {
        var (status, body) = await Serving(async http => { var r = await http.GetAsync(path); return ((int)r.StatusCode, await r.Content.ReadAsStringAsync()); });
        Assert.Equal(expected, status);
        if (code is not null) Assert.Equal(code, JsonNode.Parse(body)!["error"]!["code"]!.GetValue<string>());
    }

    /// <summary>#144 C6: `/health` is the liveness of the process and its store, not the health of a model: its operational keys, per graph its name, head and digest, and the counters of the run (#120), no model state or authored policy.</summary>
    [Theory]
    [InlineData("", "mode,done,seq,digest,catalogRevision,graphs,lag,counters")]
    [InlineData("graphs", "name,head,digest")]
    [InlineData("counters", "identity,lateRows,faults")]
    [InlineData("counters.identity", "minted,aliased,merged,conflicts")]
    [InlineData("counters.faults", "divisionByZero,overflow,invalidParameter")]
    public async Task Health_serves_only_operational_keys(string part, string keys)
    {
        var body = await Serving(async http => JsonNode.Parse(await http.GetStringAsync("/health"))!.AsObject());
        var shown = part switch
        {
            "" => body,
            "graphs" => body[part]!.AsArray().Select(g => g!.AsObject()).First(),
            _ => part.Split('.').Aggregate((JsonNode)body, (node, key) => node[key]!).AsObject(),
        };
        Assert.Equal(keys.Split(','), shown.Select(x => x.Key));
    }

    /// <summary>Review: Server.cs:182. The replay of `serve` runs on its own thread while request handlers intern under the host's lock. Given that lock, the replay interns only while it holds it: nothing is interned while the test holds the lock.</summary>
    [Fact]
    public async Task A_replay_that_is_given_the_lock_of_its_host_interns_only_while_it_holds_it()
    {
        using var host = HostTests.NewHost();
        var replay = new Replay(host, host.Space, host.Adapters, new ReplayOptions { }, host.Gate);
        int before, during; Exception? failure = null;
        var run = new Thread(() => { try { replay.Run(EstateTests.EstateDir); } catch (Exception e) { failure = e; } });
        lock (host.Gate)
        {
            before = host.Interner.Count;
            run.Start();
            // wait until the replay stands at the lock this test holds (not for a fixed time): whatever it interned before that shows in the count
            Assert.True(SpinWait.SpinUntil(() => run.ThreadState.HasFlag(ThreadState.WaitSleepJoin), TimeSpan.FromSeconds(120)), "the replay never waited for the lock of its host");
            during = host.Interner.Count;
        }
        await Task.Run(run.Join);
        Assert.Null(failure);
        Assert.Equal(before, during);
        Assert.True(host.Interner.Count > before, "the replay interned nothing at all");
    }
}
