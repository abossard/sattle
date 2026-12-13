import hashlib
import json
from decimal import Decimal
from itertools import product
from random import Random


NS = 1_000_000_000
BLOCKS = ('sham', 'slow', 'unavailable', 'idle-grant', 'consumer-down', 'worker-down',
          'replacement', 'missing-observations', 'joint-loss')
CLASSES = ('product', 'checkout', 'direct')


def commitment(root):
    if root.is_symlink() or not root.is_dir():
        raise ValueError('Invalid directory')
    entries = []
    for path in sorted(root.rglob('*'), key=lambda p: p.relative_to(root).as_posix().encode()):
        if path.is_symlink() or not (path.is_file() or path.is_dir()):
            raise ValueError('Invalid file')
        if path.is_file():
            with path.open('rb') as source:
                digest = hashlib.file_digest(source, 'sha256').hexdigest()
            entries.append(dict(path=path.relative_to(root).as_posix(), length=path.stat().st_size,
                                sha256=digest))
    if not entries:
        raise ValueError('Empty directory')
    manifest = dict(version=2, files=entries)
    data = (json.dumps(manifest, sort_keys=True, ensure_ascii=False, separators=(',', ':')) + '\n').encode()
    return manifest, hashlib.sha256(data).hexdigest()


def schedule(seed, origin):
    if type(origin) is not int or origin % (60*NS):
        raise ValueError('The start must be at a UTC minute')
    blocks = Random(seed).sample(BLOCKS, len(BLOCKS))
    streams = {c: Random(f'{seed}:{c}') for c in CLASSES}
    for i, block in enumerate(blocks):
        for minute in range(20):
            phase = 'steady' if minute < 5 else 'treatment' if minute < 10 else 'recovery'
            window = origin + (10 + i*30 + minute)*60*NS
            offsets = sorted((r.randrange(2*NS), c) for c, r in streams.items())
            for j, (offset, name) in product(range(30), offsets):
                yield {'id': f'{i}/{minute}/{name}/{j}', 'class': name, 'block': block, 'phase': phase,
                       'start': window + j*2*NS + offset, 'window': window}


def interval(value):
    if type(value) is int:
        return value, value
    if (isinstance(value, (tuple, list)) and len(value) == 2 and
            all(type(x) is int for x in value) and value[0] <= value[1]):
        return tuple(value)
    raise ValueError('Invalid time interval')


def client(start, evidence):
    if evidence.get('blocked') is True:
        return False, False, (10, 10)
    if evidence.get('launch') is None:
        return None, None, None
    a, b = interval(evidence['launch'])
    if max(abs(a-start), abs(b-start)) > NS // 10:
        return None, None, None
    if evidence.get('result') is None:
        observed = interval(evidence.get('through', a))[0] - b
        if evidence.get('terminal') is True or observed >= 10*NS:
            return False, False, (10, 10)
        return False if observed >= 2*NS else None, None, None
    lo, hi = interval(evidence['result'])
    if hi < a:
        raise ValueError('The result precedes the launch')
    lower, upper = max(0, lo-b), hi-a
    return (True if upper <= 2*NS else False if lower > 2*NS else None,
            True if upper <= 10*NS else False if lower > 10*NS else None,
            (min(lower, 10*NS)/NS, min(upper, 10*NS)/NS))


def quality(values):
    if not values or all(v is None for v in values):
        return None, None
    if any(v is not None and type(v) is not bool for v in values):
        raise ValueError('Invalid trial result')
    n = len(values)
    low = values.count(True)
    high = low + values.count(None)
    return (low/n, high/n), True if low*100 >= n*95 else False if high*100 < n*95 else None


def order_key(record):
    customer, items = record.get('customerId'), record.get('items')
    if type(customer) is not str or not customer.strip() or not isinstance(items, list) or not items:
        return None
    cart = []
    for item in items:
        if not isinstance(item, dict) or set(item) != {'productId', 'quantity', 'price'}:
            return None
        product, count, price = item['productId'], item['quantity'], item['price']
        if type(product) is not int or type(count) is not int or min(product, count) < 1 or type(price) not in (int, float):
            return None
        cents = Decimal(str(price)) * 100
        if not cents.is_finite() or cents < 0 or cents != int(cents):
            return None
        cart.append((product, count, int(cents)))
    return customer, tuple(cart)


def queue(start, evidence, *, launch=None, order=None):
    earliest = start if launch is None else launch
    through = evidence.get('through', {})

    def covered(stage, seconds):
        return stage in through and interval(through[stage])[0] >= start + seconds*NS

    def by(at, seconds):
        if at is None:
            return None
        lo, hi = interval(at)
        if hi < earliest:
            raise ValueError('The event precedes the operation')
        if lo < earliest:
            return None
        return True if hi <= start + seconds*NS else False if lo > start + seconds*NS else None

    def exists(values, stage, seconds):
        if True in values:
            return True
        if None in values or not covered(stage, seconds):
            return None
        return False

    expected = order_key(evidence if order is None else order)
    transfers, deliveries, documents, published = {}, {}, {}, {}
    for p in evidence['transfers']:
        if (type(p['producer']) is not str or not p['producer'].strip() or
                type(p['ordinal']) is not int or p['ordinal'] < 0):
            raise ValueError('Invalid producer or ordinal')
        key = p['producer'], p['ordinal']
        if expected is None or order_key(p) != expected:
            raise ValueError('Unverified order for a transfer')
        published[key] = p['at']
        accepted = p['accepted']
        if key in transfers or (type(accepted) is not bool and accepted is not None):
            raise ValueError('Invalid transfer')
        in_time = by(p['at'], 10)
        transfers[key] = dict(key=key, accepted=False if in_time is False else
                              accepted if in_time else None, late=in_time is False,
                              delivered=[], settled=[], inserted=[])
        for d in p['deliveries']:
            if (type(d['link']) is not str or not d['link'].strip() or
                    type(d['ordinal']) is not int or d['ordinal'] < 0):
                raise ValueError('Invalid consumer link or ordinal')
            link = d['link'], d['ordinal']
            if ('customerId' in d or 'items' in d) and order_key(d) != expected:
                raise ValueError('Unverified order for a delivery')
            if p['at'] is not None and d['received'] is not None and interval(d['received'])[1] < interval(p['at'])[0]:
                raise ValueError('Delivery before publication')
            if (key, link) in deliveries or accepted is False:
                raise ValueError('Invalid delivery')
            received = by(d['received'], 30)
            outcome = d['outcome']
            if outcome not in ('accepted', 'release', 'rejected', 'failed', None):
                raise ValueError('Invalid settlement')
            settled = by(d.get('settled'), 30)
            if d.get('settled') is not None and any(
                    t is not None and interval(d['settled'])[1] < interval(t)[0] for t in (p['at'], d['received'])):
                raise ValueError('Settlement before publication or delivery')
            if settled is True:
                settled = outcome == 'accepted' if outcome is not None else None
            deliveries[key, link] = dict(key=(key, link), consumer=d.get('consumer'), received=received,
                                         received_at=d['received'],
                                         **{k: d[k] for k in ('source', 'receipt', 'observed') if k in d},
                                         outcome=outcome if by(d.get('settled'), 30) else None, settled=settled)
            transfers[key]['delivered'].append(None if received and not d.get('consumer') else received)
            transfers[key]['settled'].append(settled)
    for doc in evidence['documents']:
        if type(doc['id']) is not str or not doc['id'].strip() or doc['id'] in documents:
            raise ValueError('Duplicate document ID')
        for ref in (doc['transfer'], doc['delivery']):
            if (not isinstance(ref, list) or len(ref) != 2 or type(ref[0]) is not str or not ref[0].strip()
                    or type(ref[1]) is not int or ref[1] < 0):
                raise ValueError('Invalid document reference')
        key = tuple(doc['transfer'])
        d = deliveries.get((key, tuple(doc['delivery'])))
        if d and doc['at'] is not None and any(
                t is not None and interval(doc['at'])[1] < interval(t)[0] for t in (published[key], d['received_at'])):
            raise ValueError('Insertion before publication or delivery')
        linked = (d and order_key(doc) == expected and d['consumer']
                  and d['consumer'] == doc.get('writer'))
        early = by(doc['at'], 30) if linked else None
        documents[doc['id']] = (early, by(doc['at'], 300) if linked else None)
        if key in transfers:
            transfers[key]['inserted'].append(early)
    result = dict(deliveries=list(deliveries.values()), transfers=list(transfers.values()))
    result['accepted'] = exists([p['accepted'] for p in transfers.values()], 'publish', 10)
    for target, stage in [('delivered', 'delivery'), ('settled', 'settlement'), ('inserted', 'storage')]:
        items = []
        for p in transfers.values():
            items.extend(p[target])
            p[target] = exists(p[target], stage, 30) if p['accepted'] else None
        if target == 'inserted':
            items = [early for early, _ in documents.values()]
        result[target] = exists(items, stage, 30)
    count = sum(v is True for _, v in documents.values())
    result['duplicates'] = max(count - 1, 0)
    result['unique'] = (False if count > 1 or result['inserted'] is False else
                        True if result['inserted'] and covered('storage', 300) and
                        all(v is not None for _, v in documents.values()) else None)
    result['additional'] = {}
    for stage, horizon in [('publish', 10), ('delivery', 30)]:
        count = 0 if covered(stage, horizon) else evidence.get('additional', {}).get(stage)
        if count is not None and (type(count) is not int or count < 0):
            raise ValueError('Invalid bound for the number of operations')
        result['additional'][stage] = count
    return result


def trial_roster(trials, observations, windows):
    by_window = {}
    seen, customers, transfers, documents = set(), set(), set(), set()

    def item(row, key, target, value, evidence, objective=None):
        link = {k: evidence[k] for k in ('source', 'receipt', 'observed', 'actor', 'sources') if k in evidence}
        label = {'id': key, 'source': 'unlinked', 'start': row['start'], 'target': target,
                 'value': value, 'block': row['block'], 'phase': row['phase'], 'class': row['class'], **link}
        if objective:
            label['objective'] = objective
        if 'early_launch' in row and target not in ('quality', 'health'):
            label['early_launch'] = row['early_launch']
        if value is None:
            label['reason'] = evidence.get('reason', 'incomplete' if evidence else 'missing')
        return label

    for trial in trials:
        key, name, t = trial['id'], trial['class'], trial['start']
        if key in seen or name not in CLASSES:
            raise ValueError('Invalid scheduled operation')
        seen.add(key)
        record = observations.get(key, {})
        value, completed, duration = client(t, record)
        launch = interval(record['launch'])[0] if record.get('launch') is not None else t
        if abs(launch-t) > NS // 10:
            launch = t
        if launch < t:
            trial = trial | {'early_launch': launch}
        yield item(trial, key+'/objective', 'objective', value, record, 'client')
        yield item(trial, key+'/completed', 'completed', completed, record)
        yield item(trial, key+'/latency', 'latency', duration, record)
        outcomes = {'client': value}
        hops = record.get('hops', [])
        expected = 1 if name == 'direct' else 2
        if len(hops) > expected:
            raise ValueError('Separate the retry records')
        for i in range(expected):
            hop = hops[i] if i < len(hops) else {}
            receiver = None
            if hop.get('received') is not None:
                lo, hi = interval(hop['received'])
                if lo >= launch and hi <= t + 10*NS:
                    receiver = hop.get('receiver')
                elif lo > t + 10*NS and interval(hop.get('through', t))[0] >= t+10*NS:
                    receiver = False
            elif hop.get('terminal') is True or interval(hop.get('through', t))[0] >= t+10*NS:
                receiver = False
            yield item(trial, f'{key}/hop/{i}', 'receiver', receiver, hop)
        if name != 'product':
            broker = record.get('queue', {'transfers': [], 'documents': []})
            result = queue(t, broker, launch=launch, order=record)
            if 'customerId' in record:
                token = record['customerId']
                if type(token) is not str or not token.strip() or token in customers:
                    raise ValueError('Missing or repeated customer ID')
                customers.add(token)
            for transfer in result['transfers']:
                if transfer['key'] in transfers:
                    raise ValueError('Transfer in more than one trial')
                transfers.add(transfer['key'])
            for doc in broker['documents']:
                if doc['id'] in documents:
                    raise ValueError('Document in more than one trial')
                documents.add(doc['id'])
            for stage in ('accepted', 'delivered', 'settled', 'inserted', 'unique'):
                label = item(trial, f'{key}/{stage}', stage, result[stage], record, stage)
                if stage == 'accepted':
                    label['unbounded'] = [k for k, count in result['additional'].items() if count is None]
                yield label
            for family, count in result['additional'].items():
                missing = (['publish', 'transfer-delivered', 'transfer-inserted', 'transfer-settled']
                           if family == 'publish' else ['consumer', 'outcome'])
                for index in range(count or 0):
                    for target in missing:
                        yield item(trial, f'{key}/gap/{index}/{target}', target, None, {'reason': 'coverage'})
            outcomes.update(inserted=result['inserted'], unique=result['unique'])
            for p, label in zip(broker['transfers'], result['transfers']):
                prefix = key + '/' + json.dumps(label['key'], separators=(',', ':'))
                yield item(trial, prefix+'/publish', 'publish', label['accepted'], p)
                if label['accepted'] is not False:
                    for stage in ('delivered', 'inserted', 'settled'):
                        yield item(trial, prefix+'/'+stage, 'transfer-'+stage, label[stage], p)
            for d in result['deliveries']:
                if d['received'] is False:
                    continue
                prefix = key + '/' + json.dumps(d['key'], separators=(',', ':'))
                for stage in ('consumer', 'outcome'):
                    yield item(trial, prefix+'/'+stage, stage,
                               d[stage] if stage == 'outcome' or d['received'] else None, d)
        for objective, answer in outcomes.items():
            window = (trial['window'], name, objective)
            group, values = by_window.setdefault(window, (trial, []))
            if (trial['block'], trial['phase']) != (group['block'], group['phase']):
                raise ValueError('One minute has more than one assignment')
            values.append(answer)
    if set(observations) - seen:
        raise ValueError('Unexpected trial')
    for (at, name, objective), (trial, values) in by_window.items():
        prefix = f'{at}/{name}/{objective}'
        for target, label in zip(('quality', 'health'), quality(values)):
            yield item(trial | {'start': at}, prefix+'/'+target, target, label,
                       windows.get(prefix, {}), objective)


def graph_roster(minutes, lifetimes, operations, census):
    generations = {}
    for r in lifetimes:
        uid = r['uid']
        if not uid or uid in generations or r['start'] >= r['end']:
            raise ValueError('Invalid generation interval')
        generations[uid] = r
    witnesses = set()
    for record in operations:
        target, source, destination = record['target'], record['source'], record['destination']
        if target not in ('received', 'transport') or source == destination:
            raise ValueError('Separate self calls and other operation types')
        at = record['at']
        for uid in (source, destination):
            r = generations[uid]
            if r['kind'] != 'controller' or not r['start'] <= at < r['end']:
                raise ValueError('Invalid operation scope')
        witnesses.add((target, source, destination, at // (60*NS) * 60*NS))
    for at in minutes:
        if type(at) is not int or at % (60*NS):
            raise ValueError('Invalid minute')
        controllers = []
        for uid, r in generations.items():
            if r['start'] < at + 60*NS and at < r['end']:
                key = json.dumps([at, r['kind'], r['scope'], uid], separators=(',', ':'))
                yield dict(id=key, start=at, target='inventory', source=r['scope'], receipt=key, value=uid)
                if r['kind'] == 'controller':
                    controllers.append(uid)
        for source, destination in product(controllers, repeat=2):
            x, y = generations[source], generations[destination]
            if source == destination or max(x['start'], y['start']) >= min(x['end'], y['end']):
                continue
            for target in ('transport', 'received'):
                identity = target, source, destination, at
                value = True if identity in witnesses else False if identity in census else None
                key = json.dumps(identity, separators=(',', ':'))
                yield dict(id=key, start=at, target=target, source=source, receipt=key, value=value,
                           destination=destination, reason='coverage')
