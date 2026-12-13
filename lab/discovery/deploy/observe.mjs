import { setTimeout as wait } from 'node:timers/promises';
import { poll } from '../monitor/query.mjs';
import { createRequire } from 'node:module';
import { envelope, hubEnvelope } from '../../capture/lib/envelope.mjs';
import { startChild, supervise } from '../../capture/lib/supervise.mjs';
import { watchKind, watchPaths } from '../../capture/lib/watch.mjs';

const { KUBECONFIG, TARGET_CLUSTER: cluster, RELAY_ADDRESS, RELAY_TLS_NAME, METRICS_NAMESPACE, MONITOR_WORKSPACE } = process.env;
if (!!cluster !== !!KUBECONFIG || !cluster && !MONITOR_WORKSPACE) throw new Error('Missing reader configuration.');
const shutdown = new AbortController();
const children = new Set();
let stopped = false;
let seq = 0;
let subscription;
const register = child => {
  children.add(child);
  child.done.then(() => children.delete(child));
};
const isStopping = () => stopped;
const write = record => process.stdout.write(JSON.stringify(record) + '\n');
const emit = (source, payload, meta = {}) => write(envelope({
  source, capturedAt: new Date().toISOString(), seq: seq++, payload, meta: { ...meta, cluster },
}));
const marker = ({ event, path, reason, count, resourceVersion }) =>
  emit('sattle-forwarder', { event, path, reason, count, resourceVersion });
const stop = () => {
  stopped = true;
  shutdown.abort();
  for (const child of children) child.kill();
  void subscription?.close();
};
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
process.stdout.once('error', stop);
marker({ event: 'start' });

const loops = !cluster ? [] : [...watchPaths].filter(([, kind]) => kind !== 'EventList').map(([path]) =>
  watchKind({ path, ...(path === '/api/v1/pods' ? { watchSeconds: 15, refresh: true } : {}), kubeconfig: KUBECONFIG, emit, marker, isStopping, register }));
if (RELAY_ADDRESS) {
  loops.push(supervise({
    name: 'hubble', isStopping, register,
    run: () => startChild('hubble', [
      'observe', '--server', RELAY_ADDRESS + ':443', '--tls', '--tls-server-name', RELAY_TLS_NAME,
      '--tls-ca-cert-files', '/relay/ca.crt', '--tls-client-cert-file', '/relay/tls.crt',
      '--tls-client-key-file', '/relay/tls.key', '--last', '0', '--follow', '-o', 'jsonpb',
    ], { env: process.env, onLine: line => {
      try { emit('hubble', JSON.parse(line)); }
      catch { marker({ event: 'hubble-reconnect' }); }
    } }),
    onExit: () => marker({ event: 'hubble-reconnect' }),
  }));
}
if (MONITOR_WORKSPACE) {
  const load = createRequire(new URL('../../capture/package.json', import.meta.url));
  const { WorkloadIdentityCredential } = load('@azure/identity');
  const credentials = new WorkloadIdentityCredential();
  loops.push((async () => {
    let end = Date.now();
    while (!stopped) {
      const start = end - 300000;
      end = Date.now();
      await poll({ workspace: MONITOR_WORKSPACE, credentials, emit, start, end, signal: shutdown.signal });
      await wait(60000, undefined, { signal: shutdown.signal }).catch(error => { if (!stopped) throw error; });
    }
  })());
}
if (METRICS_NAMESPACE) {
  const load = createRequire(new URL('../../capture/package.json', import.meta.url));
  const { EventHubConsumerClient, latestEventPosition } = load('@azure/event-hubs');
  const { WorkloadIdentityCredential } = load('@azure/identity');
  const client = new EventHubConsumerClient('sattle-collector',
    METRICS_NAMESPACE + '.servicebus.windows.net', 'metrics', new WorkloadIdentityCredential());
  subscription = client.subscribe('0', {
    processEvents: async events => {
      for (const event of events) write(hubEnvelope({
        hub: 'metrics', partitionId: '0', event, capturedAt: new Date().toISOString(), seq: seq++,
      }));
    },
    processError: async () => emit('sattle-forwarder', { event: 'poll-failed', poll: 'azure-metrics' }),
  }, { startPosition: latestEventPosition });
}
await Promise.all(loops);
