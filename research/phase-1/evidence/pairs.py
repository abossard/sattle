"""Finite synthetic witnesses. Run with -B and optionally --dump for the complete comparison."""
from copy import deepcopy
from collections import Counter
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import sys

ROOT = Path(__file__).resolve().parents[3]
LAB = ROOT / 'lab/collector'
sys.path.insert(0, str(LAB))
import capture
import collect

T = '2026-12-12T00:00:00Z'
Q = json.loads((LAB / 'streams.json').read_text())[0]
LOG = json.loads((LAB / 'recordings/app-requests.ndjson').read_text().splitlines()[0])


def env(src, payload, key, seq=0, **meta):
    return dict(v=1, source=src, payload=payload, key=key, seq=seq,
                capturedAt=T.replace('00Z', f'{seq:02}Z'), meta=meta)


def convert(items):
    return [row for _, rows in capture.convert(items) for row in rows]


def poll(response):
    try:
        rows, state = collect.poll(Q, collect.Cursor(None, {}), LOG["capturedAt"], response)
    except collect.ReadError as error:
        if str(error) != 'PartialError':
            raise
        return dict(error=str(error), rows=[])
    return dict(rows=rows, state=repr(state))


def pod(uid='u', ready='True', seq=0):
    obj = dict(metadata=dict(namespace='n', name='p', uid=uid, resourceVersion=str(seq+1)),
               status=dict(conditions=[dict(type='Ready', status=ready)]))
    return env('kubernetes-list', obj, f'PodList/{uid}/{seq+1}', seq,
               cluster='c', list=dict(kind='PodList', resourceVersion=str(seq+1)))


def flow(port=80, direction='EGRESS', verdict='FORWARDED', seq=0, reply=False):
    f = dict(uuid=f'00000000-0000-4000-8000-{seq:012}', time=T, verdict=verdict,
             traffic_direction=direction, node_name='node', is_reply=reply,
             IP=dict(source='192.0.2.1', destination='192.0.2.2'),
             source=dict(namespace='n', pod_name='p'), destination=dict(namespace='n', pod_name='q'),
             l4=dict(TCP=dict(source_port=40200, destination_port=port, flags=dict(SYN=True))))
    if reply is None:
        del f['is_reply']
    return env('hubble', dict(flow=f, node_name='node', time=T), f['uuid'], seq, cluster='c')


def marker(event, seq, **extra):
    if event != 'dropped':
        extra.update(path='/api/v1/pods', reason='expired')
    return env('sattle-forwarder', dict(event=event, **extra), f'marker-{seq}', seq, cluster='c')


def assignment(role):
    rid = '/subscriptions/s/providers/Microsoft.Authorization/roleAssignments/a'
    row = dict(id=rid, type='microsoft.authorization/roleassignments', name='a',
               properties=dict(principalId='P', scope='/subscriptions/s', roleDefinitionId=role))
    return env('arg', row, 'authorizationresources/'+rid, query='authorizationresources')


def empty():
    response = deepcopy(LOG['response'])
    response['tables'][0]['rows'] = []
    return response


def partial(r):
    return dict(r, error=dict(code='PartialError', message='incomplete', details=[]))


results = []


def pair(label, worlds, observe, target, separator, expected='equal', retain=convert):
    a, b = [observe(deepcopy(w)) for w in worlds]
    x, y = retain(deepcopy(a)), retain(deepcopy(b))
    values = [target(w) for w in worlds]
    extra = [separator(w) for w in worlds]
    # Compare full ordered inputs and outputs, including metadata. No ignored fields.
    if not (values[0] != values[1] and extra[0] != extra[1] and
            (a == b) == (expected == 'equal') and (x == y) == (expected != 'retained')):
        raise AssertionError(label)
    results.append(dict(case=label, worlds=worlds, truth=values, native=[a, b], retained=[x, y],
                        additional=extra, native_equal=a == b, retained_equal=x == y))


def same(row):
    return lambda w: deepcopy(row)


# Six charter questions. Extra evidence is a modeled independent instrument.
pair('grant', [[], [('P', 'db', 'read', 7)]], same([assignment('R')]), bool,
     lambda events: len(events))
pair('forward', [dict(client=200), dict(client=503)], same([flow()]),
     lambda w: w['client'] == 200, lambda w: ('k', w['client']))
# Two assignments with identical sends, receives and acknowledgements, one per consumer.
pair('queue', [dict(C='m', D='n'), dict(C='n', D='m')],
     lambda w: dict(queue='Q', sent=sorted(w.values()), deliveries={k: 1 for k in w},
                    acks=len(w), ready=0),
     lambda w: w['C'] == 'm', lambda w: ('committedBy', next(i for i in w if w[i] == 'm')),
     retain=lambda o: o)
pair('ready', [dict(expected=1, actual=1), dict(expected=1, actual=0)], same([pod()]),
     lambda w: w['actual'] == w['expected'], lambda w: ('k', w['actual']))
pair('silence', [dict(events=0, lost=0), dict(events=1, lost=1)],
     lambda w: [flow()] * (w['events']-w['lost']), lambda w: w['events'] == 0,
     lambda w: ('exhaustive counter', w['events']))
pair('rtt', [dict(rtt=8, server=2, render=0), dict(rtt=8, server=2, render=5000)],
     lambda w: dict(connection='k', rtt_ms=w['rtt']), lambda w: sum(w.values()),
     lambda w: ('k', 0, sum(w.values())), retain=lambda o: o)
pair('incarnation-gap', [['u'], ['u', 'v']], same([pod()]), lambda w: w[-1],
     lambda w: pod(w[-1], seq=2))
pair('opposed-verdicts', [dict(dropped='first'), dict(dropped='retry')],
     same([flow(), flow(direction='INGRESS', verdict='DROPPED', seq=1)]),
     lambda w: w['dropped'] == 'first', lambda w: ('packet token', w['dropped']))
# Two reporters disagree at one version. Exactly one corrupt reporter is allowed.
reports = [pod(ready='True'), pod(ready='False')]
for i, r in enumerate(reports):
    r['meta']['observer'] = str(i)
pair('conflict', [True, False], same(reports), bool,
     lambda w: ('trusted snapshot at same version', w))
pair('fallback', [dict(cache=False), dict(cache=True)],
     same(dict(call=True, response=200, user=200)), lambda w: not w['cache'],
     lambda w: ('B down', 200 if w['cache'] else 503), retain=lambda o: o)

# Historical conversion collisions at b48a6af. The repaired boundary must preserve each distinction.
def repaired(label, worlds, observe, target, retain=convert):
    pair(label, worlds, observe, target, observe, 'retained', retain)


repaired('port', [80, 81], lambda w: [flow(port=w)], int)
repaired('point', ['EGRESS', 'INGRESS'], lambda w: [flow(direction=w)], str)
repaired('reply-known', [False, None], lambda w: [flow(reply=w)], lambda w: w is not None)
repaired('role', ['R', 'S'], lambda w: [assignment(w)], str)
repaired('overflow', [0, 1], lambda w: [marker('dropped', 1, reason='queue-full', count=1)] * w, int)
repaired('empty-log', [empty(), partial(empty())], lambda w: w, lambda w: 'error' in w, poll)
record = LOG['response']
repaired('nonempty-log', [record, partial(record)], lambda w: w, lambda w: 'error' in w, poll)
prefix = [pod(), marker('watch-expired', 1), marker('relist-start', 2)]
repaired('relist', ['end', 'failed'], lambda w: prefix + [
    marker('relist-end', 3, count=0, resourceVersion='4') if w == 'end' else marker('relist-failed', 3)], str)
pair('observed-uid', ['u', 'v'], lambda w: [pod(w)], str, lambda w: w, 'retained')
pair('loss-report', [1, 2], lambda w: [env('hubble', dict(time=T, lost_events=dict(num_events_lost=w)),
                                         'lost')], int, int, 'retained')
new_item = pod('v', seq=3)
new_item['meta'].update(path='/api/v1/pods', relist='expired')
replacement = convert(prefix + [new_item, marker('relist-end', 4, count=1, resourceVersion='4')])
deleted = env('kubernetes-watch', dict(type='DELETED', object=dict(pod(seq=1)['payload'], kind='Pod')),
              'DELETED/Pod/u/2', 2, cluster='c')
with_delete = convert([pod(), deleted, pod('v', seq=3)])
if not (len(with_delete) == 3 and with_delete[1]['payload'].get('deleted')):
    raise AssertionError('explicit watch deletion must yield a tombstone')
if [r['payload'] for r in replacement if 'key' in r['payload']] != [r['payload'] for r in with_delete]:
    raise AssertionError('complete relist must match the explicit deletion payload sequence')
# Verify the written boundary and the empty stream, without retaining raw input.
writer_cases = 0
for result in results:
    if not isinstance(result['native'][0], list):
        continue
    writer_cases += 1
    streams = []
    with TemporaryDirectory() as d:
        src = Path(d) / 'in'
        src.mkdir()
        for i, native in enumerate(result['native']):
            dst = Path(d) / str(i)
            (src / 'fixed.ndjson').write_text(''.join(json.dumps(e) + '\n' for e in native))
            capture.main([str(src), str(dst)])
            data = (dst / 'fixed.ndjson').read_bytes()
            if [json.loads(line) for line in data.splitlines()] != result['retained'][i]:
                raise AssertionError(('serialized records', result['case']))
            streams.append(data)
    if (streams[0] == streams[1]) != result['retained_equal']:
        raise AssertionError(('byte equality', result['case']))
if writer_cases != 15:
    raise AssertionError(writer_cases)
if '--dump' in sys.argv:
    print(json.dumps(dict(pairs=results, replacement=replacement, with_delete=with_delete), indent=2, sort_keys=True))
else:
    for r in results:
        print(r['case'], r['native_equal'], r['retained_equal'], r['truth'])
    print(Counter((r['native_equal'], r['retained_equal']) for r in results))
    print('replacement: old upsert, withdrawal, new upsert')
