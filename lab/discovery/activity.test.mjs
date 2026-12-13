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
  status: { podIP: ip },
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
const confirm = n => [
  native('sattle-forwarder', { event: 'relist-start', path }, n),
  ...pods.map(p => native('kubernetes-list', p, n, { path, relist: 'confirm',
    list: { kind: 'PodList', resourceVersion: '20' } })),
  native('sattle-forwarder', { event: 'relist-end', path, count: pods.length, resourceVersion: '20' }, n + 1),
];
const properties = item => Object.fromEntries(item.properties.map(p => [p.property.value.replace(/^discovery\./, ''), p.value.value]));

test('a confirmed ACK keeps Deployment activity after the earlier transport attempt expires', t => {
  const cli = process.env.SATTLE_TEST_CLI || resolve(import.meta.dirname, '../../engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll');
  const dir = mkdtempSync(join(tmpdir(), 'sattle-activity-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const input = join(dir, 'input');
  mkdirSync(input);
  const events = [...inventory, packet(1, true), ...confirm(2), packet(55, false), ...confirm(56)];
  const query = (name, inputs) => {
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
    return { connections, activity, owners, out };
  };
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
