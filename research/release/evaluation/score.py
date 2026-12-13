import argparse
from bisect import bisect_left, bisect_right
from collections import Counter, defaultdict
from decimal import Decimal
import hashlib
import json
import math
from pathlib import Path

from ledger import NS, interval, schedule, trial_roster


DEADLINES = {
    'inventory': 180, 'transport': 180, 'received': 180, 'idle-use': 180,
    'quality': 180, 'health': 180, 'objective': 30, 'completed': 30, 'latency': 30,
    'receiver': 30, 'accepted': 30, 'publish': 30, 'delivered': 60, 'settled': 60,
    'inserted': 60, 'consumer': 60, 'outcome': 60, 'unique': 330,
    'transfer-delivered': 60, 'transfer-inserted': 60, 'transfer-settled': 60,
}
NUMERIC = {'quality': 1, 'latency': 10}
IDENTITY = {'receiver', 'consumer', 'outcome', 'inventory'}
PREDICTION = {'source', 'target', 'receipt', 'observed', 'at', 'cut', 'id', 'value', 'until'}


def rank(values, percentile=95):
    return sorted(values)[(len(values)*percentile-1)//100]


def ratio(n, d):
    return n/d if d else None


def totals(rows):
    n = len(rows)
    known = sum(t is not None for t, p in rows)
    issued = sum(p is not None for t, p in rows)
    answered = sum(t is not None and p is not None for t, p in rows)
    return dict(N=n, K=known, U=n-known, issued=issued, abstentions=n-issued,
                completeness=ratio(known, n), coverage=ratio(answered, n),
                conditional_coverage=ratio(answered, known), abstention=ratio(n-issued, n),
                meets_rates=n > 0 and 100*known >= 98*n and 10*answered >= 9*n and 10*issued >= 9*n)


def binary(rows, target='receiver', extras=(), roles=None, certified=False):
    result = totals(rows)
    n, u = result['N'], result['U']
    pos = sum(bool(t) for t, p in rows)
    neg = n - pos - u
    issued = sum(bool(p) for t, p in rows) + sum(bool(p) for p in extras)
    hits = sum(bool(t) and t == p for t, p in rows)
    wrong = sum(bool(t) and bool(p) and t != p for t, p in rows)
    fp = sum(t is False and bool(p) for t, p in rows)
    fn = sum(bool(t) and p is False for t, p in rows)
    tn = sum(t is False and p is False for t, p in rows)
    uncertain = sum(t is None and bool(p) for t, p in rows)
    precision, recall = ratio(hits, issued), ratio(hits, pos + u)
    alarm = ratio(fp + u, neg + u)
    result.update(positives=pos, negatives=neg, true_positive=hits, true_negative=tn,
                  asserted=issued, unverified_positive=uncertain,
                  false_negative=fn, false_positives=fp+wrong+sum(bool(p) for p in extras),
                  false_positive=alarm, wrong=wrong,
                  wrong_per_positive=ratio(wrong, issued), wrong_per_slot=ratio(wrong, n),
                  extra=len(extras), extra_positive=sum(bool(p) for p in extras),
                  positive_abstentions=pos-hits-fn-wrong, negative_abstentions=neg-tn-fp,
                  correct=hits+tn, accuracy=ratio(hits+tn, n), precision=precision, recall=recall,
                  positive_missed=ratio(pos-hits+u, pos+u), negative_missed=ratio(neg-tn+u, neg+u),
                  positive_wrong=ratio(fn+wrong+u, pos+u), negative_wrong=alarm,
                  error_per_answer=ratio(wrong+fp+fn, result['issued']))
    if pos and not extras:
        if issued:
            def harmonic(p, r):
                return 2*p*r/(p+r) if p+r else 0
            result['f1'] = (harmonic(precision, recall),
                            harmonic((hits+uncertain)/issued, (hits+u)/(pos+u)))
        else:
            result['f1'] = (0, 0)
    else:
        result['f1'] = None
    result['balanced'] = ((hits/(pos+u) + tn/(neg+u))/2, ((hits+u)/(pos+u) + (tn+u)/(neg+u))/2
                          ) if pos and neg else None

    ok = result['meets_rates'] and not extras
    if not pos or not neg:
        ok &= certified and u == 0 and result['issued'] == n and (pos > 0 or issued == 0)
    if target in ('health', 'objective', 'completed', 'unique'):
        for size, right, error in [(pos, hits, fn+wrong), (neg, tn, fp)]:
            if size:
                ok &= 10*(size-right+u) <= size+u and 20*(error+u) <= size+u
    else:
        if pos:
            ok &= (issued > 0 and 100*hits >= (98 if target == 'inventory' else 95)*issued
                   and 100*hits >= (98 if target == 'inventory' else 90)*(pos+u))
        else:
            ok &= issued == 0
        if neg:
            ok &= 20*(fp+u) <= neg+u
        if target not in ('inventory', 'transport', 'received'):
            ok &= 10*(hits+tn) >= 9*n
    if target == 'idle-use':
        ok &= not issued
    if roles is not None:
        actual = Counter(roles[t] for t,p in rows if t)
        guesses = Counter(roles[p] for t,p in rows if p and p in roles)
        guesses.update(roles[p] for p in extras if p and p in roles)
        result['unknown_receivers'] = issued - sum(guesses.values())
        ok &= result['unknown_receivers'] == 0
        exact = Counter(roles[t] for t,p in rows if t and p == t)
        result['roles'] = {}
        for role in sorted(actual.keys() | guesses.keys()):
            result['roles'][role] = dict(positives=actual[role], issued=guesses[role], hits=exact[role],
                                          precision=ratio(exact[role], guesses[role]),
                                          recall=ratio(exact[role], actual[role]+u))
            ok &= (guesses[role] > 0 and 100*exact[role] >= 95*guesses[role]
                   and 10*exact[role] >= 9*(actual[role]+u))
    result['meets_rates'] = ok
    return result


def numeric(rows, target):
    result = totals(rows)
    if not rows:
        return result
    cap = NUMERIC[target]
    errors, known, bias = [], [], []
    bounds = [[], [], [], []]
    for truth, value in rows:
        if truth is not None and (not isinstance(truth, (list, tuple)) or len(truth) != 2):
            raise ValueError('Invalid interval')
        a, b = truth if truth is not None else (0, cap)
        c, d = (value, value) if value is not None else (0, cap)
        for column, x in zip(bounds, (a, b, c, d)):
            if type(x) not in (int, float) or not math.isfinite(x) or not 0 <= x <= cap:
                raise ValueError('Invalid measurement')
            column.append(x)
        if a > b:
            raise ValueError('Invalid interval')
        if truth is None or value is None:
            errors.append(cap)
        else:
            lo, hi, prediction = (Decimal(str(x)) for x in (a, b, value))
            error = max(abs(lo-prediction), abs(hi-prediction))
            errors.append(error)
            known.append(error)
            bias.append((prediction-hi, prediction-lo))
    a, b, c, d = map(rank, bounds)
    disagreement = max(abs(Decimal(str(a))-Decimal(str(d))), abs(Decimal(str(b))-Decimal(str(c))))
    result.update(mean=float(sum(errors)/len(errors)), median=float(rank(errors, 50)), p95=float(rank(errors)),
                  conditional_mean=ratio(math.fsum(known), len(known)),
                  conditional_p95=float(rank(known)) if known else None,
                  signed_bias=tuple(math.fsum(x)/len(x) for x in zip(*bias)) if bias else None,
                  truth_p95=(a,b), answer_p95=(c,d), p95_disagreement=float(disagreement))
    if target == 'latency':
        result['meets_rates'] &= result['median'] <= .1 and max(result['p95'], result['p95_disagreement']) <= .5
    else:
        result['meets_rates'] &= result['mean'] <= .05 and result['p95'] <= .1
    return result


def lag(truth, publications, end, *, initial, feed=False):
    def changes(rows, previous):
        last = None
        for at, value in rows:
            lo, hi = interval(at)
            if hi > end or last is not None and lo < last:
                raise ValueError('Invalid time order')
            last = hi
            if value != previous:
                yield lo, hi, value
                previous = value

    truth, publications = list(truth), list(publications)
    if end is None or any(t is None or isinstance(t, (list, tuple)) and None in t for t, _ in truth + publications):
        return dict(incomplete=True, monitored_ns=None, meets_rates=None, delays=None)
    states = list(changes(truth, object()))
    events = list(changes(publications, initial))
    used, delays = set(), []
    incomplete = not states or any(v is None for _, _, v in states)
    for i, (lo, hi, value) in enumerate(states[1:], 1):
        until = states[i+1][0] if i+1 < len(states) else end+1
        delay = None
        if value is not None and states[i-1][2] is not None:
            for j, (first, last, answer) in enumerate(events):
                if j in used or first < hi or answer != value:
                    continue
                confirm = last + 60*NS
                if confirm >= until or j+1 < len(events) and events[j+1][0] <= confirm:
                    continue
                delay = (last-lo)/NS
                used.add(j)
                break
        if delay is None and i+1 == len(states) and end < hi + 240*NS:
            incomplete = True
        delays.append(delay)
    alarms = [v for j, (_, _, v) in enumerate(events) if j not in used and v is not None]
    monitored = end-states[0][1] if states else 0
    alarm_limit = monitored > 0 and len(alarms)*6000*NS <= monitored

    def rates(samples):
        times = [math.inf if v is None else v for v in samples]
        timely = sum(t <= 180 for t in times)
        median = rank(times, 50) if times else math.inf
        tail = rank(times) if times else math.inf
        return dict(delays=samples, misses=samples.count(None),
                    median=median if math.isfinite(median) else None,
                    p95=tail if math.isfinite(tail) else None,
                    within_180=timely, fraction=ratio(timely, len(samples)),
                    meets_rates=alarm_limit and not incomplete and median <= 60 and tail <= 120
                    and 100*timely >= 98*len(samples) and not (feed and True in alarms))

    result = rates(delays)
    result.update(monitored_ns=monitored, alarms=len(alarms), alarms_per_minute=ratio(len(alarms)*60*NS, monitored), incomplete=incomplete,
                  false_restorations=alarms.count(True) if feed else 0)
    for name, entering in [('onset', False), ('return', True)]:
        group = [delay for delay, (_, _, v) in zip(delays, states[1:]) if v is entering]
        result[name] = rates(group)
        if group:
            result['meets_rates'] &= result[name]['meets_rates']
    if incomplete or monitored <= 0:
        result['meets_rates'] = None
    return result


def validate(row):
    target, value = row['target'], row['value']
    if target not in DEADLINES or any(type(row[k]) is not str or not row[k].strip() for k in ('source', 'id')):
        raise ValueError('Invalid target, source or ID')
    if 'receipt' in row and (type(row['receipt']) is not str or not row['receipt'].strip()):
        raise ValueError('Invalid receipt')
    if 'observed' in row and type(row['observed']) is not int:
        raise ValueError('Invalid observation time')
    if target in NUMERIC:
        if value is not None and 'at' in row and (
                type(value) not in (int, float) or not math.isfinite(value) or not 0 <= value <= NUMERIC[target]):
            raise ValueError('Invalid measurement')
    elif value is not None and type(value) is not bool and not (
            target in IDENTITY and type(value) is str and value.strip()):
        raise ValueError('Invalid answer')
    if target in ('receiver', 'consumer', 'outcome') and value is True:
        raise ValueError('The answer must identify the receiver or outcome')


def match(roster, claims, skew):
    if type(skew) is not int or skew < 0:
        raise ValueError('Invalid clock limit')
    known, times = defaultdict(set), defaultdict(list)
    for row in roster:
        scope = row['target'], row['source']
        if 'receipt' in row:
            known[scope, row['receipt']].add(row['id'])
        if 'observed' in row:
            times[scope].append((row['observed'], row['id']))
    for stream in times.values():
        stream.sort()
    pending, unmatched, available = {}, set(), {}
    for key, history in claims.items():
        row = next((p for p in history if p['value'] is not None), None)
        if row is None:
            continue
        available[key] = row['at']
        scope = row['target'], row['source']
        if 'receipt' in row:
            candidates = set(known[scope, row['receipt']])
        elif 'observed' in row:
            stream = times[scope]
            low = bisect_left(stream, row['observed']-skew, key=lambda x: x[0])
            high = bisect_right(stream, row['observed']+skew, key=lambda x: x[0])
            candidates = {item for _, item in stream[low:high]}
        else:
            candidates = set()
        if candidates:
            pending[key] = candidates
        else:
            unmatched.add(key)
    linked = {}
    while pending:
        unique = {key: next(iter(values)) for key, values in pending.items() if len(values) == 1}
        if not unique:
            break
        if len(set(unique.values())) != len(unique):
            raise ValueError('More than one claim for an item')
        for key, slot in unique.items():
            linked[slot] = available[key], claims[key]
            del pending[key]
        consumed = set(unique.values())
        for key, choices in pending.items():
            for slot in choices & consumed:
                available[key] = max(available[key], linked[slot][0])
            choices.difference_update(consumed)
            if not choices:
                raise ValueError('More claims than items')
    return linked, unmatched, set(pending)


def strata(row):
    groups = ['']
    for field in ('class', 'objective', 'actor'):
        if field in row:
            groups.append(f"{field}/{row[field]}")
    if 'class' in row and 'objective' in row:
        groups.append(f"{row['class']}/{row['objective']}")
    if 'sources' in row:
        groups += [f"{g + '/' if g else ''}sources/{row['sources']}" for g in groups]
    periods = ['']
    for field in ('phase', 'block'):
        if field in row:
            periods.append(f"{field}/{row[field]}")
    if 'phase' in row and 'block' in row:
        periods.append(f"{row['phase']}/{row['block']}")
    for group in groups:
        for period in periods:
            yield '/'.join(x for x in (group, period) if x) or 'all'


def evaluate(roster, publications, *, skew=0, roles=None, certified=()):
    if not roster or len({r['id'] for r in roster}) != len(roster):
        raise ValueError('Empty roster or duplicate item')
    seal = hashlib.sha256()
    for r in sorted(roster, key=lambda row: row['id']):
        validate(r)
        line = json.dumps(r, sort_keys=True, ensure_ascii=False, separators=(',', ':'), allow_nan=False)
        seal.update((line+'\n').encode())
        if type(r['start']) is not int:
            raise ValueError('Invalid start')
        if r.get('cohort', 'scored') not in ('scored', 'background', 'asset', 'setup', 'probe', 'guard', 'retry', 'infrastructure'):
            raise ValueError('Invalid population')
    histories = defaultdict(list)
    previous = None
    for p in publications:
        if p.keys() - PREDICTION:
            raise ValueError('Unexpected publication field')
        validate(p)
        if (type(p['at']) is not int or type(p['cut']) is not int or p['cut'] < 0 or
                'until' in p and (type(p['until']) is not int or p['until'] <= p['at'])):
            raise ValueError('Invalid publication interval')
        if 'observed' in p and p['observed'] > p['at'] + skew:
            raise ValueError('Publication before observation')
        now = (p['at'], p['cut'])
        if previous and (now < previous or now[1] < previous[1]):
            raise ValueError('Publication order changed')
        previous = now
        history = histories[p['id']]
        if history and (p['cut'] == history[-1]['cut'] or any(
                p.get(key) != history[-1].get(key) for key in ('target', 'source', 'receipt', 'observed'))):
            raise ValueError('Duplicate or changed claim identity')
        history.append(p)
    linked, unknown, ambiguous = match(roster, histories, skew)
    extras = defaultdict(list)
    for key in unknown | ambiguous:
        history = histories[key]
        extras[history[0]['target']].extend(p['value'] for p in history if p['value'] is not None)
    groups, missing = defaultdict(list), defaultdict(Counter)
    destinations = defaultdict(list)
    delayed = defaultdict(list)
    result = dict(scope='single-campaign-arm', field_result=None, roster_digest=seal.hexdigest(),
                  extras=len(unknown), ambiguous=len(ambiguous), other=0, wrong_replacements=0,
                  unbounded=dict(Counter(k for r in roster for k in r.get('unbounded', ()))),
                  unregistered_positive=sum(bool(v) for values in extras.values() for v in values),
                  strata={})
    for r in roster:
        resolved, history = linked.get(r['id'], (None, []))
        if r.get('cohort', 'scored') != 'scored':
            result['other'] += bool(history)
            continue
        target = r['target']
        deadline = r['start'] + DEADLINES[target]*NS
        if target in ('quality', 'health') and r.get('objective') == 'unique':
            deadline += 300*NS
        first = active = retro = None
        for p in history:
            if p['at'] < r.get('early_launch', r['start']):
                raise ValueError('Publication before start')
            retro = p['value']
            if (r.get('block') in ('joint-loss', 'replacement') and target in IDENTITY and
                    r['value'] and retro and r['value'] != retro):
                result['wrong_replacements'] += 1
            if p['at'] <= deadline:
                if first is None:
                    first = retro
                active = retro if p.get('until', deadline+1) > deadline else None
        if first is not None and resolved > deadline:
            delayed[target].append(first)
            result['ambiguous'] += 1
            first = active = None
        comparison = r['value'], first, active, retro
        uid = r.get('destination')
        for layer in strata(r):
            groups[layer,target].append(comparison)
            if target == 'received':
                destinations[layer].append(uid if type(uid) is str and uid.strip() and uid != r['source'] else None)
            if r['value'] is None:
                missing[layer,target][r.get('reason', 'unresolved')] += 1
    registered = set(destinations['all'])
    receivers = sorted(registered) if registered and None not in registered else None
    for layer, target in groups:
        out = result if layer == 'all' else result['strata'].setdefault(layer, {})
        for index, cut in enumerate(('first', 'deadline', 'retrospective'), 1):
            rows = [(row[0], row[index]) for row in groups[layer,target]]
            if target in NUMERIC:
                report = numeric(rows, target)
            else:
                additional = extras[target] + (delayed[target] if cut != 'retrospective' else [])
                report = binary(rows, target, additional if layer == 'all' else (),
                                roles if target in ('receiver', 'consumer') else None,
                                [layer, target] in certified)
            if target == 'received':
                report['constant_receivers'] = receivers
                if receivers:
                    counts = Counter(destinations[layer])
                    positive = Counter(uid for uid, (_, p) in zip(destinations[layer], rows) if p)
                    report['constant_matches'] = [uid for uid in receivers
                                                  if counts[uid] == positive[uid] == report['asserted']]
            report['comparison_key'] = [target, layer, cut]
            basis = json.dumps([result['roster_digest'], target, layer, cut], separators=(',', ':'))
            report['roster_digest'] = hashlib.sha256(basis.encode()).hexdigest()
            report['missing'] = dict(missing[layer,target])
            out.setdefault(cut, {})[target] = report
    result['linkage_valid'] = not (unknown or result['ambiguous'] or result['wrong_replacements'] or result['unbounded'])
    result['absent_targets'] = sorted(DEADLINES.keys() - result.get('first', {}).keys())
    return result


def read(path):
    def checked(pairs):
        if len(dict(pairs)) != len(pairs):
            raise ValueError('Duplicate field')
        return dict(pairs)
    return json.loads(path.read_bytes(), object_pairs_hook=checked)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('truth', type=Path)
    parser.add_argument('publications', type=Path)
    args = parser.parse_args()
    truth, answers = read(args.truth), read(args.publications)
    if (answers.keys() != {'version', 'run', 'publications'} or not truth['run'] or
            truth['version'] != 2 or answers['version'] != 2 or answers['run'] != truth['run']):
        parser.error('Check the run ID, file version and permitted fields')
    roster = truth['roster']
    if 'schedule' in truth:
        trials = schedule(**truth['schedule'])
        roster.extend(trial_roster(trials, truth['observations'], truth['windows']))
    print(json.dumps(evaluate(roster, answers['publications'], skew=truth.get('skew', 0),
                              roles=truth.get('roles'), certified=truth.get('certified', [])),
                     allow_nan=False, sort_keys=True))
