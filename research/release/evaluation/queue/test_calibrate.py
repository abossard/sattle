import json
import subprocess
import sys
import tempfile
import unittest
from decimal import Decimal
from pathlib import Path

from calibrate import HERE, check, observations, observe

sys.path.insert(0, str(HERE.parent))
from ledger import trial_roster


class CalibrationTests(unittest.TestCase):
    rows = (HERE / 'witness.ndjson').read_bytes().splitlines()

    def test_exact_labels_and_gaps(self):
        result = check(self.rows)
        self.assertIsNone(result['field_result'])
        self.assertIsNone(result['live_calibration'])
        self.assertEqual(result['offline_result'], 'matched')
        self.assertEqual(result['observed'], json.loads((HERE / 'ledger.json').read_bytes()))
        attempts = [t['attempts'][-1] for t in result['observed']['trials'].values()]
        duplicate, single, settlement, storage, acceptance, receiver = attempts
        self.assertEqual([d['settlement'] for d in duplicate['deliveries']], ['release', 'failed', 'accepted'])
        self.assertEqual([len(d['commits']) for d in duplicate['deliveries']], [0, 1, 1])
        self.assertEqual(len(single['deliveries'][0]['commits']), 1)
        self.assertIsNone(settlement['deliveries'][0]['settlement'])
        self.assertIsNone(storage['deliveries'][0]['commits'])
        self.assertIsNone(acceptance['disposition'])
        self.assertIsNone(receiver['deliveries'][0]['receiver'])
        data = observations(self.rows)
        trials = [dict(id=token, start=0, window=0, phase='steady', block='sham', **{'class':'direct'})
                  for token in data]
        labels = list(trial_roster(trials, data, {}))
        for stage, expected in {
            'accepted': [True, True, True, True, None, True],
            'delivered': [True, True, True, True, None, None],
            'settled': [True, True, None, True, None, False],
            'inserted': [True, True, True, None, None, False],
            'unique': [False, True, True, None, None, False],
            'consumer': ['c1', 'c2', 'c2', 'c1', 'c2', 'c1', None],
            'outcome': ['release', 'failed', 'accepted', 'accepted', None, 'accepted', 'release'],
        }.items():
            with self.subTest(stage=stage):
                self.assertEqual([r['value'] for r in labels if r['target'] == stage], expected)

    def test_broker_events_and_final_documents_do_not_identify_the_failed_acknowledgement(self):
        records = [json.loads(row, parse_float=Decimal) for row in self.rows]
        before = observe(records)['trials']
        first, second = [row for row in records if row['kind'] == 'commit' and row['customerId'] == 't-01']
        documents = {row['document']: row['orderId'] for row in [first, second]}
        for name in ('document', 'orderId'):
            first[name], second[name] = second[name], first[name]
        self.assertEqual(documents, {row['document']: row['orderId'] for row in [first, second]})
        after = observe(records)['trials']
        self.assertEqual(before['t-02'], after['t-02'])
        for trial, document in [(before, 'd1'), (after, 'd2')]:
            deliveries = trial['t-01']['attempts'][-1]['deliveries']
            failed, = [d for d in deliveries if d['settlement'] == 'failed']
            self.assertEqual(failed['commits'][0][0], document)

    def test_contradictions(self):
        for n, change in [
            (1, dict(documents=['d1'])), (2, dict(customerId='t-02')), (3, dict(state='accepted')),
            (5, dict(state='refused')), (6, dict(consumer='c2')), (7, dict(state='accepted')),
            (11, dict(delivery=['l1', 1])), (12, dict(transfer=['p2', 1])), (12, dict(writer='c1')),
            (12, dict(customerId='t-02')), (12, dict(items=[dict(productId=4, quantity=1, price=2.75)])),
            (13, dict(state='accepted')), (14, dict(status=1)), (16, dict(delivery=['l2', 1])),
            (17, dict(document='d1')), (17, dict(at=120000000)), (17, dict(orderId='17')),
            (23, dict(state='accepted')), (27, dict(document='d5')), (30, dict(state='refused')),
            (33, dict(consumer='c2')), (35, dict(run='other')), (35, dict(at=299999999999)),
            (35, dict(documents=['d1', 'd2', 'd3', 'd4'])), (35, dict(coverage=['transfer'])),
        ]:
            with self.subTest(n=n, change=change):
                rows = self.rows.copy()
                rows[n-1] = json.dumps(json.loads(rows[n-1]) | change)
                with self.assertRaises((ValueError, KeyError)):
                    check(rows)

    def test_loss_without_a_marker(self):
        for i in range(len(self.rows)):
            with self.subTest(missing=i+1), self.assertRaises((ValueError, KeyError)):
                check(self.rows[:i] + self.rows[i+1:])

        for missing in (14, 15, 30):
            events = [json.loads(line) for i, line in enumerate(self.rows, 1) if i != missing]
            with self.subTest(renumbered=missing), self.assertRaises(ValueError):
                observations([json.dumps(r | {'n':i}) for i, r in enumerate(events, 1)])

    def test_refusal(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'count.ndjson'
            path.write_text('{"count":7}\n')
            result = subprocess.run([sys.executable, '-B', HERE/'calibrate.py', path], capture_output=True)
            self.assertEqual(result.returncode, 1)
            self.assertEqual(json.loads(result.stdout), dict(offline_result='refused', live_calibration=None, field_result=None))


if __name__ == '__main__':
    unittest.main()
