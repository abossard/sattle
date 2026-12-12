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


def histories():
    # Classify observed existence, not an application outcome. Census concerns current facts.
    changes = (("f", 1, True), ("f", 1, None), ("f", 2, None), ("g", 1, True),
               ("g", 2, None), ("coverage", 1, "complete"), ("coverage", 2, "gap"))
    classes = set()
    cuts = revisions = 0
    for history in permutations(changes):
        live, last = {}, classify({})
        for n, row in enumerate(history, 1):
            maintain(live, *row)
            maintain(live, *row)  # duplicate delivery is a no-op
            assert live == reduce_prefix(history[:n])
            answer = classify(live)
            cuts += 1
            classes.add(answer[0])
            revisions += last[0] == "yes" == answer[0] and last[1] != answer[1]
            last = answer
        assert last == ("unknown", None)
    assert classes == {"yes", "no", "unknown", "conflict"} and revisions > 0
    print(cuts, "prefixes,", revisions, "positive support-only changes")


def policies():
    # Window closes at 10,20,30. First activation is window one in these cases.
    # threshold 2 since 0, threshold 1 since 10. A second consecutive failure alarms.
    # Full recomputation uses a distinct closed form over adjacent windows.
    def replay(readings, rules, start=0, prior=0):
        out = []
        for i in range(start, len(readings)):
            close = (i + 1) * 10
            _, threshold = max(r for r in rules if r[0] < close)
            prior = min(2, prior+1) if readings[i] >= threshold else 0
            out.append(prior)
        return out

    initial, changed = [(0, 2)], [(0, 2), (10, 1)]
    for original in product(range(3), repeat=3):
        seed = replay(original, initial)
        for amended in product(range(3), repeat=3):
            # A backdated rule and a possible sample correction. Reopen from the first affected index.
            start = 0 if original[0] != amended[0] else 1
            repaired = seed[:start]+replay(amended, changed, start, seed[start-1] if start else 0)
            bad = [v >= t for v, t in zip(amended, (2, 1, 1), strict=True)]
            expected = [int(bad[i])+int(i > 0 and bad[i] and bad[i-1]) for i in range(3)]
            assert repaired == expected == replay(amended, changed)
    assert replay((2, 1, 0), initial) == [1, 0, 0]
    assert replay((2, 1, 0), changed) == [1, 2, 0]
    assert replay((0, 1, 0), changed) == [0, 1, 0]
    print("729 policy corrections, stale seed counterexample and strict start boundary")


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Run without -O")
    histories()
    policies()
