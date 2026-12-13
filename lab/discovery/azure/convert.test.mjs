import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { envelope } from '../../capture/lib/envelope.mjs';
import { flowReader } from '../monitor/flows.mjs';
import { createDiscovery } from '../convert.mjs';

const root = resolve(import.meta.dirname, '../../..');
const secret = Buffer.alloc(32, 7);
const send = (source, payload, second = 1, meta) => envelope({ source, payload, meta,
  capturedAt: new Date(Date.UTC(2026, 10, 25, 11, 0, second)).toISOString(), seq: second });
const convert = (events, assisted = true) => events.flatMap(createDiscovery({ secret, assisted }));
const values = events => convert(events).map(r => r.payload.values).filter(v => v?.family);
const trace = '01'.repeat(16), parent = '02'.repeat(8), child = '03'.repeat(8);
const time = '2026-11-25T10:32:00.1234567Z';
const client = { _ResourceId: '/subscriptions/private', AppRoleName: 'sender-private', AppRoleInstance: 'a-private',
  TimeGenerated: time, _ItemId: 'client-private', Id: parent, OperationId: trace, DurationMs: 125.75,
  ItemCount: 1, Success: false, Target: 'incorrect-private', Data: 'content-private' };
const server = { ...client, AppRoleName: 'receiver-private', AppRoleInstance: 'b-private', _ItemId: 'server-private',
  Id: child, ParentId: parent, DurationMs: 40.5, Success: true, Url: '/private', Name: 'answer-private' };
const app = send('app-dependencies', client);
const request = (data = {}, n = 2, meta) => send('app-requests', { ...server, ...data }, n, meta);
const flow = (tuples, n = 1, meta) => send('vnet-flow-log', {
  time, flowLogVersion: 4, category: 'FlowLogFlowEvent', macAddress: '001122334455', targetResourceID: '/private',
  flowRecords: { flows: [{ aclID: 'private', flowGroups: [{ rule: 'private', flowTuples: tuples }] }] },
}, n, meta);
const tuple = '1794306078045,192.0.2.1,192.0.2.2,40000,443,6,I,E,NX,3,9007199254740993,1,64';

test('a private flow reader follows an opaque marker and reports an interrupted read', async () => {
  const account = 'sattlecontrol1', records = [], calls = [];
  const credentials = { getToken: async () => ({ token: 'private' }) };
  let mode = 'initial';
  const read = flowReader({ account, credentials,
    emit: (source, payload, meta) => records.push(send(source, payload, records.length + 1, meta)),
    request: async (url, options) => {
      calls.push([new URL(url), options]);
      if (url.includes('comp=list')) {
        const more = url.includes('marker=');
        if (mode === 'failure' && more) return new Response('private', { status: 403 });
        if (mode === 'invalid') return new Response('<EnumerationResults/>');
        const name = more ? 'x%2Fy%3Dz' : 'folder/p&amp;q';
        const marker = more && mode !== 'cycle' ? '' : 'a+/&amp;=';
        return new Response('<EnumerationResults><Blobs><Blob><Name Encoded="' + more + '">' + name +
          '</Name></Blob></Blobs><NextMarker>' + marker + '</NextMarker></EnumerationResults>');
      }
      if (options.headers['If-None-Match']) return new Response(null, { status: 304 });
      const row = flow([tuple]).payload;
      if (url.endsWith('y%3Dz')) row.macAddress = '000011112222';
      return Response.json({ records: [row] }, { headers: { etag: '"private"' } });
    },
  });
  await read();
  assert.equal(calls[2][0].searchParams.get('marker'), 'a+/&=');
  assert.ok(calls[1][0].pathname.endsWith('/folder/p%26q'));
  assert.ok(calls[3][0].pathname.endsWith('/x/y%3Dz'));
  assert.ok(calls.every(([url, options]) => url.hostname === account + '.blob.core.windows.net' && options.redirect === 'error'));
  await read();
  assert.equal(records.length, 2);
  for (mode of ['failure', 'cycle', 'invalid']) {
    await read();
    assert.equal(records.at(-1).payload.lost, 0);
  }
  const result = values(records);
  assert.equal(result.filter(r => r.kind === 'Flow').length, 2);
  assert.equal(result.filter(r => r.kind === 'Gap').length, 3);
  assert.doesNotMatch(JSON.stringify(result), /private|p&q|y=z|192\.0\.2/);
});

test('network tuples keep wire direction, native counters and time without asserting receipt', () => {
  const input = flow([tuple, tuple.replace('I,E,NX,3,9007199254740993,1,64', 'O,B,NX,,,,'), tuple.replace(',I,E,', ',I,D,')]);
  const [end, begin, deny] = values([input, input]);
  assert.equal(end.kind, 'Flow');
  assert.equal(end.at, '2026-11-10T10:21:18.045Z');
  assert.deepEqual([end.packetsSent, end.bytesSent, end.packetsReceived, end.bytesReceived], ['3', '9007199254740993', '1', '64']);
  assert.equal(end.srcAddress, begin.srcAddress);
  assert.equal(end.dstAddress, begin.dstAddress);
  assert.notEqual(end.srcAddress, end.dstAddress);
  assert.equal(end.direction, 'INGRESS');
  assert.equal(begin.direction, 'EGRESS');
  assert.equal(begin.packetsSent, undefined);
  assert.equal(deny.verdict, 'DENIED');
  assert.equal(end.dst, undefined);
  assert.equal(end.operation, undefined);
  assert.doesNotMatch(JSON.stringify(convert([input])), /private|192\.0\.2|40000,443|001122334455/);
  for (const version of [2, 4, 5]) {
    const input = flow([tuple + (version === 5 ? ',,,' : '')]);
    input.payload.flowLogVersion = version;
    assert.equal(values([input])[0].at, end.at);
    for (const stamp of ['1794306078', '01794306078']) {
      const invalid = JSON.parse(JSON.stringify(input).replace('1794306078045', stamp));
      assert.equal(values([invalid])[0].reason, 'invalidFlowTuple');
    }
  }
  assert.equal(values([flow(['bad'])])[0].reason, 'invalidFlowTuple');
  assert.equal(values([send('vnet-flow-log', { lost: 6, time })])[0].count, 6);
  assert.deepEqual([input].flatMap(createDiscovery({ secret, families: 'ML' })), []);
});

test('assisted correlation uses only a unique direct child, never the declared target', () => {
  assert.deepEqual(convert([app, request()], false), []);
  const [a, b, pair] = values([app, request()]);
  assert.equal(pair.kind, 'OperationReceipt');
  assert.equal(pair.operation, b.operation);
  assert.equal(b.owner, a.binding);
  assert.deepEqual([pair.src, pair.dst, pair.srcBinding, pair.dstBinding], [a.scope, b.scope, a.subject, b.subject]);
  assert.deepEqual([pair.srcVersion, pair.dstVersion], [a.version, b.version]);
  assert.deepEqual([pair.value, pair.unit, pair.status], [125.75, 'milliseconds', 'Failed']);
  assert.equal(b.at, time);
  assert.equal(pair.userOutcome, undefined);
  const shadow = [send('app-dependencies', { ...client, Data: 'secret', Target: 'receiver-private' }),
    request({ Name: 'secret', Url: 'secret', receiver: 'secret', Properties: { answer: 'secret' } })];
  assert.deepEqual(convert(shadow), convert([app, request()]));
  assert.doesNotMatch(JSON.stringify(convert(shadow)), /secret|private|01010101010101010101010101010101/);
  for (const alternate of [{ OperationId: 'other' }, { ParentId: 'incorrect' }, { Id: parent }, { ItemCount: 9 },
    { AppRoleName: null }, { ParentId: undefined }, { DurationMs: -1 }]) {
    assert.ok(!values([app, request(alternate)]).some(r => r.kind === 'OperationReceipt'));
  }
  const wrong = request({ AppRoleInstance: 'wrong-private', _ItemId: 'second-private', Id: 'other' }, 3);
  for (const children of [[request({ AppRoleName: '' }), wrong], [wrong, request({ AppRoleName: '' })]]) {
    assert.equal(convert([app, ...children]).filter(r => r.payload.reason === 'ambiguousReceiver').length, 1);
  }
  const changes = convert([app, request(), wrong]);
  const original = changes.find(r => r.payload.values?.kind === 'OperationReceipt');
  assert.ok(changes.some(r => r.payload.deleted && r.payload.key === original.payload.key));
  assert.ok(changes.some(r => r.payload.reason === 'ambiguousReceiver'));
  assert.ok(!values([app, send('sattle-forwarder', { event: 'start' }, 2), request({}, 3)]).some(r => r.kind === 'OperationReceipt'));
});

test('weighted samples, grouped calls and incomplete queries cannot yield individual operations', () => {
  const sampled = values([request({ ItemCount: 7 })])[0];
  assert.deepEqual([sampled.grain, sampled.count], ['sample', 7]);
  const aggregate = send('app-dependencies', { scopeId: 'private', sourceComponent: 'private', destination: 'private',
    dependencyType: 'HTTP', success: true, calls: 42, spanCount: 6, windowStart: '2026-01-01T00:00:00Z', windowEnd: '2026-01-01T00:05:00Z' });
  const [result] = values([aggregate]);
  assert.deepEqual([result.kind, result.count, result.value, result.grain], ['Aggregate', 42, 6, 'PT300S']);
  assert.equal(result.binding, undefined);
  const polls = readFileSync(join(root, 'lab/collector/recordings/app-requests.ndjson'), 'utf8').trim().split('\n').map(s => JSON.parse(s));
  const records = values(polls.map(p => envelope({ source: p.stream, capturedAt: p.capturedAt, payload: p.response, seq: 0 })));
  assert.equal(records.length, 11);
  assert.ok(records.every(r => r.kind === 'Request' && r.reason === 'unlinked' && !r.operation));
  assert.doesNotMatch(JSON.stringify(records), /res-|GET|_ItemId/);
  const [gap] = values([send('app-requests', { ...polls[0].response, error: { code: 'PartialError' } })]);
  assert.equal(gap.reason, 'telemetryGap');
});

test('OTLP keeps nanoseconds, separate spans and sampling flags', () => {
  const doc = JSON.parse(readFileSync(join(root, 'brainstorm/contracts/examples/otel.json')));
  const [single] = values([send('otlp-traces', doc)]);
  assert.deepEqual([single.kind, single.value, single.unit, single.status], ['Request', 10000000, 'nanoseconds', 'Failed']);
  const resource = (name, span) => ({ resource: { attributes: [{ key: 'service.name', value: { stringValue: name } }] },
    scopeSpans: [{ spans: [span] }] });
  const first = { traceId: trace, spanId: parent, name: '/private', kind: 3, flags: 1, status: { code: 1 },
    startTimeUnixNano: '1794254400000000001', endTimeUnixNano: '1794254400000000124' };
  const last = { ...first, spanId: child, parentSpanId: parent, kind: 2 };
  const exportOf = (span, caller = first) => send('otlp-traces', { resourceSpans: [resource('server-private', span), resource('client-private', caller)] });
  const [receiver, sender, pair] = values([exportOf(last)]);
  assert.equal(pair.dst, receiver.scope);
  assert.equal(pair.src, sender.scope);
  assert.deepEqual([pair.value, pair.unit, sender.reason], [123, 'nanoseconds', 'sampled']);
  assert.equal(sender.at, '2026-11-09T20:00:00.000000001Z');
  assert.doesNotMatch(JSON.stringify(convert([exportOf(last)])), /private/);
  for (const invalid of [{ spanId: '0'.repeat(16) }, { traceId: 'invalid' }, { startTimeUnixNano: Number(first.startTimeUnixNano) },
    { kind: 5 }, { parentSpanId: '' }]) assert.ok(!values([exportOf({ ...last, ...invalid })]).some(r => r.kind === 'OperationReceipt'));
  assert.equal(values([send('otlp-traces', { partialSuccess: { rejectedSpans: '3' } })])[0].count, 3);
});

test('the engine checks both receipts and versions after corrections, ambiguity and withdrawal', t => {
  const cli = process.env.SATTLE_TEST_CLI || join(root, 'engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll');
  const dir = mkdtempSync(join(tmpdir(), 'azure-discovery-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const input = join(dir, 'input');
  mkdirSync(input);
  const replay = (name, rows, present = false) => {
    const out = join(dir, name);
    writeFileSync(join(input, 'events.ndjson'), rows.map(r => JSON.stringify(r)).join('\n') + '\n');
    const run = spawnSync('dotnet', [cli, 'replay', input, '--out', out, '--defs', join(root, 'lab/discovery/definitions'),
      '--space', 'discovery', '--chunk', '1', '--no-flush', '--lateness', '0s'], { cwd: dir, encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr + run.stdout);
    assert.match(run.stdout, /rejected records: 0 /);
    const graph = id => JSON.parse(readFileSync(join(out, id + '.final.snapshot.json'))).extent;
    const properties = e => Object.fromEntries(e.properties.map(p => [p.property.value, p.value.value]));
    const operations = graph('operations');
    const links = id => readFileSync(join(out, id + '.ndjson'), 'utf8').split('\n').filter(Boolean).map(s => JSON.parse(s));
    const forward = links('operations.lineage');
    const sources = links('master.lineage').flatMap(row => row.records);
    assert.ok(sources.length > 0);
    for (const record of sources) {
      assert.equal(record.source, 'records');
      assert.ok(rows.some(row => row.payload.key === record.key && Date.parse(row.capturedAt) === Date.parse(record.version)));
    }
    const reverse = links('master.lineage.reverse').flatMap(r => r.partOf.filter(p => p.graph === 'operations')
      .map(p => [r.element, p.role, p.element]));
    if (present) {
      assert.deepEqual(operations.relationships.map(r => r.type.value).sort(), ['Initiator', 'Receiver']);
      assert.equal(forward.length, 5);
      const operation = operations.entities.find(e => e.type.value === 'Operation');
      const proof = forward.find(r => r.element === operation.id.value);
      assert.deepEqual(proof.sources.map(s => s.role).sort(), ['c', 'client', 'p', 's', 'server']);
      for (const role of ['client', 'server']) {
        const record = graph('master').entities.find(e => e.id.value === proof.sources.find(s => s.role === role).element);
        assert.equal(properties(record).receipt, properties(operation)[role + 'Receipt']);
      }
      assert.deepEqual(reverse.sort(), forward.flatMap(r => r.sources.map(s => [s.element, s.role, r.element])).sort());
    } else {
      assert.deepEqual(operations.entities, []);
      assert.deepEqual(operations.relationships, []);
      assert.deepEqual(forward, []);
      assert.deepEqual(reverse, []);
    }
    const network = graph('network');
    if (name === 'recorded-requests') {
      assert.equal(network.entities.length, 0);
      assert.equal(graph('connections').relationships.length, 0);
      const points = graph('master').entities.map(item => Object.fromEntries(
        item.properties.map(p => [p.property.value.split('.').at(-1), p.value.value])));
      assert.equal(points.length, 11);
      assert.ok(points.every(item => item.kind === 'Request' && item.reason === 'unlinked'
        && item.unit === 'milliseconds' && item.status === 'Succeeded'));
      assert.deepEqual(points.map(item => Number(item.value)).sort((a, b) => a - b), [...Array(10).fill(1), 6]);
      return [];
    }
    assert.equal(network.relationships.length, 2);
    const f = properties(network.entities.find(e => e.type.value === 'NetworkFlow'));
    assert.deepEqual([f.bytesSent, f['discovery.direction'], f.userOutcome, f.operationReceipt], ['9007199254740993', 'INGRESS', 'Unknown', 'Unknown']);
    return operations.entities.filter(e => e.type.value === 'Operation').map(properties);
  };
  const real = readFileSync(join(root, 'lab/collector/recordings/app-requests.ndjson'), 'utf8').trim().split('\n')
    .map((line, seq) => {
      const { stream, response, capturedAt } = JSON.parse(line);
      return envelope({ source: stream, capturedAt, payload: response, seq });
    });
  assert.deepEqual(replay('recorded-requests', convert(real)), []);
  const events = [flow([tuple]), app, request()];
  const rows = convert(events);
  const [initial] = replay('first', rows, true);
  assert.deepEqual([initial.clientDuration, initial.serverDuration, initial.userOutcome, initial.quality],
    ['125.75', '40.5', 'Unknown', 'Unknown']);
  assert.deepEqual([initial.clientStatus, initial.serverStatus], ['Failed', 'Succeeded']);
  assert.equal(initial.clientReceipt, rows.find(r => r.payload.values?.kind === 'Dependency').payload.values.receipt);
  const edited = request({ DurationMs: 32.75 }, 3);
  const [changed] = replay('correction', convert([...events, edited]), true);
  assert.equal(changed.subject, initial.subject);
  assert.equal(changed.serverDuration, '32.75');
  assert.notEqual(changed.dstVersion, initial.dstVersion);
  assert.equal(changed.srcVersion, initial.srcVersion);
  assert.deepEqual(replay('withdrawal', convert([...events, edited, request({}, 4, { deleted: true }), request({}, 2)])), []);
  assert.deepEqual(replay('client-withdrawal', convert([...events, send('app-dependencies', client, 3, { deleted: true })])), []);
  const wrong = request({ AppRoleName: 'wrong', _ItemId: 'foreign', Id: 'extra' }, 3);
  assert.deepEqual(replay('ambiguous', convert([...events, wrong])), []);
  rows.find(r => r.payload.values?.kind === 'OperationReceipt').payload.values.srcVersion = 'bad';
  assert.deepEqual(replay('wrong-version', rows), []);
});
