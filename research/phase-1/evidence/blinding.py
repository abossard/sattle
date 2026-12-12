"""Synthetic noninterference controls for a small input subset. No Azure data."""
from copy import deepcopy

# Equality-only relabeling for this fixture. In a trial the custodian supplies
# unpredictable per-run bijections and shuffles, independent of label order.
def expose(case, alias):
    ids = {r['uid'] for r in case['objects']}
    if len(ids) != len(case['objects']) or set(alias) != ids or len(set(alias.values())) != len(ids):
        raise ValueError('invalid identity map')
    return sorted((alias[r['uid']], alias.get(r.get('owner')), r['ready'])
                  for r in case['objects']), sorted((alias[r['src']], alias[r['dst']], r['second'])
                                                    for r in case['attempts'])


def lift(view):
    bindings, rows = view
    owner = {uid: parent for uid, parent, _ in bindings if parent is not None}
    return {(owner[a], owner[b], t) for a, b, t in rows if a in owner and b in owner}


fixture = dict(objects=[dict(uid=1, ready=None), dict(uid=2, ready=None),
                        dict(uid=3, owner=1, ready=True), dict(uid=4, owner=2, ready=True)],
               attempts=[dict(src=3, dst=4, second=1)], declarations=['answer'], truth='withheld')
mapping = {1: 4, 2: 3, 3: 2, 4: 1}
base = expose(fixture, mapping)
variant = deepcopy(fixture)
variant.update(declarations=[], truth='other', schedule='other')
for record in variant['objects'] + variant['attempts']:
    record.update(name='hint', route='/answer', image='hint', port=5672, env='hint',
                  tags=['hint'], message='hint', payload='hint', expected='hint')
variant['objects'].reverse()
if expose(variant, mapping) != base or lift(base) != {(4, 3, 1)}:
    raise AssertionError('disallowed input changed the projection or lift failed')
if lift(expose(fixture, {1: 1, 2: 2, 3: 3, 4: 4})) != {(1, 2, 1)}:
    raise AssertionError('identity permutation')
variant['declarations'] = ['answer']
variant['attempts'].clear()
if lift(expose(variant, mapping)):
    raise AssertionError('declarations alone gave attempts')
variant['attempts'] = fixture['attempts']
del variant['objects'][0]['owner']
if lift(expose(variant, mapping)):
    raise AssertionError('missing owner yielded a service attribution')
print('hint mutation, zero declarations, relabeling, attempt removal and missing owner passed')
