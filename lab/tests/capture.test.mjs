// Tests for the Node core of the capture tooling that can run without Azure: the forwarder's sink and the consumer's
// stop rule. Run: node --test lab/tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkList } from '../capture/lib/watch.mjs';
import { sink } from '../capture/lib/sink.mjs';
import { drainState } from '../capture/lib/drain.mjs';
import { clusterName, envelope, withCluster } from '../capture/lib/envelope.mjs';

// ---------- a stand-in for the Event Hubs producer: batches of at most `capacity` events, sends can fail ----------
function fakeClient({ capacity = 100, failOnSend = [], refuse = () => false } = {}) {
  const sent = []; let sends = 0;
  return {
    sent,
    createBatch: async () => { const items = []; return { items, get count() { return items.length; }, tryAdd: (e) => (!refuse(e) && items.length < capacity ? (items.push(e), true) : false) }; },
    sendBatch: async (b) => { if (failOnSend.includes(sends++)) throw new Error('hub unreachable'); sent.push(...b.items); },
  };
}
const ev = (n) => ({ body: JSON.stringify({ n, pad: 'x'.repeat(60) }), at: new Date(1_000_000 + n * 1000).toISOString(), seq: n });
const ns = (events) => events.filter((e) => !JSON.parse(e.body).event).map((e) => JSON.parse(e.body).n);
const markerBody = ({ count, from, to, seq }) => JSON.stringify({ event: 'dropped', reason: 'queue-full', count, from, to, seq });

// ---------- finding: dropped events are the oldest, the marker must stand where they were, with their time span ----------
test('a refusal in an empty batch keeps the unsent suffix for retry', async () => {
  let blocked = true;
  const client = fakeClient({ refuse: (e) => blocked && e.seq === 1 });
  const q = sink(client, '0');
  for (let i = 0; i < 3; i++) q.add(ev(i));
  await assert.rejects(q.flush(), /empty batch/);
  assert.deepEqual(ns(client.sent), [0]);
  assert.equal(q.stats().queued, 2);
  blocked = false;
  await q.flush();
  assert.deepEqual(ns(client.sent), [0, 1, 2]);
  assert.equal(q.stats().queued, 0);
});

test('a full queue drops the oldest events and puts one marker at the head, with the span of what was lost', async () => {
  const client = fakeClient();
  const q = sink(client, '0', { maxBytes: 450, marker: markerBody });
  for (let i = 0; i < 10; i++) q.add(ev(i));
  await q.flush();
  const first = JSON.parse(client.sent[0].body);
  assert.equal(first.event, 'dropped', 'the first thing sent is the marker');
  const kept = ns(client.sent);
  assert.equal(first.count + kept.length, 10, 'every event is either kept or counted');
  assert.deepEqual(kept, [...kept].sort((a, b) => a - b), 'order is kept');
  assert.equal(kept[0], first.count, 'the marker stands exactly before the first surviving event');
  assert.equal(first.from, ev(0).at, 'the loss starts at the oldest dropped event');
  assert.equal(first.to, ev(first.count - 1).at, 'the loss ends at the newest dropped event, not at the time of the drop');
});
test('drops between two flushes make one marker that covers all of them', async () => {
  const client = fakeClient();
  const q = sink(client, '0', { maxBytes: 450, marker: markerBody });
  for (let i = 0; i < 6; i++) q.add(ev(i));
  for (let i = 6; i < 12; i++) q.add(ev(i));
  await q.flush();
  const markers = client.sent.filter((e) => JSON.parse(e.body).event === 'dropped');
  assert.equal(markers.length, 1);
  const m = JSON.parse(markers[0].body);
  assert.equal(m.count + ns(client.sent).length, 12);
  assert.equal(m.from, ev(0).at);
});
test('the memory bound holds, the marker included', () => {
  const q = sink(fakeClient(), '0', { maxBytes: 450, marker: markerBody });
  for (let i = 0; i < 500; i++) q.add(ev(i));
  assert.ok(q.stats().queued <= 8, `queued ${q.stats().queued}`);
  assert.equal(q.stats().dropped + q.stats().queued - 1, 500, 'dropped plus kept (one entry is the marker) is everything');
});

// ---------- finding: a partly failed send re-queued batches the hub had already accepted ----------
test('after a failed send only the events the hub did not accept are sent again', async () => {
  const client = fakeClient({ capacity: 2, failOnSend: [1] });
  const q = sink(client, '0', { maxBytes: 1e6, marker: markerBody });
  for (let i = 0; i < 6; i++) q.add(ev(i));
  await assert.rejects(q.flush(), /unreachable/);
  await q.flush();
  assert.deepEqual(ns(client.sent), [0, 1, 2, 3, 4, 5], 'each event exactly once, in order');
  assert.equal(q.stats().sent, 6);
});

// ---------- finding: the consumer next to a forwarder never saw 10 s of quiet ----------
const base = { now: 1_000_000, windowEnd: 990_000, quietMs: 10_000, capMs: 120_000 };
for (const [name, state, expected] of [
  ['the end of the hub as it was when the window closed is reached, events still flowing', { ...base, targets: new Map([['0', 100]]), seen: new Map([['0', 100]]), lastEventAt: 999_999 }, { done: true, reason: 'reached' }],
  ['reached on every partition', { ...base, targets: new Map([['0', 5], ['1', 7]]), seen: new Map([['0', 9], ['1', 7]]), lastEventAt: 999_999 }, { done: true, reason: 'reached' }],
  ['one partition is still behind', { ...base, targets: new Map([['0', 5], ['1', 7]]), seen: new Map([['0', 9], ['1', 6]]), lastEventAt: 999_999 }, { done: false, reason: null }],
  ['an empty partition needs nothing', { ...base, targets: new Map([['0', -1]]), seen: new Map(), lastEventAt: 999_999 }, { done: true, reason: 'reached' }],
  ['behind but the hub went quiet', { ...base, targets: new Map([['0', 100]]), seen: new Map([['0', 50]]), lastEventAt: 985_000 }, { done: true, reason: 'quiet' }],
  ['no targets known, quiet', { ...base, targets: new Map(), seen: new Map(), lastEventAt: 980_000 }, { done: true, reason: 'quiet' }],
  ['no targets known, still flowing', { ...base, targets: new Map(), seen: new Map(), lastEventAt: 999_000 }, { done: false, reason: null }],
  ['behind, still flowing, past the cap', { ...base, now: 1_200_000, targets: new Map([['0', 100]]), seen: new Map([['0', 50]]), lastEventAt: 1_199_999 }, { done: true, reason: 'cap' }],
])
  test(`drain: ${name}`, () => {
    assert.deepEqual(drainState(state), expected);
  });

// ---------- #95: Kubernetes and Prometheus records name the cluster the Hubble flows name, in the envelope meta ----------
for (const [source, cluster, expected] of [
  ['kubernetes-watch', 'c1', 'c1'],
  ['kubernetes-list', 'c1', 'c1'],
  ['prometheus', 'c1', 'c1'],
  ['hubble', 'c1', undefined],
  ['sattle-forwarder', 'c1', undefined],
  ['kubernetes-watch', '', undefined],
]) {
  test(`a ${source} envelope with cluster "${cluster}" gets meta.cluster ${expected ?? 'not at all'}, its key and other meta unchanged`, () => {
    const meta = source === 'kubernetes-list' ? { list: { kind: 'PodList' }, path: '/api/v1/pods' } : undefined;
    const payload = { type: 'ADDED', object: { kind: 'Pod', metadata: { uid: 'u1', resourceVersion: '7' } }, metadata: { uid: 'u1', resourceVersion: '7' } };
    const e = envelope({ source, capturedAt: '2026-01-01T00:00:00.000Z', seq: 0, payload, meta });
    const got = withCluster(e, cluster);
    assert.equal(got.meta?.cluster, expected);
    assert.equal(got.key, e.key);
    assert.deepEqual({ ...(got.meta ?? {}), cluster: undefined }, { ...(meta ?? {}), cluster: undefined });
  });
}

// ---------- review: the cluster name is read with a timeout; only a cluster without Cilium may go without one ----------
for (const [what, input, expected] of [
  ['the configmap has the name', { stdout: 'c1\n' }, 'c1'],
  ['the name is given, kubectl is not asked', { given: 'c2' }, 'c2'],
  ['no Cilium: the configmap is not found', { error: { stderr: 'Error from server (NotFound): configmaps "cilium-config" not found' } }, ''],
  ['kubectl timed out', { error: { message: 'Command failed: kubectl', killed: true, stderr: '' } }, Error],
  ['no access to kube-system', { error: { stderr: 'Error from server (Forbidden): configmaps "cilium-config" is forbidden' } }, Error],
]) {
  test(`cluster name: ${what}`, () => {
    if (expected === Error) assert.throws(() => clusterName(input), /pass --cluster NAME/);
    else assert.equal(clusterName(input), expected);
  });
}


test('only a complete list of the requested kind can certify an empty relist', () => {
  const path = '/api/v1/pods';
  const ok = { kind: 'PodList', metadata: { resourceVersion: '42' }, items: [] };
  checkList(path, ok);
  for (const bad of [{ ...ok, kind: 'ServiceList' }, { ...ok, items: null }, { ...ok, metadata: {} },
                     { ...ok, metadata: { ...ok.metadata, continue: 'more' } }]) {
    assert.throws(() => checkList(path, bad), /incomplete/);
  }
  assert.throws(() => checkList(path + '?limit=1', ok), /incomplete/);
});
