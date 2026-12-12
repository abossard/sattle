"""Adversarial unit tests for the registration, not results from a deployment."""
from math import ceil, inf
from fractions import Fraction


def ratio(n, d):
    return Fraction(n, d) if d else None


# Slots are fixed by the evaluator. None truth means missing, False is a
# certified negative, a string is the one true receiver. Omission abstains.
def score(truth, predictions):
    if not truth:
        raise ValueError("empty roster")
    if len(dict(predictions)) != len(predictions):
        raise ValueError("duplicate prediction")
    claims = dict(predictions)
    if any(v is not False and (not isinstance(v, str) or not v) for v in claims.values()):
        raise ValueError("malformed prediction")
    n = len(truth)
    missing = sum(v is None for v in truth.values())
    positives = sum(bool(v) for v in truth.values())
    negatives = n - missing - positives
    extra = len(claims.keys() - truth.keys())
    supplied = sum(v is not None and k in claims for k, v in truth.items())
    hits = sum(bool(v) and claims.get(k) == v for k, v in truth.items())
    wrong = sum(bool(v) and bool(claims.get(k)) and v != claims[k] for k, v in truth.items())
    issued = sum(bool(v) for v in claims.values())
    fp = sum(v is False and bool(claims.get(k)) for k, v in truth.items())
    return dict(precision=ratio(hits, issued), recall=ratio(hits, positives + missing),
                coverage=ratio(supplied, n), unknown=n-len(truth.keys() & claims.keys()),
                wrong=wrong, missing=missing, extra=extra,
                false_alarm=ratio(fp+missing, negatives+missing))


def passes(s):
    return (not s['extra'] and s['precision'] is not None and s['precision'] >= Fraction(95, 100)
            and s['recall'] is not None and s['recall'] >= Fraction(9, 10)
            and s['coverage'] >= Fraction(9, 10) and s['false_alarm'] is not None
            and s['false_alarm'] <= Fraction(5, 100))


def require(test, reason):
    if not test:
        raise AssertionError(reason)


truth = {0: 'A', 1: 'A', 2: 'A', 3: 'B', 4: False}
cases = {'perfect': list(truth.items()), 'abstain': [], 'negative': [(i, False) for i in truth],
         'constant': [(i, 'A') for i in truth], 'selective': [(0, 'A')],
         'swapped': [(0, 'B'), (1, 'A'), (2, 'A'), (3, 'A'), (4, False)],
         'extra': list(truth.items()) + [(9, 'A')]}
for name, claims in cases.items():
    s = score(truth, claims)
    require(passes(s) == (name == 'perfect'), name)
    print(name, 'P', s['precision'], 'R', s['recall'], 'coverage', s['coverage'], 'wrong', s['wrong'])
require(score(truth, cases['swapped'])['wrong'] == 2, 'same receiver set, different episodes')
require(score(truth, cases['selective'])['precision'] == 1, 'selection trap')
require(score(truth, [])['coverage'] == 0, 'abstention')
lost = score(dict(truth, **{'lost': None}), cases['perfect'] + [('lost', 'A')])
require(lost['missing'] == 1 and lost['recall'] == Fraction(4, 5)
        and lost['coverage'] == Fraction(5, 6) and not passes(lost), 'missing truth')
try:
    score(truth, [(0, 'A'), (0, 'B')])
except ValueError:
    pass
else:
    raise AssertionError('multiple guesses')


def rank(values, p):
    return sorted(values)[ceil(len(values)*p)-1]


lags = [2]*19 + [inf]
require(rank(lags, Fraction(95, 100)) == 2 and max(lags) == inf, 'p95 hides one miss')
require((98/100 < .99 <= 99/100), 'ambiguous health threshold')
require(sum([0, 100])/2 == sum([50, 50])/2 and
        rank([0, 100], .95) != rank([50, 50], .95), 'mean hides tail')
print('missing truth, duplicate guess, lag miss, health boundary and equal-mean controls passed')


# Pooled precision can hide complete failure for a less frequent receiver.
def receiver_floor(labels, guesses):
    guesses = dict(guesses)
    actors = {a for a in labels.values() if a}
    return min(Fraction(sum(guesses.get(k) == a for k, v in labels.items() if v == a),
                        sum(v == a for v in labels.values())) for a in actors)


skew = dict(enumerate(['A']*95 + ['B']*5 + [False]*100))
one = [(k, 'A' if k < 100 else False) for k in skew]
require(passes(score(skew, one)), 'pooled-only control should be fooled')
require(receiver_floor(skew, one) == 0, 'minority receiver failure')
balanced = dict(enumerate(['A', 'B']*50 + [False]*100))
require(receiver_floor(balanced, one) == 0 and not passes(score(balanced, one)), 'alternate receiver')
require(receiver_floor(balanced, balanced.items()) == 1, 'perfect alternate receiver')

# 100 known positives, 98 negatives, 2 missing. Compare against an adverse
# *upper* bound for the comparator, not a second lower bound.
panel = dict(enumerate(['A']*100 + [False]*98 + [None]*2))
g = [(i, 'A' if i < 99 else False) for i in panel]
baseline = [(i, 'A' if i < 93 or i >= 198 else False) for i in panel]
lower_g = score(panel, g)['recall']
naive = lower_g - score(panel, baseline)['recall']
safe = lower_g - Fraction(93+2, 100+2)
require(naive == Fraction(6, 102) and safe == Fraction(4, 102), 'incorrect paired bound')
for a in [False, 'A']:
    for b in [False, 'A']:
        full = {**panel, 198: a, 199: b}
        require(score(full, g)['recall'] - score(full, baseline)['recall'] >= safe, 'unsafe contrast')
require(safe < Fraction(1, 20) <= naive, 'spurious comparative pass')
print('pooled-only trap caught, minority recall 0, paired gain floor', safe, 'instead of', naive)
