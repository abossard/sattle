"""Calculate the expected graphs at each cut from one recorded metric."""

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


def source():
    data = SOURCE.read_bytes()
    if sha256(data).hexdigest() != SHA256:
        raise ValueError("The source file changed.")
    poll = json.loads(data.splitlines()[0])
    record = poll["response"][0]["payload"]["records"][0]
    if record["metricName"] != "UsageNanoCores" or record["timeGrain"] != "PT1M":
        raise ValueError("Check the metric and the time interval.")
    return record, utc(poll["capturedAt"])


def frontier(capture):
    return capture.replace(second=0, microsecond=0) - MINUTE


def cut(record, inputs, threshold):
    # Use all inputs through this cut. Do not use the previous graphs.
    event = utc(record["time"])
    now = frontier(inputs[-1][1])
    changes = [(op, time) for op, time in inputs if op in ("add", "delete")]
    admitted = [op for op, time in changes if frontier(time) <= event + 25 * MINUTE]
    active = admitted.count("add") > admitted.count("delete") and now < event + 30 * MINUTE

    master = {"entities": {}, "relationships": []}
    health = {"entities": {}, "relationships": []}
    state = "Unknown"
    if active:
        resource = record["resourceId"].lower()
        name = record["metricName"]
        key = [resource, name, text(event, "microseconds"), MINUTE.total_seconds()]
        master["entities"]["Resource"] = {"name": resource}
        master["entities"]["Reading"] = {
            "name": name, "at": text(event), "total": record["total"], "count": record["count"],
            "receiptKey": "app-metrics/" + json.dumps(key, separators=(",", ":")),
        }
        master["relationships"].append(["Reports", "Resource", "Reading"])

        mean = Fraction(record["total"], record["count"])
        if mean.denominator != 1:
            raise ValueError("The mean must be an integer for this test case.")
        state = "Unhealthy" if mean >= threshold else "Healthy"
        health["entities"]["Signal"] = {
            "name": name, "mean": int(mean), "threshold": threshold, "state": state,
        }
    return {
        "frontier": text(now),
        "lateRows": len(changes) - len(admitted),
        "lost": sum(op == "loss" for op, _ in inputs),
        "state": state, "master": master, "health": health,
    }


def expected():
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
        case: [cut(record, inputs[:end], threshold) for end in range(1, len(inputs) + 1)]
        for case, (threshold, inputs) in cases.items()
    }


if __name__ == "__main__":
    print(json.dumps(expected(), indent=2))
