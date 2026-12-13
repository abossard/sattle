import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { envelope } from '../capture/lib/envelope.mjs';
import { sink } from '../capture/lib/sink.mjs';
import { createDiscovery } from './convert.mjs';

const root = resolve(import.meta.dirname, '../..');
const secret = Buffer.alloc(32, 1);
const time = n => new Date(Date.UTC(2026, 0, 1, 0, 0, n)).toISOString();
const native = (source, payload, n = 0, meta = {}) => envelope({ source, payload, capturedAt: time(n), seq: n, meta });
const cluster = 'cluster-private';
const path = '/api/v1/pods';
const object = (kind, uid, ip, parent) => ({
  kind, metadata: { uid, resourceVersion: '10', name: uid, namespace: 'ns-private',
    ownerReferences: parent ? [{ controller: true, kind: 'StatefulSet', uid: parent, name: parent }] : [] },
  status: { podIP: ip, conditions: [{ type: 'Ready', status: 'True' }] },
});
const pods = [object('Pod', 'p1', '192.0.2.1', 'c1'), object('Pod', 'p2', '192.0.2.2', 'c2'),
  object('Pod', 'p3', '192.0.2.3', 'c3')];
const listed = obj => native('kubernetes-list', obj, 0, { cluster, list: { kind: obj.kind + 'List' } });
const state = [1, 2, 3].map(n => object('StatefulSet', 'c'+n)).concat(pods).map(listed);
const packet = (n = 1, to = 2) => native('hubble', { flow: {
  uuid: 'wire-' + n, time: time(n), verdict: 'FORWARDED', is_reply: false, traffic_direction: 'EGRESS',
  trace_observation_point: 'FROM_ENDPOINT', source: { cluster_name: cluster }, destination: { cluster_name: cluster },
  IP: { source: '192.0.2.1', destination: '192.0.2.' + to }, l4: { TCP: {
    source_port: 31234, destination_port: 5672, flags: { SYN: true, ACK: false },
  } },
} }, n);
const marker = (event, n, fields = {}) => native('sattle-forwarder', { event, path, ...fields }, n, { cluster });
const confirm = (n, list = pods) => [
  marker('relist-start', n),
  ...list.map(obj => native('kubernetes-list', obj, n, { path, cluster, relist: 'confirm',
    list: { kind: 'PodList', resourceVersion: '20' } })),
  marker('relist-end', n + 1, { resourceVersion: '20', count: list.length }),
];
const convert = (events, options = {}) => events.flatMap(createDiscovery({ secret, ...options }));
const values = rows => rows.map(e => e.payload.values).filter(Boolean);

test('renaming, hidden labels, key text and the private client do not change permitted data', () => {
  const inputs = [...state, packet()];
  const shadow = structuredClone(inputs);
  for (const e of shadow) {
    e.key = 'answer-private';
    e.meta.receiver = 'answer-private';
    if (e.payload.metadata) {
      Object.assign(e.payload.metadata, { name: 'renamed', namespace: 'renamed', labels: { x: 'answer-private' } });
      e.payload.spec = { containers: [{ image: 'answer-private' }], env: [{ value: 'answer-private' }] };
    } else {
      e.payload.flow.destination_names = ['answer-private'];
      e.payload.flow.receiver = 'answer-private';
    }
  }
  const seen = convert(inputs);
  assert.equal(JSON.stringify(convert(shadow)), JSON.stringify(seen));
  assert.doesNotMatch(JSON.stringify(seen), /private|192\.0\.2\.|wire-1|:"p[123]"|:"c[123]"|:5672[,}]/);
  assert.notEqual(JSON.stringify(convert(inputs, { secret: Buffer.alloc(32, 2) })), JSON.stringify(seen));
  assert.throws(() => convert([native('authoring', { receiver: 'answer-private' })]), /Unsupported/);
  assert.throws(() => convert(seen), /Unsupported/);
  const delayed = structuredClone(inputs);
  delayed.at(-1).capturedAt = time(3);
  assert.notEqual(JSON.stringify(convert(delayed)), JSON.stringify(seen));
  assert.equal(values(convert(inputs, { families: 'N' })).at(-1).dst, undefined);
  assert.ok(values(convert(inputs, { families: 'K' })).every(v => v.family !== 'N'));
  assert.ok(values(convert(inputs, { owners: false })).every(v => !v.owner));
  assert.deepEqual(convert([packet()], { families: 'K' }), []);
  const loss = native('hubble', { lost_events: { num_events_lost: null } }, 1);
  assert.deepEqual(convert([loss], { families: 'K' }), []);
  const [gap] = values(convert([loss])).filter(v => v.family);
  assert.equal(gap.kind, 'Gap');
  assert.equal(gap.count, undefined);
});

test('the observed address determines the endpoint, independently of the proposed receiver', () => {
  const ids = values(convert(state)).filter(v => v.kind === 'Pod').map(v => v.subject);
  for (const alternate of [false, true]) {
    const rows = Array.from({ length: 100 }, (_, i) => {
      const target = 2 + (i + Number(alternate && i < 50)) % 2;
      const observation = packet(1, target);
      observation.payload.flow.uuid = 'wire-' + i;
      observation.payload.flow.receiver = 'p' + (5-target);
      return observation;
    });
    const observed = values(convert([...state, ...rows, ...confirm(2)])).filter(v => v.family === 'N');
    assert.ok(observed.slice(0, 100).every(v => v.reason === 'unverifiedBinding' && !v.src && !v.dst));
    const packets = observed.slice(100);
    assert.equal(packets.length, 100);
    packets.forEach((p, i) => assert.equal(p.dst, ids[1 + (i + Number(alternate && i < 50)) % 2]));
    for (const row of rows) delete row.payload.flow.IP.destination;
    assert.ok(values(convert([...state, ...rows, ...confirm(2)])).filter(v => v.family === 'N').every(p => !p.dst));
  }
  const ambiguous = listed(object('Pod', 'other', '192.0.2.2', 'c3'));
  assert.equal(values(convert([...state, ambiguous, packet()])).at(-1).dst, undefined);
  const event = packet();
  event.payload.flow.time = '2026-01-01T00:00:01.000000001Z';
  assert.equal(values(convert([...state, event])).at(-1).dst, undefined);
});

test('an interrupted list, watch loss or withdrawal cannot leave an active endpoint', () => {
  const deleted = native('kubernetes-watch', { type: 'DELETED',
    object: { ...pods[1], metadata: { ...pods[1].metadata, resourceVersion: '11' } } }, 2, { cluster, path });
  const after = convert([...state, deleted, listed(pods[1]), packet(3)]);
  assert.ok(after.some(e => e.payload.deleted));
  assert.equal(values(after).at(-1).dst, undefined);
  const items = pods.map(obj => native('kubernetes-list', obj, 3, {
    path, cluster, relist: 'expired', list: { kind: 'PodList', resourceVersion: '12' },
  }));
  const prefix = [...state, marker('watch-expired', 1), marker('relist-start', 2)];
  const end = marker('relist-end', 4, { resourceVersion: '12', count: 3 });
  for (const omitted of [1, 2]) {
    const lost = convert([...prefix, ...items.slice(omitted), end, packet(5)]);
    assert.equal(values(lost).at(-1).dst, undefined);
    assert.ok(lost.some(e => e.payload.reason === 'inventoryGap'));
  }
  const recovered = convert([...prefix, ...items, end, packet(5), ...confirm(6)]);
  assert.ok(values(recovered).at(-1).dst);
  assert.equal(JSON.stringify(recovered), JSON.stringify(convert([...prefix, ...items.reverse(), end, packet(5), ...confirm(6)])));
});

test('inventory, permission, platform records, queue metrics and processor use stay separate', () => {
  const sensor = JSON.parse(readFileSync(join(root, 'lab/collector/recordings/app-metrics.ndjson'), 'utf8').split('\n')[0]).response[0];
  const events = [native('arg', { id: 'resource-private', type: 'type-private' }),
    native('arg', { id: 'role-private', type: 'Microsoft.Authorization/roleAssignments',
      properties: { principalId: 'actor-private', roleDefinitionId: 'scope-private', scope: 'resource-private' } }),
    native('activity-log', { operationId: 'operation-private', resourceId: 'resource-private',
      eventTimestamp: time(0), status: { value: 'Succeeded' } }),
    native('azure-metrics', { value: [{ name: { value: 'ActiveMessages' }, timeseries: [{ data: [{ timeStamp: time(0), average: 5 }] }] }] },
      1, { resourceId: 'queue-private', interval: 'PT1M' }), sensor];
  const items = values(convert(events)).filter(v => v.family);
  assert.deepEqual([...new Set(items.map(v => v.family))], ['I', 'P', 'L', 'Q', 'M']);
  assert.equal(items[0].subject, items[1].scope);
  assert.equal(items[2].scope, items[0].subject);
  const usage = items.find(m => m.metric === 'UsageNanoCores' && m.aggregate === 'total');
  assert.equal(usage.value, 2401268);
  assert.equal(usage.unit, 'nanocores');
  assert.equal(usage.grain, 'PT1M');
  assert.doesNotMatch(JSON.stringify(items), /private|SUBSCRIPTIONS/);
  const metric = dimensions => values(convert([native('eventhub:metrics', { records: [{
    resourceId: 'private', metricName: 'ActiveMessages', time: time(0), timeGrain: 'PT1M', dimensions,
    total: 5, count: 1,
  }] })])).filter(v => v.family === 'Q');
  const axes = [{ name: 'EntityName', value: 'private' }, { name: 'Instance', value: 'second-private' }];
  const first = metric(axes);
  assert.deepEqual(first.map(v => v.value), [5, 1]);
  assert.doesNotMatch(JSON.stringify(first), /private|EntityName|Instance/);
  assert.deepEqual(metric([...axes].reverse()), first);
  assert.notEqual(metric([axes[0]])[0].subject, first[0].subject);
  assert.notEqual(metric([])[0].subject, first[0].subject);
  assert.equal(metric([axes[0], axes[0]])[0].kind, 'Gap');
});

test('the lab producer and the release engine show only supported transport', async t => {
  const cli = process.env.SATTLE_TEST_CLI || join(root, 'engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll');
  const folder = mkdtempSync(join(tmpdir(), 'discovery-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const command = (...params) => {
    const run = spawnSync('dotnet', [cli, ...params, '--defs', join(import.meta.dirname, 'definitions'), '--space', 'discovery'],
      { cwd: folder, encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr + run.stdout);
    return run.stdout;
  };
  assert.match(command('check', '--plan'), /plan connections/);
  const events = [...state, packet(), ...confirm(2)];
  const received = [];
  const producer = sink({
    async createBatch() {
      return { count: 0, entries: [], tryAdd(e) { this.entries.push(e); this.count++; return true; } };
    },
    async sendBatch(batch) { received.push(...batch.entries.map(e => JSON.parse(e.body))); },
  }, '0');
  const send = createDiscovery({ secret });
  for (const e of events.flatMap(send)) producer.add({ body: JSON.stringify(e), seq: e.seq, at: e.capturedAt });
  await producer.flush();
  const original = received.slice();
  assert.ok(received.at(-1).payload.values.dst);
  const input = join(folder, 'input');
  mkdirSync(input);
  const replay = (name, rejected = 0) => {
    writeFileSync(join(input, 'records.ndjson'), received.map(e => JSON.stringify(e)).join('\n') + '\n');
    const output = join(folder, name);
    assert.match(command('replay', input, '--out', output, '--chunk', '1', '--no-flush', '--lateness', '0s'), new RegExp(`rejected records: ${rejected} `));
    return JSON.parse(readFileSync(join(output, 'connections.final.snapshot.json'))).extent;
  };
  received.splice(0, received.length, ...convert([...state, packet()]));
  assert.equal(replay('pending').relationships.length, 0);
  const newPod = object('Pod', 'replacement', '192.0.2.2', 'c3');
  newPod.metadata.resourceVersion = '12';
  received.push(...convert([...state, packet(), ...confirm(2, [pods[0], newPod, pods[2]])]).slice(received.length));
  assert.equal(replay('reused-address').relationships.length, 0);
  received.splice(0, received.length, ...original);
  const initial = replay('first');
  assert.equal(initial.relationships.length, 1);
  assert.equal(initial.relationships[0].type.value, 'ObservedTransport');
  assert.deepEqual(initial.relationships[0].properties.map(x => x.value.value), Array(4).fill('Unknown'));
  received.push(...send(marker('watch-expired', 4)));
  assert.equal(replay('gap').relationships.length, 0);
  received.length = original.length;
  const fresh = createDiscovery({ secret: Buffer.alloc(32, 2) });
  received.push(...fresh(marker('start', 4)));
  const after = replay('restart');
  assert.equal(after.relationships.length, 0);
  assert.equal(after.entities.length, 0);
  received.length = original.length;
  const reassigned = object('Pod', 'p2', '192.0.2.2', 'c3');
  reassigned.metadata.resourceVersion = '21';
  received.push(...convert([...events, native('kubernetes-watch', { type: 'MODIFIED', object: reassigned }, 4, { cluster, path })]).slice(original.length));
  assert.equal(replay('reassigned').relationships.length, 0);
  const reply = packet();
  reply.payload.flow.is_reply = true;
  received.splice(0, received.length, ...convert([...state, reply, ...confirm(2)]));
  assert.equal(replay('reply').relationships.length, 0);
  received.splice(0, received.length, ...convert(events, { families: 'N' }));
  assert.equal(replay('network').relationships.length, 0);

  const nativeMetric = JSON.parse(readFileSync(join(root, 'lab/collector/recordings/app-metrics.ndjson'), 'utf8').split('\n')[0]).response[0];
  const separate = native('eventhub:metrics', { records: [{
    resourceId: 'private', metricName: 'ServerSendLatency', time: time(0), timeGrain: 'PT1M',
    dimensions: [{ name: 'EntityName', value: 'private' }], average: 18.25,
  }] }, 1);
  const diagnostic = native('AzureDiagnostics', { TimeGenerated: time(2), _ResourceId: 'private', _ItemId: 'log',
    Category: 'private', OperationName: 'private', DurationMs: 0, ResultType: 'Failed' }, 3);
  const good = native('AzureDiagnostics', { ...diagnostic.payload, _ItemId: 'log-2', DurationMs: 32.5, ResultType: 'Success' }, 4);
  const missing = native('AzureDiagnostics', { ...diagnostic.payload, _ItemId: 'log-3', DurationMs: null, ResultType: 'Unknown' }, 5);
  const sendObservations = createDiscovery({ secret });
  received.splice(0, received.length, ...[...state, separate, diagnostic, good, missing, nativeMetric].flatMap(sendObservations));
  assert.equal(replay('provider').relationships.length, 0);
  const snapshot = JSON.parse(readFileSync(join(folder, 'provider/signals.final.snapshot.json'))).extent;
  const detail = e => Object.fromEntries(e.properties.map(p => [p.property.value.split('.').at(-1), p.value.value]));
  const signals = snapshot.entities.filter(e => e.type.value === 'PlatformSignal').map(detail);
  const report = rows => {
    const minutes = rows.filter(e => e.type.value === 'DiagnosticMinute');
    assert.equal(minutes.length, 1);
    return detail(minutes[0]);
  };
  const initialMinute = report(snapshot.entities);
  assert.deepEqual([initialMinute.minute, initialMinute.outcomes, initialMinute.succeeded, initialMinute.reports,
    initialMinute.durations, initialMinute.meanMs, initialMinute.successFraction, initialMinute.result],
  ['2026-01-01T00:00:00Z', '2', '1', '3', '2', '16.25', '0.5', 'Failure observed']);
  assert.equal(signals.filter(p => p.ready === true).length, 3);
  const minutes = signals.filter(p => p.metric === 'UsageNanoCores' && p.aggregate === 'total')
    .map(p => [p.at, p.value, p.unit]).sort();
  assert.deepEqual(minutes, [
    ['2026-11-25T09:39:00Z', '2401268', 'nanocores'],
    ['2026-11-25T09:40:00Z', '2451864', 'nanocores'],
    ['2026-11-25T09:41:00Z', '2466765', 'nanocores'],
  ]);
  const latency = signals.find(p => p.metric === 'ServerSendLatency');
  assert.match(latency.dimensions, /^[a-f0-9]{64}$/);
  assert.deepEqual([latency.value, latency.unit, latency.grain], ['18.25', 'milliseconds', 'PT1M']);
  const log = signals.find(p => p.kind === 'Diagnostic' && p.status === 'Failed');
  assert.deepEqual([log.status, log.value, log.unit], ['Failed', '0', 'milliseconds']);
  for (const signal of signals)
    assert.deepEqual([signal.userHealth, signal.userLatency, signal.userQuality], Array(3).fill('Unknown'));
  const lineage = readFileSync(join(folder, 'provider/signals.lineage.ndjson'), 'utf8').trim().split('\n').map(s => JSON.parse(s));
  assert.equal(lineage.length, signals.length + 1);
  for (const r of lineage) {
    assert.equal(r.complete, true);
    assert.equal(r.sources.length, r.rule === 'reportedResults' ? 3 : 1);
    assert.ok(r.sources.every(s => s.graph === 'master'));
  }
  const change = { ...diagnostic, capturedAt: '2026-11-25T10:01:00Z',
    payload: { ...diagnostic.payload, ResultType: 'Success', DurationMs: 7.5 } };
  received.push(...sendObservations(change));
  replay('revised');
  const revised = report(JSON.parse(readFileSync(join(folder, 'revised/signals.final.snapshot.json'))).extent.entities);
  assert.deepEqual([revised.meanMs, revised.successFraction, revised.result], ['20', '1', 'Incomplete']);
  received.push(...sendObservations({ ...missing, capturedAt: '2026-11-25T10:02:00Z', meta: { deleted: true } }));
  replay('withdrawn');
  const last = report(JSON.parse(readFileSync(join(folder, 'withdrawn/signals.final.snapshot.json'))).extent.entities);
  assert.deepEqual([last.reports, last.result], ['2', 'Reported success']);
  const repeat = { ...diagnostic, capturedAt: change.capturedAt };
  for (const [name, pair, rejected] of [['sameFirst', [repeat, change], 0], ['changedFirst', [change, repeat], 1]]) {
    received.splice(0, received.length, ...convert([diagnostic, ...pair]));
    replay(name, rejected);
    const master = JSON.parse(readFileSync(join(folder, name, 'master.final.snapshot.json'))).extent.entities;
    assert.equal(master.length, 1);
    assert.ok(master[0].properties.some(p => p.value.value === 'versionConflict'));
  }
  const columns = ['TimeGenerated', '_ResourceId', '_ItemId', 'MetricName', 'TimeGrain', 'UnitName', 'Total', 'Count']
    .map(name => ({ name }));
  const valid = [time(0), 'first', 'item-good', 'UsageNanoCores', 'PT1M', 'NanoCores', 100, 1];
  const disputed = [200, 999].map(total => [time(0), 'second', 'item-bad', 'UsageNanoCores', 'PT1M', 'NanoCores', total, 1]);
  for (const [name, rows] of [['mixed', [valid, ...disputed]], ['reversed', [...disputed, valid].reverse()]]) {
    received.splice(0, received.length, ...convert([native('AzureMetrics', { tables: [{ name: 'PrimaryResult', columns, rows }] }, 1)]));
    replay(name);
    const kept = JSON.parse(readFileSync(join(folder, name, 'signals.final.snapshot.json'))).extent.entities.map(detail);
    assert.deepEqual(kept.map(row => row.value).sort(), ['1', '100']);
    assert.equal(new Set(kept.map(row => row.scope)).size, 1);
    assert.ok(received.some(row => row.payload.reason === 'versionConflict'));
    assert.equal(values(received).filter(row => row.kind === 'Measurement').length, 2);
  }
});
