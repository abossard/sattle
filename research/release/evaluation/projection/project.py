import argparse
from contextlib import closing
from datetime import datetime
from http.client import HTTPConnection
import json
from pathlib import Path
import re
from time import time_ns
from urllib.parse import urlencode


MINUTE = 60_000_000_000
CONTROLLERS = {'Deployment', 'ReplicaSet', 'StatefulSet', 'DaemonSet', 'Job', 'CronJob'}


def instant(value):
    whole, fraction = value.removesuffix('Z').split('.') if '.' in value else (value.removesuffix('Z'), '')
    if not value.endswith('Z') or not re.fullmatch('[0-9]{0,9}', fraction):
        raise ValueError('Invalid event time')
    return int(datetime.fromisoformat(whole+'Z').timestamp())*1_000_000_000 + int(fraction.ljust(9, '0'))


def key(*fields):
    return json.dumps(fields, separators=(',', ':'))


def properties(item):
    values = {}
    for field in item['properties']:
        name = field['property']['value'].removeprefix('discovery.')
        if name in values:
            raise ValueError('Ambiguous property')
        values[name] = field['value']['value']
    return values


def sources(get, run, graph, cut, item, rule, master):
    result = {}
    element = item['id']['value']
    query = dict(run=run, cut=cut, element=element)
    seen = set()
    while True:
        page = get('graphs/' + graph + '/lineage?' + urlencode(query))
        if (page['run'], page['graph'], int(page['cut']), page['element'], page['rule']) != (run, graph, cut, element, rule):
            raise ValueError('The result and the sources have different versions')
        if page['complete'] is not True:
            return {}
        for link in page['sources']:
            if link['graph'] != 'master' or link['element'] not in master:
                return {}
            if link['kind'] == 'entity':
                result.setdefault(link['role'], []).append(master[link['element']])
        cursor = page['next']
        if cursor is None:
            return result
        if cursor in seen:
            raise ValueError('Repeated source page')
        query['after'] = cursor
        seen.add(cursor)


def answers(get, run, cut, graphs, parties):
    current = {}
    observations = graphs['master']
    master = {e['id']['value']: properties(e) for name in ('entities', 'relationships') for e in observations[name]}
    for e in observations['entities']:
        row = master[e['id']['value']]
        if row['family'] == 'A' and parties is None:
            raise ValueError('Application evidence in the generic run')
        if row['family'] != 'K' or row['kind'] not in CONTROLLERS | {'Pod'}:
            continue
        kind = 'pod' if row['kind'] == 'Pod' else 'controller'
        at = instant(row['at']) // MINUTE * MINUTE
        uid, scope = row['subject'], row['scope']
        current['inventory', scope, key(at, kind, scope, uid)] = uid

    connections = graphs['connections']
    controllers = {e['id']['value']: properties(e)['subject'] for e in connections['entities']}
    for edge in connections['relationships']:
        if edge['type']['value'] != 'ObservedTransport':
            continue
        src, dst = (controllers[edge[k]['value']] for k in ('source', 'target'))
        evidence = sources(get, run, 'connections', cut, edge, 'transportOnly', master)
        if any({r['subject'] for r in evidence.get(k, [])} != {uid} for k, uid in [('a', src), ('b', dst)]):
            continue
        for packet in evidence.get('packet', []):
            if packet['family'] == 'N' and packet['kind'] == 'Transport':
                minute = instant(packet['at']) // MINUTE * MINUTE
                current['transport', src, key('transport', src, dst, minute)] = True

    if parties is None:
        return current
    for item in graphs['operations']['entities']:
        if item['type']['value'] != 'Operation':
            continue
        evidence = sources(get, run, 'operations', cut, item, 'receiptFromSpans', master)
        if any(len(evidence.get(k, [])) != 1 for k in ('client', 'server', 'p')):
            continue
        actor, receiver, pair = [evidence[k][0] for k in ('client', 'server', 'p')]
        row = properties(item)
        if (pair['subject'] != row['subject'] or actor.get('binding') != receiver.get('owner')
                or not actor.get('binding') or not row.get('operation') or pair['at'] != receiver['at']):
            continue
        identities = []
        for side, role, record in [('src', 'client', actor), ('dst', 'server', receiver)]:
            if (record['receipt'] != row[role+'Receipt'] or record['version'] != row[side+'Version']
                    or record['scope'] != row[side] or record['operation'] != row['operation']):
                raise ValueError('The operation and the source record differ')
            when = instant(record['at'])
            matches = [p for p in parties if p['party'] == record['scope'] and p['start'] <= when < p['end']]
            if len(matches) != 1:
                break
            identities.append(matches[0])
        if len(identities) != 2:
            continue
        a, b = identities
        slot = 'receiver', a['uid'], actor['binding']
        if slot in current:
            raise ValueError('More than one receiver for one caller span')
        current[slot] = b['uid']
        if a['controller'] != b['controller']:
            minute = instant(receiver['at']) // MINUTE * MINUTE
            current['received', a['controller'], key('received', a['controller'], b['controller'], minute)] = True
    return current


def project(get, digest, bindings=None, *, transport_proxy=False):
    if bindings is not None and transport_proxy:
        raise ValueError('Do not combine the transport proxy and assisted evidence')
    space = get('space')
    run = space['run']
    document = get('evidence')
    if (space['space'] != 'discovery' or space['protocol'] != '3'
            or not run or run != document['run'] or document['complete'] is not True):
        raise ValueError('Incomplete or incompatible history')
    if bindings is not None:
        if bindings['run'] != run or bindings['version'] != 2:
            raise ValueError('Identity map from another run')
        for p in bindings['parties']:
            if (p.keys() != {'party', 'uid', 'controller', 'start', 'end'}
                    or not all(type(p[k]) is str and p[k].strip() for k in ('party', 'uid', 'controller'))
                    or type(p['start']) is not int or type(p['end']) is not int or p['start'] >= p['end']):
                raise ValueError('Invalid party binding')
    graphs = {}
    previous = {}
    revisions = {}
    events = []
    for cut, entry in enumerate(document['cuts'], 1):
        if entry['cut'] != str(cut) or entry['catalogRevision'] != space['catalogRevision']:
            raise ValueError('Missing cut or changed release')
        for graph in ('master', 'connections', 'operations'):
            revision = int(entry['revisions'][graph])
            if revision == revisions.get(graph):
                continue
            if revision != revisions.get(graph, 0)+1 and not (graph not in revisions and revision == 0):
                raise ValueError('Missing graph revision')
            snapshot = get(f'graphs/{graph}/snapshot?revision={revision}')
            version = snapshot['descriptor']['version']
            release = snapshot['descriptor']['ontology']
            if (version['graph']['value'] != graph or int(version['revision']['value']) != revision
                    or release['id'] != 'discovery' or release['digest']['value'] != digest):
                raise ValueError('Wrong graph revision or definition')
            revisions[graph] = revision
            graphs[graph] = snapshot['extent']
        current = answers(get, run, cut, graphs, None if bindings is None else bindings['parties'])
        if transport_proxy:
            for target, source, receipt in list(current):
                if target == 'transport':
                    _, sender, recipient, minute = json.loads(receipt)
                    current['received', source, key('received', sender, recipient, minute)] = True
        delivered = time_ns()
        if events and events[-1]['at'] > delivered:
            raise ValueError('The delivery clock moved back')
        for name in sorted(previous.keys() | current.keys()):
            value = current.get(name)
            if value != previous.get(name):
                target, source, receipt = name
                events.append(dict(id=key(*name), target=target, source=source, receipt=receipt,
                                   at=delivered, cut=cut, value=value))
        previous = current
    for graph in space['graphs']:
        if graph['id'] in ('master', 'connections', 'operations') and int(graph['head']) > revisions.get(graph['id'], 0):
            raise ValueError('Incomplete history')
    end = get('space')
    if (end['run'], end['catalogRevision']) != (run, space['catalogRevision']):
        raise ValueError('The run changed during inspection')
    return dict(version=2, run=run, publications=events)


def local_reader(port):
    def get(route):
        with closing(HTTPConnection('127.0.0.1', port)) as connection:
            connection.request('GET', '/' + route)
            response = connection.getresponse()
            if response.status != 200:
                raise ValueError('The host did not supply the complete result')
            return json.loads(response.read())

    return get


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('port', type=int)
    parser.add_argument('digest')
    evidence = parser.add_mutually_exclusive_group()
    evidence.add_argument('--assisted', type=Path)
    evidence.add_argument('--transport-proxy', action='store_true')
    args = parser.parse_args()
    print(json.dumps(project(local_reader(args.port), args.digest,
                             json.loads(args.assisted.read_text()) if args.assisted else None,
                             transport_proxy=args.transport_proxy)))
