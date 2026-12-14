import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { closeSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, unlinkSync, writeFileSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { watchPaths } from '../../capture/lib/watch.mjs';
import { poll } from '../monitor/query.mjs';
import { observe } from './observe.mjs';
import { createDiscovery } from '../convert.mjs';
import { reviewSettings } from './restoration.mjs';

const run = 'control1';
const id = '11111111-1111-1111-1111-111111111111';
const namespace = 'sattle-' + run;
const settings = {
  apiAddress: '192.0.2.1',
  images: Object.fromEntries(['collector', 'engine', 'canvas'].map(name => [name, 'example.invalid/' + name + '@sha256:' + 'a'.repeat(64)])),
  storage: { stateClass: 'private', rowsClass: 'private', rowsGi: 1, stateGi: 1 },
};
const relay = { enabled: true, address: '192.0.2.2', tlsName: 'relay.invalid', clusterName: 'opaque' };
const metrics = { enabled: true, namespace: namespace + '-example', hubAddress: '192.0.2.3', identityAddress: '192.0.2.4', clientId: id, tenantId: id };
const monitor = { enabled: true, workspace: id, address: '192.0.2.5', identityAddress: '192.0.2.4', clientId: id, tenantId: id };
const command = (executable, args, input) => spawnSync(executable, args, { cwd: import.meta.dirname, input, encoding: 'utf8' });
const render = (values, ns = namespace) => command('helm', ['template', namespace, 'chart', '--namespace', ns, '-f', '-'], JSON.stringify(values));
const manifests = values => {
  const output = render(values);
  assert.equal(output.status, 0, output.stderr);
  const yaml = command('yq', ['eval-all', '-o=json', '[.]', '-'], output.stdout);
  assert.equal(yaml.status, 0, yaml.stderr);
  return JSON.parse(yaml.stdout);
};

test('all image inputs have digests and the collector uses the public converter', () => {
  const recipe = readFileSync(new URL('Dockerfile', import.meta.url), 'utf8');
  const bases = [...recipe.matchAll(/^FROM (\S+) AS (\S+)$/gm)].map(([, base]) => base).filter(base => base !== 'node');
  assert.equal(bases.length, 3);
  for (const base of bases) assert.match(base, /@sha256:[a-f0-9]{64}$/);
  assert.match(recipe, /^FROM node AS collector$/m);
  const validator = readFileSync(new URL('../../../canvas/src/core/validate.ts', import.meta.url), 'utf8');
  for (const [, schema] of validator.matchAll(/from "\.\.\/\.\.\/\.\.\/(brainstorm\/contracts\/schemas\/[^"]+)"/g)) {
    assert.ok(recipe.includes('COPY ' + schema + ' /app/brainstorm/contracts/schemas/'), schema);
  }
  for (const tool of ['kubectl', 'hubble']) {
    const source = recipe.split('\n').find(s => s.startsWith('ADD ') && s.includes('/tmp/' + tool));
    assert.match(source, /^ADD --checksum=sha256:[a-f0-9]{64} https:\/\//);
  }
  for (const source of ['convert.mjs', 'azure/convert.mjs', 'deploy/observe.mjs']) {
    assert.ok(recipe.includes('COPY lab/discovery/' + source + ' /app/lab/discovery/' + source));
  }
  assert.doesNotMatch(recipe, /^COPY (?:\.|lab |canvas |engine |lab\/captures|lab\/\.kube|lab\/demo)/m);
});

test('the target has only the read permissions for the watched kinds', () => {
  const [role, binding] = manifests({ plane: 'target', readerGroup: id });
  assert.equal(role.kind, 'ClusterRole');
  assert.equal(binding.kind, 'ClusterRoleBinding');
  assert.equal(binding.roleRef.name, role.metadata.name);
  assert.deepEqual(binding.subjects, [{ kind: 'Group', name: id, apiGroup: 'rbac.authorization.k8s.io' }]);
  const resources = [];
  for (const r of role.rules) {
    assert.deepEqual(r.verbs, ['list', 'watch']);
    for (const resource of r.resources) resources.push((r.apiGroups[0] ? '/apis/' + r.apiGroups[0] : '/api') + '/v1/' + resource);
  }
  assert.deepEqual(resources.sort(), [...watchPaths.keys()].filter(p => p !== '/api/v1/events').sort());
});

test('the engine cannot mount credentials, write observations or use the collector network policy', () => {
  for (const inputs of [{}, { relay }, { metrics }, { relay, metrics }, { monitor }, { monitor, apiAddress: '' },
    { monitor: { ...monitor, blobAddress: '192.0.2.6' }, apiAddress: '' },
    { metrics, apiAddress: '' }, { monitor, metrics, apiAddress: '' },
    { monitor: { ...monitor, blobAddress: '192.0.2.6', identityAddress: ['192.0.2.4', '192.0.2.8'] },
      metrics: { ...metrics, identityAddress: ['192.0.2.7', '192.0.2.4'], clientId: id.replaceAll('1', '2') } }]) {
    const objects = manifests({ ...settings, ...inputs });
    assert.equal(objects.length, 8);
    assert.ok(objects.every(o => o.metadata.namespace === namespace));
    assert.doesNotMatch(JSON.stringify(objects), /sattle-demo|BACKUP_URL|authoring|--write-definitions|hostNetwork|hostPath|LoadBalancer/);
    const find = (kind, name) => objects.find(o => o.kind === kind && o.metadata.name === name).spec;
    const deny = find('NetworkPolicy', 'isolate');
    assert.deepEqual(deny, { podSelector: {}, policyTypes: ['Ingress', 'Egress'] });
    const sources = find('NetworkPolicy', 'sources');
    assert.deepEqual(sources.podSelector.matchLabels, { app: 'collector' });
    const egress = sources.egress.flatMap(r => r.to.map(p => p.ipBlock?.cidr).filter(Boolean));
    const expected = [inputs.apiAddress ?? settings.apiAddress, inputs.relay?.address, inputs.metrics?.hubAddress,
      inputs.monitor?.address, inputs.monitor?.blobAddress,
      ...new Set([inputs.metrics?.identityAddress, inputs.monitor?.identityAddress].flat())];
    assert.deepEqual(egress, expected.filter(Boolean).map(ip => ip + '/32'));
    const observer = find('Deployment', 'engine').template.spec;
    const reader = find('Deployment', 'collector').template.spec;
    for (const pod of [observer, reader]) {
      assert.equal(pod.automountServiceAccountToken, false);
      assert.equal(pod.securityContext.runAsNonRoot, true);
      for (const c of pod.containers) {
        assert.equal(c.securityContext.readOnlyRootFilesystem, true);
        assert.equal(c.securityContext.allowPrivilegeEscalation, false);
        assert.deepEqual(c.securityContext.capabilities.drop, ['ALL']);
      }
    }
    assert.notEqual(observer.serviceAccountName, reader.serviceAccountName);
    assert.ok(observer.volumes.every(v => !v.secret && !v.projected));
    assert.equal(observer.volumes.find(v => v.name === 'rows').persistentVolumeClaim.readOnly, true);
    assert.equal(observer.containers[0].volumeMounts.find(v => v.name === 'rows').readOnly, true);
    assert.equal(reader.volumes.some(v => v.name === 'relay'), !!inputs.relay);
    assert.equal(reader.volumes.some(v => v.name === 'identity'), !!(inputs.metrics || inputs.monitor));
    assert.equal(reader.volumes.some(v => v.name === 'target'), inputs.apiAddress !== '');
    assert.equal(reader.containers[0].env.find(e => e.name === 'MONITOR_WORKSPACE')?.value, inputs.monitor?.workspace);
    assert.equal(reader.containers[0].env.find(e => e.name === 'FLOW_STORAGE')?.value,
      inputs.monitor?.blobAddress ? 'sattle' + run : undefined);
    assert.ok(reader.volumes.every(v => v.name !== 'state'));
    const container = reader.containers[0];
    const env = Object.fromEntries(container.env.map(e => [e.name, e.value]));
    assert.equal(env.MONITOR_CLIENT_ID, inputs.monitor?.clientId);
    assert.equal(env.MONITOR_TENANT_ID, inputs.monitor?.tenantId);
    assert.equal(env.METRICS_CLIENT_ID, inputs.metrics?.clientId);
    assert.equal(env.METRICS_TENANT_ID, inputs.metrics?.tenantId);
    assert.equal(env.METRICS_NAMESPACE, inputs.metrics?.namespace);
    assert.ok(!env.AZURE_CLIENT_ID && !env.AZURE_TENANT_ID);
    if (inputs.metrics || inputs.monitor) {
      const [token] = reader.volumes.find(v => v.name === 'identity').projected.sources;
      assert.equal(token.serviceAccountToken.audience, 'api://AzureADTokenExchange');
      assert.equal(env.AZURE_FEDERATED_TOKEN_FILE, '/identity/token');
    } else assert.equal(env.AZURE_FEDERATED_TOKEN_FILE, undefined);
    const aliases = reader.volumes.find(v => v.name === 'aliases');
    assert.equal(aliases.secret.secretName, namespace + '-aliases');
    assert.equal(aliases.secret.defaultMode, 0o440);
    assert.deepEqual(aliases.secret.items, [{ key: 'key', path: 'key' }]);
    assert.deepEqual(container.volumeMounts.find(v => v.name === 'aliases'),
      { name: 'aliases', mountPath: '/aliases', readOnly: true });
    assert.equal(container.env.find(e => e.name === 'SATTLE_RUN').value, namespace);
    assert.ok(!container.env.some(e => /key|secret/i.test(e.name)));
    assert.doesNotMatch(JSON.stringify(observer), /aliases|SATTLE_RUN/);
    assert.match(container.args[0], /\| node \/app\/lab\/discovery\/convert.mjs --observer .*3<\/aliases\/key >> \/rows\/input.ndjson/);
    assert.match(container.args[0], /-s \/rows\/input.ndjson.*--restart/);
    assert.equal(command('bash', ['-n'], container.args[0]).status, 0);
    assert.ok(observer.containers[0].args.includes('/rows/input.ndjson'));
    assert.ok(observer.containers[0].args.includes('--read-only'));
  }
  for (const invalid of [{ monitor: { ...monitor, workspace: 'https://unapproved.invalid' } },
                          { monitor: { ...monitor, identityAddress: [] } },
                          { metrics: { ...metrics, identityAddress: ['192.0.2.4', '0.0.0.0/0'] } },
                          { monitor, metrics: { ...metrics, clientId: '' } },
                          { metrics, monitor: { ...monitor, tenantId: '' } },
                          { monitor: { ...monitor, blobAddress: '192.0.2.6', enabled: false } },
                          { monitor, relay, apiAddress: '' }, { plane: 'target' }, { apiAddress: '0.0.0.0/0' }, { apiAddress: '192.0.2.256' },
                          { images: { ...settings.images, engine: 'local:latest' } }, { relay: { enabled: true } },
                          { metrics: { ...metrics, namespace: 'sattle-other-run' } }]) {
    assert.notEqual(render({ ...settings, ...invalid }).status, 0);
  }
  assert.notEqual(render(settings, 'default').status, 0);
  const short = command('helm', ['template', 'sattle-short01', 'chart', '--namespace', 'sattle-short01', '-f', '-'], JSON.stringify(settings));
  assert.notEqual(short.status, 0);
});

test('the Azure Monitor reader reports incomplete queries without exposing the private input', async () => {
  const requests = [], records = [];
  const credentials = { getToken: async scope => {
    requests.push(scope);
    return { token: 'test-private' };
  } };
  const at = '2026-01-01T00:00:00.000Z', middle = '2026-01-01T00:00:30.000Z', end = '2026-01-01T00:01:00.000Z';
  const sample = { TimeGenerated: at, _ResourceId: 'private', _ItemId: 'item-private',
    OperationName: 'operation-private', Category: 'category-private', DurationMs: 0, ResultType: 'Success' };
  const columns = Object.keys(sample).map(name => ({ name }));
  const busy = Array.from({ length: 10001 }, (_, i) =>
    Object.values({ ...sample, TimeGenerated: i < 10000 ? at : middle, _ItemId: 'item-private-' + i }));
  const request = async (url, options) => {
    const { query, timespan } = JSON.parse(options.body);
    requests.push({ url, query, timespan, redirect: options.redirect });
    if (query.startsWith('AzureActivity ')) return { ok: false };
    const [from, until] = timespan.split('/');
    const rows = query.startsWith('AzureMetrics ') ? new Array(10001).fill([]) : busy.filter(([t]) => t >= from && t < until);
    return { ok: true, json: async () => ({ tables: [{ name: 'PrimaryResult', columns, rows }] }) };
  };
  await poll({ workspace: id, credentials, request, start: Date.parse(at), end: Date.parse(end),
    emit: (source, payload, meta) => records.push({ source, payload, meta, v: 1, capturedAt: end }) });
  assert.deepEqual(records.map(x => x.source), ['AzureActivity', 'AzureDiagnostics', 'AzureDiagnostics', 'AzureMetrics']);
  assert.deepEqual(records.slice(1, 3).flatMap(r => r.payload.tables[0].rows), busy);
  assert.equal(requests.length, 10);
  for (let i = 0; i < requests.length; i += 2) {
    const { url, query, timespan, redirect } = requests[i + 1];
    assert.equal(requests[i], 'https://api.loganalytics.azure.com/.default');
    assert.equal(url, 'https://api.loganalytics.azure.com/v1/workspaces/' + id + '/query');
    assert.equal(timespan, i === 4 ? at + '/' + middle : i === 6 ? middle + '/' + end : at + '/' + end);
    assert.equal(redirect, 'error');
    assert.doesNotMatch(query, /AppDependencies|AppRequests|Target|Properties/);
  }
  const result = records.flatMap(createDiscovery());
  assert.doesNotMatch(JSON.stringify(result), /private/);
  const rows = result.map(r => r.payload.values).filter(r => r?.kind);
  assert.equal(rows.filter(r => r.kind === 'Diagnostic').length, busy.length);
  assert.deepEqual(rows.filter(r => r.kind === 'Gap').map(r => r.count), [undefined, undefined, undefined]);
  assert.ok(result.filter(r => 'lost' in r.payload).every(r =>
    r.payload.reason === 'pollFailed' && r.payload.time === at && r.meta.until === end));
  assert.equal(rows[1].value, 0);
  assert.equal(rows[1].unit, 'milliseconds');
});

test('the compiled templates separate hub reception from diagnostic setup', () => {
  const compile = name => {
    const out = command('bicep', ['build', '--no-restore', '--stdout', name + '.bicep']);
    assert.equal(out.status, 0, out.stderr);
    return JSON.parse(out.stdout);
  };
  const sink = compile('sink');
  const find = type => sink.resources.find(r => r.type === type);
  const ns = find('Microsoft.EventHub/namespaces');
  assert.equal(ns.properties.publicNetworkAccess, 'Disabled');
  assert.equal(ns.properties.disableLocalAuth, true);
  assert.equal(find('Microsoft.EventHub/namespaces/eventhubs').properties.partitionCount, 1);
  assert.equal(sink.resources.filter(r => r.type.endsWith('/roleAssignments')).length, 1);
  assert.equal(sink.variables.receiver, 'a638d3c7-ab3a-418d-83e6-5f17a39d4fde');
  const access = find('Microsoft.Authorization/roleAssignments');
  assert.match(access.scope, /Microsoft.EventHub\/namespaces\/eventhubs/);
  assert.match(access.properties.roleDefinitionId, /variables\('receiver'\)/);
  const trust = find('Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials');
  assert.match(trust.properties.subject, /system:serviceaccount:.*:collector/);
  assert.match(trust.properties.issuer, /Microsoft.ContainerService\/managedClusters.*oidcIssuerProfile.issuerURL/);
  assert.deepEqual(trust.properties.audiences, ['api://AzureADTokenExchange']);
  assert.equal(sink.parameters.run.minLength, 8);
  assert.doesNotMatch(JSON.stringify(sink), /listKeys|connectionString/i);
  const setup = compile('diagnostics');
  assert.equal(setup.parameters.run.minLength, 8);
  assert.equal(setup.resources.length, 1);
  const [resource] = setup.resources;
  assert.equal(resource.type, 'Microsoft.Insights/diagnosticSettings');
  assert.match(resource.scope, /Microsoft.ContainerService\/managedClusters/);
  assert.deepEqual(resource.properties.metrics, [{ category: 'AllMetrics', enabled: true }]);
  assert.equal(resource.properties.logs, undefined);
});

test('restoration requires the original inventory and one exact additional setting', () => {
  const prefix = '/subscriptions/' + id + '/resourceGroups/scope/providers/';
  const targetId = prefix + 'Microsoft.ContainerService/managedClusters/target';
  const ruleId = prefix + 'Microsoft.EventHub/namespaces/' + metrics.namespace + '/authorizationRules/RootManageSharedAccessKey';
  const original = { id: targetId + '/providers/Microsoft.Insights/diagnosticSettings/prior', properties: { logs: [] } };
  const before = { targetId, run, ruleId, settings: [original] };
  const next = reviewSettings(before);
  assert.equal(next.state, 'absent');
  const setting = { id: next.id, properties: { eventHubName: 'metrics', eventHubAuthorizationRuleId: ruleId,
    metrics: [{ category: 'AllMetrics', enabled: true }] } };
  assert.equal(reviewSettings(before, [setting, original]).state, 'present');
  assert.equal(reviewSettings(before, [original]).state, 'restored');
  assert.throws(() => reviewSettings({ ...before, settings: [setting] }), /already/);
  assert.throws(() => reviewSettings(before, [setting]), /Other/);
  assert.throws(() => reviewSettings(before, [original, original]), /duplicate/);
  assert.throws(() => reviewSettings(before, [original, { ...setting, properties: { ...setting.properties, workspaceId: 'wrong' } }]), /match/);
});

test('a run keeps opaque identities across processes and detaches old evidence after restart', t => {
  const dir = mkdtempSync(join(tmpdir(), 'sattle-key-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cli = resolve(process.env.SATTLE_TEST_CLI ?? join(import.meta.dirname,
    '../../../engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll'));
  const cluster = 'scope', path = '/api/v1/pods';
  const stamp = n => new Date(Date.UTC(2026, 0, 1, 0, 0, n)).toISOString();
  const input = (source, payload, n, meta = {}) => ({ v: 1, source, payload, capturedAt: stamp(n), meta: { cluster, ...meta } });
  const pods = [1, 2].map(i => ({ kind: 'Pod', metadata: { uid: 'p' + i, resourceVersion: '1',
    ownerReferences: [{ controller: true, kind: 'Deployment', uid: 'c' + i }] }, status: { podIP: '192.0.2.' + i } }));
  const inventory = n => [input('sattle-forwarder', { event: 'start' }, n),
    ...[1, 2].map(i => input('kubernetes-list', { metadata: { uid: 'c' + i, resourceVersion: '1' } }, n,
      { list: { kind: 'DeploymentList' } })),
    ...pods.map(p => input('kubernetes-list', p, n, { list: { kind: 'PodList' } }))];
  const initial = [...inventory(0), input('hubble', { flow: {
    uuid: 'packet', time: stamp(1), verdict: 'FORWARDED', traffic_direction: 'EGRESS', is_reply: false,
    trace_observation_point: 'FROM_ENDPOINT', source: { cluster_name: cluster }, destination: { cluster_name: cluster },
    IP: { source: '192.0.2.1', destination: '192.0.2.2' }, l4: { TCP: { flags: { SYN: true, ACK: false } } },
  } }, 1), input('sattle-forwarder', { event: 'relist-start', path }, 2),
  ...pods.map(p => input('kubernetes-list', p, 2, { path, relist: 'confirm', list: { kind: 'PodList', resourceVersion: '2' } })),
  input('sattle-forwarder', { event: 'relist-end', path, resourceVersion: '2', count: 2 }, 3)];
  const key = randomBytes(32);
  const invoke = (records, name, args, material) => {
    const file = join(dir, 'temporary');
    const fd = openSync(file, 'wx+', 0o400);
    unlinkSync(file);
    try {
      if (material) writeSync(fd, material, 0, material.length, 0);
      const result = spawnSync(process.execPath, [join(import.meta.dirname, '../convert.mjs'), ...args], {
        env: { SATTLE_RUN: name }, input: records.map(r => JSON.stringify(r)).join('\n') + '\n',
        stdio: ['pipe', 'pipe', 'pipe', fd], encoding: 'utf8',
      });
      for (const output of [result.stdout, result.stderr]) {
        assert.ok(!output.includes(key.toString('hex')) && !output.includes(key.toString('base64')));
      }
      if (result.status !== 0) {
        assert.equal(result.stdout, '');
        return null;
      }
      return result.stdout.trim().split('\n').map(s => JSON.parse(s));
    } finally { closeSync(fd); }
  };
  const first = invoke(initial, namespace, ['--observer'], key);
  const second = invoke(inventory(4), namespace, ['--observer', '--restart'], key);
  const subjects = rows => rows.filter(r => r.payload.values?.family === 'K').map(r => r.payload.values.subject).sort();
  assert.ok(first && second);
  assert.equal(subjects(first).length, 4);
  assert.deepEqual(subjects(first), subjects(second));
  assert.notEqual(first[0].payload.values.active, second[0].payload.values.active);
  assert.ok(second.some(r => r.payload.reason === 'collectorRestart' && r.payload.lost === 0));
  assert.notDeepEqual(subjects(first), subjects(invoke(inventory(4), 'sattle-other001', ['--observer'], key)));
  assert.notDeepEqual(subjects(first), subjects(invoke(inventory(4), namespace, ['--observer'], randomBytes(32))));
  assert.notDeepEqual(subjects(invoke(inventory(0), namespace, [], key)), subjects(invoke(inventory(0), namespace, [], key)));
  assert.equal(invoke(initial, namespace, ['--observer'], randomBytes(31)), null);
  assert.equal(invoke(initial, '', ['--observer'], key), null);
  assert.equal(invoke(initial.slice(1), namespace, ['--observer', '--restart'], key), null);
  assert.equal(invoke(initial, namespace, ['--observer', '--assisted'], key), null);
  const capture = join(dir, 'input');
  mkdirSync(capture);
  for (const [rows, count] of [[first, 1], [[...first, ...second], 0]]) {
    const out = join(dir, 'out-' + count);
    writeFileSync(join(capture, 'rows.ndjson'), rows.map(r => JSON.stringify(r)).join('\n') + '\n');
    const replay = spawnSync('dotnet', [cli, 'replay', capture, '--defs', join(import.meta.dirname, '../definitions'),
      '--space', 'discovery', '--chunk', '1', '--no-flush', '--out', out], { cwd: dir, encoding: 'utf8' });
    assert.equal(replay.status, 0, replay.stderr);
    assert.match(replay.stdout, /rejected records: 0 /);
    const graph = JSON.parse(readFileSync(join(out, 'connections.final.snapshot.json'))).extent;
    assert.equal(graph.entities.length, 2);
    assert.equal(graph.relationships.length, count);
  }
});

test('one collector sends Monitor diagnostics, flow blobs and Event Hubs metrics to one graph space', async t => {
  const machines = manifests({ ...settings, apiAddress: '',
    monitor: { ...monitor, blobAddress: '192.0.2.6' }, metrics: { ...metrics, clientId: id.replaceAll('1', '2') } });
  const pod = machines.find(r => r.kind === 'Deployment' && r.metadata.name === 'collector').spec.template.spec;
  const env = Object.fromEntries(pod.containers[0].env.map(entry => [entry.name, entry.value]));
  const credentials = [], scopes = [], records = [], closed = [];
  const shutdown = new AbortController();
  const timer = setTimeout(() => t.diagnostic('Warning. The collector check still runs after 5 s.'), 5000);
  t.after(() => clearTimeout(timer));
  const at = new Date().toISOString();
  const load = name => {
    if (name === '@azure/identity') return {
      WorkloadIdentityCredential: function (options) {
        credentials.push(options);
        return {
          client: options.clientId,
          async getToken(scope) { scopes.push([options.clientId, scope]); return { token: options.clientId }; },
        };
      },
    };
    assert.equal(name, '@azure/event-hubs');
    return { EventHubConsumerClient: function (group, host, hub, identity) {
      assert.deepEqual([group, host, hub, identity.client],
        ['sattle-collector', metrics.namespace + '.servicebus.windows.net', 'metrics', env.METRICS_CLIENT_ID]);
      return { subscribe(handler) {
        for (const partitionId of ['0', '1']) {
          const body = { records: [{ metricName: 'UsageNanoCores', time: at, resourceId: 'private-' + partitionId, timeGrain: 'PT1M', total: 27 }] };
          handler.processEvents([{ body, sequenceNumber: 1, enqueuedTimeUtc: new Date() }], { partitionId });
        }
        return { close() { closed.push('subscription'); } };
      }, close() { closed.push('client'); } };
    } };
  };
  await assert.rejects(observe({ env: { ...env, MONITOR_CLIENT_ID: '', AZURE_CLIENT_ID: env.METRICS_CLIENT_ID },
    load, signal: shutdown.signal }), /Missing collector identity/);
  const request = async (url, options) => {
    assert.equal(options.headers.Authorization, 'Bearer ' + env.MONITOR_CLIENT_ID);
    if (options.method === 'POST') {
      const { query } = JSON.parse(options.body);
      const row = { TimeGenerated: at, _ResourceId: 'private', _ItemId: 'record-private', Category: 'platform',
        OperationName: 'operation', ResultType: 'Success', DurationMs: 4 };
      return Response.json({ tables: [{ name: 'PrimaryResult', columns: Object.keys(row).map(name => ({ name })),
        rows: query.startsWith('AzureDiagnostics ') ? [Object.values(row)] : [] }] });
    }
    if (url.includes('?restype=')) return new Response('<EnumerationResults><Blobs><Blob><Name>part</Name></Blob></Blobs><NextMarker/></EnumerationResults>');
    const flowTuples = [Date.parse(at) + ',192.0.2.1,192.0.2.2,40000,443,6,O,B,NX,,,,'];
    return Response.json({ records: [{ time: at, flowLogVersion: 4, category: 'FlowLogFlowEvent',
      macAddress: '001122334455', targetResourceID: 'private', flowRecords: { flows: [{ flowGroups: [{ flowTuples }] }] } }] },
    { headers: { etag: 'record-version' } });
  };
  await observe({ env, write: row => {
    records.push(row);
    if (records.length === 7) shutdown.abort();
  }, signal: shutdown.signal, load, request });
  assert.equal(records.length, 7);
  assert.deepEqual(records.filter(r => r.source === 'eventhub:metrics').map(r => r.key),
    ['eventhub:metrics/0/1', 'eventhub:metrics/1/1']);
  assert.deepEqual(closed, ['subscription', 'client']);
  assert.deepEqual(credentials.map(c => c.clientId), [env.MONITOR_CLIENT_ID, env.METRICS_CLIENT_ID]);
  assert.ok(credentials.every(c => c.tokenFilePath === '/identity/token' && c.tenantId === id));
  assert.ok(scopes.every(([client]) => client === env.MONITOR_CLIENT_ID));
  assert.equal(scopes.filter(([, scope]) => scope === 'https://storage.azure.com/.default').length, 2);
  assert.equal(scopes.filter(([, scope]) => scope === 'https://api.loganalytics.azure.com/.default').length, 3);
  const rows = records.flatMap(createDiscovery());
  assert.doesNotMatch(JSON.stringify(rows), /private|192\.0\.2\./);
  const dir = mkdtempSync(join(tmpdir(), 'one-observer-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const input = join(dir, 'input'), output = join(dir, 'output');
  mkdirSync(input);
  writeFileSync(join(input, 'rows.ndjson'), rows.map(row => JSON.stringify(row)).join('\n') + '\n');
  const cli = resolve(process.env.SATTLE_TEST_CLI ?? join(import.meta.dirname, '../../../engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll'));
  const replay = spawnSync('dotnet', [cli, 'replay', input, '--defs', join(import.meta.dirname, '../definitions'), '--space',
    'discovery', '--chunk', '1', '--no-flush', '--out', output], { cwd: dir, encoding: 'utf8' });
  assert.equal(replay.status, 0, replay.stderr);
  assert.match(replay.stdout, /rejected records: 0 /);
  const graph = JSON.parse(readFileSync(join(output, 'master.final.snapshot.json'))).extent;
  const kinds = graph.entities.flatMap(e => e.properties.filter(p => p.property.value === 'discovery.kind').map(p => p.value.value));
  assert.deepEqual(kinds.sort(), ['Diagnostic', 'Flow', 'Measurement', 'Measurement']);
  const stop = new AbortController();
  const alone = [];
  const run = observe({ env: { ...env, MONITOR_WORKSPACE: '', FLOW_STORAGE: '' }, load,
    signal: stop.signal, write: row => alone.push(row) });
  try {
    const running = await Promise.race([run.then(() => false), new Promise(resolve => setImmediate(resolve, true))]);
    assert.ok(running);
    assert.equal(alone.length, 3);
  } finally {
    stop.abort();
    await run;
  }
  assert.deepEqual(closed, ['subscription', 'client', 'subscription', 'client']);
});
