using System.Net;
using System.Net.WebSockets;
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

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task An_empty_reference_set_still_checks_the_selected_cut(bool includeRun)
    {
        using var host = HostTests.NewHost();
        host.Advance(60_000_000_000, 1);
        var path = "/graphs/master/references?revision=0" + (includeRun ? "&run=" + host.Instance : "");
        var status = await Serving(host, async http =>
        {
            using var current = await http.GetAsync(path + "&cut=1");
            using var missing = await http.GetAsync(path + "&cut=999999");
            return ((int)current.StatusCode, (int)missing.StatusCode);
        });
        Assert.Equal((200, 410), status);
    }

    [Theory, MemberData(nameof(Origins))]
    public async Task A_request_is_served_to_this_machine_and_refused_to_a_foreign_origin(string method, string path, string? origin, int status, string? allowOrigin)
    {
        using var request = Request(new HttpMethod(method), path, origin, method == "POST" ? "{}" : null);
        if (method == "OPTIONS") request.Headers.Add("Access-Control-Request-Method", "PUT");
        var response = await Serving(http => http.SendAsync(request));
        if (method == "OPTIONS" && status == 204)
        {
            Assert.Contains("PUT", response.Headers.GetValues("Access-Control-Allow-Methods").SelectMany(v => v.Split(',')).Select(m => m.Trim()));
            Assert.Contains("authorization", response.Headers.GetValues("Access-Control-Allow-Headers").SelectMany(v => v.Split(',')).Select(h => h.Trim().ToLowerInvariant()));
        }
        Assert.Equal(status, (int)response.StatusCode);
        Assert.Equal(allowOrigin, response.Headers.TryGetValues("Access-Control-Allow-Origin", out var v) ? v.Single() : null);
    }

    [Theory]
    [InlineData("/check", "{ not json")]
    [InlineData("/drafts", "{ not json")]
    [InlineData("/graphs/serviceTree/edits", "{ not json")]
    [InlineData("/drafts", "[]")]
    [InlineData("/drafts", "{\"base\":3}")]
    [InlineData("/drafts", "{\"base\":null,\"base\":null}")]
    [InlineData("/definitions/workshop", "{}")]
    [InlineData("/check", "{\"module\":true}")]
    [InlineData("/drafts/d/restore", "{}")]
    public async Task A_malformed_body_is_a_bad_request(string path, string input)
    {
        var (status, body) = await Serving(async http => { var r = await http.SendAsync(Request(HttpMethod.Post, path, null, input)); return ((int)r.StatusCode, await r.Content.ReadAsStringAsync()); });
        Assert.Equal(400, status);
        Assert.Equal("BadRequest", JsonNode.Parse(body)!["error"]!["code"]!.GetValue<string>());
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task A_server_can_require_a_bearer_token_or_refuse_writes(bool readOnly)
    {
        var kiln = Path.Combine(Repo.Root, "engine", "examples", "kiln");
        var start = new System.Diagnostics.ProcessStartInfo("dotnet") { UseShellExecute = false, RedirectStandardOutput = true, RedirectStandardError = true };
        foreach (var arg in new[] { typeof(Server).Assembly.Location, "serve", Path.Combine(kiln, "capture"), "--defs", kiln, "--port", "0" })
            start.ArgumentList.Add(arg);
        var token = Guid.NewGuid().ToString("N");
        if (readOnly) { start.ArgumentList.Add("--read-only"); start.Environment.Remove("SATTLE_SERVER_TOKEN"); }
        else start.Environment["SATTLE_SERVER_TOKEN"] = token;
        using var warning = new Timer(_ => Console.Error.WriteLine("Warning. The server access check still runs after 120 s."), null, 120_000, Timeout.Infinite);
        var ct = CancellationToken.None;
        using var server = System.Diagnostics.Process.Start(start)!;
        try
        {
            string? line;
            do
            {
                line = await server.StandardOutput.ReadLineAsync(ct);
                Assert.NotNull(line);
                Assert.False(line.Contains(token, StringComparison.Ordinal));
            } while (!line.StartsWith("serving ", StringComparison.Ordinal));
            using var http = new HttpClient { BaseAddress = new Uri(line.Split(' ')[1]), Timeout = Timeout.InfiniteTimeSpan };
            Assert.Equal("127.0.0.1", http.BaseAddress.Host);
            var ws = new UriBuilder(http.BaseAddress) { Scheme = "ws", Path = "/ws" }.Uri;
            if (!readOnly)
            {
                using var denied = new ClientWebSocket();
                await Assert.ThrowsAsync<WebSocketException>(() => denied.ConnectAsync(ws, ct));
                Assert.Equal(HttpStatusCode.Unauthorized, (await http.GetAsync("/health", ct)).StatusCode);
                Assert.Equal(HttpStatusCode.Unauthorized, (await http.PostAsync("/drafts", new StringContent("{}"), ct)).StatusCode);
                using var preflight = Request(HttpMethod.Options, "/drafts", "http://localhost:5173");
                Assert.Equal(HttpStatusCode.NoContent, (await http.SendAsync(preflight, ct)).StatusCode);
            }
            foreach (var (method, path) in new[] { (HttpMethod.Post, "/drafts"), (HttpMethod.Post, "/definitions/workshop"),
                (HttpMethod.Post, "/drafts/d/commit"), (HttpMethod.Put, "/drafts/d/text/file"), (HttpMethod.Delete, "/drafts/d") })
            {
                using var request = Request(method, path, null, "{}");
                if (!readOnly) request.Headers.Authorization = new("Bearer", token + "x");
                using var result = await http.SendAsync(request, ct);
                Assert.Equal(readOnly ? HttpStatusCode.Forbidden : HttpStatusCode.Unauthorized, result.StatusCode);
                Assert.False((await result.Content.ReadAsStringAsync(ct)).Contains(token, StringComparison.Ordinal));
            }
            using var socket = new ClientWebSocket();
            if (!readOnly)
            {
                http.DefaultRequestHeaders.Authorization = new("Bearer", token);
                socket.Options.SetRequestHeader("Authorization", "Bearer " + token);
            }
            Assert.True((await http.GetAsync("/health", ct)).IsSuccessStatusCode);
            var drafts = await http.GetStringAsync("/drafts", ct);
            Assert.Equal(readOnly ? HttpStatusCode.Forbidden : HttpStatusCode.BadRequest, (await http.PostAsync("/drafts", new StringContent("[]"), ct)).StatusCode);
            Assert.Equal(drafts, await http.GetStringAsync("/drafts", ct));
            Assert.Equal(HttpStatusCode.Forbidden, (await http.SendAsync(Request(HttpMethod.Get, "/health", "https://elsewhere.example"), ct)).StatusCode);
            Assert.Equal(readOnly ? HttpStatusCode.Forbidden : HttpStatusCode.OK, (await http.PostAsync("/drafts", new StringContent("{}"), ct)).StatusCode);
            await socket.ConnectAsync(ws, ct);
            Assert.Equal(WebSocketState.Open, socket.State);
            await socket.CloseOutputAsync(WebSocketCloseStatus.NormalClosure, "", ct);
        }
        finally
        {
            if (!server.HasExited) server.Kill();
            await server.WaitForExitAsync();
            Assert.False((await server.StandardOutput.ReadToEndAsync()).Contains(token, StringComparison.Ordinal));
            Assert.False((await server.StandardError.ReadToEndAsync()).Contains(token, StringComparison.Ordinal));
        }
    }

    [Theory]
    [InlineData(false, 0, 200)]
    [InlineData(true, 0, 200)]
    [InlineData(false, 1, 413)]
    [InlineData(true, 1, 413)]
    [InlineData(false, -1, 400)]
    public async Task A_write_requires_bounded_UTF8(bool chunked, int extra, int status)
    {
        using var host = HostTests.NewHost();
        var before = host.ListDrafts().ToJsonString();
        var bytes = Encoding.UTF8.GetBytes(new string(' ', (1 << 20) - 2 + extra) + "{}");
        if (extra < 0) bytes = [.. "{\"note\":\""u8, 0xff, .. "\"}"u8];
        using var request = new HttpRequestMessage(HttpMethod.Post, "/drafts") { Content = new ByteArrayContent(bytes) };
        request.Headers.TransferEncodingChunked = chunked;
        using var response = await Serving(host, http => http.SendAsync(request));
        Assert.Equal(status, (int)response.StatusCode);
        if (status != 200) Assert.Equal(before, host.ListDrafts().ToJsonString());
    }

    [Theory]
    [InlineData("limit", 0)]
    [InlineData("oversize", 1009)]
    [InlineData("binary", 1003)]
    [InlineData("encoding", 1007)]
    [InlineData("split", 0)]
    [InlineData("shape", 0)]
    public async Task A_socket_checks_the_complete_message(string mode, int close)
    {
        using var warning = new Timer(_ => Console.Error.WriteLine("Warning. The socket check still runs after 30 s."), null, 30_000, Timeout.Infinite);
        var ct = CancellationToken.None;
        await Serving(async http =>
        {
            using var socket = new ClientWebSocket();
            await socket.ConnectAsync(new UriBuilder(http.BaseAddress!) { Scheme = "ws", Path = "/ws" }.Uri, ct);
            var buffer = new ArraySegment<byte>(new byte[65536]);
            WebSocketReceiveResult hello;
            do { hello = await socket.ReceiveAsync(buffer, ct); } while (!hello.EndOfMessage);
            var ping = Encoding.UTF8.GetBytes("""{"op":"ping"}""");
            if (mode == "shape")
            {
                await socket.SendAsync(new ArraySegment<byte>("[]"u8.ToArray()), WebSocketMessageType.Text, true, ct);
                var bad = await socket.ReceiveAsync(buffer, ct);
                Assert.Equal("BadRequest", JsonNode.Parse(buffer.AsSpan(0, bad.Count))!["code"]!.ToString());
            }
            if (mode is "limit" or "oversize")
                await socket.SendAsync(new ArraySegment<byte>(Encoding.UTF8.GetBytes(new string(' ', (1 << 20) - ping.Length + (mode == "oversize" ? 1 : 0)))), WebSocketMessageType.Text, false, ct);
            if (mode == "split")
            {
                var split = Encoding.UTF8.GetBytes("""{"op":"ping","note":"ü"}""");
                await socket.SendAsync(new ArraySegment<byte>(split, 0, split.Length - 3), WebSocketMessageType.Text, false, ct);
                ping = split[^3..];
            }
            if (mode == "encoding") ping = [0xff];
            await socket.SendAsync(new ArraySegment<byte>(ping), mode == "binary" ? WebSocketMessageType.Binary : WebSocketMessageType.Text, true, ct);
            WebSocketReceiveResult result;
            try { result = await socket.ReceiveAsync(buffer, ct); }
            catch (WebSocketException e) when (mode == "encoding" && e.WebSocketErrorCode == WebSocketError.ConnectionClosedPrematurely)
            {
                Assert.Equal(WebSocketState.Aborted, socket.State);
                Assert.True((await http.GetAsync("/health", ct)).IsSuccessStatusCode);
                return true;
            }
            if (close == 0) Assert.Equal("pong", JsonNode.Parse(buffer.AsSpan(0, result.Count))!["type"]!.ToString());
            else Assert.Equal((WebSocketCloseStatus)close, result.CloseStatus);
            if (socket.State == WebSocketState.Open) await socket.CloseOutputAsync(WebSocketCloseStatus.NormalClosure, "", ct);
            return true;
        });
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
            using var warning = new Timer(_ => Console.Error.WriteLine("Warning. The replay lock check still runs after 120 s."), null, 120_000, Timeout.Infinite);
            SpinWait.SpinUntil(() => !run.IsAlive || run.ThreadState.HasFlag(ThreadState.WaitSleepJoin));
            Assert.True(run.IsAlive, "the replay never waited for the lock of its host");
            during = host.Interner.Count;
        }
        await Task.Run(run.Join);
        Assert.Null(failure);
        Assert.Equal(before, during);
        Assert.True(host.Interner.Count > before, "the replay interned nothing at all");
    }
}
