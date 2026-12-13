import io
import json
import sys
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path

from check import verify


class ClientTests(unittest.TestCase):
    source = None

    def test_replay(self):
        if self.source is None:
            self.skipTest('Run test_check.py with a local client output directory.')
        invalid = ('catalog-status', 'hidden-card', 'checkout-status', 'bad-route', 'bad-order',
                   'missing-customer', 'null-customer', 'empty-customer', 'reused-customer', 'boolean-product',
                   'boolean-body', 'boolean-catalog', 'altered-catalog')
        for change in ('unchanged', *invalid, 'invalid-clock', 'post-clock', 'get-clock', 'get-order', 'missed-start', 'late-result'):
            with self.subTest(change=change), tempfile.TemporaryDirectory() as folder:
                output = Path(folder)
                for name in ('window.json', 'cases.json'):
                    (output / name).write_bytes((self.source / name).read_bytes())
                data = json.loads((self.source / 'measurements.json').read_bytes())
                catalog = data[0]['observed']
                direct = data[2]['observed']
                get = next(r for r in data[0]['traffic'] if r['path'] == '/api/products')
                post = next(r for r in data[1]['traffic'] if r['method'] == 'POST')
                submitted = next(r for r in data[2]['traffic'] if r['method'] == 'POST')
                if change == 'catalog-status':
                    get['status'] = 503
                elif change == 'hidden-card':
                    catalog['cards'][0]['visible'] = False
                elif change == 'checkout-status':
                    post['status'] = 500
                elif change == 'bad-route':
                    post['path'] = '/wrong'
                elif change == 'bad-order':
                    post['body'] = '{}'
                elif change == 'boolean-catalog':
                    catalog['payload'][0]['id'] = True
                elif change in ('missing-customer', 'null-customer', 'empty-customer', 'reused-customer',
                                 'boolean-product', 'boolean-body'):
                    order = direct['order']
                    if change == 'missing-customer':
                        del order['customerId']
                    elif change == 'null-customer':
                        order['customerId'] = None
                    elif change == 'empty-customer':
                        order['customerId'] = ''
                    elif change == 'reused-customer':
                        order['customerId'] = data[1]['observed']['order']['customerId']
                    else:
                        order['items'][0]['productId'] = True
                    submitted['body'] = json.dumps(order)
                    if change == 'boolean-body':
                        order['items'][0]['productId'] = 1
                elif change == 'altered-catalog':
                    cases = json.loads((output / 'cases.json').read_bytes())
                    cases['products'][0]['id'] = 999
                    for row in data:
                        if row['trial']['class'] != 'direct':
                            view = row['setup'] if row['trial']['class'] == 'checkout' else row['observed']
                            view['payload'][0]['id'] = 999
                    (output / 'cases.json').write_text(json.dumps(cases))
                elif change == 'get-clock':
                    get['received'] = get['sent'] = catalog['frame'][1] + 31000
                elif change == 'get-order':
                    get['received'] = get['sent'] + 5000
                elif change == 'post-clock':
                    submitted['received'] = submitted['sent'] = direct['result'] + 31000
                elif change == 'invalid-clock':
                    catalog['responseEnd'] = catalog['frame'][1] + 5000
                elif change in ('missed-start', 'late-result'):
                    start = json.loads((output / 'window.json').read_bytes())['windowMs']
                    direct['clockDifferenceMs'] = 0
                    direct['launch'] = start + data[2]['trial']['offset'] / 1e6 + (150 if change == 'missed-start' else 0)
                    direct['result'] = direct['headers'] = direct['launch'] + (11000 if change == 'late-result' else 10)
                    submitted['received'] = submitted['sent'] = direct['launch'] + 5
                (output / 'measurements.json').write_text(json.dumps(data))
                report = output / 'client.json'
                warnings = io.StringIO()
                with redirect_stdout(io.StringIO()), redirect_stderr(warnings):
                    if change in invalid:
                        with self.assertRaises(AssertionError):
                            verify(output)
                        self.assertFalse(report.exists())
                        continue
                    verify(output)
                values = {row['id']: row['value'] for row in json.loads(report.read_bytes())['roster']}
                if change == 'unchanged':
                    self.assertEqual(len(values), 67)
                else:
                    self.assertIn('Warning.', warnings.getvalue())
                    name = 'product/0' if change in ('invalid-clock', 'get-clock', 'get-order') else 'direct/4'
                    outcome = values[f'0/0/{name}/objective']
                    self.assertIs(outcome, False if change == 'late-result' else None)


if __name__ == '__main__':
    ClientTests.source = Path(sys.argv.pop(1))
    unittest.main()
