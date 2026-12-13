import { createRequire } from 'node:module';
import { envelope, hubEnvelope } from '../../capture/lib/envelope.mjs';
import { startChild, supervise } from '../../capture/lib/supervise.mjs';
import { watchKind, watchPaths } from '../../capture/lib/watch.mjs';

const { KUBECONFIG, TARGET_CLUSTER: cluster, RELAY_ADDRESS, RELAY_TLS_NAME, METRICS_NAMESPACE } = process.env;
if (!cluster || !KUBECONFIG) throw new Error('Missing cluster identity or read configuration.');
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
  for (const child of children) child.kill();
  void subscription?.close();
};
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
process.stdout.once('error', stop);
marker({ event: 'start' });

const loops = [...watchPaths].filter(([, kind]) => kind !== 'EventList').map(([path]) =>
  watchKind({ path, kubeconfig: KUBECONFIG, emit, marker, isStopping, register }));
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
