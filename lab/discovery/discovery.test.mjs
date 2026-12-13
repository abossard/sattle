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
      const observation = packet(i+1, target);
      observation.payload.flow.receiver = 'p' + (5-target);
      return observation;
    });
    const packets = values(convert([...state, ...rows])).filter(v => v.family === 'N');
    assert.equal(packets.length, 100);
    packets.forEach((p, i) => assert.equal(p.dst, ids[1 + (i + Number(alternate && i < 50)) % 2]));
    for (const row of rows) delete row.payload.flow.IP.destination;
    assert.ok(values(convert([...state, ...rows])).filter(v => v.family === 'N').every(p => !p.dst));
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
  const recovered = convert([...prefix, ...items, end, packet(5)]);
  assert.ok(values(recovered).at(-1).dst);
  assert.equal(JSON.stringify(recovered), JSON.stringify(convert([...prefix, ...items.reverse(), end, packet(5)])));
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
  const events = [...state, packet()];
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
  assert.equal(received.length, 8);
  const input = join(folder, 'input');
  mkdirSync(input);
  const replay = name => {
    writeFileSync(join(input, 'records.ndjson'), received.map(e => JSON.stringify(e)).join('\n') + '\n');
    const output = join(folder, name);
    assert.match(command('replay', input, '--out', output, '--chunk', '1', '--no-flush', '--lateness', '0s'), /rejected records: 0 /);
    return JSON.parse(readFileSync(join(output, 'connections.final.snapshot.json'))).extent;
  };
  const initial = replay('first');
  assert.equal(initial.relationships.length, 1);
  assert.equal(initial.relationships[0].type.value, 'ObservedTransport');
  assert.deepEqual(initial.relationships[0].properties.map(x => x.value.value), Array(4).fill('Unknown'));
  received.push(...send(marker('watch-expired', 2)));
  assert.equal(replay('gap').relationships.length, 0);
  received.length = 8;
  const fresh = createDiscovery({ secret: Buffer.alloc(32, 2) });
  received.push(...fresh(marker('start', 3)));
  const after = replay('restart');
  assert.equal(after.relationships.length, 0);
  assert.equal(after.entities.length, 0);
  received.length = 8;
  const reassigned = object('Pod', 'p2', '192.0.2.2', 'c3');
  reassigned.metadata.resourceVersion = '11';
  received.push(...convert([...events, native('kubernetes-watch', { type: 'MODIFIED', object: reassigned }, 2, { cluster, path })]).slice(8));
  assert.equal(replay('reassigned').relationships.length, 0);
  const reply = packet();
  reply.payload.flow.is_reply = true;
  received.splice(0, received.length, ...convert([...state, reply]));
  assert.equal(replay('reply').relationships.length, 0);
  received.splice(0, received.length, ...convert(events, { families: 'N' }));
  assert.equal(replay('network').relationships.length, 0);
});
