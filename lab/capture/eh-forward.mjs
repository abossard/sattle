#!/usr/bin/env node
// Unattended live feed: Hubble flows, Kubernetes watch events, metrics polls, the Resource Graph inventory and its changes,
// and the events of the hubs Azure writes to (sattle-activity, sattle-aks) into one single-partition hub
// as envelopes. With --mirror-hubble the flows are also written to the hubble hub. Stream semantics: see CAPTURE-FORMAT.md.
// usage: eh-forward.mjs --namespace <ns> --kubeconfig <file> [--hub sattle-ingest] [--seconds N] [--no-hubble] [--no-metrics] [--mirror-hubble] [--authoring FILE] [--cluster NAME]
//   --authoring FILE  one authoring record per line (signal rules, policies, curations), sent as `authoring` envelopes at every start.
//                     The file is the authored source of the stream: a record re-sent revises the engine's record of the same
//                     kind and id. Within the engine's window of the last 20,000 delivery keys an unchanged record is dropped as
//                     delivered; after it, the file's record is applied again and replaces an edit of that record made since
//                     (in the canvas, for example). Leave --authoring out on a restart that must keep such edits.
//   --cluster NAME    the cluster's name on Kubernetes and Prometheus records; default Cilium's cluster-name
//   env HUBBLE_FILTER  observe filter flags, default "--namespace sattle-demo --namespace demo"
//   env PROM_POLL_SECONDS (60), AZURE_POLL_SECONDS (60, also the Resource Graph changes), QUEUE_MAX_MB per hub (64)
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { createDiscovery } from '../discovery/convert.mjs';
import { parseArgs, promisify } from 'node:util';
import { AzureCliCredential } from '@azure/identity';
import { argPoller } from './lib/arg-poll.mjs';
import { azureMetricsPoller, cachedToken, nextPollMs } from './lib/azure-metrics-poll.mjs';
import { consumer, producer } from './lib/eventhub.mjs';
import { clusterName, envelope, hubEnvelope, withCluster } from './lib/envelope.mjs';
import { sink } from './lib/sink.mjs';
import { newSamples } from './lib/metrics-poll.mjs';
import { startChild, supervise, sleep } from './lib/supervise.mjs';
import { watchKind, watchPaths } from './lib/watch.mjs';

const { values: a } = parseArgs({
  options: {
    namespace: { type: 'string' }, hub: { type: 'string', default: 'sattle-ingest' }, kubeconfig: { type: 'string' }, seconds: { type: 'string' },
    'no-hubble': { type: 'boolean' }, 'no-metrics': { type: 'boolean' }, 'mirror-hubble': { type: 'boolean' }, 'debug-start-rv': { type: 'string' },
    authoring: { type: 'string' }, cluster: { type: 'string' },
    discovery: { type: 'boolean' }, stdin: { type: 'boolean' }, subscription: { type: 'string' },
  },
});
if (a.discovery && (a.authoring || a['mirror-hubble'] || a['debug-start-rv'] || process.env.HUBBLE_FILTER))
  throw new Error('Discovery requires the complete scope without authoring, filters or mirrors.');
const convert = a.discovery ? createDiscovery() : null;
const filter = convert ? '' : process.env.HUBBLE_FILTER ?? '--namespace sattle-demo --namespace demo';
if (a.stdin) {
  if (!convert) throw new Error('Use --discovery with --stdin.');
  for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    if (!line.trim()) continue;
    for (const row of convert(JSON.parse(line))) process.stdout.write(JSON.stringify(row) + '\n');
  }
  await new Promise(resolve => process.stdout.write('', resolve));
  process.exit(0);
}
if (convert && !a.subscription) throw new Error('Specify the subscription for discovery.');
const here = new URL('.', import.meta.url).pathname;
const kubeEnv = { ...process.env, KUBECONFIG: a.kubeconfig };
const startedAt = Date.now();
// the cluster's name as Hubble gives it (Cilium's cluster-name), so Kubernetes and Prometheus records name the cluster the flows do
const cluster = await (async () => {
  try {
    return clusterName(a.cluster ? { given: a.cluster } : await promisify(execFile)('kubectl',
      ['-n', 'kube-system', 'get', 'configmap', 'cilium-config', '-o', 'jsonpath={.data.cluster-name}', '--request-timeout=10s'],
      { env: kubeEnv, timeout: 15_000 }).then((r) => ({ stdout: r.stdout }), (error) => ({ error })));
  } catch (err) { console.error(err.message); process.exit(1); }
})();

// ---- destinations
const ingestClient = producer(a.namespace, a.hub);
const hubbleClient = producer(a.namespace, 'sattle-hubble');
// when a queue is full the sink replaces the events it drops by one marker at their place in the stream
const lossMarker = ({ count, from, to, seq }) => convert
  ? JSON.stringify({ v: 1, source: 'records:EvidenceRow', capturedAt: to, seq, key: `gap/${seq}/${from}`,
    meta: { from, to }, payload: { lost: count, time: from, reason: 'queue-full' } })
  : JSON.stringify(envelope({ source: 'sattle-forwarder', capturedAt: to, seq, payload: { at: to, event: 'dropped', reason: 'queue-full', count, from, to } }));
const ingest = sink(ingestClient, '0', { marker: lossMarker });
const hubbleSink = sink(hubbleClient, '0', { marker: lossMarker });
const sinks = [ingest, hubbleSink];

// ---- one place that turns records into stream events; seq is global and increasing for this process
let seq = 0;
const counts = {};
const monitored = new Map();
const route = (record) => {
  const e = withCluster(record, cluster);
  if (convert && e.source === 'arg') {
    const deletion = e.payload?.properties?.changeType === 'Delete';
    const id = deletion ? e.payload.properties.targetResourceId : e.payload.id;
    const kind = e.payload?.type?.toLowerCase();
    if (id && deletion) monitored.delete(id.toLowerCase());
    else if (id && ['microsoft.containerservice/managedclusters', 'microsoft.network/loadbalancers',
      'microsoft.eventhub/namespaces', 'microsoft.servicebus/namespaces', 'microsoft.app/containerapps'].includes(kind))
      monitored.set(id.toLowerCase(), { kind, id });
  }
  for (const item of convert ? convert(e) : [e]) {
    item.seq = seq++;
    counts[item.source] = (counts[item.source] ?? 0) + 1;
    const ev = { body: JSON.stringify(item), at: item.capturedAt, seq: item.seq };
    ingest.add(ev);
    if (item.source === 'hubble' && a['mirror-hubble']) hubbleSink.add(ev);
  }
};
const emit = (source, payload, meta) => route(envelope({ source, capturedAt: new Date().toISOString(), seq: 0, payload, meta }));
const marker = (payload) => { emit('sattle-forwarder', { at: new Date().toISOString(), ...payload }, payload.path && cluster ? { cluster } : undefined); console.error('marker', JSON.stringify(payload).slice(0, 200)); };
let badLines = 0; // lines that were not JSON: counted, and reported by a marker with the next flush
const forwardLine = (source) => (line) => { // a line from a child: JSON native record
  let rec; try { rec = JSON.parse(line); } catch { badLines++; return; }
  emit(source, rec);
};

marker({ event: 'start', pid: process.pid, hub: a.hub, cluster: cluster || null, hubbleFilter: filter });

// ---- authoring records: the rules of the model travel in the stream, so an engine that reads from this start has them
if (a.authoring) for (const line of readFileSync(a.authoring, 'utf8').split('\n')) if (line.trim()) emit('authoring', JSON.parse(line));

// ---- lifecycle
let stopping = false;
const children = new Set();
const register = (c) => { children.add(c); c.done.then(() => children.delete(c)); };
const isStopping = () => stopping;
const loops = [];

// ---- Kubernetes: a list-then-watch loop per kind
for (const path of watchPaths.keys()) {
  loops.push(watchKind({ path, ...(a.discovery && path === '/api/v1/pods' ? { watchSeconds: 15, refresh: true } : {}), kubeconfig: a.kubeconfig, emit, marker, isStopping, register, startRv: path.endsWith('/pods') ? a['debug-start-rv'] : undefined }));
}

// ---- Hubble: the relay script is restarted with backoff; after a gap it replays what the relay still holds
if (!a['no-hubble']) {
  let lastFlowAt = Date.now();
  loops.push(supervise({
    name: 'hubble', isStopping, register,
    run: (attempt) => {
      const gapSec = Math.ceil((Date.now() - lastFlowAt) / 1000) + 5;
      const env = { ...kubeEnv, HUBBLE_FILTER: filter, ...(attempt > 0 ? { HUBBLE_SINCE: `${gapSec}s` } : {}) };
      return startChild('bash', [`${here}sources/hubble-follow.sh`], { env, onLine: (l) => { lastFlowAt = Date.now(); forwardLine('hubble')(l); } });
    },
    onExit: (x) => marker({ event: 'hubble-reconnect', exitCode: x.code, ranSeconds: Math.round(x.ranMs / 1000), retryInMs: x.backoffMs, stderr: x.stderr.slice(-160) }),
  }));
}

// ---- Telemetry: a poller runs one script at a time, so slow polls never overlap
// Azure metrics polls overlap: each datapoint is its own envelope, keyed by resource, metric, series and time, sent once by
// the first poll that has a value for it; after a restart its key is the one it had, so the engine drops a repeat
let metricsSent = new Map();
const onlyNew = (e) => { if (e.source !== 'azure-metrics') return [e]; const r = newSamples(metricsSent, e); metricsSent = r.state; return r.envelopes; };
const poller = (name, script, args, everySec) => (async () => {
  while (!stopping) {
    const t0 = Date.now();
    const child = startChild('bash', [`${here}sources/${script}`, ...args], {
      env: kubeEnv,
      onLine: (l) => { let e; try { e = JSON.parse(l); } catch { badLines++; return; } e.seq = 0; onlyNew(e).forEach(route); },
    });
    register(child);
    const { code } = await child.done;
    if (code !== 0 && !stopping) marker({ event: 'poll-failed', poll: name, code });
    const wait = Math.max(5_000, everySec * 1000 - (Date.now() - t0));
    for (let waited = 0; waited < wait && !stopping; waited += 500) await sleep(500);
  }
})();
// Azure metrics through the REST API: the resources are looked up once (cluster, its load balancer, the hub namespace)
const azureResources = async () => {
  const script = `source "${here}lib.sh"; load_context
    lb=$(az network lb list -g "$NODE_RG" --query '[0].id' -o tsv); ns=$(az eventhubs namespace show -g "$LAB_RG" -n "$EH_NS" --query id -o tsv)
    jq -nc --arg a "$AKS_ID" --arg l "$lb" --arg n "$ns" '[{kind:"aks",id:$a},{kind:"loadbalancer",id:$l},{kind:"eventhubs",id:$n}] | map(select(.id != ""))'`;
  const { stdout } = await promisify(execFile)('bash', ['-c', script], { env: kubeEnv });
  return JSON.parse(stdout);
};
const azureMetricsLoop = (everySec, windowSec) => (async () => {
  const getToken = cachedToken(new AzureCliCredential());
  let p; let failures = 0; let current;
  while (!stopping) {
    const t0 = Date.now();
    try {
      if (convert) {
        const ids = JSON.stringify([...monitored.keys()]);
        if (ids !== current) {
          p = azureMetricsPoller({ resources: [...monitored.values()], getToken });
          current = ids;
        }
      } else p ??= azureMetricsPoller({ resources: await azureResources(), getToken });
      for (const e of await p.poll(windowSec)) onlyNew(e).forEach(route);
      failures = 0;
    } catch (err) { failures++; if (!stopping) marker({ event: 'poll-failed', poll: 'azure-metrics', failures, error: String(err.message).slice(0, 160) }); }
    const wait = Math.max(5_000, nextPollMs(everySec, failures) - (Date.now() - t0));
    for (let waited = 0; waited < wait && !stopping; waited += 500) await sleep(500);
  }
})();
// Resource Graph: the inventory once, then its changes every `everySec`; a failed snapshot is asked again whole
const subscription = async () => (await promisify(execFile)('bash', ['-c', `source "${here}lib.sh"; load_context; printf %s "$SUB"`], { env: kubeEnv })).stdout;
const resourceGraphLoop = (everySec) => (async () => {
  const getToken = cachedToken(new AzureCliCredential());
  let p; let snapshotDone = false; let failures = 0;
  while (!stopping) {
    const t0 = Date.now();
    try {
      p ??= argPoller({ subscription: a.subscription ?? await subscription(), getToken });
      if (snapshotDone) await p.poll(route); else { await p.snapshot(route); snapshotDone = true; }
      failures = 0;
    } catch (err) { failures++; if (!stopping) marker({ event: 'poll-failed', poll: 'resource-graph', failures, error: String(err.message).slice(0, 160) }); }
    const wait = Math.max(5_000, nextPollMs(everySec, failures) - (Date.now() - t0));
    for (let waited = 0; waited < wait && !stopping; waited += 500) await sleep(500);
  }
})();
loops.push(resourceGraphLoop(Number(process.env.AZURE_POLL_SECONDS ?? 60)));

// ---- The hubs Azure writes to (Activity Log and AKS diagnostic settings): every event goes on as it is, from 10 minutes
// before this start, so a restart within 10 minutes loses nothing; the engine drops the events it has (same keys)
const DIAGNOSTIC_LOOKBACK_MS = 10 * 60 * 1000;
const diagnostics = (convert ? ['sattle-activity'] : ['sattle-activity', 'sattle-aks']).map((hub) => {
  const client = consumer(a.namespace, hub, 'sattle-engine');
  const subscription = client.subscribe({
    processEvents: async (events, ctx) => { for (const event of events) route(hubEnvelope({ hub, partitionId: ctx.partitionId, event, capturedAt: new Date().toISOString(), seq: 0 })); },
    processError: async () => { if (!stopping) marker({ event: 'poll-failed', poll: 'activity-log' }); },
  }, { startPosition: { enqueuedOn: new Date(startedAt - DIAGNOSTIC_LOOKBACK_MS) }, maxBatchSize: 100, maxWaitTimeInSeconds: 5 });
  return { client, subscription };
});

if (!a['no-metrics']) {
  const prom = Number(process.env.PROM_POLL_SECONDS ?? 60);
  // Azure metrics: a minute is accepted while its window is within the late horizon (3 windows of 60 s past the
  // watermark, which trails capture time by 60 s), so latency plus poll interval must stay under about 240 s.
  // Measured latency is under 30 s (CAPTURE-FORMAT.md): poll every 60 s over the last 300 s; newSamples drops repeats.
  const azure = Number(process.env.AZURE_POLL_SECONDS ?? 60);
  if (!convert) loops.push(poller('prometheus', 'prometheus.sh', ['-', String(prom * 2)], prom));
  loops.push(azureMetricsLoop(azure, Math.max(300, azure * 2)));
}

// ---- flush loop and stats
const flushAll = () => sinks.map((k) => k.flush().catch((e) => console.error('send error', String(e.message).slice(0, 120))));
const timer = setInterval(async () => {
  await Promise.all(flushAll());
  if (badLines) { marker({ event: 'dropped', count: badLines, reason: 'non-json' }); badLines = 0; }
}, 1000);
const statsTimer = setInterval(() => {
  const s = { event: 'stats', uptimeSeconds: Math.round((Date.now() - startedAt) / 1000), ingest: ingest.stats(), hubble: hubbleSink.stats(), counts, rssMB: Math.round(process.memoryUsage().rss / 1e6) };
  marker(s);
}, 60_000);

// ---- clean shutdown: stop producers, drain the queues (bounded wait), say goodbye, close
const stop = async (why) => {
  if (stopping) return;
  stopping = true;
  console.error(`stopping (${why})`);
  clearInterval(timer); clearInterval(statsTimer);
  for (const c of children) c.kill();
  await Promise.race([Promise.allSettled([...loops, ...diagnostics.map((d) => d.subscription.close())]), sleep(8000)]);
  marker({ event: 'stop', reason: why, counts });
  // retry until every queue is empty or the deadline passes; events left behind make the exit status non-zero
  const deadline = Date.now() + 15_000;
  for (const k of sinks) {
    while ((!k.idle() || k.stats().queued) && Date.now() < deadline) {
      if (k.idle()) await k.flush().catch((e) => console.error('final send error', String(e.message).slice(0, 120)));
      await sleep(k.stats().queued ? 500 : 50);
    }
  }
  const lost = sinks.reduce((n, k) => n + k.stats().queued, 0);
  await Promise.allSettled([ingestClient.close(), hubbleClient.close(), ...diagnostics.map((d) => d.client.close())]);
  console.error(`eh-forward: sent ingest=${ingest.stats().sent} hubble=${hubbleSink.stats().sent}`, JSON.stringify(counts));
  if (lost) console.error(`eh-forward: ${lost} events were still queued at exit and are lost`);
  process.exit(lost ? 1 : 0);
};
process.on('SIGINT', () => stop('SIGINT'));
process.on('SIGTERM', () => stop('SIGTERM'));
if (a.seconds) setTimeout(() => stop('duration'), Number(a.seconds) * 1000);
