"""Offline controls for pre-matched receiver rosters and timed hop publications.

The evaluator supplies the frozen roster, UID-to-role map and delivery ledger.
This tests arithmetic on synthetic inputs. It cannot certify roster completeness,
clock calibration, linkage, provenance, other endpoints or field uncertainty.
"""
from collections import Counter, defaultdict
from fractions import Fraction
from math import ceil, inf
from random import Random
from typing import NamedTuple


def ratio(n, d):
    return Fraction(n, d) if d else None


def valid_receiver(v):
    return v is None or v is False or (type(v) is str and bool(v.strip()))


def assignments(rows):
    """Validate before converting pairs to a mapping. No last-guess wins."""
    result = {}
    for row in rows.items() if isinstance(rows, dict) else rows:
        if not isinstance(row, (tuple, list)) or len(row) != 2:
            raise ValueError("expected a slot and one answer")
        k, v = row
        if type(k) is not int and not (type(k) is str and k.strip()):
            raise ValueError("invalid slot")
        if k in result:
            raise ValueError("duplicate slot")
        if not valid_receiver(v):
            raise ValueError("invalid receiver")
        result[k] = v
    return result


def score(truth, predictions, role_of=None):
    """False is certified nonreceipt. None means missing truth or abstention."""
    truth, claims = assignments(truth), assignments(predictions)
    if not truth:
        raise ValueError("empty roster")
    n = len(truth)
    missing = sum(v is None for v in truth.values())
    # Aggregate by independent role only after checking exact incarnation.
    role = (lambda uid: uid) if role_of is None else role_of.__getitem__
    targets = Counter(role(v) for v in truth.values() if v)
    issued = Counter(role(v) for v in claims.values() if v)
    hits = Counter(role(v) for k, v in truth.items() if v and claims.get(k) == v)
    positives = sum(targets.values())
    negatives = n - missing - positives
    answered = sum(claims.get(k) is not None for k in truth)
    supplied = sum(v is not None and claims.get(k) is not None for k, v in truth.items())
    correct = sum(v is not None and claims.get(k) == v for k, v in truth.items())
    wrong = sum(bool(v) and bool(claims.get(k)) and v != claims[k] for k, v in truth.items())
    fp = sum(v is False and bool(claims.get(k)) for k, v in truth.items())
    # For each receiver separately every missing label might be a missed positive.
    roles = {r: (ratio(hits[r], issued[r]), ratio(hits[r], targets[r] + missing))
             for r in targets.keys() | issued.keys()}
    return dict(precision=ratio(sum(hits.values()), sum(issued.values())),
                recall_upper=ratio(sum(hits.values()) + missing, positives + missing),
                recall=ratio(sum(hits.values()), positives + missing),
                false_alarm=ratio(fp + missing, negatives + missing),
                completeness=ratio(n - missing, n), coverage=ratio(supplied, n),
                abstention=ratio(n - answered, n), accuracy=ratio(correct, n),
                wrong=wrong, missing=missing, unknown=n - answered, extra=len(claims.keys() - truth.keys()),
                positives=positives, negatives=negatives, roles=roles)


def meets_rates(precision, recall):
    return (precision is not None and precision >= Fraction(95, 100)
            and recall is not None and recall >= Fraction(9, 10))


def pooled_only(s):
    """Deliberately incomplete negative control for the two-class roster."""
    return (not s['extra'] and meets_rates(s['precision'], s['recall'])
            and s['coverage'] >= Fraction(9, 10) and s['false_alarm'] is not None
            and s['false_alarm'] <= Fraction(5, 100))


def receiver_gates(s, required_roles, *, certified_single_class=False):
    """Apply the numerical gates. A missing mandatory class blocks a pass."""
    if (s['extra'] or s['completeness'] < Fraction(98, 100)
            or s['coverage'] < Fraction(9, 10) or s['abstention'] > Fraction(1, 10)
            or s['accuracy'] < Fraction(9, 10) or set(required_roles) != s['roles'].keys()):
        return False
    if not s['positives'] or not s['negatives']:
        if not certified_single_class or s['missing'] or s['coverage'] != 1:
            return False
        if not s['positives']:
            return s['false_alarm'] == 0
        if not meets_rates(s['precision'], s['recall']):
            return False
    elif not pooled_only(s):
        return False
    return all(meets_rates(*rates) for rates in s['roles'].values())


class Hop(NamedTuple):
    campaign: int
    assignment: str
    start: int  # scheduled second on a UTC-aligned campaign clock
    receiver: str | bool | None  # independent UID, certified nonreceipt or missing


class Publication(NamedTuple):
    slot: int  # opaque evaluator roster index after independent matching
    at: int    # actual publication second, in append order within each campaign
    receiver: str | bool | None  # None withdraws the active answer


def timed_hops(roster, ledger, role_of, required_roles, treatments, *,
               certified=frozenset(), replacements=frozenset({'replacement', 'joint-loss'})):
    """Score the two registered cuts for direct/proxy hops (deadline t + 30 s).

    In this fixture a slot is unique across campaigns. All records are immutable.
    Each campaign has one five-minute block per treatment assignment. Separate
    window and receiver breakdowns are diagnostic, not substitutes for panel gates.
    """
    truth = assignments(enumerate(h.receiver for h in roster))
    groups = defaultdict(list)
    support, windows = defaultdict(list), defaultdict(set)
    for i, h in enumerate(roster):
        if (type(h.campaign) is not int or type(h.start) is not int or h.start < 0
                or h.assignment not in treatments or (h.receiver and h.receiver not in role_of)):
            raise ValueError('invalid schedule or unknown actor')
        windows[h.campaign, h.assignment].add(h.start // 60)
        groups['campaign', h.campaign].append(i)
        groups['treatment', h.assignment].append(i)
        groups['block', h.campaign, h.assignment].append(i)
        groups['window', h.campaign, h.assignment, h.start // 60].append(i)
        groups['incarnation', h.campaign, h.receiver].append(i)
        if h.receiver is not None:
            support[role_of[h.receiver] if h.receiver else False].append(h.campaign)

    first, active, last, seen = {}, {}, {}, set()
    wrong_replacements = 0
    for event in ledger:
        i, at, uid = event
        if type(i) is not int or i not in truth or type(at) is not int:
            raise ValueError('invalid publication')
        hop = roster[i]
        if at < hop.start or at < last.get(hop.campaign, 0) or (i, at) in seen:
            raise ValueError('early, out-of-order or duplicate publication at one cut')
        if not valid_receiver(uid) or (uid and uid not in role_of):
            raise ValueError('unregistered receiver')
        last[hop.campaign] = at
        seen.add((i, at))
        # No wrong generation during replacement, even between the graded cuts.
        if hop.assignment in replacements and hop.receiver and uid and uid != hop.receiver:
            wrong_replacements += 1
        if at <= hop.start + 30:
            if uid is not None:
                first.setdefault(i, uid)
            active[i] = uid

    # Check counts and independent campaigns separately for nonreceipts and
    # every mandatory positive role, even when pooled rates are perfect.
    enough = all(len(support[r]) >= 30 and len(set(support[r])) >= 20
                 for r in [False, *required_roles])
    campaigns = {c for c, _ in windows}
    enough &= (len(campaigns) == 30 and set(windows) == {(c, a) for c in campaigns for a in treatments}
               and all(len(w) == 5 and max(w) - min(w) == 4 for w in windows.values()))

    enough &= all(len(set.union(*(w for (run, _), w in windows.items() if run == c))) ==
                  5 * len(treatments) for c in campaigns)
    results = {}
    for name, claims in [('first', first), ('deadline', active)]:
        overall = score(truth, claims, role_of)
        detail = {k: score({i: truth[i] for i in ids}, {i: claims.get(i) for i in ids}, role_of)
                  for k, ids in groups.items()}
        ok = enough and receiver_gates(overall, required_roles)
        for key in (k for k in groups if k[0] in ('block', 'treatment')):
            treatment = key[-1]
            if key not in detail:
                ok = False
                continue
            ids = groups[key]
            roles = {role_of[truth[i]] for i in ids if truth[i]}
            ok &= receiver_gates(detail[key], roles, certified_single_class=key in certified)
            if treatment in replacements:
                ok &= detail[key]['wrong'] == 0
        results[name] = dict(clears_rates=ok, pooled=overall, groups=detail)
    results['clears_panel'] = not wrong_replacements and all(r['clears_rates'] for r in results.values())
    return results


def require(test, reason):
    if not test:
        raise AssertionError(reason)


def rank(values, p):
    return sorted(values)[ceil(len(values)*p)-1]


def check_scores():
    truth = {0: 'A', 1: 'A', 2: 'A', 3: 'B', 4: False}
    cases = {'perfect': list(truth.items()), 'abstain': [], 'negative': [(i, False) for i in truth],
             'constant': [(i, 'A') for i in truth], 'selective': [(0, 'A')],
             'swapped': [(0, 'B'), (1, 'A'), (2, 'A'), (3, 'A'), (4, False)],
             'extra': list(truth.items()) + [(9, 'A')]}
    for name, claims in cases.items():
        s = score(truth, claims)
        require(receiver_gates(s, {'A', 'B'}) == (name == 'perfect'), name)
        print(name, 'P', s['precision'], 'R', s['recall'], 'coverage', s['coverage'], 'wrong', s['wrong'])
    require(score(truth, cases['swapped'])['wrong'] == 2, 'same receiver set, different episodes')
    require(score(truth, cases['selective'])['precision'] == 1, 'selection trap')
    require(score(truth, [(0, None)])['abstention'] == 1, 'explicit and implicit abstention')
    lost = score({**truth, 'lost': None}, cases['perfect'] + [('lost', 'A')])
    require(lost['missing'] == 1 and lost['recall'] == Fraction(4, 5)
            and lost['coverage'] == Fraction(5, 6) and not receiver_gates(lost, {'A', 'B'}), 'missing truth')
    for labels, guesses in [({}, []), ([(0, 'A'), (0, 'B')], []), (truth, [(0, 'A'), (0, 'B')]),
                            (truth, [(0, ['A', 'B'])]), (truth, [(False, 'A')]), (truth, [(0, 0)])]:
        try:
            score(labels, guesses)
        except ValueError:
            continue
        raise AssertionError('invalid roster or ambiguous prediction')

    for v, roles in [(False, set()), ('A', {'A'})]:
        s = score({0: v}, {0: v})
        require(not receiver_gates(s, roles), 'missing class')
        require(receiver_gates(s, roles, certified_single_class=True), 'certified stratum')
    for labels, guesses in [({0: None}, {}), ({0: False}, {0: 'A'}), ({0: False}, {})]:
        require(not receiver_gates(score(labels, guesses), set(), certified_single_class=True),
                'invalid single-class pass')

    # Move one label or answer across each threshold with the other rates still adequate.
    for u in (4, 5):
        labels = dict(enumerate(['A']*(100-u) + [None]*u + [False]*100))
        s = score(labels, labels)
        require(pooled_only(s) and receiver_gates(s, {'A'}) == (u == 4), '98% truth threshold')
    labels = dict(enumerate(['A']*100 + [False]*100))
    for errors in (0, 1):
        guesses = {i: v for i, v in labels.items() if i % 100 < 90}
        if errors:
            guesses[100] = 'A'
        s = score(labels, guesses)
        require(pooled_only(s) and s['accuracy'] == Fraction(180-errors, 200)
                and receiver_gates(s, {'A'}) == (errors == 0), '90% exact accuracy threshold')

    lags = [2]*19 + [inf]
    require(rank(lags, Fraction(95, 100)) == 2 and max(lags) == inf, 'p95 hides one miss')
    require(98/100 < .99 <= 99/100, 'ambiguous health threshold')
    require(sum([0, 100])/2 == sum([50, 50])/2 and
            rank([0, 100], .95) != rank([50, 50], .95), 'mean hides tail')
    print('truth, assignment, single-class, lag, health and equal-mean controls passed')


def check_receivers():
    # Assigning every delivery to A hides the complete loss of B at the pooled threshold.
    skew = dict(enumerate(['A']*95 + ['B']*5 + [False]*100))
    one = [(k, 'A' if k < 100 else False) for k in skew]
    s = score(skew, one)
    require(pooled_only(s) and s['roles']['B'] == (None, 0)
            and not receiver_gates(s, {'A', 'B'}), 'minority recall')
    # Misrouting one A to B preserves B recall but destroys B precision.
    s = score(skew, {**skew, 0: 'B'})
    require(pooled_only(s) and s['roles']['B'] == (Fraction(5, 6), 1)
            and not receiver_gates(s, {'A', 'B'}), 'minority precision')

    # The toy predictor only sees an opaque receipt or a certified nonreceipt.
    # Withhold the receipt link in both worlds and require no definite receiver.
    def predict(slots, receipts, negatives):
        return {k: False if k in negatives else receipts.get(k) for k in slots}

    rng = Random(20261212)
    slots = rng.sample(range(200), 200)
    a, b = rng.sample(['opaque-1', 'opaque-2'], 2)
    labels = dict(zip(slots, [a, b]*50 + [False]*100))
    alternate = dict(zip(slots, [b, a]*50 + [False]*100))
    negatives = set(slots[100:])
    require(not receiver_gates(score(alternate, labels), {a, b}), 'stale assignment on reversal')
    for world in (labels, alternate):
        receipts = {k: v for k, v in world.items() if v}
        guesses = predict(slots, receipts, negatives)
        require(guesses == world and receiver_gates(score(world, guesses), {a, b}), 'receipt assignment')
        blind = predict(slots, {}, negatives)
        require(all(blind[k] is None for k in slots[:100])
                and not receiver_gates(score(world, blind), {a, b}), 'missing receipt')
    print('minority recall and precision, balanced alternate receiver and abstention controls passed')


def check_publications():
    roles = {'A1': 'front', 'A2': 'front', 'B1': 'order'}
    treatments = ('sham', 'replacement')
    roster = tuple(Hop(c, treatment, 60*(block*30+w), uid)
                   for c in range(30) for block, treatment in enumerate(treatments) for w in range(5)
                   for uid in ('A1', 'B1', False))

    def run(*events, trials=roster, omit=()):
        # Replace only the first slot of campaign 0's replacement block.
        entries = [Publication(i, h.start + 30, h.receiver)
                   for i, h in enumerate(trials) if i != 15 and i not in omit]
        entries.extend(Publication(15, trials[15].start + offset, uid) for offset, uid in events)
        ledger = tuple(sorted(entries, key=lambda e: (trials[e.slot].campaign, e.at)))
        return timed_hops(trials, ledger, roles, set(roles.values()), set(treatments))

    require(not run((30, 'A1'), omit=range(15))['clears_panel'], 'one omitted sham block')
    overlap = tuple(h._replace(start=h.start % 1800) for h in roster)
    require(not run((30, 'A1'), trials=overlap)['clears_panel'], 'overlapping arms')
    one_class = tuple(h._replace(receiver='A1') if h.campaign == 0 and h.assignment == 'sham'
                      else h for h in roster)
    require(not run((30, 'A1'), trials=one_class)['clears_panel'], 'uncertified single class')
    exact = run((30, 'A1'))
    require(exact['clears_panel'], 'on-time positive control')
    repaired = run((1, 'A2'), (30, 'A1'))
    require(not repaired['clears_panel'] and not repaired['first']['clears_rates']
            and repaired['deadline']['clears_rates']
            and repaired['first']['pooled']['roles']['front'][1] < 1, 'same-role replacement error')
    late = run((31, 'A1'))
    require(not late['clears_panel'] and all(late[k]['pooled']['unknown'] == 1 for k in ('first', 'deadline')), 'late-only claim')
    transient = run((1, 'A1'), (2, 'A2'), (3, 'A1'))
    require(not transient['clears_panel'], 'transient wrong incarnation')
    withdrawn = run((1, 'A1'), (30, None), (31, 'A1'))
    require(withdrawn['first']['pooled']['unknown'] == 0
            and withdrawn['deadline']['pooled']['unknown'] == 1, 'withdrawn before deadline')
    sparse = tuple(h._replace(receiver='A1') if h.receiver == 'B1' and h.campaign >= 19 else h
                   for h in roster)
    require(not run((30, 'A1'), trials=sparse)['deadline']['clears_rates'], 'too few campaigns')
    rare = tuple(h._replace(receiver='A1') if h.receiver == 'B1' and (h.start or h.campaign == 29) else h
                 for h in roster)
    require(not run((30, 'A1'), trials=rare)['first']['clears_rates'], 'too few examples')
    omit = {i for i, h in enumerate(roster) if h.campaign < 4 and h.assignment == 'sham' and h.receiver}
    diluted = run((30, 'A1'), omit=omit)['first']
    require(receiver_gates(diluted['pooled'], set(roles.values())) and not diluted['clears_rates'],
            'aggregate rates hid failures in one assignment')
    try:
        run((1, 'A1'), (1, 'A2'))
    except ValueError:
        pass
    else:
        raise AssertionError('multiple guesses in one publication cut')
    print('first answer, deadline, withdrawal, replacement, treatment and support controls passed')


def check_gain():
    # A lower bound on a difference requires an upper bound for the comparator.
    panel = dict(enumerate(['A']*100 + [False]*98 + [None]*2))
    g = [(i, 'A' if i < 99 else False) for i in panel]
    baseline = [(i, 'A' if i < 93 or i >= 198 else False) for i in panel]
    lower_g = score(panel, g)['recall']
    naive = lower_g - score(panel, baseline)['recall']
    safe = lower_g - score(panel, baseline)['recall_upper']
    require(naive == Fraction(6, 102) and safe == Fraction(4, 102), 'incorrect paired bound')
    for a in [False, 'A']:
        for b in [False, 'A']:
            full = {**panel, 198: a, 199: b}
            require(score(full, g)['recall'] - score(full, baseline)['recall'] >= safe, 'unsafe contrast')
    require(safe < Fraction(1, 20) <= naive, 'spurious comparative pass')
    print('paired gain floor', safe, 'instead of', naive)

    # F1 increases in each argument. Compare the lower endpoint for G to
    # the upper endpoint for N+K, keeping absolute gates independent.
    def harmonic(p, r):
        return 2*p*r/(p+r) if p+r else Fraction(0)

    def f1_bounds(labels, predictions):
        if predictions is None:
            return None  # No run is distinct from a run that abstains.
        claims = assignments(predictions)
        s = score(labels, claims)
        if not s['positives'] or s['extra']:
            return None
        issued = sum(bool(v) for v in claims.values())
        if not issued:
            return Fraction(0), Fraction(0)
        uncertain = sum(bool(v) and labels[k] is None for k, v in claims.items())
        upper = s['precision'] + Fraction(uncertain, issued)
        return harmonic(s['precision'], s['recall']), harmonic(upper, s['recall_upper'])

    labels = {'A→B': 'B', 'B→A': False}
    combined = dict(labels)
    network = {'A→B': 'B', 'B→A': 'A'}  # Reverse attempt never reached A.
    gs, ns = score(labels, combined), score(labels, network)
    require(gs['recall'] == ns['recall'] == 1 and gs['precision'] == 1
            and ns['precision'] == Fraction(1, 2), 'recall missed the precision gain')
    gain = f1_bounds(labels, combined)[0] - f1_bounds(labels, network)[1]
    tie = f1_bounds(labels, combined)[0] - f1_bounds(labels, combined)[1]
    require(receiver_gates(gs, {'B'}) and tie == 0 < Fraction(1, 20) <= gain == Fraction(1, 3),
            'absolute success is compatible with no comparative advantage')
    hidden = {**labels, 'B→A': None}
    adverse = f1_bounds(hidden, combined)[0] - f1_bounds(hidden, network)[1]
    require(adverse == -Fraction(1, 3) and f1_bounds(labels, {}) == (0, 0)
            and f1_bounds(labels, None) is None and f1_bounds({'A→B': None}, {}) is None,
            'missing label or missing comparator credited as a win')
    print('received-edge F1 gain floor', gain, 'tie', tie, 'missing reverse truth', adverse)


if __name__ == '__main__':
    check_scores()
    check_receivers()
    check_publications()
    check_gain()
