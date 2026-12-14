import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { envelope } from '../capture/lib/envelope.mjs';
import { createDiscovery } from './convert.mjs';

const time = n => new Date(Date.UTC(2026, 0, 1, 0, 0, n)).toISOString();
const path = '/api/v1/pods';
const native = (source, payload, n, meta = {}) =>
  envelope({ source, payload, seq: n, capturedAt: time(n), meta: { cluster: 'c', ...meta } });
const object = (kind, uid, owner, ip) => ({
  kind, metadata: { uid, resourceVersion: '10', ownerReferences: owner ? [
    { controller: true, kind: owner.kind, uid: owner.metadata.uid },
  ] : [] },
  status: { podIP: ip, conditions: ip ? [{ type: 'Ready', status: 'True' }] : [] },
});
const deployments = [1, 2, 3].map(i => object('Deployment', 'd' + i));
const sets = [1, 2].map(i => object('ReplicaSet', 'r' + i, deployments[i - 1]));
const pods = [1, 2].map(i => object('Pod', 'p' + i, sets[i - 1], '192.0.2.' + i));
const inventory = [...deployments, ...sets, ...pods].map(obj =>
  native('kubernetes-list', obj, 0, { list: { kind: obj.kind + 'List' } }));
const packet = (n, syn, verdict = 'FORWARDED') => native('hubble', { flow: {
  uuid: 'packet-' + n, time: time(n), verdict, is_reply: false,
  traffic_direction: 'EGRESS', trace_observation_point: 'FROM_ENDPOINT',
  source: { cluster_name: 'c' }, destination: { cluster_name: 'c' },
  IP: { source: '192.0.2.1', destination: '192.0.2.2' },
  l4: { TCP: { source_port: 45120, destination_port: 443, flags: { SYN: syn, ACK: !syn } } },
} }, n);
const confirm = (n, list = pods, resourceVersion = '20') => [
  native('sattle-forwarder', { event: 'relist-start', path }, n),
  ...list.map(p => native('kubernetes-list', p, n, { path, relist: 'confirm',
    list: { kind: 'PodList', resourceVersion } })),
  native('sattle-forwarder', { event: 'relist-end', path, count: list.length, resourceVersion }, n + 1),
];
const properties = item => Object.fromEntries(item.properties.map(p => [p.property.value.replace(/^discovery\./, ''), p.value.value]));

function replay(t) {
  const cli = process.env.SATTLE_TEST_CLI || resolve(import.meta.dirname, '../../engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll');
  const dir = mkdtempSync(join(tmpdir(), 'sattle-activity-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const input = join(dir, 'input');
  mkdirSync(input);
  return (name, inputs) => {
    const records = inputs.flatMap(createDiscovery({ secret: Buffer.alloc(32, 1) }));
    writeFileSync(join(input, 'data.ndjson'), records.map(r => JSON.stringify(r)).join('\n') + '\n');
    const out = join(dir, name);
    const run = spawnSync('dotnet', [cli, 'replay', input, '--defs', join(import.meta.dirname, 'definitions'),
      '--space', 'discovery', '--chunk', '1', '--no-flush', '--advance-every', '1s', '--lateness', '0s', '--out', out],
    { cwd: dir, encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr + run.stdout);
    assert.match(run.stdout, /rejected records: 0 /);
    const graph = id => JSON.parse(readFileSync(join(out, id + '.final.snapshot.json'))).extent;
    const connections = graph('connections');
    const activity = graph('activity');
    const owners = records.map(r => r.payload.values).filter(v => v?.kind === 'Deployment');
    return { connections, activity, owners, master: graph('master').entities.map(properties),
      signals: graph('signals').entities.map(properties), values: records.map(r => r.payload.values).filter(Boolean) };
  };
}

test('a confirmed ACK keeps Deployment activity after the earlier transport attempt expires', t => {
  const events = [...inventory, packet(1, true), ...confirm(2), packet(55, false), ...confirm(56)];
  const query = replay(t);
  const { connections, activity, owners } = query('together', events);
  assert.deepEqual(connections.relationships.map(e => e.type.value), ['ObservedTransport']);
  const attempt = connections.relationships[0];
  for (const end of [attempt.source, attempt.target]) {
    assert.equal(properties(connections.entities.find(n => n.id.value === end.value)).kind, 'ReplicaSet');
  }
  assert.equal(activity.entities.length, 2);
  assert.deepEqual(activity.relationships.map(e => e.type.value), ['ObservedActivity']);
  const edge = activity.relationships[0];
  for (const [i, end] of [edge.source, edge.target].entries()) {
    assert.deepEqual(properties(activity.entities.find(n => n.id.value === end.value)),
      { kind: 'Deployment', subject: owners[i].subject });
  }
  const expected = { at: '2026-01-01T00:00:55Z', expiresAt: '2026-01-01T00:01:55Z', count: '2',
    source: 'Hubble', unit: 'packet observations', operationReceipt: 'Unknown', userOutcome: 'Unknown' };
  assert.deepEqual(properties(edge), expected);
  const later = [...events, packet(58, false, 'DROPPED'), ...confirm(60)];
  const ack = query('ack', later);
  assert.equal(ack.connections.relationships.length, 0);
  assert.equal(ack.activity.relationships.length, 1);
  assert.equal(ack.activity.relationships[0].id.value, edge.id.value);
  assert.deepEqual(properties(ack.activity.relationships[0]), { ...expected, count: '1' });

  const adopted = object('ReplicaSet', 'r2', deployments[2]);
  adopted.metadata.resourceVersion = '21';
  for (const [name, inputs] of [
    ['unconfirmed', [...inventory, packet(1, false)]],
    ['expired', [...later, ...confirm(114)]],
    ['replacement', [...later, native('kubernetes-watch', { type: 'MODIFIED', object: adopted }, 62)]],
    ['lost', [...later, native('sattle-forwarder', { event: 'watch-expired', path }, 62)]],
  ]) assert.deepEqual(query(name, inputs).activity.relationships, [], name);
});

const watch = (obj, n) => native('kubernetes-watch', { type: 'MODIFIED', object: obj }, n);
for (const [before, current] of [[true, pods[0]], [false, pods[0]], [false, sets[1]], [false, deployments[0]]]) {
  test(`a new ${current.kind} version ${before ? 'before' : 'after'} confirmation keeps a continuous binding`, t => {
    const update = structuredClone(current);
    update.metadata.resourceVersion = before ? '11' : '21';
    update.status.conditions = [{ type: 'Ready', status: 'False' }];
    const changes = before ? [watch(update, 2), ...confirm(3, [update, pods[1]])] : [...confirm(2), watch(update, 4)];
    const { activity, connections, values, master, signals } = replay(t)('update', [...inventory, packet(1, true), ...changes]);
    assert.equal(activity.relationships.length, 1);
    assert.equal(connections.relationships.length, 1);
    const versions = values.filter(v => v.kind === current.kind);
    const changed = versions.at(-1);
    const prior = versions.find(v => v.subject === changed.subject);
    assert.equal(changed.binding, prior.binding);
    assert.notEqual(changed.version, prior.version);
    assert.notEqual(changed.receipt, prior.receipt);
    assert.equal(master.find(v => v.subject === changed.subject).version, changed.version);
    if (current.kind === 'Pod') {
      const signal = signals.find(v => v.subject === prior.subject);
      assert.equal(prior.ready, true);
      assert.equal(signal.ready, false);
      assert.equal(signal.version, changed.version);
      assert.equal(master.find(v => v.kind === 'Transport').srcVersion, prior.version);
    }
  });
}

test('a packet during a relist needs a later complete list and continuous ownership', t => {
  const query = replay(t);
  const [start, first, last, end] = confirm(2);
  const during = [...inventory, start, first, packet(3, true)];
  const after = [...during, { ...last, capturedAt: time(3) }, { ...end, capturedAt: time(4) }];
  const owner = object('ReplicaSet', 'r2', deployments[2]);
  owner.metadata.resourceVersion = '21';
  const reuse = object('Pod', 'p3', sets[1], '192.0.2.2');
  reuse.metadata.resourceVersion = '21';
  const failed = native('sattle-forwarder', { event: 'relist-failed', path }, 4);
  const deleted = structuredClone(reuse);
  deleted.metadata.resourceVersion = '22';
  const overlap = [native('kubernetes-watch', { type: 'ADDED', object: reuse }, 4),
    native('kubernetes-watch', { type: 'DELETED', object: deleted }, 5)];

  for (const [name, events, expected] of [
    ['in-flight', after, 0],
    ['complete', [...after, ...confirm(5)], 1],
    ['failed', [...during, failed, ...confirm(5)], 0],
    ['owner-gap', [...after, native('sattle-forwarder', { event: 'watch-error', path: '/apis/apps/v1/replicasets' }, 4), ...confirm(5)], 0],
    ['reuse', [...after, ...confirm(5, [pods[0], reuse], '22')], 0],
    ['adopted', [...after, watch(owner, 4), ...confirm(5)], 0],
    ['owner-deleted', [...after, native('kubernetes-watch', { type: 'DELETED', object: sets[0] }, 4), ...confirm(5)], 0],
    ['root-deleted', [...after, native('kubernetes-watch', { type: 'DELETED', object: deployments[1] }, 4), ...confirm(5)], 0],
    ['overlap', [...after, ...overlap, ...confirm(6, pods, '23')], 0],
    ['recovered', [...after, ...overlap, packet(6, true), ...confirm(7, pods, '23')], 1],
  ]) {
    const { activity, connections, master } = query(name, events);
    assert.equal(activity.relationships.length, expected, name);
    assert.equal(connections.relationships.length, expected, name);
    assert.equal(master.filter(v => v.reason === 'consistentBindings').length, expected, name);
    if (name === 'failed' || name === 'owner-gap') assert.ok(master.some(v => v.reason === 'inventoryGap'), name);
    if (['adopted', 'owner-deleted', 'root-deleted'].includes(name))
      assert.ok(master.some(v => v.reason === 'bindingChanged'), name);
    if (name === 'recovered') assert.equal(properties(activity.relationships[0]).count, '1');
  }
});

for (const target of [0, 1]) {
  test(`a controller at endpoint ${target} keeps its UID and packet direction`, t => {
    const query = replay(t);
    for (const kind of ['StatefulSet', 'DaemonSet', 'Job', 'CronJob']) {
      const root = object(kind, 's1');
      const chain = kind === 'CronJob' ? [root, object('Job', 'j1', root)] : [root];
      const pair = [...pods];
      pair[target] = object('Pod', 'p' + (target + 1), chain.at(-1), pods[target].status.podIP);
      const input = [...deployments, ...sets, ...chain, ...pair].map(obj =>
        native('kubernetes-list', obj, 0, { list: { kind: obj.kind + 'List' } }));
      const { activity, owners, values, connections } = query(kind, [...input, packet(1, false), ...confirm(2, pair)]);
      assert.equal(connections.relationships.length, 0, kind);
      assert.equal(activity.relationships.length, 1, kind);
      const [edge] = activity.relationships;
      for (const [i, endpoint] of [edge.source, edge.target].entries()) {
        const owner = i === target ? values.find(v => v.kind === kind) : owners[i];
        assert.deepEqual(properties(activity.entities.find(n => n.id.value === endpoint.value)),
          { kind: owner.kind, subject: owner.subject }, kind);
      }
    }
  });
}
