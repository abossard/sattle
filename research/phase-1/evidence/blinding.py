"""Offline shadow replay of a narrow K/N/M allowlist. Run with python3 -B.

One synthetic cluster, namespace and static IP binding interval. The independent
public usage recording is a different scope. The custodian can see native data,
the inference function gets only bytes. No test of live selectors or isolation.
"""
from collections import Counter, namedtuple
from copy import deepcopy
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

LAB = Path(__file__).resolve().parents[3] / 'lab/collector'
sys.path.insert(0, str(LAB))
import capture
import collect

STREAM = next(s for s in json.loads((LAB / 'streams.json').read_text()) if s['name'] == 'pod-usage')
POLL = json.loads((LAB / 'recordings/pod-usage.ndjson').read_text().splitlines()[0])
T = '2026-11-25T09:51:40Z'
CANARY = 'shadow-canary'
Case = namedtuple('Case', 'native usage identities hidden')
Result = namedtuple('Result', 'data selected errors raw uid')


def require(ok, reason):
    if not ok:
        raise AssertionError(reason)


def encode(value):
    return (json.dumps(value, sort_keys=True, separators=(',', ':'), allow_nan=False) + '\n').encode()


def fixture(shadow=False, declarations=True):
    """Rename at the native boundary, preserving equality including metric identities."""
    tag = CANARY if shadow else 'sample'
    labels = {'app': tag} if declarations else {}
    inventory = []

    def listed(kind, uid, **fields):
        meta = dict(name=f'{tag}-{uid}', namespace=tag, uid=uid, resourceVersion='7')
        if declarations:
            meta.update(labels={'team': tag}, annotations={'route': '/' + tag})
        envelope = dict(v=1, source='kubernetes-list', capturedAt=T, key=f'{tag}/{uid}',
                        meta=dict(cluster='c', list=dict(kind=kind+'List', resourceVersion='9')),
                        payload=dict(metadata=meta, **fields))
        inventory.append(envelope)
        return meta

    listed('Service', 's', spec=dict(selector=labels))
    listed('Deployment', 'd', spec=dict(template=dict(metadata=dict(labels=labels))))
    for n in (1, 2):
        owner = listed('ReplicaSet', f'r{n}')
        spec = dict(containers=[dict(name=tag, image=tag, env=[dict(name='HINT', value=tag)])])
        pod = listed('Pod', f'p{n}', spec=spec if declarations else {},
                     status=dict(podIP=f'10.0.0.{n}', conditions=[dict(type='Ready', status='True')]))
        pod['ownerReferences'] = [dict(kind='ReplicaSet', uid=owner['uid'], name=owner['name'], controller=True)]
    if shadow:
        inventory.reverse()  # unordered initial snapshot
    for seq, env in enumerate(inventory):
        env['seq'] = seq

    def endpoint(n):
        return dict(cluster_name='c', namespace=tag, pod_name=f'{tag}-p{n}')

    flow = dict(uuid='00000000-0000-4000-8000-000000000001', time='2026-11-25T09:51:41Z',
                source=endpoint(1), destination=endpoint(2), destination_names=[tag+'.example'],
                IP=dict(source='10.0.0.1', destination='10.0.0.2'), is_reply=False,
                traffic_direction='EGRESS', verdict='FORWARDED',
                l4=dict(TCP=dict(source_port=42001, destination_port=81 if shadow else 80,
                                 flags=dict(SYN=True))))
    inventory.append(dict(v=1, source='hubble', seq=len(inventory), capturedAt=flow['time'],
                          key=f'{tag}/wire', payload=dict(flow=flow)))

    usage = deepcopy(POLL['response'])
    identities = []
    for i, item in enumerate(usage['items']):
        m = item['metadata']
        if shadow:
            m.update(name=f'{tag}-{i}', namespace=tag)
        for j, container in enumerate(item['containers']):
            if shadow:
                container['name'] = f'{tag}-{j}'
            identities.append((m['namespace'], m['name'], container['name']))
    if shadow:
        usage['items'].reverse()
    # These are evaluator-only data. They must not enter the normal writer.
    hidden = dict(receiver='held-out-'+tag, truth=tag, schedule=1 if shadow else 0) if declarations else {}
    return Case(inventory, usage, identities, hidden)


def run_capture(native):
    with TemporaryDirectory() as tmp:
        src, dst = Path(tmp)/'input', Path(tmp)/'output'
        src.mkdir()
        (src/'native.ndjson').write_bytes(b''.join(map(encode, native)))
        capture.main([str(src), str(dst)])
        return [json.loads(line) for line in (dst/'native.ndjson').read_bytes().splitlines()]


def bijection(items, rotate):
    # Deterministic fixture aliases. A trial requires independent private random maps.
    tokens = list(range(len(items)))
    mapping = dict(zip(items, reversed(tokens) if rotate else tokens))
    if len(mapping) != len(items) or len(set(mapping.values())) != len(items):
        raise ValueError('ambiguous alias')
    return mapping


def expose(case, rotate=False, mutant=None):
    native, usage, identities, hidden = case
    if mutant == 'selector':
        native = [e for e in native if not (e['source'] == 'kubernetes-list'
                  and e['payload']['metadata']['name'] == 'sample-p2')]
    objects = {e['payload']['metadata']['uid']: e['payload'] for e in native if e['source'] == 'kubernetes-list'}
    flows = {e['payload']['flow']['uuid']: e['payload']['flow'] for e in native if e['source'] == 'hubble'}
    require(len(objects) + len(flows) == len(native), 'ambiguous fixture identity')
    uid = bijection(sorted(objects), rotate)
    address = bijection(sorted({o['status']['podIP'] for o in objects.values() if 'status' in o}), rotate)
    metric = bijection(identities, rotate)
    rows = run_capture(native)
    # The collector drops owner UIDs, pod IPs and source IPs. Recover just these
    # fields and SYN from native evidence. Do not bind a service from a name.
    pods, controllers, attempts = [], [], []
    for row in rows:
        kind = row['source']
        payload = row['payload']
        v, arrival = payload['values'], row['capturedAt']
        if kind == 'records:PodRow':
            obj = objects[v['uid']]
            refs = [r['uid'] for r in obj['metadata'].get('ownerReferences', [])
                    if r['kind'] == 'ReplicaSet' and r.get('controller') is True]
            parent = uid.get(refs[0]) if len(refs) == 1 else None
            pods.append(dict(uid=uid[v['uid']], owner=parent, ready=v['ready'],
                             address=address[obj['status']['podIP']], arrival=arrival))
        elif kind == 'records:KubernetesLinkRow' and v['kind'] == 'replicaSet':
            controllers.append(dict(uid=uid[payload['key'].removeprefix('c/')], arrival=arrival))
        elif kind == 'records:FlowRow':
            f = flows[payload['key']]
            attempts.append(dict(src=address.get(f['IP']['source']), dst=address.get(v['dstAddress']),
                                 reply=v['isReply'], tcp=v['transport'] == 'TCP',
                                 syn=capture.at(f, 'l4', 'TCP', 'flags', 'SYN') is True, at=v['time'], arrival=arrival))
    view = dict(pods=sorted(pods, key=encode), controllers=sorted(controllers, key=encode),
                flows=attempts, polls=[])

    # One real scrubbed response, an empty one and a synthetic malformed quantity.
    bad = deepcopy(usage)
    bad['items'][0]['containers'][0]['usage']['cpu'] = 'invalid'
    first = POLL['capturedAt']
    if mutant == 'error' and hidden['schedule']:
        bad['metadata']['continue'] = CANARY
    if mutant == 'timing' and hidden['schedule']:
        first = '2026-11-25T09:51:59.000000Z'
    cursor = collect.Cursor(None, {})
    errors = []
    for at, response in [(first, usage), ('2026-11-25T09:52:52Z', dict(usage, items=[])),
                         ('2026-11-25T09:53:52Z', bad)]:
        try:
            readings, cursor = collect.poll(STREAM, cursor, at, response)
        except collect.ReadError as exc:
            errors.append(str(exc))
            view['polls'].append(dict(arrival=at, status='invalid'))
            continue
        samples = []
        for row in readings:
            if row['payload'] == {}:
                continue
            v = row['payload']['values']
            scope = metric[v['namespace'], v['name'], v['container']]
            point = dict(scope=scope, cpu=v['cpu'], memory=v['memory'], at=v['at'], window=v['window'])
            if mutant == 'key':
                point['key'] = row['key']
            samples.append(point)
        view['polls'].append(dict(arrival=readings[0]['capturedAt'], status='ok' if samples else 'empty',
                                  samples=sorted(samples, key=encode)))
    if mutant == 'receiver':
        view['receiver'] = hidden['receiver']
    selected = dict(pods=len(pods), controllers=len(controllers), flows=len(attempts),
                    samples=sum(len(p.get('samples', [])) for p in view['polls']))
    return Result(encode(view), selected, errors, Counter(r['source'] for r in rows), uid)


def lift(data):
    """The rule reads the exact bytes at the allowlist boundary."""
    view = json.loads(data)
    known = {o['uid'] for o in view['controllers']}

    def owner(ip):
        matches = [p['owner'] for p in view['pods'] if p['address'] == ip]
        return matches[0] if len(matches) == 1 and matches[0] in known else None

    return {(owner(f['src']), owner(f['dst']), f['at']) for f in view['flows']
            if f['reply'] is False and f['tcp'] and f['syn']
            and owner(f['src']) is not None and owner(f['dst']) is not None}


def audit(a, b):
    require(a.selected == b.selected, 'selection')
    require(a.errors == b.errors, 'errors')
    require(CANARY.encode() not in b.data, 'canary')
    require(a.data == b.data, 'bytes')


def check():
    base = expose(fixture())
    shadow = expose(fixture(shadow=True))
    audit(base, shadow)
    data, selected, errors, raw, _ = base
    require(selected == dict(pods=2, controllers=2, flows=1, samples=7), 'empty or incomplete selection')
    require(errors == ['InvalidResponse'] and [p['status'] for p in json.loads(data)['polls']]
            == ['ok', 'empty', 'invalid'], 'poll status')
    require(raw == shadow.raw and raw['records:SelectsRow'] == 1, 'selector control')
    bare = expose(fixture(declarations=False))
    require(bare.raw['records:SelectsRow'] == 0, 'no-declarations did not change upstream rows')
    audit(base, bare)
    rotated = expose(fixture(shadow=True), rotate=True)
    require(rotated.data != data, 'alias rotation')
    for result in (base, shadow, bare, rotated):
        inverse = {a: u for u, a in result.uid.items()}
        require({(inverse[a], inverse[b], t) for a, b, t in lift(result.data)}
                == {('r1', 'r2', '2026-11-25T09:51:41Z')}, 'wrong lift')

    abstentions = ('no flow', 'unknown owner', 'no owner', 'shared IP', 'unknown reply', 'reply', 'no SYN', 'missing SYN', 'string SYN')
    for change in abstentions:
        case = fixture()
        native = case.native
        flow = native[-1]['payload']['flow']
        obj = next(e['payload'] for e in native if e['key'] == 'sample/p2')
        if change == 'no flow':
            native.pop()
        elif change == 'unknown owner':
            obj['metadata']['ownerReferences'][0]['uid'] = 'absent'
        elif change == 'no owner':
            del obj['metadata']['ownerReferences']
        elif change == 'shared IP':
            obj['status']['podIP'] = '10.0.0.1'
            flow['IP']['destination'] = '10.0.0.1'
        elif change == 'unknown reply':
            del flow['is_reply']
        elif change == 'reply':
            flow['is_reply'] = True
        elif change == 'missing SYN':
            del flow['l4']['TCP']['flags']['SYN']
        else:
            flow['l4']['TCP']['flags']['SYN'] = 'False' if change == 'string SYN' else False
        require(not lift(expose(case).data), change)

    mutants = dict(receiver='canary', key='canary', selector='selection', error='errors', timing='bytes')
    for mutant, reason in mutants.items():
        a, b = (expose(fixture(shadow=s), mutant=mutant) for s in (False, True))
        try:
            audit(a, b)
        except AssertionError as exc:
            require(str(exc) == reason, 'unexpected rejection for ' + mutant)
        else:
            raise AssertionError('missed leak in ' + mutant)
    print('Offline K/N/M subset:', selected, 'poll errors', errors, 'bytes', len(data))
    print('Shadow and no-declarations bytes equal. Alias rotation and', len(abstentions), 'abstentions passed.')
    print('Rejected leaks:', ', '.join(mutants))


if __name__ == '__main__':
    check()
