using System.Globalization;
using System.Text.Json;
using Sattle.Cli;

namespace Sattle.Lab;

static partial class LabBench
{
    /// <summary>One capture file being written: envelopes in the order they are added, which must be capture-time order (the reader merges files by capture time).</summary>
    sealed class CaptureFile(string path) : IDisposable
    {
        readonly FileStream stream = new(path, FileMode.Create, FileAccess.Write, FileShare.None, 1 << 20);
        Utf8JsonWriter? writer;
        long seq, lastMs = long.MinValue;
        public long Records => seq;
        static readonly byte[] Newline = "\n"u8.ToArray();

        public void Record(DateTimeOffset t, string type, object values)
        {
            var key = $"r{seq + 1}";
            Add(t, "records:" + type, type + "/" + key, null, new { key, values });
        }

        public void Add(DateTimeOffset t, string source, string key, object? meta, object payload)
        {
            var ms = t.ToUnixTimeMilliseconds();
            if (ms < lastMs) throw new InvalidOperationException($"{path}: {key} at {t:O} is before the record written last");
            lastMs = ms;
            if (writer is null) writer = new Utf8JsonWriter(stream); else writer.Reset(stream);
            writer.WriteStartObject();
            writer.WriteNumber("v", 1); writer.WriteString("source", source); writer.WriteString("capturedAt", Iso(t)); writer.WriteNumber("seq", ++seq); writer.WriteString("key", key);
            writer.WritePropertyName("meta"); JsonSerializer.Serialize(writer, meta);
            writer.WritePropertyName("payload"); JsonSerializer.Serialize(writer, payload);
            writer.WriteEndObject(); writer.Flush();
            stream.Write(Newline);
        }
        public void Dispose() { writer?.Dispose(); stream.Dispose(); }
    }

    static string Iso(DateTimeOffset t) => t.UtcDateTime.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);

    /// <summary>`sattle-lab bench gen-estate --nodes N [--minutes M] [--pairs-per-node P] --out DIR`: keyed records for the definitions in engine/definitions, scaled to about N nominal nodes (pods, Services and Azure resources).
    /// The workload namespace is the unit: per namespace the Services web, api and database, the Deployments web (3 pods) and api (2 pods), their service accounts and endpoints, and the platform behind it (a cache, a storage account, a PostgreSQL server, API Management with a backend, three private endpoints, a managed identity and a role assignment): 18 nominal nodes.
    /// One Kubernetes node (with its virtual machine) per 30 pods, in one cluster `synth`. The first namespace is `shop`. Per minute: one flow for each active pod pair (P per nominal node, 0.24 by default: 240,000 at 10^6), the four flows of each namespace to its private endpoints, one Azure Monitor point per platform resource, two samples per node and metric; warning events, Activity Log operations and the scenarios A to C in one namespace of every hundred. The records include four capabilities. Deterministic.</summary>
    public static int GenEstate(Program.Options o)
    {
        if (!long.TryParse(o.Get("nodes") ?? "10000", out var target) ||
            !int.TryParse(o.Get("minutes") ?? "10", out var minutes) ||
            !double.TryParse(o.Get("pairs-per-node") ?? "0.24", NumberStyles.Float, CultureInfo.InvariantCulture, out var pairsPerNode))
            throw new ArgumentException("Supply numeric values for --nodes, --minutes and --pairs-per-node.");
        if (o.Get("format") is not (null or "operations"))
            throw new ArgumentException("Use --format operations or omit --format. The engine reads keyed records only.");
        if (target <= 0 || minutes <= 0 || !double.IsFinite(pairsPerNode) || pairsPerNode < 0)
            throw new ArgumentException("Supply positive node and minute counts and a nonnegative pair rate.");
        const int perSlice = 18, podsPerNode = 30;
        var slices = (int)Math.Max(1, Math.Round(target / (perSlice + 5.0 / podsPerNode)));
        var nodeCount = (slices * 5 + podsPerNode - 1) / podsPerNode;
        var nominalNodes = (long)slices * perSlice + nodeCount + 3;              // + the cluster, its load balancer and its virtual network
        var pairs = (int)Math.Min(6L * slices, (long)Math.Round(pairsPerNode * nominalNodes));
        var t0 = new DateTimeOffset(2026, 1, 1, 10, 0, 0, TimeSpan.Zero);
        DateTimeOffset At(double sec) => t0.AddMilliseconds(Math.Round(sec * 1000));
        const string Sub = "sub-0001", NodeRg = "mc_rg-synth_aks-synth_north";
        var clusterId = $"/subscriptions/{Sub}/resourcegroups/rg-synth/providers/microsoft.containerservice/managedclusters/aks-synth";
        var vnetId = $"/subscriptions/{Sub}/resourcegroups/{NodeRg}/providers/microsoft.network/virtualnetworks/vnet-synth";
        string Ns(int i) => i == 0 ? "shop" : $"ns-{i:D6}";
        string Rg(int i) => $"/subscriptions/{Sub}/resourcegroups/rg-{Ns(i)}/providers";
        string Ip(int first, long x) => $"{first}.{(x >> 16) & 255}.{(x >> 8) & 255}.{x & 255}";
        string Node(int n) => $"node-{n:D5}";
        string NodeOf(int slice, int pod) => Node((slice * 5 + pod) / podsPerNode);
        string[] podNames = ["web-7d4-1", "web-7d4-2", "web-7d4-3", "api-5c9-1", "api-5c9-2"];
        // per namespace: the private endpoints of the cache, the storage account and the database (name, address, resource, host)
        (string Name, string Address, string Target, string Host)[] Endpoints(int i) =>
        [
            ($"pe-cache-{i}", Ip(10, i * 8L + 1), $"{Rg(i)}/microsoft.cache/redis/cache-{i}", $"cache-{i}.redis.cache.windows.net"),
            ($"pe-assets-{i}", Ip(10, i * 8L + 2), $"{Rg(i)}/microsoft.storage/storageaccounts/assets{i}", $"assets{i}.blob.core.windows.net"),
            ($"pe-pg-{i}", Ip(10, i * 8L + 3), $"{Rg(i)}/microsoft.dbforpostgresql/flexibleservers/pg-{i}", $"pg-{i}.postgres.database.azure.com"),
        ];
        bool Scenario(int i, int kind) => slices >= 100 ? i % 100 == kind : i == kind;      // scenario A (1), B (2), C (3) in one namespace of every hundred

        if (o.Get("preflight") is { } check)
        {
            if (o.Get("out") is not null) throw new ArgumentException("Use --preflight DIR without --out.");
            return CheckEstate(o, check, slices, nodeCount, pairs, minutes);
        }
        var outDir = o.Get("out") ?? throw new ArgumentException("--out DIR is required");
        if (Directory.Exists(outDir) && Directory.EnumerateFileSystemEntries(outDir).Any())
            throw new ArgumentException("Use an empty output directory.");
        const string site = "synth";
        Directory.CreateDirectory(outDir);
        foreach (var d in new[] { "kubernetes", "hubble", "arg", "prometheus", "azure-metrics", "activity-log", "authoring" }) Directory.CreateDirectory(Path.Combine(outDir, d));
        var sw = System.Diagnostics.Stopwatch.StartNew();
        long records = 0;

        // ---- Kubernetes: nodes, service accounts, Deployments, Services, pods, EndpointSlices at the start; warning events of scenario C ----
        using (var k = new CaptureFile(Path.Combine(outDir, "kubernetes", "watch.ndjson")))
        {
            for (var n = 0; n < nodeCount; n++)
                k.Record(At(0), "HostRow", new { site, uid = $"uid-{Node(n)}", name = Node(n), resourceId = $"/subscriptions/{Sub}/resourcegroups/{NodeRg}/providers/microsoft.compute/virtualmachines/{Node(n)}", pool = "apps" });
            for (var i = 0; i < slices; i++)
                foreach (var sa in new[] { "web", "api" })
                    k.Record(At(0.1), "AccountRow", new { site, @namespace = Ns(i), name = sa, clientId = sa == "web" ? $"c1e7a0de-0000-4000-8000-{i:D12}" : null });
            for (var i = 0; i < slices; i++)
            {
                var ns = Ns(i);
                var env = new Dictionary<string, object[]>
                {
                    ["web"] = [new { name = "CACHE_HOST", value = $"cache-{i}.redis.cache.windows.net" }, new { name = "API_URL", value = $"http://api.{ns}.svc.cluster.local:8080" }, new { name = "LOG_LEVEL", value = "info" }],
                    ["api"] = [new { name = "DATABASE_HOST", value = $"database.{ns}.svc.cluster.local" }],
                };
                foreach (var (d, r) in new[] { ("web", 3), ("api", 2) })
                {
                    k.Record(At(0.2), "UnitRow", new { site, @namespace = ns, name = d, replicas = r });
                    foreach (var setting in JsonSerializer.SerializeToElement(env[d]).EnumerateArray())
                    {
                        var variable = setting.GetProperty("name").GetString();
                        var value = setting.GetProperty("value").GetString()!;
                        if (variable == "LOG_LEVEL") continue;
                        var host = Uri.TryCreate(value, UriKind.Absolute, out var url) ? url.Host : value;
                        k.Record(At(0.2), "HostReferenceRow", new { site, @namespace = ns, unit = d, variable, host });
                    }
                }
            }
            for (var i = 0; i < slices; i++)
            {
                var ns = Ns(i);
                foreach (var name in new[] { "web", "api" })
                {
                    var address = name == "web" ? Ip(11, i * 4L + 1) : Ip(13, i);
                    k.Record(At(0.4), "ServiceRow", new { site, @namespace = ns, name, address });
                    k.Record(At(0.4), "SelectsRow", new { site, @namespace = ns, service = name, unit = name });
                }
                k.Record(At(0.4), "ServiceRow", new { site, @namespace = ns, name = "database", externalName = Endpoints(i)[2].Host });
            }
            for (var i = 0; i < slices; i++)
                for (var p = 0; p < 5; p++)
                {
                    var name = podNames[p]; var dep = p < 3 ? "web" : "api";
                    k.Record(At(1), "InstanceRow", new { site, uid = $"uid-{i}-{name}", @namespace = Ns(i), name,
                        phase = "Running", hostName = NodeOf(i, p), restarts = 0, ready = true, account = dep, unit = dep });
                }
            for (var i = 0; i < slices; i++)
                foreach (var (dep, first, count) in new[] { ("web", 0, 3), ("api", 3, 2) })
                    for (var p = first; p < first + count; p++)
                        k.Record(At(2), "EndpointRow", new { site, @namespace = Ns(i), service = dep, address = Ip(12, i * 8L + p), instanceUid = $"uid-{i}-{podNames[p]}" });
            var ev = 0L;
            for (var m = 0; m < minutes; m++)
            {
                if (m is >= 4 and <= 6)
                    for (var q = 0; q < 3; q++)
                        for (var i = 0; i < slices; i++)
                        {
                            if (!Scenario(i, 3)) continue;
                            var sec = m * 60 + 5 + q * 15;
                            k.Record(At(sec), "EventRow", new { site, eventId = $"ev-{ev}/1", time = Iso(At(sec)), @namespace = Ns(i), kind = "Instance", name = "web-7d4-3", reason = "BackOff", type = "Warning", count = 1, message = "back-off restarting container" });
                            ev++;
                        }
            }
            records += k.Records;
        }

        // ---- Hubble: per minute one flow for each active pod pair (pair p of each namespace in turn, web to api) and the namespace's four flows to its private endpoints; the database endpoint drops in scenario B ----
        (int Src, int Dst)[] candidates = [(0, 3), (1, 4), (2, 3), (0, 4), (1, 3), (2, 4)];
        using (var h = new CaptureFile(Path.Combine(outDir, "hubble", "flows.ndjson")))
        {
            var perMinute = pairs + 4L * slices;
            for (var m = 0; m < minutes; m++)
            {
                var j = 0L;
                DateTimeOffset Next() => At(m * 60 + 1 + 57.0 * j++ / perMinute);
                for (var p = 0; p < pairs; p++)
                {
                    var (i, c) = (p % slices, p / slices); var (s, d) = candidates[c];
                    var t = Next();
                    h.Record(t, "FlowRow", new { time = Iso(t), site, verdict = "FORWARDED", srcNamespace = Ns(i), srcInstance = podNames[s], dstNamespace = Ns(i), dstInstance = podNames[d] });
                }
                for (var i = 0; i < slices; i++)
                {
                    var pe = Endpoints(i);
                    foreach (var (s, e) in new[] { (0, 0), (1, 1), (3, 2), (4, 2) })
                    {
                        var t = Next();
                        var verdict = e == 2 && Scenario(i, 2) && m is >= 6 and <= 8 ? "DROPPED" : "FORWARDED";
                        h.Record(t, "FlowRow", new { time = Iso(t), site, verdict, srcNamespace = Ns(i), srcInstance = podNames[s], dstAddress = pe[e].Address, dstName = pe[e].Host });
                    }
                }
            }
            records += h.Records;
        }

        // ---- Azure Resource Graph at 3 s: the cluster, its node machines, load balancer and network, and the platform of every namespace ----
        using (var a = new CaptureFile(Path.Combine(outDir, "arg", "resources.ndjson")))
        {
            void Arg(string rid, string name, string type, string rg, object? properties = null)
            {
                var extra = JsonSerializer.SerializeToElement(properties);
                string? Field(string key) => extra.ValueKind == JsonValueKind.Object && extra.TryGetProperty(key, out var value) ? value.GetString() : null;
                string? parentId = rg == NodeRg ? clusterId : null, address = null, linkedId = null;
                if (type == "microsoft.network/privateendpoints")
                {
                    parentId = vnetId;
                    address = extra.GetProperty("customDnsConfigs")[0].GetProperty("ipAddresses")[0].GetString();
                    linkedId = extra.GetProperty("privateLinkServiceConnections")[0].GetProperty("properties").GetProperty("privateLinkServiceId").GetString();
                }
                else if (type == "microsoft.apimanagement/service/backends")
                {
                    parentId = rid[..rid.LastIndexOf("/backends/", StringComparison.Ordinal)];
                    address = new Uri(Field("url")!).Host;
                }
                a.Record(At(3), "ResourceRow", new { id = rid, name, type, location = "north", resourceGroup = rg, subscriptionId = Sub, parentId, address, linkedId,
                    clientId = Field("clientId"), principalId = Field("principalId"), scope = Field("scope") });
            }
            Arg(clusterId, "aks-synth", "microsoft.containerservice/managedclusters", "rg-synth");
            for (var n = 0; n < nodeCount; n++) Arg($"/subscriptions/{Sub}/resourcegroups/{NodeRg}/providers/microsoft.compute/virtualmachines/{Node(n)}", Node(n), "microsoft.compute/virtualmachines", NodeRg);
            Arg($"/subscriptions/{Sub}/resourcegroups/{NodeRg}/providers/microsoft.network/loadbalancers/kubernetes", "kubernetes", "microsoft.network/loadbalancers", NodeRg);
            Arg(vnetId, "vnet-synth", "microsoft.network/virtualnetworks", NodeRg);
            for (var i = 0; i < slices; i++)
            {
                var rg = $"rg-{Ns(i)}"; var pe = Endpoints(i); var apim = $"{Rg(i)}/microsoft.apimanagement/service/apim-{i}";
                Arg(pe[0].Target, $"cache-{i}", "microsoft.cache/redis", rg);
                Arg(pe[1].Target, $"assets{i}", "microsoft.storage/storageaccounts", rg);
                Arg(pe[2].Target, $"pg-{i}", "microsoft.dbforpostgresql/flexibleservers", rg);
                Arg(apim, $"apim-{i}", "microsoft.apimanagement/service", rg);
                Arg($"{apim}/backends/api", "api", "microsoft.apimanagement/service/backends", rg, new { url = $"http://{Ip(13, i)}/api", protocol = "http" });
                foreach (var (name, address, targetId, host) in pe)
                    Arg($"{Rg(i)}/microsoft.network/privateendpoints/{name}", name, "microsoft.network/privateendpoints", rg, new
                    {
                        subnet = new { id = $"{vnetId}/subnets/endpoints" }, customDnsConfigs = new[] { new { fqdn = host, ipAddresses = new[] { address } } },
                        privateLinkServiceConnections = new[] { new { name, properties = new { privateLinkServiceId = targetId } } },
                    });
                var principal = $"9a1b2c3d-0000-4000-8000-{i:D12}";
                Arg($"{Rg(i)}/microsoft.managedidentity/userassignedidentities/id-web-{i}", $"id-web-{i}", "microsoft.managedidentity/userassignedidentities", rg, new { clientId = $"c1e7a0de-0000-4000-8000-{i:D12}", principalId = principal });
                Arg($"{pe[1].Target}/providers/microsoft.authorization/roleassignments/ra-web-blob-{i}", $"ra-web-blob-{i}", "microsoft.authorization/roleassignments", rg,
                    new { principalId = principal, scope = pe[1].Target, roleDefinitionId = "/providers/Microsoft.Authorization/roleDefinitions/2a2b9908-6ea1-4ae2-8e65-a410df84e7d1" });
            }
            records += a.Records;
        }

        // ---- Prometheus at 62 s of each minute: drop rate and forward rate, two samples per node and metric ----
        using (var pr = new CaptureFile(Path.Combine(outDir, "prometheus", "range.ndjson")))
        {
            for (var m = 0; m < minutes; m++)
                foreach (var metric in new[] { "cilium_drop_rate", "cilium_forward_rate" })
                    for (var n = 0; n < nodeCount; n++)
                        for (var q = 0; q < 2; q++)
                            pr.Record(At(m * 60 + 62), "MetricRow", new { time = Iso(t0.AddSeconds(m * 60 + q * 30)), site,
                                metric = metric["cilium_".Length..], series = $"direction=\"egress\",instance=\"{Node(n)}\"", instance = Node(n),
                                value = decimal.Parse((metric == "cilium_drop_rate" ? 0.002 : 150 + 40 * Math.Sin(m + q + n)).ToString("F4", CultureInfo.InvariantCulture), CultureInfo.InvariantCulture) });
            records += pr.Records;
        }

        // ---- Azure Monitor at 61 s of each minute: the cluster's CPU and one metric of each platform resource; scenario A (the cache) and B (the database) ----
        using (var am = new CaptureFile(Path.Combine(outDir, "azure-metrics", "platform.ndjson")))
        {
            void Metric(string rid, string name, int m, double value)
            {
                am.Record(At(m * 60 + 61), "ResourceMetricRow", new { time = Iso(At(m * 60)), resourceId = rid, metric = name == "node_cpu_usage_percentage" ? "cpu_percent" : name, value });
            }
            for (var m = 0; m < minutes; m++)
            {
                Metric(clusterId, "node_cpu_usage_percentage", m, 35 + m % 3);
                for (var i = 0; i < slices; i++)
                {
                    var pe = Endpoints(i);
                    Metric(pe[0].Target, "serverLoad", m, Scenario(i, 1) && m is >= 4 and <= 6 ? 85 : 20 + (m + i) % 4);
                    Metric(pe[2].Target, "is_db_alive", m, Scenario(i, 2) && m is >= 6 and <= 8 ? 0 : 1);
                    Metric($"{Rg(i)}/microsoft.apimanagement/service/apim-{i}", "FailedRequests", m, 0);
                    Metric(pe[1].Target, "Availability", m, 100);
                }
            }
            records += am.Records;
        }

        // ---- Activity Log: one operation a minute on the cache of one namespace in fifty ----
        using (var al = new CaptureFile(Path.Combine(outDir, "activity-log", "backfill.ndjson")))
        {
            for (var m = 0; m < minutes; m++)
                for (var i = m % 50; i < slices; i += 50)
                {
                    var t = At(m * 60 + 30);
                    al.Record(t.AddSeconds(2), "ActivityRow", new { time = Iso(t), eventId = $"mgmt-{m}-{i}", resourceId = Endpoints(i)[0].Target,
                        status = "Succeeded", operation = "microsoft.cache/redis/write", caller = "operator@example.invalid" });
                }
            records += al.Records;
        }

        // ---- authored: the capabilities of shop and the services that realize them ----
        using (var au = new CaptureFile(Path.Combine(outDir, "authoring", "authoring.ndjson")))
        {
            foreach (var (cap, name, owner, parent) in new[] { ("commerce", "Commerce", "team-shop", (string?)null), ("storefront", "Storefront", "team-shop", "commerce"), ("ordering", "Ordering", "team-shop", "commerce"), ("data-platform", "Data platform", "team-data", null) })
                au.Record(At(0.5), "CapabilityRow", new { capId = cap, name, owner, status = "active", parentId = parent });
            foreach (var (cap, svc) in new[] { ("storefront", "web"), ("ordering", "api"), ("data-platform", "database") })
                au.Record(At(0.6), "RealizesRow", new { capId = cap, site, @namespace = "shop", service = svc });
            records += au.Records;
        }
        Console.WriteLine($"# gen-estate: {slices:N0} namespaces, {nominalNodes:N0} nominal nodes (pods {slices * 5L:N0}, Services {slices * 3L:N0}, Azure resources {slices * 10L + nodeCount + 3:N0}), {nodeCount:N0} Kubernetes nodes, {pairs:N0} active pod pairs and {4L * slices:N0} endpoint flows per minute, {minutes} minutes: {records:N0} records in {sw.Elapsed.TotalSeconds:F1} s to {outDir}");
        return 0;
    }
}
