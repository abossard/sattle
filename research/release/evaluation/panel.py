from decimal import Decimal
import math
from random import Random
from statistics import fmean

from ledger import BLOCKS, CLASSES
from score import rank


def population(campaigns):
    unique = all(len({c[key] for c in campaigns}) == 30 for key in ('id', 'day', 'cluster'))
    ok = len(campaigns) == 30 and unique and all(
        c['scheduled'] == 16200 and sorted(c['verified']) == sorted(BLOCKS) and
        all(c[k] is True for k in ('started', 'independent', 'teardown')) for c in campaigns)
    return dict(campaigns=len(campaigns), scheduled=sum(c['scheduled'] for c in campaigns), schedule_complete=ok)


def contrast(combined, baselines):
    if combined is None or not baselines or None in baselines:
        return None
    return float(Decimal(str(combined[0])) - max(Decimal(str(b[1])) for b in baselines))


def draws():
    rng = Random(20261212)
    for _ in range(10000):
        yield tuple(rng.randrange(30) for _ in range(30))


def uncertainty(campaigns, statistic, *, adverse):
    panel = [campaigns[k] for k in sorted(campaigns)]
    if len(panel) != 30:
        raise ValueError('The test needs 30 campaigns')
    jackknife = [statistic(panel[:i] + panel[i+1:]) for i in range(30)]
    results = [statistic([panel[i] for i in draw]) for draw in draws()]
    omitted = [adverse if v is None else v for v in jackknife]
    ordered = sorted(adverse if v is None else v for v in results)
    return dict(point=statistic(panel), interval=(ordered[249], ordered[9749]),
                undefined=results.count(None), leave_one_out=(min(omitted), max(omitted)),
                omitted_undefined=jackknife.count(None))


def overhead(pairs):
    delays, drops, costs = [], [], []
    for pair in pairs:
        metrics = ('off_p95', 'on_p95', 'on_success', 'off_success', 'first', 'cost', 'peak_cpu', 'peak_memory')
        if (any(type(pair.get(k)) not in (int,float) or not math.isfinite(pair[k]) or pair[k] < 0
                for k in metrics) or not pair['off_p95'] or max(pair['on_success'], pair['off_success']) > 1):
            return dict(meets_rates=False, missing=True)
        delays.append(float(Decimal(str(pair['on_p95']))/Decimal(str(pair['off_p95'])) - 1))
        drops.append(float(Decimal(str(pair['off_success'])) - Decimal(str(pair['on_success']))))
        costs.append(pair['cost']*60/280)
    if not pairs:
        return dict(meets_rates=False, missing=True)
    ok = (rank(delays) <= .05 and rank(drops) <= .01 and max(costs) <= 2 and
          all(p['first'] <= 900 and p['peak_cpu'] <= .1 and p['peak_memory'] <= .1 and
              p['teardown'] is True for p in pairs))
    return dict(p95_increase=rank(delays), p95_drop=rank(drops), costs_per_hour=costs, meets_rates=ok)


def treatment_effects(campaigns, assignment):
    estimates = []
    for blocks in campaigns:
        before, after = blocks[assignment]
        sham_before, sham_after = blocks['sham']
        estimates.append((after[0]-before[1]-sham_after[1]+sham_before[0],
                          after[1]-before[0]-sham_after[0]+sham_before[1]))
    return tuple(fmean(values) for values in zip(*estimates))


def receiver_support(campaigns, required):
    by_role = {}
    for role in required:
        counts = [report['roles'].get(role, {}).get('positives', 0) for report in campaigns]
        by_role[role] = dict(positives=sum(counts), campaigns=sum(n > 0 for n in counts))
    valid = bool(by_role) and all(v['positives'] >= 30 and v['campaigns'] >= 20 for v in by_role.values())
    return dict(roles=by_role, sufficient=valid)


def paired_gain(campaigns, target):
    if target not in ('received', 'health') or not campaigns:
        raise ValueError('Invalid comparison')
    required = {'G', 'I', 'N', 'N+K'} if target == 'received' else {'G', 'conventional', 'healthy', 'unhealthy'}
    if target == 'received':
        constants = {k for panel in campaigns.values() for k in panel if k.startswith('constant/')}
        if not constants:
            raise ValueError('No constant receiver')
        required.update(constants)
    arms = sorted(required)
    packed = {}
    for key, panel in campaigns.items():
        if not required.issubset(panel):
            raise ValueError('Missing comparison')
        if not panel['G'].get('roster_digest') or any(
                s['extra'] or s['N'] != panel['G']['N'] or s['positives'] != panel['G']['positives']
                or s['negatives'] != panel['G']['negatives'] or s.get('roster_digest') != panel['G']['roster_digest']
                for s in (panel[k] for k in arms)):
            raise ValueError('Incompatible populations')
        packed[key] = [(s['positives'], s['negatives'], s['U'], s['true_positive'], s['true_negative'],
                        s['asserted'], s['unverified_positive']) for s in (panel[a] for a in arms)]

    def difference(sample):
        bounds = {}
        for arm, counts in zip(arms, zip(*sample)):
            p, d, u, hits, tn, issued, missing = map(sum, zip(*counts))
            if not p or target == 'health' and not d:
                return None
            if target == 'health':
                bounds[arm] = ((hits/(p+u) + tn/(d+u))/2,
                               ((hits+u)/(p+u) + (tn+u)/(d+u))/2)
            elif issued:
                low = 2*hits / (issued+p+u)
                denominator = (hits+missing)*(p+u) + (hits+u)*issued
                upper = 2*(hits+missing)*(hits+u)/denominator if denominator else 0
                bounds[arm] = low, upper
            else:
                bounds[arm] = 0, 0
        combined = bounds.pop('G')
        return contrast(combined, list(bounds.values()))

    result = uncertainty(packed, difference, adverse=-1)
    result['advantage'] = (result['point'] is not None and result['point'] >= .05 and result['interval'][0] >= .05)
    return result


def study_limits(campaigns):
    limits = set()
    if not population(campaigns)['schedule_complete']:
        limits.add('campaigns')
    required = {'G', 'I', 'N', 'N+K', 'conventional', 'grant-use', 'retained', 'no-declarations',
                'strict', 'no-owner', 'unknown', 'negative', 'healthy', 'unhealthy', 'all-pairs'}
    required.update(f'G-{source}' for source in 'IPKNMLQ')
    objectives = {f'{c}/client' for c in CLASSES}
    objectives.update(f'{c}/{target}' for c in ('direct', 'checkout') for target in ('inserted', 'unique'))
    for run in campaigns:
        arms = run.get('arms', {})
        mandatory = required | ({'G-Hubble', 'G-VNet'} if run.get('both_networks') else set())
        if not mandatory.issubset(arms) or not any(k.startswith('constant/') for k in arms):
            limits.add('arms')
        combined = arms.get('G', {})
        if not combined.get('linkage_valid') or combined.get('absent_targets'):
            limits.add('coverage')
        for cut in ('first', 'deadline'):
            a = combined.get(cut, {})
            if any(a.get(t, {}).get('N') != n for t, n in [
                ('objective', 16200), ('latency', 16200), ('receiver', 27000),
                ('accepted', 10800), ('unique', 10800), ('health', 1260), ('quality', 1260)
            ]):
                limits.add('coverage')
            if any(s['N'] <= 0 or s['K']*100 < 98*s['N'] for s in a.values()):
                limits.add('coverage')
            for other in arms.values():
                b = other.get(cut, {})
                if (not b or a.keys() != b.keys() or not other.get('roster_digest') or
                        other['roster_digest'] != combined.get('roster_digest') or
                        any(a[t][k] != b[t][k] for t in a for k in ('N', 'K', 'U'))):
                    limits.add('arms')
            for block in BLOCKS:
                treatment = combined.get('strata', {}).get(f'treatment/{block}', {}).get(cut, {})
                if treatment.get('objective', {}).get('N') != 450:
                    limits.add('treatments')
        if not objectives.issubset(run.get('overhead', {})):
            limits.add('overhead')
        if not {'health', 'feed', 'generation'}.issubset(run.get('transitions', {})):
            limits.add('transitions')
        if not {'workload', 'inference', 'evaluation'}.issubset(run.get('freeze', {})):
            limits.add('freeze')
        if not run.get('lineage') or run['lineage'].get('broken') != 0:
            limits.add('lineage')
        if not run.get('calibration'):
            limits.add('calibration')
        if not {'received', 'health'}.issubset(run.get('comparison', {})):
            limits.add('comparison')
    for cut in ('first', 'deadline'):
        reports = [c.get('arms', {}).get('G', {}).get(cut, {}) for c in campaigns]
        for target, roles in [('receiver', {'front', 'product', 'order'}), ('consumer', {'consumer'})]:
            values = [r[target] for r in reports if 'roles' in r.get(target, {})]
            if len(values) != 30 or not receiver_support(values, roles)['sufficient']:
                limits.add('receivers')
        for target in ('received', 'transport', 'receiver', 'accepted', 'delivered', 'inserted',
                       'settled', 'health', 'objective', 'completed', 'unique'):
            for sign in ('positives', 'negatives'):
                if sum(r.get(target, {}).get(sign, 0) for r in reports) < 30:
                    limits.add('variation')
    return sorted(limits)
