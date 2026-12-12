"""Independent finite specification, not an engine test. Table answers are handwritten."""
from itertools import permutations

# Each cut contains additions to the receipt history. f,g are attempts. j is
# the unique event-time identity binding. z certifies an exhaustive census.
# Tuples = (key, revision, value). None tombstones the earlier value.
J = ('j', 1, 'B')
F = ('f', 1, 4)
G = ('g', 1, 8)
Z = ('z', 1, 'complete')
cuts = [
    (0, [],                         'unknown', 'unknown'),
    (5, [F],                        'unbound', 'unknown'),
    (6, [J],                        'yes:f1',  'unknown'),
    (6, [F],                        'yes:f1',  'unknown'),
    (10, [('f', 2, None)],          'unknown', 'unknown'),
    (12, [Z],                       'no:z1',   'unknown'),
    (12, [('z', 2, 'loss')],        'gap',     'unknown'),
    (14, [G],                       'yes:g1',  'unknown'),
    (15, [('j', 1, 'D')],           'conflict','unknown'),
    (16, [('j', 2, 'B')],           'yes:g1',  'unknown'),
    (16, [('g', 2, 10)],            'gap',     'unknown'),
    (17, [G],                       'gap',     'unknown'),
    (18, [('z', 3, 'complete')],    'no:z3',   'unknown'),
    (19, [('f', 3, 6), ('z', 4, 'loss')], 'yes:f3', 'unknown'),
    (20, [('k', 1, '200')],         'yes:f3',  'yes:k1'),
    (21, [('k', 2, '503')],         'yes:f3',  'no:k2'),
    (22, [('k', 3, None)],          'yes:f3',  'unknown'),
    (30, [],                        'expired', 'expired'),
]


def answer(history, clock):
    if clock >= 30:
        return 'expired', 'expired'
    state = {}
    for key in {r[0] for r in history}:
        top = max(v for k, v, _ in history if k == key)
        vals = {x for k, v, x in history if k == key and v == top}
        state[key] = (top, next(iter(vals)) if len(vals) == 1 else 'conflict')
    version, status = state.get('k', (0, None))
    user = {None: 'unknown', '200': f'yes:k{version}', '503': f'no:k{version}',
            'conflict': 'conflict'}[status]
    if any(v == 'conflict' for k, (_, v) in state.items() if k != 'k'):
        return 'conflict', user
    live = sorted(f'{k}{v}' for k, (v, t) in state.items()
                  if k in ('f', 'g') and t is not None and 0 <= t < 10)
    dest = state.get('j', (0, None))[1]
    ver, census = state.get('z', (0, None))
    if live and not dest:
        return 'unbound', user
    if live and dest == 'B':
        return 'yes:' + ','.join(live), user
    if census == 'complete' and clock >= 10 and dest:
        return f'no:z{ver}', user
    return ('gap' if census == 'loss' else 'unknown'), user


def check(i, actual, expected):
    if actual != expected:
        raise AssertionError((i, actual, expected))


history = []
for i, (clock, add, edge, response) in enumerate(cuts):
    history.extend(add)
    for variant in (history, history[::-1], history * 2):
        check(i, answer(variant, clock), (edge, response))
    print(i, clock, edge, response)
# Same receipt set and cut. A different first receipt changes the prefix.
check('order F', answer([F], 6), ('unbound', 'unknown'))
check('order J', answer([J], 6), ('unknown', 'unknown'))
for order in permutations([F, J, ('f', 2, None), Z]):
    check('all orders', answer(order, 12), ('no:z1', 'unknown'))
# Extra clock ticks are observational only in this contract.
check('insert tick', answer([F, J], 9), ('yes:f1', 'unknown'))
check('two supports', answer([F, J, G], 12), ('yes:f1,g1', 'unknown'))
check('alternative support', answer([F, J, G, ('f', 2, None)], 12), ('yes:g1', 'unknown'))
# Drop-late mutant with strict > event+2. It misses g at cut 7.
late_history = []
for i, (clock, add, edge, response) in enumerate(cuts):
    late_history.extend(r for r in add if not (
        r[0] in ('f', 'g') and r[2] is not None and clock > r[2] + 2))
    if answer(late_history, clock) != (edge, response):
        break
check('first divergence', i, 7)
check('late mutant', answer(late_history, 14), ('gap', 'unknown'))
print('18 cuts, reverse and duplicate histories, 24 permutations and support controls passed')
