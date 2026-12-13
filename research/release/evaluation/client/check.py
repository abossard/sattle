import argparse
import hashlib
import io
import json
import math
import os
from pathlib import Path
import re
import subprocess
import sys
import tarfile

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from ledger import NS, client, commitment, schedule, trial_roster

if not __debug__:
    raise RuntimeError('Run this check with assertions enabled.')

HERE = Path(__file__).resolve().parent
RELEASE = 'fca8fe76b1763e1375f739d345f38c102bb39b96'
MANIFEST = '1d61b202d1e6dc9a78389c15e4bb9d529e5499d3'
SEED = 20261212
CASES = [
    ('product', 0, 'catalog', 200, True, True),
    ('checkout', 2, 'checkout', 201, True, True),
    ('direct', 4, 'direct', 201, True, True),
    ('product', 6, 'slow', 200, False, True),
    ('checkout', 8, 'wrong-status', 200, False, False),
    ('direct', 10, 'unavailable', 503, False, False),
    ('product', 12, 'wrong-id', 200, False, False),
]


def check_catalog(products):
    expected = json.dumps([[p['id'], p['name'], p['price']] for p in products], separators=(',', ':')).encode()
    assert len(products) == 10 and hashlib.sha256(expected).hexdigest() == '7a2d6a5ff4b2c7d7dafd3dccbdf5cb804c0fb0869bc995d30bfb412b7ff0a7c4'


def prepare(upstream, cache, output):
    def git(*args):
        return subprocess.check_output(['git', '-C', upstream, *args])

    assert git('rev-parse', RELEASE + ':src').strip() == b'97a669eaa6e3a34661aa5251e61d602ebbc1e2f0'
    manifest = git('show', MANIFEST + ':aks-store-all-in-one.yaml')
    assert hashlib.sha256(manifest).hexdigest() == 'c290390edb7e26396a498dd5cbcf7ace94115fe4be813cd80f4fda69d6cbcfee'
    images = (HERE.parents[2] / 'phase-1/sample-images.json').read_bytes()
    assert hashlib.sha256(images).hexdigest() == '7d5bf8da1b7c8f929645945128b6c8c26fd78703720e5a75266315f182d8ee6c'
    assert sorted(re.findall(r'(?m)^ *image: (\S+)$', manifest.decode())) == sorted(
        row['image'].removeprefix('docker.io/library/') for row in json.loads(images))
    archive = git('archive', RELEASE, 'src/store-front', 'src/product-service/src/models.rs',
                  'src/order-service/routes/root.js')
    with tarfile.open(fileobj=io.BytesIO(archive)) as files:
        files.extractall(output, filter='data')
    front = output / 'src/store-front'
    lock = json.loads((front / 'package-lock.json').read_bytes())
    assert all(p['integrity'].startswith('sha512-') and p['resolved'].startswith('https://registry.npmjs.org/')
               for name, p in lock['packages'].items() if name)
    home = output / 'home'
    home.mkdir()
    env = dict(PATH=os.environ['PATH'], HOME=str(home), NPM_CONFIG_USERCONFIG=os.devnull,
               NPM_CONFIG_GLOBALCONFIG=str(home / 'empty-npmrc'), NPM_CONFIG_CACHE=str(cache),
               NPM_CONFIG_OFFLINE='true', NPM_CONFIG_IGNORE_SCRIPTS='true')
    with (output / 'build.log').open('w') as log:
        for cmd in [['ci', '--no-fund', '--no-audit'], ['run', 'build-only']]:
            subprocess.run(['npm', *cmd], cwd=front, env=env, stdout=log, stderr=subprocess.STDOUT, check=True)
    source = (output / 'src/product-service/src/models.rs').read_text().split('pub fn seed_products()')[1].split('#[cfg(test)]')[0]
    fields = re.findall(r'Product\s*\{\s*id: (\d+),\s*name: "(.*?)".into\(\),\s*price: ([\d.]+),'
                        r'\s*description: "(.*?)".into\(\),\s*image: "(.*?)".into\(\),', source)
    products = [dict(id=int(i), name=name, price=float(price), description=desc, image=image)
                for i, name, price, desc, image in fields]
    check_catalog(products)
    assert "fastify.post('/'" in (output / 'src/order-service/routes/root.js').read_text()
    assert 'rewrite ^/api/orders$ / break;' in (front / 'nginx.conf').read_text()
    slots = {r['id']: r for r in schedule(SEED, 0)}
    trials = []
    for name, index, case, status, _, _ in CASES:
        trial = slots[f'0/0/{name}/{index}']
        trials.append({'id': trial['id'], 'class': name, 'case': case, 'status': status,
                       'offset': trial['start'] - trial['window']})
    (output / 'cases.json').write_text(json.dumps(dict(products=products, trials=trials)))
    (output / 'versions.json').write_text(json.dumps(dict(source=RELEASE, manifest=MANIFEST,
        dist=commitment(front / 'dist')[1], node=subprocess.check_output(['node', '-v'], text=True).strip())))
    subprocess.run(['node', HERE / 'client.mjs', output], env=env, check=True)


def bounds(ms):
    lo, hi = ms if isinstance(ms, list) else (ms, ms)
    return [math.floor(lo * 1_000_000) - 2_000_000, math.ceil(hi * 1_000_000) + 2_000_000]


def verify(output):
    window = json.loads((output / 'window.json').read_bytes())
    floor = window['windowMs'] * 1_000_000
    slots = {r['id']: r for r in schedule(SEED, floor - 600 * NS)}
    data = json.loads((output / 'measurements.json').read_bytes())
    products = json.loads((output / 'cases.json').read_bytes())['products']
    check_catalog(products)
    rows, evidence, customers = [], {}, set()
    for (name, index, case, status, _, valid), trace in zip(CASES, data, strict=True):
        key = f'0/0/{name}/{index}'
        slot = slots[key]
        assert trace['trial'] == {'id': key, 'class': name, 'case': case, 'status': status,
                                  'offset': slot['start'] - floor}
        rows.append(slot)
        actual, traffic = trace['observed'], trace['traffic']
        assert 'error' not in actual, (case, actual.get('error'))
        assert actual['status'] == status and ('result' in actual) == valid
        assert actual.get('terminal', False) != valid
        reason = None
        if name != 'direct':
            catalog = trace['setup'] if name == 'checkout' else actual
            requests = [e for e in traffic if e['method'] == 'GET' and e['path'] == '/api/products']
            assert len(requests) == 1 and catalog['empty']
            assert requests[0]['status'] == catalog['status'] == 200
            assert all(card['visible'] is True for card in catalog['cards'])
            expected = products if case != 'wrong-id' else products[:-1] + [products[-1] | {'id': 99}]
            assert json.dumps(catalog['payload'], sort_keys=True) == json.dumps(expected, sort_keys=True)
            assert catalog['valid'] == (case != 'wrong-id')
            assert [(card['name'], card['price']) for card in catalog['cards']] == [
                (p['name'], str(p['price'])) for p in products]
            assert len(catalog['cards']) == 10 and max(c['bottom'] for c in catalog['cards']) > window['viewport']['height']
            if case == 'catalog':
                assert actual['warmDetail']['path'] == '/product/1'
            request = requests[0]
            if (request['received'] > request['sent'] or bounds(request['sent'])[0] > bounds(catalog['responseEnd'])[1]
                    or bounds(request['received'])[1] < bounds(catalog['fetchStart'])[0]):
                reason = 'Check the GET clock order.'
            if not (catalog['navigation'] <= catalog['fetchStart'] <= catalog['responseEnd']
                    <= catalog['frame'][0] <= catalog['frame'][1]):
                reason = 'Check the catalog clock order.'
            if case == 'slow' and requests[0]['sent'] - requests[0]['received'] < 2499:
                print('Warning. Check the duration of the catalog delay.', file=sys.stderr)
        posts = [r for r in traffic if r['method'] == 'POST']
        if name == 'product':
            assert not posts and actual['launch'] == actual['navigation']
            if valid:
                assert actual['result'] == actual['frame']
        else:
            post, = posts
            assert post['path'] == ('/' if name == 'direct' else '/api/orders')
            assert post['status'] == status and actual['body'] == ''
            customer = actual['order'].get('customerId')
            assert type(customer) is str and customer.strip() and customer not in customers
            customers.add(customer)
            order = {'customerId': customer, 'items': [{'productId': 1, 'price': 9.99, 'quantity': 2}]}
            for payload in (actual['order'], json.loads(post['body'])):
                assert json.dumps(payload, sort_keys=True) == json.dumps(order, sort_keys=True)
            if (post['received'] > post['sent'] or bounds(post['sent'])[0] > bounds(actual['headers'])[1]
                    or bounds(post['received'])[1] < bounds(actual.get('post', actual['launch']))[0]):
                reason = 'Check the POST clock order.'
            if name == 'checkout':
                assert actual['dialog']['type'] == 'alert' and actual['dialog']['message'] == 'Order submitted successfully'
                if not actual['launch'] <= actual['post'] <= min(actual['headers'], actual['dialog']['at']):
                    reason = 'Check the checkout clock order.'
                if trace['setup']['ready'] >= window['windowMs']:
                    reason = 'Late cart preparation.'
            elif actual['headers'] < actual['launch']:
                reason = 'Check the direct request clock order.'
            if valid:
                assert actual['result'] == (max(actual['headers'], actual['dialog']['at']) if name == 'checkout' else actual['headers'])
        if abs(actual['clockDifferenceMs']) > 5:
            reason = 'Clock discrepancy.'
        if reason:
            observed = {'reason': reason}
        else:
            observed = {field: bounds(actual[field]) for field in ('launch', 'result') if field in actual}
            if actual.get('terminal'):
                observed['terminal'] = True
            if max(abs(t - slot['start']) for t in observed['launch']) > NS // 10:
                observed['reason'] = 'Missed start.'
        evidence[key] = observed
    labels = list(trial_roster(rows, evidence, {}))
    assert all(r['value'] is None for r in labels
               if r['target'] in ('receiver', 'accepted', 'inserted', 'delivered', 'settled', 'unique'))
    for (_, _, case, _, objective, complete), slot in zip(CASES, rows, strict=True):
        observed = evidence[slot['id']]
        result, finished, duration = client(slot['start'], observed)
        print(case, result, finished, duration, flush=True)
        if (result, finished) != (objective, complete):
            print('Warning.', case, observed.get('reason', 'The result missed a deadline or its time is uncertain.'), file=sys.stderr)
    (output / 'client.json').write_text(json.dumps(dict(version=2, offline=True, trials=rows,
                                                       observations=evidence, roster=labels), indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('upstream', type=Path)
    parser.add_argument('cache', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    os.umask(0o077)
    args.output.mkdir(parents=True)
    prepare(args.upstream.resolve(), args.cache.resolve(), args.output.resolve())
    verify(args.output)
