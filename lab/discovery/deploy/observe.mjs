import { setTimeout as wait } from 'node:timers/promises';
import { flowReader } from '../monitor/flows.mjs';
import { poll } from '../monitor/query.mjs';
import { createRequire } from 'node:module';
import { envelope, hubEnvelope } from '../../capture/lib/envelope.mjs';
import { startChild, supervise } from '../../capture/lib/supervise.mjs';
import { watchKind, watchPaths } from '../../capture/lib/watch.mjs';

export async function observe({ env, write, signal, load, request }) {
  const { KUBECONFIG, TARGET_CLUSTER: cluster, RELAY_ADDRESS, RELAY_TLS_NAME, METRICS_NAMESPACE, MONITOR_WORKSPACE } = env;
  if (!!cluster !== !!KUBECONFIG || !cluster && (!MONITOR_WORKSPACE && !METRICS_NAMESPACE || RELAY_ADDRESS)
      || env.FLOW_STORAGE && !MONITOR_WORKSPACE) throw new Error('Missing reader configuration.');
  const identity = source => {
    const clientId = env[source + '_CLIENT_ID'];
    const tenantId = env[source + '_TENANT_ID'];
    const tokenFilePath = env.AZURE_FEDERATED_TOKEN_FILE;
    if (!clientId || !tenantId || !tokenFilePath) throw new Error('Missing collector identity.');
    const { WorkloadIdentityCredential } = load('@azure/identity');
    return new WorkloadIdentityCredential({ clientId, tenantId, tokenFilePath });
  };
  const credentials = MONITOR_WORKSPACE && identity('MONITOR');
  const receiver = METRICS_NAMESPACE && identity('METRICS');
  const children = new Set();
  let stopped = false;
  let seq = 0;
  const register = child => {
    children.add(child);
    child.done.then(() => children.delete(child));
  };
  const isStopping = () => stopped;
  const emit = (source, payload, meta = {}) => write(envelope({
    source, capturedAt: new Date().toISOString(), seq: seq++, payload, meta: { ...meta, cluster },
  }));
  const marker = ({ event, path, reason, count, resourceVersion }) =>
    emit('sattle-forwarder', { event, path, reason, count, resourceVersion });
  const stop = () => {
    stopped = true;
    for (const child of children) child.kill();
  };
  if (signal.aborted) return;
  signal.addEventListener('abort', stop, { once: true });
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
      ], { env, onLine: line => {
        try { emit('hubble', JSON.parse(line)); }
        catch { marker({ event: 'hubble-reconnect' }); }
      } }),
      onExit: () => marker({ event: 'hubble-reconnect' }),
    }));
  }
  if (MONITOR_WORKSPACE) {
    if (env.FLOW_STORAGE) {
      const flows = flowReader({ account: env.FLOW_STORAGE, credentials, emit, signal, request });
      loops.push((async () => {
        while (!stopped) {
          await flows();
          await wait(60000, undefined, { signal }).catch(error => { if (!stopped) throw error; });
        }
      })());
    }
    loops.push((async () => {
      let end = Date.now();
      while (!stopped) {
        const start = end - 300000;
        end = Date.now();
        await poll({ workspace: MONITOR_WORKSPACE, credentials, emit, start, end, signal, request });
        await wait(60000, undefined, { signal }).catch(error => { if (!stopped) throw error; });
      }
    })());
  }
  let client, subscription;
  try {
    if (METRICS_NAMESPACE) {
      const { EventHubConsumerClient, latestEventPosition } = load('@azure/event-hubs');
      client = new EventHubConsumerClient('sattle-collector',
        METRICS_NAMESPACE + '.servicebus.windows.net', 'metrics', receiver);
      subscription = client.subscribe({
        processEvents: async (events, { partitionId }) => {
          for (const event of events) write(hubEnvelope({
            hub: 'metrics', partitionId, event, capturedAt: new Date().toISOString(), seq: seq++,
          }));
        },
        processError: async () => emit('sattle-forwarder', { event: 'poll-failed', poll: 'azure-metrics' }),
      }, { startPosition: latestEventPosition });
    }
    await Promise.all(loops);
    if (subscription && !stopped) await new Promise(resolve => signal.addEventListener('abort', resolve, { once: true }));
  } finally {
    signal.removeEventListener('abort', stop);
    if (!stopped) stop();
    try { await subscription?.close(); }
    finally { await client?.close(); }
  }
}

if (import.meta.main) {
  const shutdown = new AbortController();
  const stop = () => shutdown.abort();
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
  process.stdout.once('error', stop);
  await observe({ env: process.env, signal: shutdown.signal, request: fetch,
    load: createRequire(new URL('../../capture/package.json', import.meta.url)),
    write: record => process.stdout.write(JSON.stringify(record) + '\n') });
}
