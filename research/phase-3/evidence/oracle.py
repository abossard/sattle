"""Calculate both sets of expected graphs from one recorded metric.

Use one stream and one key per test. All changes refer to the same record.
Use chronological input. Examine conflicting values in a separate test. Each loss marker gives one loss
for the event minute. The absence of a marker cannot show full coverage.
"""

import argparse
import json
from datetime import datetime, timedelta
from fractions import Fraction
from hashlib import sha256
from pathlib import Path


SOURCE = Path(__file__).resolve().parents[3] / "lab/collector/recordings/app-metrics.ndjson"
SHA256 = "e7599ac86e99de4e75ea2fd8633191700d5b9d1a0584b65b9cb0be853d702313"
MINUTE = timedelta(minutes=1)
THRESHOLD = 1_200_000


def utc(value):
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def text(time, precision="seconds"):
    return time.isoformat(timespec=precision).replace("+00:00", "Z")


def source(index=0):
    data = SOURCE.read_bytes()
    if sha256(data).hexdigest() != SHA256:
        raise ValueError("The source file changed.")
    poll = json.loads(data.splitlines()[0])
    record = poll["response"][0]["payload"]["records"][index]
    if record["metricName"] != "UsageNanoCores" or record["timeGrain"] != "PT1M":
        raise ValueError("Check the metric and the time interval.")
    return record, utc(poll["capturedAt"])


def frontier(capture):
    return capture.replace(second=0, microsecond=0) - MINUTE


def cut(record, inputs, threshold, *, evidence=False):
    # Use all inputs through this cut. Do not use the previous graphs.
    if not inputs:
        raise ValueError("Supply at least one input.")
    event = utc(record["time"])
    resource = record["resourceId"].lower()
    name = record["metricName"]
    fields = [resource, name, text(event, "microseconds"), MINUTE.total_seconds()]
    key = "app-metrics/" + json.dumps(fields, separators=(",", ":"))

    current = {}
    received = {}
    late_rows = lost = 0
    previous = inputs[0][1]
    for op, capture in inputs:
        if capture < previous:
            raise ValueError("Capture time decreased.")
        previous = capture
        if op == "heartbeat":
            continue
        if op == "loss":
            lost += 1
            continue
        if op not in ("add", "delete"):
            raise ValueError("Unknown operation.")
        if received.get(key) == (capture, "delete" if op == "add" else "add"):
            raise ValueError("Examine the conflict separately.")
        prior = received.get(key, (None, "delete"))[1]
        received[key] = capture, op
        if op == prior:
            continue
        if frontier(capture) > event + 25 * MINUTE:
            late_rows += 1
            if not evidence:
                continue
        if op == "add":
            current[key] = record
        else:
            current.pop(key, None)

    now = frontier(inputs[-1][1])
    master = {"entities": {}, "relationships": []}
    health = {"entities": {}, "relationships": []}
    state = "Unknown"
    if key in current and now < event + 30 * MINUTE:
        reading = current[key]
        master["entities"]["Resource"] = {"name": resource}
        master["entities"]["Reading"] = {
            "name": name, "at": text(event), "total": reading["total"], "count": reading["count"],
            "receiptKey": key,
        }
        master["relationships"].append(["Reports", "Resource", "Reading"])

        mean = Fraction(reading["total"], reading["count"])
        state = "Unhealthy" if mean >= threshold else "Healthy"
        number = mean.numerator if mean.denominator == 1 else float(mean)
        if number != mean:
            raise ValueError("The conversion of the mean would change its value.")
        health["entities"]["Signal"] = {
            "name": name, "mean": number, "threshold": threshold, "state": state,
        }
    result = {
        "frontier": text(now),
        "lateRows": late_rows,
        "lost": lost,
        "state": state, "master": master, "health": health,
    }
    if evidence:
        result["gap"] = {"master": lost > 0, "health": lost > 0}
    return result


def expected(*, evidence=False):
    record, capture = source()
    original = ("add", capture)

    def at(minute):
        return capture.replace(hour=10, minute=minute, second=0, microsecond=0)

    cases = {
        "base": (THRESHOLD, [original]),
        "equal": (1_200_634, [original]),
        "above": (1_200_635, [original]),
        "limit": (THRESHOLD, [("add", at(5))]),
        "late": (THRESHOLD, [("add", at(6))]),
        "withdraw": (THRESHOLD, [original, ("delete", at(2))]),
        "late_delete": (THRESHOLD, [original, ("delete", at(6)), ("heartbeat", at(10))]),
        "expiry": (THRESHOLD, [original, ("heartbeat", at(9)), ("heartbeat", at(10))]),
        "lost": (THRESHOLD, [("loss", capture)]),
        "marked": (THRESHOLD, [original, ("loss", at(2))]),
    }
    return {
        case: [cut(record, inputs[:end], threshold, evidence=evidence)
               for end in range(1, len(inputs) + 1)]
        for case, (threshold, inputs) in cases.items()
    }


def self_test():
    record, capture = source()
    third, poll = source(2)
    add = ("add", capture)
    copy = ("add", capture + timedelta(seconds=1))
    delete = ("delete", capture + timedelta(seconds=2))
    for evidence in (False, True):
        def check(*inputs):
            return cut(record, inputs, THRESHOLD, evidence=evidence)

        if check(add, copy, delete) != check(("heartbeat", capture)):
            raise AssertionError("The withdrawal must remove both copies.")
        if check(("delete", capture), copy) != check(add):
            raise AssertionError("A withdrawal cannot remove a subsequent record.")
        try:
            check(copy, add)
        except ValueError:
            pass
        else:
            raise AssertionError("Reject a decrease in capture time in the same minute.")

        result = cut(third, [("add", poll)], 1_233_383, evidence=evidence)
        signal = result["health"]["entities"]["Signal"]
        if signal["mean"] != 1_233_382.5 or signal["state"] != "Healthy":
            raise AssertionError("Check the mean of the third record.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    options = parser.add_mutually_exclusive_group()
    options.add_argument("--evidence", action="store_true", help="Use all valid changes and show gaps.")
    options.add_argument("--self-test", action="store_true", help="Check both sets of rules.")
    args = parser.parse_args()
    if args.self_test:
        self_test()
        print("All test oracle checks passed.")
    else:
        print(json.dumps(expected(evidence=args.evidence), indent=2))
