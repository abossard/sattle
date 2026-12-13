// A Kubernetes watch that survives: lists, watches from the list's resourceVersion, resumes after drops,
// and relists (with markers in the stream) when the server says the resourceVersion expired.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { startChild, sleep } from './supervise.mjs';

const exec = promisify(execFile);
const EXPIRED = /too old resource version|Expired|\b410\b|Gone/i;

export const watchPaths = new Map([
  ['/api/v1/namespaces', 'NamespaceList'], ['/api/v1/nodes', 'NodeList'],
  ['/api/v1/pods', 'PodList'], ['/api/v1/services', 'ServiceList'], ['/api/v1/events', 'EventList'],
  ['/apis/apps/v1/deployments', 'DeploymentList'], ['/apis/apps/v1/replicasets', 'ReplicaSetList'],
  ['/apis/apps/v1/statefulsets', 'StatefulSetList'], ['/apis/apps/v1/daemonsets', 'DaemonSetList'],
  ['/apis/batch/v1/jobs', 'JobList'], ['/apis/batch/v1/cronjobs', 'CronJobList'],
  ['/apis/discovery.k8s.io/v1/endpointslices', 'EndpointSliceList'],
]);

export function checkList(path, list) {
  if (!watchPaths.has(path) || list?.kind !== watchPaths.get(path) || !Array.isArray(list.items)
      || typeof list.metadata?.resourceVersion !== 'string' || !list.metadata.resourceVersion
      || list.metadata.continue || list.metadata.remainingItemCount) {
    throw new Error('wrong kind or incomplete Kubernetes list');
  }
}

export async function watchKind({ path, kubeconfig, emit, marker, isStopping, register, watchSeconds = 300, startRv }) {
  const env = { ...process.env, KUBECONFIG: kubeconfig };
  let rv = startRv ?? null; // startRv is a test knob: a bogus value provokes the expiry path
  let reason = 'start';
  let backoff = 1000;

  while (!isStopping()) {
    if (rv === null) { rv = await relist(reason); if (rv === null) { await sleep(backoff); backoff = Math.min(backoff * 2, 30_000); continue; } }
    backoff = 1000;
    const startRv0 = rv;
    let expired = false;
    const child = startChild('kubectl', ['get', '--raw', `${path}?watch=1&allowWatchBookmarks=true&resourceVersion=${rv}&timeoutSeconds=${watchSeconds}`], {
      env,
      onLine: (line) => {
        let ev;
        try { ev = JSON.parse(line); } catch { expired = true; return; }
        const next = ev?.object?.metadata?.resourceVersion;
        if (expired || !['ADDED', 'MODIFIED', 'DELETED', 'BOOKMARK'].includes(ev?.type)
            || typeof next !== 'string' || !next) { expired = true; return; }
        rv = next;
        emit('kubernetes-watch', ev, { path, startResourceVersion: startRv0 });
      },
    });
    register(child);
    const { code, stderr } = await child.done;
    if (isStopping()) return;
    if (expired || EXPIRED.test(stderr)) { rv = null; reason = 'expired'; marker({ event: 'watch-expired', path, lastResourceVersion: startRv0 }); continue; }
    if (code !== 0) { marker({ event: 'watch-error', path, code, stderr: stderr.slice(-200) }); await sleep(backoff); backoff = Math.min(backoff * 2, 30_000); }
    // exit 0 is the server-side timeout: resume from the latest resourceVersion
  }

  // List current state into the stream between markers. Returns the list's resourceVersion, or null on failure.
  async function relist(why) {
    marker({ event: 'relist-start', path, reason: why });
    try {
      const { stdout } = await exec('kubectl', ['get', '--raw', path], { env, maxBuffer: 512 * 1024 * 1024 });
      const list = JSON.parse(stdout);
      checkList(path, list);
      const meta = { list: { kind: list.kind, apiVersion: list.apiVersion, resourceVersion: list.metadata.resourceVersion }, path, relist: why };
      for (const item of list.items) emit('kubernetes-list', item, meta);
      marker({ event: 'relist-end', path, reason: why, resourceVersion: list.metadata.resourceVersion, count: list.items.length });
      return list.metadata.resourceVersion;
    } catch (e) {
      marker({ event: 'relist-failed', path, reason: why, error: String(e.message).slice(0, 200) });
      return null;
    }
  }
}
