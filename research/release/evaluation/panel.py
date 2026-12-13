from decimal import Decimal
import math
import re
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
        if (not isinstance(pair, dict) or type(pair.get('teardown')) is not bool
                or any(type(pair.get(k)) not in (int,float) or not math.isfinite(pair[k]) or pair[k] < 0
                for k in metrics) or not pair['off_p95'] or max(pair['on_success'], pair['off_success']) > 1):
            return dict(meets_rates=None, missing=True)
        delays.append(float(Decimal(str(pair['on_p95']))/Decimal(str(pair['off_p95'])) - 1))
        drops.append(float(Decimal(str(pair['off_success'])) - Decimal(str(pair['on_success']))))
        costs.append(pair['cost']*60/280)
    if not pairs:
        return dict(meets_rates=None, missing=True)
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


def constants(panel):
    receivers = panel['G'].get('constant_receivers')
    if not receivers or set(receivers) != {k.removeprefix('constant/') for k in panel if k.startswith('constant/')}:
        raise ValueError('Missing or unexpected constant receiver')
    scores = {uid: panel['constant/' + uid] for uid in receivers}
    if any(uid not in s.get('constant_matches', ()) for uid, s in scores.items()):
        raise ValueError('Predictions do not match the constant receiver')
    return scores


def paired_gain(campaigns, target, *, correspondence=None):
    if target not in ('received', 'health') or not campaigns:
        raise ValueError('Invalid comparison')
    if correspondence is not None and (target != 'received' or not isinstance(correspondence, dict)
                                       or correspondence.keys() != campaigns.keys()):
        raise ValueError('Invalid campaign correspondence')
    required = {'G', 'I', 'N', 'N+K'} if target == 'received' else {'G', 'conventional', 'healthy', 'unhealthy'}
    packed, local = {}, {}
    arms = None
    comparison_key = None
    for key, panel in campaigns.items():
        if not required.issubset(panel):
            raise ValueError('Missing comparison')
        selected = {k: panel[k] for k in sorted(required)}
        if target == 'received':
            scores = constants(panel)
            labels = scores
            if correspondence is not None:
                mapping = correspondence[key]
                if (not isinstance(mapping, dict) or mapping.keys() != scores.keys()
                        or any(type(v) is not str or not v.strip() for v in mapping.values())
                        or len(set(mapping.values())) != len(mapping)):
                    raise ValueError('Invalid receiver correspondence')
                labels = {label: scores[uid] for uid, label in mapping.items()}
            selected.update(('constant/' + label, labels[label]) for label in sorted(labels))
        g = panel['G']
        if comparison_key is None:
            comparison_key = g.get('comparison_key')
        if not comparison_key or comparison_key[0] != target or not g.get('roster_digest') or any(
                s['extra'] or s.get('comparison_key') != comparison_key or any(s.get(k) != g.get(k) for k in
                                  ('N', 'K', 'U', 'positives', 'negatives', 'roster_digest', 'constant_receivers'))
                for s in selected.values()):
            raise ValueError('Incompatible populations')
        if target == 'health':
            for arm in ('healthy', 'unhealthy'):
                score = selected[arm]
                if score['issued'] != g['N'] or score['asserted'] != (g['N'] if arm == 'healthy' else 0):
                    raise ValueError('Predictions do not match the constant health state')
        if target == 'received':
            local[key] = contrast(g['f1'], [s['f1'] for s in scores.values()])
            if correspondence is None:
                continue
        if arms is not None and arms != list(selected):
            raise ValueError('Receiver correspondence changed')
        arms = list(selected)
        packed[key] = [(s['positives'], s['negatives'], s['U'], s['true_positive'], s['true_negative'],
                        s['asserted'], s['unverified_positive']) for s in selected.values()]

    rosters = {str(k): arm['G']['roster_digest'] for k, arm in campaigns.items()}
    if len(rosters) != len(campaigns):
        raise ValueError('Ambiguous campaign ID')
    if target == 'received':
        sensitivity = uncertainty(local, lambda xs: None if None in xs else fmean(xs), adverse=-1)
        if correspondence is None:
            return dict(point=None, interval=None, advantage=None, campaign_sensitivity=sensitivity, rosters=rosters)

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
    result['rosters'] = rosters
    if target == 'received':
        result['campaign_sensitivity'] = sensitivity
    result['advantage'] = None if result['point'] is None else min(result['point'], result['interval'][0]) >= .05
    return result


def registered_limits(run, objectives, rosters):
    limits = set()
    frozen = run.get('freeze') or {}
    def pinned(name):
        value = frozen.get(name) if isinstance(frozen, dict) else None
        return type(value) is str and re.fullmatch('[0-9a-f]{64}', value)

    if not all(pinned(k) for k in ('workload', 'inference', 'evaluation')):
        limits.add('freeze')
    calibration = run.get('calibration')
    if (not isinstance(calibration, dict) or calibration.get('version') != 2
            or calibration.get('live_calibration') is not True or 'offline_result' in calibration
            or not pinned('calibration')
            or calibration.get('evidence') != frozen['calibration']
            or 'freeze' in limits or calibration.get('workload') != frozen['workload']):
        limits.add('calibration')
    pairs = run.get('overhead') or {}
    if not isinstance(pairs, dict) or any(overhead([pairs.get(k)]).get('missing') for k in objectives):
        limits.add('overhead')
    for kind in ('health', 'feed', 'generation'):
        data = run['transitions'].get(kind) if isinstance(run.get('transitions'), dict) else None
        reports = data if isinstance(data, list) else [data]
        if not reports or any(not isinstance(r, dict) or r.get('incomplete') is not False
                              or type(r.get('monitored_ns')) is not int or r['monitored_ns'] <= 0
                              or not isinstance(r.get('delays'), list)
                              or type(r.get('alarms')) is not int or r['alarms'] < 0 for r in reports):
            limits.add('transitions')
    for target in ('received', 'health'):
        comparison = run['comparison'].get(target) if isinstance(run.get('comparison'), dict) else None
        for cut in ('first', 'deadline'):
            result = comparison.get(cut) if isinstance(comparison, dict) else None
            expected = rosters[target,cut]
            if (not isinstance(result, dict) or not all(expected.values()) or result.get('rosters') != expected
                    or type(result.get('advantage')) is not bool
                    or not isinstance(result.get('interval'), (tuple, list)) or len(result['interval']) != 2
                    or not all(type(x) in (float, int) and -1 <= x <= 1 for x in (result.get('point'), *result['interval']))
                    or result['interval'][0] > result['interval'][1]):
                limits.add('comparison')
    return limits


def study_limits(campaigns):
    limits = set()
    if not population(campaigns)['schedule_complete']:
        limits.add('campaigns')
    required = {'G', 'I', 'N', 'N+K', 'conventional', 'grant-use', 'retained', 'no-declarations',
                'strict', 'no-owner', 'unknown', 'negative', 'healthy', 'unhealthy', 'all-pairs'}
    required.update(f'G-{source}' for source in 'IPKNMLQ')
    objectives = {f'{c}/client' for c in CLASSES}
    objectives.update(f'{c}/{target}' for c in ('direct', 'checkout') for target in ('inserted', 'unique'))
    rosters = {(t, cut): {str(c['id']): c.get('arms', {}).get('G', {}).get(cut, {}).get(t, {}).get('roster_digest')
                          for c in campaigns} for t in ('received', 'health') for cut in ('first', 'deadline')}
    periods = {'': 180}
    for phase, minutes in [('steady', 5), ('treatment', 5), ('recovery', 10)]:
        periods['phase/' + phase] = minutes * len(BLOCKS)
        for block in BLOCKS:
            periods['block/' + block] = 20
            periods[phase + '/' + block] = minutes
    rates = {'': dict(objective=90, completed=90, latency=90, receiver=150, accepted=60, delivered=60,
                      inserted=60, settled=60, unique=60, quality=7, health=7)}
    for name in CLASSES:
        counts = dict(objective=30, completed=30, latency=30, receiver=30 if name == 'direct' else 60,
                      quality=1, health=1)
        if name != 'product':
            counts.update(accepted=30, delivered=30, inserted=30, settled=30, unique=30, quality=3, health=3)
        rates['class/' + name] = counts
    rates.update({key: dict(quality=1, health=1) for key in objectives})
    for run in campaigns:
        arms = run.get('arms', {})
        mandatory = required | ({'G-Hubble', 'G-VNet'} if run.get('both_networks') else set())
        if not mandatory.issubset(arms) or not any(k.startswith('constant/') for k in arms):
            limits.add('arms')
        combined = arms.get('G', {})
        if not combined.get('linkage_valid') or combined.get('absent_targets') != []:
            limits.add('coverage')
        groups = combined.get('strata', {})
        if any(not arm.get('linkage_valid') or not arm.get('roster_digest') or
               arm['roster_digest'] != combined.get('roster_digest') or arm.get('strata', {}).keys() != groups.keys()
               for arm in arms.values()):
            limits.add('arms')
        for cut in ('first', 'deadline'):
            for group in ['', *groups]:
                reports = {k: (v if not group else v.get('strata', {}).get(group, {})).get(cut, {})
                           for k, v in arms.items()}
                a = reports.get('G', {})
                if not group and any(s['N'] <= 0 or s['K']*100 < 98*s['N'] for s in a.values()):
                    limits.add('coverage')
                if not a or any(b.keys() != a.keys() or any(
                        not a[t].get('roster_digest') or b[t].get('comparison_key') != [t, group or 'all', cut]
                        or any(a[t].get(k) != b[t].get(k) for k in ('N', 'K', 'U', 'roster_digest', 'constant_receivers'))
                        for t in a)
                        for b in reports.values()):
                    limits.add('arms')
                elif 'received' in a:
                    try:
                        constants({k: arm['received'] for k, arm in reports.items()})
                    except ValueError:
                        limits.add('arms')
            for period, minutes in periods.items():
                for name, counts in rates.items():
                    label = '/'.join(x for x in (name, period) if x)
                    rows = (groups.get(label, {}) if label else combined).get(cut, {})
                    if any(rows.get(t, {}).get('N') != n * minutes for t, n in counts.items()):
                        limits.add('treatments' if period else 'coverage')
        limits.update(registered_limits(run, objectives, rosters))
        if not run.get('lineage') or run['lineage'].get('broken') != 0:
            limits.add('lineage')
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
