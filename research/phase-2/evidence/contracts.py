"""Finite mathematical checks only. No engine types, digests or reference evaluator."""
from itertools import permutations, product


def reduce_prefix(receipts):
    """Scoped keys in one authoritative version order, None is a tombstone."""
    return {k: (v, frozenset(x for key, ver, x in receipts if (key, ver) == (k, v)))
            for k in {key for key, _, _ in receipts}
            for v in [max(ver for key, ver, _ in receipts if key == k)]}


def maintain(live, k, v, x):
    if k not in live or live[k][0] < v:
        live[k] = v, {x}
    elif live[k][0] == v:
        live[k][1].add(x)


def classify(live):
    # Two positive receipts suffice independently. A gap only blocks a negative.
    supports = frozenset((k, v) for k, (v, values) in live.items()
                         if k in ("f", "g") and values == {True})
    if supports:
        return "yes", supports
    if any(len(values) > 1 for _, values in live.values()):
        return "conflict", None
    if live.get("coverage", (0, {}))[1] == {"complete"}:
        return "no", frozenset((k, v) for k, (v, _) in live.items())
    return "unknown", None


def possible(live):
    # Each possible state uses one value from each set.
    # With a gap, one more observation is possible.
    f = live.get("f", (0, {None}))[1]
    g = live.get("g", (0, {None}))[1]
    coverage = live.get("coverage", (0, {"gap"}))[1]
    repairs = list(product(f, g, coverage))
    outcomes = {any((a, b, hidden)) for a, b, report in repairs
                for hidden in ([False] if report == "complete" else [False, True])}
    if outcomes == {True}:
        return "yes"
    if outcomes == {False}:
        return "no"
    return "conflict" if len(repairs) > 1 else "unknown"


def histories(changes):
    classes = set()
    cuts = revisions = disputes = 0
    for history in permutations(changes):
        live, last = {}, classify({})
        for n, row in enumerate(history, 1):
            maintain(live, *row)
            maintain(live, *row)
            assert live == reduce_prefix(history[:n])
            answer = classify(live)
            assert answer[0] == possible(live)
            cuts += 1
            classes.add(answer[0])
            disputes += len(live.get("coverage", (0, set()))[1]) > 1
            revisions += last[0] == "yes" == answer[0] and last[1] != answer[1]
            last = answer
        assert last == ("unknown", None)
    assert classes == {"yes", "no", "unknown", "conflict"}
    print(cuts, "cuts,", revisions, "changes to support only,", disputes, "cuts with a coverage conflict")
    return cuts, revisions, disputes


def coverage_conflict():
    changes = (("f", 1, True), ("f", 1, None), ("f", 2, None), ("g", 1, True),
               ("g", 2, None), ("coverage", 1, "complete"), ("coverage", 2, "gap"))
    assert histories(changes) == (35280, 1008, 0)
    disputed = {"coverage": (1, {"gap", "complete"})}
    assert possible(disputed) == classify(disputed)[0] == "conflict"
    supported = {**disputed, "g": (1, {True})}
    assert possible(supported) == classify(supported)[0] == "yes"
    cuts, changes_only, disputes = histories(changes + (("coverage", 1, "gap"),))
    assert (cuts, changes_only, disputes) == (40320 * 8, 8064, 30240)


def partial_order():
    # A and B have no specified sequence. C replaces A. D replaces B and C.
    # The input specification includes the full set of previous versions.
    past = {"A": set(), "B": set(), "C": {"A"}, "D": {"A", "B", "C"}}
    rows = (("A", True), ("B", None), ("C", True), ("C", None), ("D", True))
    cuts = 0
    for history in permutations(rows):
        active = set()
        for n, (v, value) in enumerate(history, 1):
            for _ in range(2):
                if not any(v in past[w] for w, _ in active):
                    active = {(w, x) for w, x in active if w not in past[v]}
                    active.add((v, value))
            # Recalculate from all inputs at this cut.
            removed = set().union(*(past[w] for w, _ in history[:n]))
            assert active == {(w, x) for w, x in history[:n] if w not in removed}
            if set(history[:n]) == set(rows[:4]):
                assert active == {("B", None), ("C", True), ("C", None)}
            cuts += 1
        assert active == {("D", True)}
    assert cuts == 600
    print(cuts, "cuts with a partial order")


def replay(readings, rules, start=0, prior=None):
    # The first observation with one applicable threshold starts the fold.
    out = []
    for i in range(start, len(readings)):
        close = (i + 1) * 10
        latest = max((since for since, _ in rules if since < close), default=None)
        levels = {level for since, level in rules if since == latest}
        status = "missing" if not levels else "conflict" if len(levels) > 1 else "defined"
        if status == "defined" and readings[i] is not None:
            threshold, = levels
            prior = min(2, (prior or 0)+1) if readings[i] >= threshold else 0
        out.append((prior, status))
    return out


def policies():
    def counts(*args):
        return [state for state, _ in replay(*args)]

    # No state before the first applicable policy. A conflict keeps the previous state.
    assert replay([1], []) == [(None, "missing")]
    assert replay([1, None, 2], [(10, 1)]) == [(None, "missing"), (None, "defined"), (1, "defined")]
    assert replay([1, 2], [(0, 1), (0, 3), (10, 2)]) == [(None, "conflict"), (1, "defined")]
    initial, changed = [(0, 2)], [(0, 2), (10, 1)]
    for original in product(range(3), repeat=3):
        seed = counts(original, initial)
        for amended in product(range(3), repeat=3):
            start = 0 if original[0] != amended[0] else 1
            repaired = seed[:start]+counts(amended, changed, start, seed[start-1] if start else None)
            bad = [v >= t for v, t in zip(amended, (2, 1, 1), strict=True)]
            expected = [int(bad[i])+int(i > 0 and bad[i] and bad[i-1]) for i in range(3)]
            assert repaired == expected == counts(amended, changed)
    assert counts((2, 1, 0), initial) == [1, 0, 0]
    assert counts((2, 1, 0), changed) == [1, 2, 0]
    assert counts((0, 1, 0), changed) == [0, 1, 0]
    for tied in permutations([(0, 2), (10, 1), (10, 3)]):
        assert replay((2, 1, 3), tied) == [(1, "defined"), (1, "conflict"), (1, "conflict")]
    assert counts((2, 1, 3), changed+[(10, 1)]) == [1, 2, 2]
    assert replay((2, 1, 3), changed+[(10, 3), (20, 1)]) == [(1, "defined"), (1, "conflict"), (2, "defined")]
    print("729 policy corrections and controls for start time, gaps and conflicts passed")


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Run without -O")
    coverage_conflict()
    partial_order()
    policies()
