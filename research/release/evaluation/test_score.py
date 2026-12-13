import hashlib
import json
from collections import Counter
from pathlib import Path
from random import Random
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

from ledger import BLOCKS, NS, client, commitment, graph_roster, quality, queue, schedule, trial_roster
from score import binary, evaluate, lag, numeric
from panel import (contrast, draws, overhead, paired_gain, population, receiver_support, study_limits,
                   treatment_effects, uncertainty)


class EvaluationTests(unittest.TestCase):
    def test_schedule(self):
        roster = list(schedule(19, 0))
        self.assertEqual(len(roster), 16200)
        self.assertEqual(len({r['id'] for r in roster}), 16200)
        self.assertEqual(Counter(r['phase'] for r in roster),
                         {'steady': 4050, 'treatment': 4050, 'recovery': 8100})
        self.assertEqual({r['block'] for r in roster}, set(BLOCKS))
        self.assertEqual(len(BLOCKS), 9)
        self.assertEqual(roster, list(schedule(19, 0)))
        self.assertNotEqual(roster[0], next(schedule(20, 0)))
        for name in ('product', 'checkout', 'direct'):
            starts = sorted(r['start'] for r in roster if r['class'] == name)
            self.assertEqual(len(starts), 5400)
            for i, start in enumerate(starts):
                self.assertEqual(start // (60 * NS), 10 + i // 30 + i // 600 * 10)
                if i % 30:
                    self.assertEqual(start - starts[i - 1], 2 * NS)
        with self.assertRaises(ValueError):
            next(schedule(19, 1))

    def test_client_clock(self):
        start = 61 * NS
        launch = start + 90_000_000
        client_record = dict(launch=launch, result=start + 2_050_000_000)
        for change, objective, completed, restricted in [
            ({}, True, True, (1.96, 1.96)),
            ({'launch': start + 100_000_001}, None, None, None),
            ({'launch': start + 100_000_000}, True, True, (1.95, 1.95)),
            ({'result': launch + 2 * NS}, True, True, (2, 2)),
            ({'result': launch + 2 * NS + 1}, False, True, (2.000000001, 2.000000001)),
            ({'result': [launch + 2 * NS - 1, launch + 2 * NS + 1]}, None, True,
             (1.999999999, 2.000000001)),
            ({'result': None}, None, None, None),
            ({'result': None, 'through': launch + 2 * NS}, False, None, None),
            ({'result': None, 'through': launch + 10 * NS}, False, False, (10, 10)),
            ({'result': launch + 11 * NS}, False, False, (10, 10)),
        ]:
            with self.subTest(change=change):
                self.assertEqual(client(start, client_record | change), (objective, completed, restricted))
        self.assertEqual(client(start, {'blocked': True}), (False, False, (10, 10)))
        self.assertEqual(client(start, {}), (None, None, None))
        with self.assertRaises(ValueError):
            client(start, dict(launch=launch, result=[launch + 2, launch + 1]))

    def test_queue(self):
        t = 10 * NS
        order = dict(customerId='abc', items=[dict(productId=1, quantity=2, price=9.99)])
        first = dict(link='l', ordinal=1, consumer='a', received=t+11*NS,
                     outcome='release', settled=t+12*NS)
        second = dict(link='l', ordinal=2, consumer='b', received=t+13*NS,
                      outcome='accepted', settled=t+30*NS)
        transfer = dict(**order, producer='p', ordinal=1, accepted=True, at=t+10*NS,
                        deliveries=[first, second])
        rejected = dict(**order, producer='p', ordinal=2, accepted=False, at=t+10*NS, deliveries=[])
        doc = dict(**order, id='d', at=t+30*NS, transfer=['p', 1], delivery=['l', 2], writer='b')
        evidence = dict(**order, transfers=[transfer, rejected], documents=[doc],
                        through={k: t+300*NS for k in ('publish', 'delivery', 'settlement', 'storage')})
        result = queue(t, evidence)
        self.assertTrue(all(result[k] for k in ('accepted', 'delivered', 'settled', 'inserted', 'unique')))
        self.assertEqual([s['accepted'] for s in result['transfers']], [True, False])
        self.assertEqual([(d['consumer'], d['outcome']) for d in result['deliveries']],
                         [('a', 'release'), ('b', 'accepted')])
        for offset, unique in [(300*NS, False), (300*NS + 1, True)]:
            duplicate = doc | {'id': 'd2', 'at': t + offset}
            self.assertIs(queue(t, evidence | {'documents': [doc, duplicate]})['unique'], unique)
        failure = second | {'outcome': 'failed'}
        result = queue(t, evidence | {'transfers': [transfer | {'deliveries': [first, failure]}]})
        self.assertIs(result['settled'], False)
        self.assertIs(result['inserted'], True)
        self.assertIsNone(queue(t, evidence | {'through': {}})['unique'])
        self.assertIsNone(queue(t, {'transfers': [], 'documents': []})['accepted'])
        result = queue(t, evidence | {'transfers': [transfer | {'accepted': None, 'deliveries': []}],
                                      'documents': []})
        self.assertIsNone(result['transfers'][0]['delivered'])
        self.assertIsNone(queue(t, evidence | {'documents': [doc | {'writer': 'a'}]})['inserted'])
        trial = dict(id='t', start=t, window=0, phase='treatment', block='consumer-down', **{'class':'direct'})
        for change in ({}, {'items':[]}, {'customerId':'bad'}, {'items':[dict(productId=True, quantity=2, price=9.99)]}):
            broker = evidence | {'transfers':[transfer | {'deliveries':[first | {'consumer':None}, second]}],
                                 'documents':[doc | change]}
            labels = list(trial_roster([trial], {'t':order | {'queue':broker}}, {}))
            self.assertEqual([r['value'] for r in labels if r['target']=='outcome'], ['release','accepted'])
            self.assertEqual([r['value'] for r in labels if r['target']=='consumer'], [None,'b'])
            for stage in ('inserted', 'transfer-inserted', 'unique'):
                self.assertIs(next(r['value'] for r in labels if r['target']==stage), None if change else True)
        for field, value in [('transfer',['p', True]), ('delivery',['l', 2.0])]:
            with self.subTest(field=field), self.assertRaises(ValueError):
                queue(t, evidence | {'documents':[doc | {field:value}]})
        for invalid in [evidence | {'customerId':'other'}, evidence | {'transfers':[transfer | {'items':[]}]},
                        evidence | {'transfers':[transfer | {'deliveries':[second | {'customerId':'other'}]}]}]:
            with self.assertRaises(ValueError):
                queue(t, invalid)
        for token, producer, document in [('abc','other','d2'), ('other','p','d2'), ('other','other','d')]:
            other = order | {'customerId':token}
            broker = evidence | {'transfers':[transfer | other | {'producer':producer}],
                                 'documents':[doc | other | {'transfer':[producer,1], 'id':document}]}
            with self.subTest(token=token, producer=producer, document=document), self.assertRaises(ValueError):
                list(trial_roster([trial, trial | {'id':'u'}],
                                  {'t':order | {'queue':evidence}, 'u':other | {'queue':broker}}, {}))
        self.assertFalse(queue(t, evidence | {'transfers': [rejected], 'documents': []})['accepted'])
        for invalid in [{'transfers': [transfer, transfer]}, {'documents': [doc, doc]},
                        {'transfers': [transfer | {'deliveries': [first, first]}]},
                        {'transfers': [rejected | {'deliveries': [first]}]}]:
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                queue(t, evidence | invalid)
        with self.assertRaises(ValueError):
            queue(t, evidence | {'documents': [doc | {'at':t+12*NS}]})
        with self.assertRaises(ValueError):
            queue(t, evidence | {'transfers': [transfer | {'producer':True}]})

    def test_uncertain_health(self):
        for successes, unknown, expected in [(29, 1, True), (28, 1, None), (28, 0, False)]:
            values = [True]*successes + [None]*unknown + [False]*(30 - successes - unknown)
            self.assertEqual(quality(values), ((successes/30, (successes + unknown)/30), expected))
        self.assertEqual(quality([]), (None, None))
        self.assertEqual(quality([None] * 30), (None, None))

    def test_receivers(self):
        roles = {'a': 'front', 'b': 'order'}
        for predictions, extras in [([('a', 'stale')], []), ([('a', 'a')], ['stale'])]:
            with self.subTest(predictions=predictions, extras=extras):
                result = binary(predictions, extras=extras, roles=roles)
                self.assertEqual(result['unknown_receivers'], 1)
                self.assertEqual(result['false_positives'], 1)
                self.assertFalse(result['meets_rates'])
        originals = ['a']*95 + ['b']*5 + [False]*100
        constant = ['a']*100 + [False]*100
        s = binary(list(zip(originals, constant)), roles=roles)
        self.assertEqual((s['precision'], s['recall'], s['wrong']), (.95, .95, 5))
        self.assertEqual(s['roles']['order']['recall'], 0)
        self.assertFalse(s['meets_rates'])
        self.assertEqual(binary([(True, True), (False, None)])['true_negative'], 0)
        s = binary([(True, True), (False, False), (None, True)])
        self.assertEqual((s['N'], s['K'], s['U'], s['precision'], s['recall'],
                          s['false_positive'], s['coverage']), (3, 2, 1, .5, .5, .5, 2/3))
        self.assertEqual(s['f1'], (.5, 1))
        self.assertFalse(binary([(False, False)])['meets_rates'])
        self.assertTrue(binary([(False, False)], certified=True)['meets_rates'])
        self.assertFalse(binary([(False, True)], certified=True)['meets_rates'])
        for target in ('health', 'objective', 'completed', 'unique'):
            known = [(False, False)]*20
            self.assertTrue(binary(known, target, certified=True)['meets_rates'])
            known[0] = (False, True)
            self.assertFalse(binary(known, target, certified=True)['meets_rates'])
        self.assertEqual(binary([(True, True), (False, False)], extras=[True])['precision'], .5)
        s = binary([(True, None)]*2 + [(True, True)]*8 + [(False, False)]*90, target='health')
        self.assertEqual(s['positive_missed'], .2)
        self.assertFalse(s['meets_rates'])

    def test_blind_matching(self):
        base = dict(target='receiver', source='s', start=NS, observed=NS)
        trials = [base | dict(id='1', value='a'), base | dict(id='2', value='b', cohort='background')]
        guess = dict(id='g', source='s', target='receiver', value='a', observed=NS, at=2*NS, cut=1)
        for value in ('a', 'b', False):
            result = evaluate(trials, [guess | dict(value=value)])
            self.assertEqual(result['first']['receiver']['issued'], 0)
            self.assertEqual(result['ambiguous'], 1)
        trials[1]['observed'] += 1
        result = evaluate(trials, [guess])
        self.assertEqual(result['deadline']['receiver']['correct'], 1)
        self.assertEqual(evaluate(trials, [guess], skew=1)['ambiguous'], 1)
        other = guess | dict(id='h', observed=NS + 1, value='b')
        result = evaluate(trials, [guess, other])
        self.assertEqual(result['other'], 1)
        self.assertEqual(result['extras'], 0)
        result = evaluate(trials, [guess, other | {'observed': NS+2}])
        self.assertEqual(result['extras'], 1)
        self.assertEqual(result['first']['receiver']['precision'], .5)
        trials[0]['receipt'] = 'direct'
        guess['receipt'] = 'direct'
        self.assertEqual(evaluate(trials, [guess], skew=1)['ambiguous'], 0)
        for invalid in ({'receiver': 'a'}, {'observed': 2*NS+1}):
            with self.assertRaises(ValueError):
                evaluate(trials, [guess | invalid])

        for target, limit, outcome in [('receiver', 30, 'a'), ('consumer', 60, 'a'), ('health', 180, True),
                                       ('unique', 330, True), ('quality', 480, .75)]:
            objective = 'unique' if target == 'quality' else 'client'
            label = (outcome, outcome) if target == 'quality' else outcome
            labels = [dict(id=k, source='client', target=target, observed=at, start=0, receipt=k,
                           value=label, objective=objective) for k, at in [('r1', 1), ('r2', 3)]]
            ambiguous = dict(id='guess', source='client', target=target, at=4, cut=1, value=outcome, observed=2)
            for delta, value, expected in [(0, outcome, 2), (1, outcome, 0), (0, None, 0), (NS, None, 0)]:
                latest = dict(id='later', source='client', target=target, at=limit*NS+delta,
                              cut=2, value=value, receipt='r2')
                with self.subTest(target=target, delta=delta, value=value):
                    result = evaluate(labels, [ambiguous, latest], skew=1)
                    self.assertEqual(result['ambiguous'], int(not expected))
                    for cut in ('first', 'deadline'):
                        self.assertEqual(result[cut][target]['issued'], expected)
                    self.assertEqual(result['retrospective'][target]['issued'], 2 if value is not None else 0)

    def test_online_cuts(self):
        roster = [dict(id='slot', receipt='a', target='receiver', start=NS, source='s',
                       value='r1', block='replacement', phase='treatment')]
        publication = dict(id='claim', receipt='a', target='receiver', source='s')
        for history, early, active, wrong in [
            ([(30*NS,'r1')], 1, 1, 0),
            ([(30*NS+1,'r1')], 0, 0, 0),
            ([(1,'r2'), (30*NS,'r1')], 0, 1, 1),
            ([(1,'r1'), (2,'r2'), (3,'r1')], 1, 1, 1),
            ([(1,'r1'), (30*NS,None), (30*NS+1,'r1')], 1, 0, 0),
            ([(1,'r2'), (1,'r1')], 0, 1, 1),
        ]:
            events = [publication | dict(at=NS + delay, cut=i, value=value)
                      for i, (delay, value) in enumerate(history)]
            result = evaluate(roster, events)
            self.assertEqual(result['first']['receiver']['correct'], early)
            self.assertEqual(result['deadline']['receiver']['correct'], active)
            self.assertEqual(result['retrospective']['receiver']['correct'], 1)
            self.assertEqual(result['wrong_replacements'], wrong)
        version = publication | dict(at=2*NS, cut=1, value='r1')
        self.assertEqual(evaluate(roster, [version | {'until': 31*NS}])['deadline']['receiver']['issued'], 0)
        for events in [[version, version], [version, version | {'value': 'r2'}],
                       [version | {'at': NS-1}], [version | {'value': ['r1', 'r2']}],
                       [version | {'value': float('nan')}]]:
            with self.subTest(events=events), self.assertRaises(ValueError):
                evaluate(roster, events)

    def test_alternate_receivers(self):
        rng = Random(20261212)
        keys = rng.sample(range(10000), 200)
        a, b = rng.sample(['u', 'v'], 2)
        outcomes = [a, b]*50 + [False]*100
        reverse = [b, a]*25 + outcomes[50:]
        self.assertEqual(sum(x != y for x, y in zip(outcomes, reverse)), 50)
        for values in (outcomes, reverse):
            rows = [dict(id=str(i), target='receiver', source='s', start=0, receipt=str(key), value=v)
                    for i, (key, v) in enumerate(zip(keys, values))]
            claims = [dict(id=str(key), target='receiver', source='s', receipt=str(key), at=NS, cut=0, value=v)
                      for key, v in zip(keys, values)]
            result = evaluate(rows, claims)
            self.assertEqual(result['deadline']['receiver']['correct'], 200)
            blind = evaluate(rows, [c for c in claims if c['value'] is False])
            self.assertEqual(blind['first']['receiver']['abstentions'], 100)
        self.assertEqual(binary(list(zip(reverse, outcomes)))['wrong'], 50)

    def test_scheduled_ledger(self):
        starts = list(schedule(5, 0))[:90]
        first = next(x for x in starts if x['class'] == 'checkout')
        at = first['start']
        receipt = dict(source='tester', receipt='r', receiver='front', received=at+10*NS)
        entry = dict(launch=at, result=at+NS, source='tester', receipt='c',
                     hops=[receipt, dict(through=at+10*NS)],
                     queue=dict(transfers=[], documents=[], additional={'publish':1, 'delivery':2}))
        rows = list(trial_roster(starts, {first['id']: entry}, {}))
        output = evaluate(rows, [dict(id='q', target='receiver', source='tester', receipt='r',
                                      value='front', at=at+20*NS, cut=1)])
        scores = output['first']
        self.assertEqual((scores['objective']['N'], scores['objective']['K']), (90, 1))
        self.assertEqual((scores['receiver']['N'], scores['receiver']['K']), (150, 2))
        self.assertEqual(scores['receiver']['correct'], 1)
        self.assertEqual((scores['unique']['N'], scores['quality']['N'], scores['health']['N']), (60, 7, 7))
        self.assertEqual((scores['quality']['K'], scores['health']['K']), (1, 0))
        self.assertEqual((scores['publish']['U'], scores['consumer']['U']), (1, 2))
        self.assertEqual(output['unbounded'], {'publish':59, 'delivery':59})
        self.assertFalse(output['linkage_valid'])
        self.assertIsNone(output['field_result'])
        self.assertEqual(output['strata']['class/product']['first']['latency']['N'], 30)
        order = dict(customerId='trial', items=[dict(productId=1, quantity=2, price=9.99)])
        early = entry | order | {'launch': at-90_000_000, 'hops': [receipt | {'received': at-1}],
                         'queue': dict(transfers=[dict(**order, producer='p', ordinal=1, accepted=True, at=at-1,
                                                      deliveries=[])], documents=[])}
        labels = list(trial_roster([first], {first['id']: early}, {}))
        self.assertEqual(next(r['value'] for r in labels if r['target'] == 'receiver'), 'front')
        self.assertIs(next(r['value'] for r in labels if r['target'] == 'accepted'), True)
        arrival = dict(id='a', target='receiver', source='tester', receipt='r', at=at-1, value='front', cut=1)
        self.assertEqual(evaluate(labels, [arrival])['first']['receiver']['correct'], 1)

    def test_pair_roster(self):
        template = dict(kind='controller', scope='s', start=0, end=120*NS)
        lives = [template | dict(uid='a'), template | dict(uid='b', end=30*NS),
                 template | dict(uid='c', start=30*NS), template | dict(uid='d', kind='pod')]
        activity = [dict(source='a', destination='c', target='transport', at=60*NS-1),
                    dict(source='a', destination='c', target='received', at=60*NS)]
        known = {('received', 'a', 'c', 0)}
        rows = list(graph_roster([0, 60*NS], lives, activity, known))
        self.assertEqual(Counter(r['target'] for r in rows), {'inventory':7, 'received':6, 'transport':6})
        self.assertEqual([r['value'] for r in rows if r.get('destination') == 'c' and r['source'] == 'a'],
                         [True, False, None, True])
        self.assertFalse(any(r['source'] == 'b' and r.get('destination') == 'c' for r in rows))

    def test_trial_and_window_deadlines(self):
        for target, limit in [('accepted', 30), ('delivered', 60), ('inserted', 60), ('settled', 60),
                              ('unique', 330), ('received', 180), ('transport', 180), ('health', 180),
                              ('quality', 180), ('latency', 30), ('inventory', 180)]:
            value = .5 if target in ('quality', 'latency') else True
            label = (.5, .5) if type(value) is float else value
            row = dict(id='slot', target=target, value=label, receipt='r', source='s', start=0)
            claim = dict(id='answer', target=target, receipt='r', source='s', value=value, cut=1)
            for offset in (0, 1):
                with self.subTest(target=target, offset=offset):
                    event = claim | dict(at=limit*NS + offset)
                    result = evaluate([row], [event])
                    self.assertEqual(result['deadline'][target]['issued'], 1 - offset)
                    self.assertEqual(result['first'][target]['issued'], 1 - offset)
        row.update(target='health', objective='unique')
        claim.update(target='health', at=480*NS)
        self.assertEqual(evaluate([row], [claim])['deadline']['health']['issued'], 1)
        claim['at'] += 1
        self.assertEqual(evaluate([row], [claim])['deadline']['health']['issued'], 0)

    def test_replay(self):
        truth = dict(version=2, run='run', roster=[
            dict(id='slot', target='received', value=True, receipt='r', source='s', start=0),
            dict(id='other', target='received', value=None, reason='loss', source='s', start=0)
        ])
        answers = dict(version=2, run='run', publications=[
            dict(id='g', receipt='r', source='s', target='received', value=True, at=NS, cut=0)
        ])
        with TemporaryDirectory() as d:
            labels, claims = Path(d)/'private.json', Path(d)/'observed.json'
            labels.write_text(json.dumps(truth))
            for mutation in [{}, {'run':'other'}, {'version':1}, {'roster':truth['roster']}]:
                with self.subTest(mutation=mutation):
                    claims.write_text(json.dumps(answers | mutation))
                    result = subprocess.run([sys.executable, '-B', str(Path(__file__).with_name('score.py')),
                                             str(labels), str(claims)], text=True, capture_output=True)
                    if mutation:
                        self.assertNotEqual(result.returncode, 0)
                    else:
                        self.assertEqual(result.returncode, 0, result.stderr)
                        report = json.loads(result.stdout)
                        self.assertEqual(report['first']['received']['missing'], {'loss':1})
                        self.assertIsNone(report['field_result'])
                        self.assertEqual(report['scope'], 'single-campaign-arm')
                        self.assertIn('health', report['absent_targets'])

    def test_numbers(self):
        self.assertTrue(numeric([((.4, .4), .35)], 'quality')['meets_rates'])
        self.assertFalse(numeric([((.4, .4), .349999999)], 'quality')['meets_rates'])
        self.assertTrue(numeric([((1.1, 1.1), 1)], 'latency')['meets_rates'])
        s = numeric([((28/30, 29/30), 1)], 'quality')
        self.assertAlmostEqual(s['mean'], 1/15)
        self.assertFalse(s['meets_rates'])
        for omitted, error in [(1, 0), (2, 10)]:
            s = numeric([((1, 1), 1)]*(20-omitted) + [(None, 1)]*omitted, 'latency')
            self.assertEqual(s['p95'], error)
            self.assertFalse(s['meets_rates'])
        s = numeric([((1, 1), 1)]*18 + [((10, 10), None)]*2, 'latency')
        self.assertEqual(s['p95_disagreement'], 9)
        self.assertEqual(s['p95'], 10)
        for value in (float('inf'), -1, 11, True):
            with self.assertRaises(ValueError):
                numeric([((1, 1), value)], 'latency')

        trials = [r for r in schedule(31, 0) if r['block']=='slow' and r['phase']!='recovery']
        observations = {r['id']: dict(launch=r['start'], result=r['start']+NS, source='client',
                                      receipt=r['id'], sources='KN') for r in trials}
        roster = [r for r in trial_roster(trials, observations, {}) if r['target']=='latency']
        claims = [dict(id=r['id'], target='latency', source='client', receipt=r['receipt'], cut=i,
                       at=r['start']+3*NS, value=2 if r['class']=='product' and 450 <= i < 477 else 1)
                  for i,r in enumerate(roster)]
        scores = evaluate(roster, claims)
        for cut in ('first', 'deadline'):
            self.assertTrue(scores[cut]['latency']['meets_rates'])
            for name in ('class/product', 'treatment/slow', 'sources/KN/treatment/slow'):
                self.assertTrue(scores['strata'][name][cut]['latency']['meets_rates'])
            for name in ('class/product/treatment/slow', 'class/product/phase/treatment',
                         'class/product/sources/KN/treatment/slow'):
                subgroup = scores['strata'][name][cut]['latency']
                self.assertEqual((subgroup['N'], subgroup['p95'], subgroup['p95_disagreement']), (150, 1, 1))
                self.assertFalse(subgroup['meets_rates'])

    def test_lags(self):
        for publications, delay, false in [
            ([(10, False)], 0, 0),
            ([(9, False), (11, False)], None, 1),
            ([(10, False), (69, None)], None, 1),
            ([(10, False), (69, None), (71, False)], 61, 1),
            ([(190, False)], 180, 0),
            ([(191, False)], 181, 0),
            ([], None, 0)
        ]:
            result = lag([(0, True), (10*NS, False)], [(t*NS, v) for t,v in publications],
                         300*NS, initial=True)
            self.assertEqual(result['delays'], [delay])
            self.assertEqual(result['alarms'], false)
            self.assertEqual(result['within_180'], int(delay is not None and delay <= 180))
        result = lag([(0, True), (10*NS, False), (60*NS, True)], [(20*NS, False)], 300*NS, initial=True)
        self.assertEqual(result['delays'], [None, None])
        self.assertEqual(result['onset']['misses'], 1)
        self.assertEqual(result['return']['misses'], 1)
        self.assertTrue(lag([(0, True), (NS, None)], [], 300*NS, initial=True)['incomplete'])
        result = lag([(0, False)], [(NS, True)], 300*NS, initial=False, feed=True)
        self.assertEqual(result['false_restorations'], 1)
        self.assertFalse(result['meets_rates'])
        result = lag([(0, True), ((10*NS, 11*NS), False)], [((10*NS, 12*NS), False)], 300*NS, initial=True)
        self.assertEqual(result['delays'], [None])
        for at, end in [(None, 300*NS), ((NS, None), 300*NS), (NS, None)]:
            result = lag([(0, True), (at, False)], [], end, initial=True)
            self.assertTrue(result['incomplete'])
            self.assertIsNone(result['meets_rates'])
        changes = [(0, True), (120*NS, False), (300*NS, True)]
        alerts = [(10*NS, False), (20*NS, True), (130*NS, False), (310*NS, True)]
        for end, expected in [(600*NS, False), (12000*NS-1, False), (12000*NS, True)]:
            result = lag(changes, alerts, end, initial=True)
            self.assertEqual(result['alarms'], 2)
            self.assertEqual(result['meets_rates'], expected)
            self.assertAlmostEqual(result['alarms_per_minute'], 120*NS/end)

    def test_freeze(self):
        with TemporaryDirectory() as d:
            root = Path(d)
            (root/'a').write_bytes(b'test')
            original = commitment(root)
            self.assertEqual(original, commitment(root))
            (root/'b').write_bytes(b'test')
            self.assertNotEqual(original, commitment(root))
            (root/'b').unlink()
            (root/'a').write_bytes(b'edit')
            self.assertNotEqual(original, commitment(root))
            (root/'x').symlink_to('a')
            with self.assertRaises(ValueError):
                commitment(root)

    def test_panel(self):
        runs = [dict(id=str(i), cluster=str(i), day=str(i), scheduled=16200,
                     verified=list(BLOCKS), started=True, independent=True, teardown=True) for i in range(30)]
        self.assertEqual(population(runs)['scheduled'], 486000)
        self.assertTrue(population(runs)['schedule_complete'])
        self.assertTrue(study_limits([]))
        self.assertIn('campaigns', study_limits(runs[:1]))
        limits = study_limits(runs)
        for reason in ('arms', 'calibration', 'treatments', 'transitions', 'overhead',
                       'lineage', 'freeze', 'comparison', 'coverage', 'receivers', 'variation'):
            self.assertIn(reason, limits)
        frozen = {k: hashlib.sha256(k.encode()).hexdigest() for k in
                  ('workload', 'inference', 'evaluation', 'calibration')}
        calibration = dict(version=2, live_calibration=True, workload=frozen['workload'], evidence=frozen['calibration'])
        offline = json.loads(subprocess.check_output([sys.executable, '-B', Path(__file__).parent/'queue/calibrate.py']))
        self.assertIsNone(offline['field_result'])
        objectives = {'product/client', 'direct/client', 'checkout/client', 'checkout/inserted',
                      'checkout/unique', 'direct/inserted', 'direct/unique'}
        pair = dict(off_p95=1, on_p95=1, off_success=1, on_success=1, first=900,
                    cost=9, peak_cpu=.1, peak_memory=.1, teardown=True)
        times = lag([(0, True), (NS, False)], [(2*NS, False)], 300*NS, initial=True)
        transitions = dict.fromkeys(('health', 'feed', 'generation'), times)
        reports, comparison = {}, {}
        for target in ('received', 'health'):
            comparison[target] = {}
            for cut in ('first', 'deadline'):
                digest = hashlib.sha256((target+cut).encode()).hexdigest()
                reports.setdefault(cut, {})[target] = dict(N=2, K=2, roster_digest=digest)
                comparison[target][cut] = dict(advantage=False, point=0, interval=[-.1,.1], rosters={'0':digest})
        control = runs[0] | dict(arms={'G':reports}, freeze=frozen, calibration=calibration,
                                 transitions=transitions, overhead=dict.fromkeys(objectives, pair),
                                 comparison=comparison)
        prerequisites = {'freeze', 'calibration', 'transitions', 'overhead', 'comparison'}
        self.assertFalse(prerequisites.intersection(study_limits([control])))
        for name, invalid in [
            ('freeze', frozen | {'workload':None}), ('freeze', frozen | {'evaluation':'missing'}),
            ('calibration', offline), ('calibration', True), ('calibration', calibration | {'live_calibration':None}),
            ('calibration', calibration | {'workload':frozen['inference']}),
            ('calibration', calibration | {'evidence':frozen['workload']}),
            ('overhead', dict.fromkeys(objectives)), ('overhead', control['overhead'] | {'product/client':pair | {'first':None}}),
            ('transitions', transitions | {'feed':None}), ('transitions', transitions | {'health':[]}),
            ('transitions', transitions | {'generation':times | {'incomplete':True}}),
            ('comparison', comparison | {'received':None}),
            ('comparison', comparison | {'received':comparison['health']}),
            ('comparison', comparison | {'health':comparison['health'] | {'deadline':None}}),
        ]:
            with self.subTest(section=name):
                self.assertIn(name, study_limits([control | {name:invalid}]))
        self.assertIn('campaigns', study_limits(runs[:-1]+[runs[-1] | {'teardown':False}]))
        self.assertFalse(population(runs[:1])['schedule_complete'])
        for field, value in [('day','0'),('cluster','0'),('scheduled',16199),('verified',list(BLOCKS)[:-1]),
                             ('started',False),('teardown',False)]:
            self.assertFalse(population(runs[:-1] + [runs[-1] | {field:value}])['schedule_complete'])
        self.assertEqual(hashlib.sha256(b''.join(bytes(draw) for draw in draws())).hexdigest(),
                         '7e78ce19a988fb11571ac67e8e1ba99882cf7a49fd8751a52d8d825740365961')
        result = uncertainty(dict(enumerate(range(30))), lambda sample: sum(sample)/len(sample), adverse=0)
        self.assertEqual(result['point'], 14.5)
        self.assertEqual(result['leave_one_out'], (14,15))
        self.assertLess(result['interval'][0], result['point'])
        self.assertGreater(result['interval'][1], result['point'])

    def test_panel_comparisons(self):
        both = binary([(True, True), (False, False)])
        one = binary([(True, True), (False, True)])
        none = binary([(True, False), (False, False)])
        for report in (both, one, none):
            report['roster_digest'] = 'same'
            report['comparison_key'] = ['health', 'all', 'first']
        reports, mapping = {}, {}
        for i in range(30):
            ids = [f'{i}.{k}' for k in 'abc']
            lives = [dict(uid=u, kind='controller', scope='s', start=0, end=60*NS) for u in ids]
            edges = [dict(target='received', source=u, destination=ids[(j+1)%3], at=NS) for j, u in enumerate(ids)]
            census = {('received', a, b, 0) for a in ids for b in ids if a != b}
            roster = [r for r in graph_roster([0], lives, edges, census) if r['target'] == 'received']
            def assess(values):
                claims = [dict(id=str(j), target='received', source=r['source'], receipt=r['receipt'],
                               at=2*NS, cut=1, value=v) for j, (r,v) in enumerate(zip(roster, values, strict=True))]
                return evaluate(roster, claims)['first']['received']
            panel = dict(G=assess([r['value'] for r in roster]), N=assess([True]*6), I=assess([False]*6))
            panel['N+K'] = panel['N']
            panel['G-Q'] = panel['G']
            for uid in ids:
                panel['constant/' + uid] = assess([r['destination'] == uid for r in roster])
            mapping[i] = dict(zip(ids, 'abc'))
            reports[i] = panel
        local = paired_gain(reports, 'received')
        self.assertIsNone(local['advantage'])
        self.assertAlmostEqual(local['campaign_sensitivity']['point'], .6)
        result = paired_gain(reports, 'received', correspondence=mapping)
        self.assertTrue(result['advantage'])
        self.assertAlmostEqual(result['point'], 1/3)
        tied = {i: panel | {'N':panel['G']} for i, panel in reports.items()}
        self.assertFalse(paired_gain(tied, 'received', correspondence=mapping)['advantage'])
        omitted = {i: {k:s for k,s in panel.items() if k != 'constant/' + str(i) + '.b'}
                   for i, panel in reports.items()}
        first = reports[0]
        for invalid in [omitted, reports | {0:first | {'constant/0.b':first['constant/0.a']}},
                        reports | {0:first | {'G':first['G'] | {'constant_receivers':None}}},
                        reports | {0:first | {'N':reports[1]['N']}}]:
            with self.assertRaises(ValueError):
                paired_gain(invalid, 'received')
        for invalid in [{}, mapping | {0:{}}, mapping | {0:mapping[0] | {'0.b':'a'}},
                        mapping | {0:mapping[0] | {'0.b':'other'}}]:
            with self.assertRaises(ValueError):
                paired_gain(reports, 'received', correspondence=invalid)
        health = {'G':both, 'healthy':one, 'unhealthy':none, 'conventional':one}
        self.assertEqual(paired_gain({i: health for i in range(30)}, 'health')['point'], .5)
        for arm, change in [('healthy', none), ('unhealthy', one), ('unhealthy', none | {'issued':0})]:
            with self.subTest(arm=arm), self.assertRaises(ValueError):
                paired_gain({i: health | {arm:change} for i in range(30)}, 'health')
        for group, cut in [('class/product', 'first'), ('all', 'deadline')]:
            mixed = {i: health for i in range(30)}
            mixed[0] = {k:s | {'comparison_key':['health', group, cut]} for k,s in health.items()}
            with self.assertRaises(ValueError):
                paired_gain(mixed, 'health')
        with self.assertRaises(ValueError):
            paired_gain({i: health for i in range(30)}, 'received')
        misaligned = health | {'G': both | {'roster_digest':'other'}}
        with self.assertRaises(ValueError):
            paired_gain({i: misaligned for i in range(30)}, 'health')
        roles = {'a':'front', 'b':'order'}
        known = binary([('a', 'a'), ('b', 'b')], roles=roles)
        rare = binary([('a', 'a'), ('b', 'b'), ('b', 'b')], roles=roles)
        other = binary([('a', 'a')], roles=roles)
        self.assertTrue(receiver_support([known]*30, set(roles.values()))['sufficient'])
        self.assertFalse(receiver_support([known]*29+[other], set(roles.values()))['sufficient'])
        self.assertFalse(receiver_support([rare]*19+[other]*11, set(roles.values()))['sufficient'])

    def test_comparison(self):
        blocks = {'slow': ((.9,1),(.5,.6)), 'sham': ((.8,.8),(.7,.8))}
        low, high = treatment_effects([blocks], 'slow')
        self.assertAlmostEqual(low, -.5)
        self.assertAlmostEqual(high, -.2)
        growth = contrast((1, 1), [(2/3, 2/3), (.5, .99)])
        self.assertAlmostEqual(growth, .01)
        self.assertIsNone(contrast((1, 1), [None]))
        self.assertLess(contrast((99/102, 101/102), [(93/102, 95/102)]), .05)
        runs = [dict(on_p95=1.05, off_p95=1, on_success=.99, off_success=1,
                     cost=9, first=900, peak_cpu=.10, peak_memory=.10, teardown=True)] * 30
        self.assertTrue(overhead(runs)['meets_rates'])
        self.assertIsNone(overhead([runs[0] | {'first': None}])['meets_rates'])
        for key, value in [('first',901), ('peak_cpu',.101), ('peak_memory',.101),
                           ('cost',9.34), ('teardown', False), ('cost',None)]:
            self.assertFalse(overhead(runs[:-1] + [runs[-1] | {key:value}])['meets_rates'])
        self.assertTrue(overhead(runs[:-1]+[runs[-1] | {'on_p95':2}])['meets_rates'])
        self.assertFalse(overhead(runs[:-2]+[runs[-1] | {'on_p95':2}]*2)['meets_rates'])


if __name__ == '__main__':
    unittest.main()
