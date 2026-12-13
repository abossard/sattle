import datetime
import hashlib
import hmac
import json
import os
from pathlib import Path
from random import Random
import re
import subprocess
import sys
import tempfile
from time import sleep, time_ns
import unittest

from controls import controls
from project import local_reader, project

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from ledger import NS, graph_roster
from score import DEADLINES, evaluate

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
CLI = Path(os.environ.get('SATTLE_TEST_CLI', ROOT/'engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll')).resolve()
DEFS = ROOT/'lab/discovery/definitions'


def alias(*parts):
    return hmac.new(bytes([1])*32, json.dumps(parts, separators=(',', ':')).encode(), hashlib.sha256).hexdigest()


def native(second, arm):
    when = datetime.datetime.fromtimestamp(second, datetime.UTC).strftime('%Y-%m-%dT%H:%M:%S')
    records = []

    def add(source, payload, **meta):
        records.append(dict(v=1, source=source, capturedAt=when+f'.{len(records):03d}Z', meta=meta, payload=payload))

    for i in (1, 2):
        parent = dict(controller=True, kind='Deployment', uid=f'c{i}')
        add('kubernetes-list', dict(metadata=dict(uid=f'c{i}', resourceVersion='4')),
            cluster='cluster', list={'kind': 'DeploymentList'})
        add('kubernetes-list', dict(metadata=dict(uid=f'p{i}', resourceVersion='5', ownerReferences=[parent]),
                                    status={'podIP': f'192.0.2.{i}'}), cluster='cluster', list={'kind': 'PodList'})
    wire = f'{second}004,192.0.2.1,192.0.2.2,40000,443,6,O,B,NX,,,,'
    add('vnet-flow-log', dict(time=when+'.004Z', flowLogVersion=4, category='FlowLogFlowEvent',
                             macAddress='001122334455', targetResourceID='network',
                             flowRecords={'flows': [{'flowGroups': [{'flowTuples': [wire]}]}]}))
    if arm != 'vnet':
        add('hubble', dict(flow=dict(uuid='n1', time=when+'.005Z', verdict='FORWARDED', is_reply=False,
            traffic_direction='EGRESS', trace_observation_point='FROM_ENDPOINT',
            source={'cluster_name':'cluster'}, destination={'cluster_name':'cluster'},
            IP=dict(source='192.0.2.1', destination='192.0.2.2'), l4=dict(TCP=dict(flags=dict(SYN=True, ACK=False))))))
        path = '/api/v1/pods'
        add('sattle-forwarder', dict(event='relist-start', path=path), cluster='cluster')
        for pod in (records[1], records[3]):
            add('kubernetes-list', pod['payload'], path=path, cluster='cluster',
                relist='confirm', list=dict(kind='PodList', resourceVersion='6'))
        add('sattle-forwarder', dict(event='relist-end', path=path, resourceVersion='6', count=2), cluster='cluster')
    if arm == 'assisted':
        client = dict(_ResourceId='resource', AppRoleName='component-1', AppRoleInstance='a', OperationId='trace',
                      Id='call', _ItemId='event1', TimeGenerated=when+'.003Z', DurationMs=2, ItemCount=1, Success=True)
        server = client | dict(AppRoleName='component-2', AppRoleInstance='b', Id='child', ParentId='call',
                               _ItemId='event2', TimeGenerated=when+'.004Z')
        add('AppDependencies', client)
        add('AppRequests', server)
        add('AppRequests', server, deleted=True)
    if arm == 'otel':
        for i, instance in [(1, 'a'), (2, 'b')]:
            attrs = [{'key': k, 'value': {'stringValue': v}} for k, v in [
                ('service.namespace', 'group'), ('service.name', f'component-{i}'), ('service.instance.id', instance)]]
            span = dict(traceId='01'*16, spanId='02'*8 if i == 1 else '03'*8, kind=3 if i == 1 else 2,
                        startTimeUnixNano=str(second*NS+(i+2)*1_000_000), endTimeUnixNano=str(second*NS+5_000_000), flags=1)
            if i == 2:
                span['parentSpanId'] = '02'*8
            export = {'resourceSpans': [{'resource': {'attributes': attrs}, 'scopeSpans': [{'spans': [span]}]}]}
            add('otlp-traces', export)
        add('otlp-traces', export, deleted=True)
    return records


def alternate(second, arm):
    rng = Random(20261212)
    tokens = rng.sample(range(10_000_000), 200)
    identities = rng.sample(['u', 'v'], 2)
    initial = [0, 1]*50 + [None]*100
    rng.shuffle(initial)
    reverse = {i for side in (0, 1) for i in rng.sample([j for j, x in enumerate(initial) if x == side], 25)}
    at = datetime.datetime.fromtimestamp(second, datetime.UTC).strftime('%Y-%m-%dT%H:%M:%S.000Z')
    clients, servers, roster = [], [], []
    for i, token in enumerate(tokens):
        trace = f'{token:032x}'
        client = dict(_ResourceId='resource', AppRoleName='component-1', AppRoleInstance='a', OperationId=trace,
                      Id='call', _ItemId=f'client-{token}', TimeGenerated=at, DurationMs=10, ItemCount=1, Success=True)
        clients.append(client)
        receiver = False
        if initial[i] is not None:
            side = 1-initial[i] if arm in ('reversed', 'hidden-reversed') and i in reverse else initial[i]
            receiver = identities[side]
            servers.append(client | dict(AppRoleName='component-2', AppRoleInstance=receiver, Id='child',
                                         _ItemId=f'server-{token}', ParentId=None if arm == 'unlinked' else 'call'))
        roster.append(dict(id=str(token), source='initiator', target='receiver', start=second*NS, value=receiver,
                           receipt=alias('span', alias('trace', 'insights', trace), 'call')))
    if arm in ('hidden', 'hidden-reversed'):
        servers.sort(key=lambda row: row['AppRoleInstance'])
        rng.shuffle(servers)
        for index, row in enumerate(servers):
            row.update(ParentId=None, OperationId=f'{2**124+index:032x}', _ItemId=f'server-{index}')
    records = []
    for source, values in [('AppDependencies', clients), ('AppRequests', servers)]:
        table = dict(name='PrimaryResult', columns=[dict(name=c) for c in values[0]],
                     rows=[list(r.values()) for r in values])
        records.append(dict(v=1, source=source, capturedAt=at, payload=dict(tables=[table])))
    return records, roster


class ProjectionTests(unittest.TestCase):
    def test_constant_answers_do_not_read_outcomes(self):
        lives = [dict(kind='controller', uid=uid, scope='cluster', start=0, end=60*NS) for uid in ('a', 'b')]
        events = [dict(target='received', source='a', destination='b', at=NS)]
        roster = list(graph_roster([0], lives, events, {('received', 'b', 'a', 0)}))
        roster += [dict(id='service', target='health', source='service', start=0, receipt='h', value=False),
                   dict(id='missing', target='objective', source='unlinked', start=0, value=None)]
        claims = controls(roster)
        self.assertEqual(claims, controls([r | {'value': None} for r in reversed(roster)]))
        reports = {name: evaluate(roster, rows) for name, rows in claims.items()}
        self.assertEqual(len({r['roster_digest'] for r in reports.values()}), 1)
        for cut in ('first', 'deadline'):
            pair = {name: result[cut]['received'] for name, result in reports.items()}
            self.assertEqual(pair['constant/a']['false_positives'], 1)
            self.assertEqual(pair['constant/b']['correct'], 2)
            self.assertEqual(pair['all-pairs']['false_positives'], 1)
            self.assertEqual(pair['unknown']['issued'], 0)
            self.assertEqual(pair['negative']['false_negative'], 1)
            self.assertEqual(reports['negative'][cut]['objective']['abstentions'], 1)
            self.assertEqual(reports['healthy'][cut]['health']['false_positives'], 1)
            self.assertEqual(reports['unhealthy'][cut]['health']['correct'], 1)

    def test_publications(self):
        plan = subprocess.check_output(['dotnet', CLI, 'check', '--plan', '--defs', DEFS, '--space', 'discovery'], text=True)
        digest = re.search(r'discovery @ 1\.0\.0 (sha256:[a-f0-9]{64})', plan)[1]
        print('CLI', hashlib.sha256(CLI.read_bytes()).hexdigest(), 'definitions', digest)
        work = HERE/'.work'
        work.mkdir(exist_ok=True)
        prepared = time_ns()//NS - 2
        common = native(prepared, 'generic')
        roster_digest = None
        paired = ('balanced', 'reversed', 'unlinked', 'hidden', 'hidden-reversed')
        pair_start = None
        for arm in (*paired, 'vnet', 'assisted', 'otel', 'G', 'I', 'N', 'N+K', 'G-Hubble', 'G-VNet',
                    'no-declarations', 'no-owner', 'strict', *['G-'+source for source in 'IPKNMLQ']):
            assisted = arm in (*paired, 'assisted', 'otel')
            with self.subTest(arm=arm), tempfile.TemporaryDirectory(dir=work) as tmp:
                folder = Path(tmp)
                capture = folder/'records'
                capture.mkdir()
                selected = not assisted and arm != 'vnet'
                start = (prepared if selected else time_ns()//NS-2)*NS
                if arm in paired:
                    pair_start = pair_start or start
                    start = pair_start
                    stream, census = alternate(start//NS, arm)
                    if arm == 'hidden-reversed':
                        control, original = alternate(start//NS, 'hidden')
                        self.assertEqual(json.dumps(stream), json.dumps(control))
                        self.assertEqual(sum(a != b for a, b in zip(census, original, strict=True)), 50)
                else:
                    stream = common if selected else native(start//NS, arm)
                minute = start//(60*NS)*(60*NS)
                program = """
import { readFileSync } from 'node:fs';
import { createDiscovery } from './lab/discovery/convert.mjs';
import { comparison } from './research/release/evaluation/projection/conditions.mjs';
const secret = Buffer.alloc(32, 1);
const name = process.argv[1];
const convert = name === 'assisted' || name === 'otel'
  ? createDiscovery({secret, assisted: true}) : comparison(name === 'vnet' ? 'G' : name, secret);
for (const row of JSON.parse(readFileSync(0, 'utf8')).flatMap(convert)) console.log(JSON.stringify(row));
"""
                records = subprocess.check_output(['node', '--input-type=module', '-e', program,
                                                   'assisted' if arm in paired else arm],
                    cwd=ROOT, input=json.dumps(stream), text=True)
                self.assertNotIn('192.0.2.', records)
                (capture/'events.ndjson').write_text(records)
                command = ['dotnet', CLI, 'serve', capture, '--defs', DEFS, '--space', 'discovery', '--read-only',
                           '--port', '0', '--chunk', '1', '--lateness', '0s', '--no-flush']
                with subprocess.Popen(command, cwd=folder, stdout=subprocess.PIPE, text=True) as host:
                    try:
                        port = int(re.search(r'127.0.0.1:(\d+)', host.stdout.readline())[1])
                        get = local_reader(port)
                        checks = 0
                        while not get('health')['done']:
                            self.assertIsNone(host.poll())
                            checks += 1
                            if checks == 200:
                                print('Warning. The host still processes the replay after 200 checks.', file=sys.stderr)
                            sleep(.03)
                        run = get('space')['run']
                        first_read = time_ns()
                        self.assertEqual(bool(get('graphs/network/snapshot')['extent']['entities']),
                                         arm not in (*paired, 'I', 'G-N', 'G-VNet'))
                        if arm == 'G':
                            evidence = get('evidence')
                            for changed in (dict(run='different'), dict(complete=False), dict(cuts=evidence['cuts'][1:]),
                                            dict(cuts=evidence['cuts'][:-1])):
                                with self.assertRaises(ValueError):
                                    project(lambda path: evidence | changed if path == 'evidence' else get(path), digest)
                        a, b = [alias('uid', 'cluster', f'c{i}') for i in (1, 2)]
                        source = ('otel', 'group') if arm == 'otel' else ('insights', 'resource')
                        parties = [dict(party=alias('party', *source, role, instance),
                                        uid=uid, controller=controller, start=start, end=start+NS)
                                   for role, instance, uid, controller in [('component-1', 'a', 'initiator', a),
                                                                         ('component-2', 'b', 'incarnation', b)]]
                        options = ['--transport-proxy'] if arm == 'N+K' else []
                        if arm in paired:
                            parties = [parties[0], *[dict(party=alias('party', *source, 'component-2', uid),
                                                          uid=uid, controller=a, start=start, end=start+NS)
                                                     for uid in ('u', 'v')]]
                            answers = project(get, digest, dict(version=2, run=run, parties=parties))
                            result = evaluate(census, answers['publications'])
                            self.assertEqual(result['extras'], 0)
                            score = result['retrospective']['receiver']
                            n = 100 if arm in ('balanced', 'reversed') else 0
                            expected = {r['receipt']:r['value'] for r in census if r['value'] and n}
                            for claim in answers['publications']:
                                self.assertEqual(claim['target'], 'receiver')
                                self.assertEqual(claim['source'], 'initiator')
                                self.assertIn(claim['receipt'], expected)
                                self.assertEqual(claim['value'], expected[claim['receipt']])
                            self.assertEqual((score['N'], score['K'], score['issued'], score['correct'],
                                              score['wrong'], score['negative_abstentions']), (200, 200, n, n, 0, 100))
                            for cut in ('first', 'deadline', 'retrospective'):
                                report = result[cut]['receiver']
                                print(arm, cut, 'correct', report['correct'], 'coverage', report['coverage'])
                            continue
                        if assisted:
                            bindings = dict(version=2, run=run, parties=parties)
                            (folder/'identities.json').write_text(json.dumps(bindings))
                            options = ['--assisted', folder/'identities.json']
                            with self.assertRaisesRegex(ValueError, 'Application evidence'):
                                project(get, digest)
                            with self.assertRaisesRegex(ValueError, 'another run'):
                                project(get, digest, bindings | {'run':'different'})
                            for table in [parties[:1], parties + [parties[-1]],
                                          [parties[0], parties[1] | {'end': start+4_000_000}]]:
                                unknown = project(get, digest, bindings | {'parties':table})
                                self.assertFalse(any(p['target'] == 'receiver' for p in unknown['publications']))
                        raw = subprocess.check_output([sys.executable, '-B', HERE/'project.py', str(port),
                                                       digest, *options], text=True)
                        with self.assertRaisesRegex(ValueError, 'Wrong graph'):
                            project(get, 'wrong')
                    finally:
                        host.terminate()
                        try:
                            host.wait(timeout=10)
                        except subprocess.TimeoutExpired:
                            print('Warning. The host still runs 10 s after shutdown.', file=sys.stderr)
                            host.wait()
                answers = json.loads(raw)
                self.assertEqual(answers['run'], run)
                self.assertTrue(all(p['at'] >= first_read for p in answers['publications']))
                (folder/'answers.json').write_text(raw)
                lives = [dict(kind=kind, uid=alias('uid', 'cluster', tag + str(i)), scope=alias('cluster','cluster'),
                              start=minute, end=minute+60*NS)
                         for kind, tag in [('controller', 'c'), ('pod', 'p')] for i in (1,2)]
                witnesses = [dict(source=a, destination=b, target=kind, at=start+5_000_000)
                             for kind in ['transport', 'received']]
                roster = list(graph_roster([minute], lives, witnesses, {(k,b,a,minute) for k in ('transport','received')}))
                trace = alias('trace', 'otel', '01'*16) if arm == 'otel' else alias('trace', 'insights', 'trace')
                receipt = alias('span', trace, '02'*8 if arm == 'otel' else 'call')
                roster.append(dict(id='hop', source='initiator', target='receiver', start=start,
                                   receipt=receipt, value='incarnation'))
                for target in ('latency', 'health', 'quality', 'objective'):
                    roster.append(dict(id=target, source='initiator', target=target, start=start,
                                       value=None, reason='no client observation'))

                def score():
                    (folder/'truth.json').write_text(json.dumps(dict(version=2, run=run, roster=roster)))
                    measured = json.loads(subprocess.check_output([sys.executable, '-B', HERE.parent/'score.py',
                        folder/'truth.json', folder/'answers.json'], text=True))
                    self.assertEqual(measured['extras'], 0)
                    return measured

                measured = score()
                deadlines = {(r['target'], r['source'], r['receipt']): r['start'] + DEADLINES[r['target']]*NS
                             for r in roster if 'receipt' in r}
                if any(p['at'] > deadlines[p['target'], p['source'], p['receipt']] for p in answers['publications']):
                    print('Warning.', arm, 'The replay missed a publication deadline.', file=sys.stderr)
                ordered = [p | {'at':start} for p in answers['publications']]
                result = evaluate(roster, ordered)
                self.assertEqual(json.loads(json.dumps(result['retrospective'])), measured['retrospective'])
                self.assertIsNone(result['field_result'])
                self.assertEqual(result['extras'], 0)
                if selected:
                    if roster_digest is None:
                        roster_digest = result['roster_digest']
                    self.assertEqual(result['roster_digest'], roster_digest)
                evidence_cut = 'retrospective' if selected else 'first'
                inventory = 0 if arm in ('N', 'G-K') else 4
                attempt = int(arm not in ('vnet', 'I', 'N', 'G-N', 'G-K', 'G-Hubble', 'no-owner'))
                self.assertEqual(result[evidence_cut]['inventory']['correct'], inventory)
                self.assertEqual(result[evidence_cut]['transport']['true_positive'], attempt)
                self.assertEqual(result[evidence_cut]['received']['correct'], int(assisted or arm == 'N+K'))
                for cut in ('first', 'deadline', 'retrospective'):
                    self.assertEqual(result[cut]['transport']['true_negative'], 0)
                    self.assertEqual(result[cut]['receiver']['correct'], int(cut == 'first' and assisted))
                    for target in ('latency', 'health', 'quality', 'objective'):
                        self.assertEqual(result[cut][target]['issued'], 0)
                if arm == 'N+K':
                    pair = next(r for r in roster if r['target'] == 'received' and r['value'])
                    pair['value'] = False
                    self.assertEqual(score()['retrospective']['received']['false_positives'], 1)
                    pair['value'] = True
                if assisted:
                    hop = next(r for r in roster if r['id'] == 'hop')
                    hop['value'] = 'different'
                    self.assertEqual(evaluate(roster, ordered)['first']['receiver']['wrong'], 1)
                    hop['start'] -= 31*NS
                    self.assertEqual(evaluate(roster, ordered)['first']['receiver']['issued'], 0)
                print(arm, 'fixed clock', evidence_cut, 'inventory', result[evidence_cut]['inventory']['correct'],
                      'transport', result[evidence_cut]['transport']['true_positive'],
                      'received', result[evidence_cut]['received']['true_positive'],
                      'measured receiver first and deadline', measured['first']['receiver']['correct'],
                      measured['deadline']['receiver']['correct'])


if __name__ == '__main__':
    unittest.main()
