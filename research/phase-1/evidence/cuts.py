"""Independent finite specification, not an engine test. Table answers are handwritten."""
from itertools import permutations

# Each cut contains additions to the receipt history. f,g are attempts. j is
# the unique event-time identity binding. z certifies an exhaustive census.
# Tuples = (key, revision, value). None tombstones the earlier value.
J = ('j', 1, 'B')
F = ('f', 1, 4)
G = ('g', 1, 8)
Z = ('z', 1, 'complete')
# Expected support sets for the edge, client and retained binding/coverage.
# j labels include the destination to distinguish the two j1 receipts at cut 8.
cuts = [
    # clock, additions,                   edge,       client,     edge support,       client, context
    (0,  [],                              'unknown',  'unknown',  '',                  '',   ''),
    (5,  [F],                             'unbound',  'unknown',  'f1',                '',   ''),
    (6,  [J],                             'yes:f1',   'unknown',  'f1 j1=B',           '',   'j1=B'),
    (6,  [F],                             'yes:f1',   'unknown',  'f1 j1=B',           '',   'j1=B'),
    (10, [('f', 2, None)],                'unknown',  'unknown',  'f2 j1=B',           '',   'j1=B'),
    (12, [Z],                             'no:z1',    'unknown',  'f2 j1=B z1',        '',   'j1=B z1'),
    (12, [('z', 2, 'loss')],              'gap',      'unknown',  'f2 j1=B z2',        '',   'j1=B z2'),
    (14, [G],                             'yes:g1',   'unknown',  'g1 j1=B',           '',   'j1=B z2'),
    (15, [('j', 1, 'D')],                 'conflict', 'unknown',  'f2 g1 j1=B j1=D z2','',   'j1=B j1=D z2'),
    (16, [('j', 2, 'B')],                 'yes:g1',   'unknown',  'g1 j2=B',           '',   'j2=B z2'),
    (16, [('g', 2, 10)],                  'gap',      'unknown',  'f2 g2 j2=B z2',     '',   'j2=B z2'),
    (17, [G],                             'gap',      'unknown',  'f2 g2 j2=B z2',     '',   'j2=B z2'),
    (18, [('z', 3, 'complete')],          'no:z3',    'unknown',  'f2 g2 j2=B z3',     '',   'j2=B z3'),
    (19, [('f', 3, 6), ('z', 4, 'loss')], 'yes:f3',   'unknown',  'f3 j2=B',           '',   'j2=B z4'),
    (20, [('k', 1, '200')],               'yes:f3',   'yes:k1',   'f3 j2=B',           'k1', 'j2=B z4'),
    (21, [('k', 2, '503')],               'yes:f3',   'no:k2',    'f3 j2=B',           'k2', 'j2=B z4'),
    (22, [('k', 3, None)],                'yes:f3',   'unknown',  'f3 j2=B',           'k3', 'j2=B z4'),
    (30, [],                              'expired',  'expired',  '',                  '',   'j2=B z4'),
]


def explain(history, clock):
    state, evidence = {}, {}
    for key in {r[0] for r in history}:
        top = max(v for k, v, _ in history if k == key)
        vals = {x for k, v, x in history if k == key and v == top}
        state[key] = (top, next(iter(vals)) if len(vals) == 1 else 'conflict')
        evidence[key] = {f'{key}{top}={x}' if key == 'j' else f'{key}{top}' for x in vals}

    def ids(keys):
        return frozenset(r for key in keys for r in evidence.get(key, ()))

    context = ids('jz')
    if clock >= 30:
        return ('expired', 'expired'), frozenset(), frozenset(), context
    version, status = state.get('k', (0, None))
    user = {None: 'unknown', '200': f'yes:k{version}', '503': f'no:k{version}',
            'conflict': 'conflict'}[status]
    live = sorted(f'{k}{v}' for k, (v, t) in state.items()
                  if k in ('f', 'g') and t not in (None, 'conflict') and 0 <= t < 10)
    dest = state.get('j', (0, None))[1]
    ver, census = state.get('z', (0, None))
    # Exclusions and abstentions explain all current inputs, including tombstones.
    # A positive proof needs only the live witnesses and binding, even during loss.
    support = ids('fgjz')
    if any(v == 'conflict' for k, (_, v) in state.items() if k != 'k'):
        edge = 'conflict'
    elif live and not dest:
        edge = 'unbound'
    elif live and dest == 'B':
        edge = 'yes:' + ','.join(live)
        support = ids('j').union(live)
    elif census == 'complete' and clock >= 10 and dest:
        edge = f'no:z{ver}'
    else:
        edge = 'gap' if census == 'loss' else 'unknown'
    return (edge, user), support, ids('k'), context


def answer(history, clock):
    return explain(history, clock)[0]


def check(i, actual, expected):
    if actual != expected:
        raise AssertionError((i, actual, expected))


history = []
for i, (clock, add, edge, response, *sets) in enumerate(cuts):
    history.extend(add)
    expected = ((edge, response), *(frozenset(s.split()) for s in sets))
    for variant in (history, history[::-1], history * 2):
        check(i, explain(variant, clock), expected)
    print(i, clock, edge, response, 'edge/client/context', ' | '.join(s or '-' for s in sets))
# Same receipt set and cut. A different first receipt changes the prefix.
check('order F', answer([F], 6), ('unbound', 'unknown'))
check('order J', answer([J], 6), ('unknown', 'unknown'))
for order in permutations([F, J, ('f', 2, None), Z]):
    check('all orders', explain(order, 12), (('no:z1', 'unknown'), {'f2', 'j1=B', 'z1'}, set(), {'j1=B', 'z1'}))
# Extra clock ticks are observational only in this contract.
check('insert tick', answer([F, J], 9), ('yes:f1', 'unknown'))
check('two supports', answer([F, J, G], 12), ('yes:f1,g1', 'unknown'))
check('alternative support', answer([F, J, G, ('f', 2, None)], 12), ('yes:g1', 'unknown'))
# An identical binding at a new revision changes the proof alone.
before, old, *_ = explain([F, J], 6)
after, new, *_ = explain([F, J, ('j', 2, 'B')], 6)
check('same edge', (before, after), (('yes:f1', 'unknown'),) * 2)
check('support delta', (old - new, new - old, old & new), ({'j1=B'}, {'j2=B'}, {'f1'}))
# Drop-late mutant with strict > event+2. It misses g at cut 7.
late_history = []
for i, (clock, add, edge, response, *_) in enumerate(cuts):
    late_history.extend(r for r in add if not (
        r[0] in ('f', 'g') and r[2] is not None and clock > r[2] + 2))
    if answer(late_history, clock) != (edge, response):
        break
check('first divergence', i, 7)
check('late mutant', answer(late_history, 14), ('gap', 'unknown'))
print('18 cuts with versioned supports, reverse and duplicate histories, 24 permutations and support delta passed')
