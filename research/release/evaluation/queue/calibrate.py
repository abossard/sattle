import argparse
from decimal import Decimal
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
SECOND = 1_000_000_000


def unique(pairs):
    if len(dict(pairs)) != len(pairs):
        raise ValueError('Repeated field')
    return dict(pairs)


def cart(items):
    result = []
    for item in items:
        if set(item) != {'productId', 'quantity', 'price'}:
            raise ValueError('Invalid item')
        product, quantity, price = item['productId'], item['quantity'], item['price']
        if (type(product) is not int or type(quantity) is not int or type(price) not in (Decimal, int)
                or min(product, quantity) < 1 or price < 0 or price * 100 != int(price * 100)):
            raise ValueError('Invalid product, quantity or price')
        result.append([product, quantity, int(price * 100)])
    return result


def key(pair):
    if (type(pair) is not list or len(pair) != 2 or not isinstance(pair[0], str)
            or not pair[0].strip() or type(pair[1]) is not int or pair[1] < 1):
        raise ValueError('Invalid incarnation or ordinal')
    return tuple(pair)


def observe(rows):
    start, *events, end = rows
    run = start['run']
    if any(type(r[k]) is not int for r in (start, end) for k in ('n', 'at')):
        raise ValueError('Invalid sequence number or time')
    if start != dict(n=1, at=0, kind='start', run=run, documents=[]):
        raise ValueError('Missing empty initial census')
    if end != dict(n=len(rows), at=300*SECOND, kind='end', run=run, documents=end['documents'],
                   coverage=['transfer', 'disposition', 'delivery', 'settlement', 'commit']):
        raise ValueError('Missing coverage or final census')
    attempts, messages, deliveries, trials = {}, {}, {}, {}
    documents = set()
    previous = 0
    for index, event in enumerate(events, 2):
        row = event.copy()
        n, at, kind = row.pop('n'), row.pop('at'), row.pop('kind')
        gap = kind == 'gap'
        if gap:
            kind = row.pop('missing')
        horizon = 10 if kind in ('transfer', 'disposition') else 30
        if type(n) is not int or n != index or type(at) is not int or not previous < at <= horizon*SECOND:
            raise ValueError('Unmarked loss or invalid time')
        previous = at
        transfer = key(row.pop('transfer'))
        if not gap and kind in ('transfer', 'delivery', 'commit'):
            token, items = row.pop('customerId'), cart(row.pop('items'))
            if kind == 'transfer':
                if transfer in attempts or trials.setdefault(token, dict(items=items, attempts=[]))['items'] != items:
                    raise ValueError('Repeated transfer or changed cart')
                messages[transfer] = token, items
                attempts[transfer] = dict(transfer=list(transfer))
                trials[token]['attempts'].append(attempts[transfer])
            elif messages[transfer] != (token, items):
                raise ValueError('Message mismatch')
        attempt = attempts[transfer]
        if kind == 'disposition':
            if 'disposition' in attempt:
                raise ValueError('Repeated disposition')
            state = None if gap else row.pop('state')
            if not gap and state not in ('accepted', 'refused'):
                raise ValueError('Invalid disposition')
            attempt.update(disposition=state, deliveries=None if gap else [])
        elif kind != 'transfer':
            if attempt.get('disposition') != 'accepted':
                raise ValueError('No accepted transfer')
            delivery = key(row.pop('delivery'))
            identity = transfer, delivery
            if kind == 'delivery':
                if identity in deliveries:
                    raise ValueError('Repeated delivery')
                receiver = None if gap else row.pop('consumer')
                if not gap and not receiver:
                    raise ValueError('Missing receiver')
                deliveries[identity] = dict(delivery=list(delivery), receiver=receiver, commits=[])
                attempt['deliveries'].append(deliveries[identity])
            else:
                received = deliveries[identity]
                if 'settlement' in received:
                    raise ValueError('Event after settlement')
                if kind == 'settlement':
                    state = None if gap else row.pop('state')
                    if not gap and state not in ('accepted', 'release', 'failed'):
                        raise ValueError('Invalid settlement')
                    received['settlement'] = state
                elif kind == 'commit':
                    if gap:
                        if received['commits'] != []:
                            raise ValueError('Conflicting commit history')
                        received['commits'] = None
                    else:
                        document, writer = row.pop('document'), row.pop('writer')
                        if not writer or writer != received['receiver'] or document in documents:
                            raise ValueError('Invalid writer or repeated document')
                        documents.add(document)
                        received['commits'].append([document, writer, row.pop('orderId'), row.pop('status')])
                else:
                    raise ValueError('Unknown event')
        elif gap:
            raise ValueError('Missing trial token')
        if row:
            raise ValueError('Unexpected witness field')
    if not documents.issubset(end['documents']):
        raise ValueError('Missing committed document')
    return dict(run=run, trials=trials, visible=sorted(end['documents']))


def check(lines):
    observed = observe([json.loads(line, object_pairs_hook=unique, parse_float=Decimal) for line in lines])
    expected = json.loads((HERE / 'ledger.json').read_bytes(), object_pairs_hook=unique)
    if json.dumps(observed, sort_keys=True) != json.dumps(expected, sort_keys=True):
        raise ValueError('Witness differs from the independent ledger')
    return dict(offline_result='matched', live_calibration=None, field_result=None, observed=observed)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('witness', type=Path, nargs='?', default=HERE / 'witness.ndjson')
    try:
        result = check(parser.parse_args().witness.read_bytes().splitlines())
    except (ValueError, KeyError, TypeError, ArithmeticError, AttributeError, OSError):
        print(json.dumps(dict(offline_result='refused', live_calibration=None, field_result=None)))
        raise SystemExit(1)
    print(json.dumps(result, sort_keys=True, separators=(',', ':')))
