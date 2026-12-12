"""Get one public collector record. Make a separate file for each control test."""

import json
import shutil
import subprocess
import sys
from hashlib import sha256
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
LAB = ROOT / "lab/collector"
SOURCE = LAB / "recordings/app-metrics.ndjson"
RULES = HERE / "definitions"


def collect(work):
    # Use a new output file. The collector uses previous output as its state.
    out = work / "all.ndjson"
    if out.exists():
        raise FileExistsError(out)
    subprocess.run([sys.executable, "-B", LAB / "collect.py", "--streams", LAB / "streams.json",
                    "--replay", LAB / "recordings", "--out", out], check=True)
    data = out.read_bytes()
    assert sha256(data).hexdigest() == "64690e6293db9e371212f00c7893225f90cd3e0df1c13006912786c131fe6e44"
    lines = [s for s in data.splitlines(True) if json.loads(s)["key"].startswith("app-metrics/")]
    assert len(lines) == 48
    assert sha256(b"".join(lines)).hexdigest() == "0e795c90da0074142ffb127e7d9873d26bc6f817cb50740f47be77546f908ce7"
    first = lines[0]
    assert sha256(first).hexdigest() == "16ec81de0255eebe4df893a991dec6c7a20e9dcbc3ee3ac72a117a81b818dcb1"
    poll, second = map(json.loads, SOURCE.read_bytes().splitlines())
    unique = {}
    for response, start, stop, count in [(poll, 3338, 3348, 40), (second, 3344, 3350, 8)]:
        events = response["response"]
        assert [x["meta"]["sequenceNumber"] for x in events] == list(range(start, stop))
        assert all(x["meta"]["partitionId"] == "0" for x in events)
        assert sum(json.loads(line)["capturedAt"] == response["capturedAt"] for line in lines) == count
        for item in events:
            records = item["payload"]["records"]
            assert len(records) == 4
            for index, value in enumerate(records):
                identity = item["key"], index
                content = item["meta"]["enqueuedTimeUtc"], value
                assert unique.setdefault(identity, content) == content
    assert len(unique) == 48
    event = poll["response"][0]
    record = event["payload"]["records"][0]
    assert event["key"] == "eventhub:metrics/0/3338"
    row = json.loads(first)
    assert row["capturedAt"] == poll["capturedAt"]
    assert row["source"] == "records:MetricRow" and row["key"] == row["payload"]["key"]
    assert row["meta"]["position"] == "2026-11-25T09:45:27.765000Z"
    assert record["timeGrain"] == "PT1M" and record["time"] == "2026-11-25T09:39:00.0000000Z"
    assert row["payload"]["values"] == {
        "resourceId": record["resourceId"].lower(), "metric": record["metricName"],
        "grain": 60, "at": "2026-11-25T09:39:00.000000Z",
        **{k: record[k] for k in ("minimum", "maximum", "average", "total", "count")},
    }
    return first


def encode(row):
    return (json.dumps(row, separators=(",", ":")) + "\n").encode()


def prepare(work):
    first = collect(work)
    row = json.loads(first)

    def stamp(minute):
        return f"2026-11-25T10:{minute:02}:00Z"

    def control(minute, payload):
        return encode({"v": 1, "source": row["source"], "key": f"control/{minute}",
                       "capturedAt": stamp(minute) if minute else row["capturedAt"], "payload": payload})

    delete = {"key": row["payload"]["key"], "deleted": True}
    loss = {"lost": 1, "time": row["payload"]["values"]["at"], "reason": "sourceLoss"}
    cases = {
        "base": [first], "equal": [first], "above": [first],
        "limit": [encode(dict(row, capturedAt=stamp(5)))],
        "late": [encode(dict(row, capturedAt=stamp(6)))],
        "withdraw": [first, control(2, delete)],
        "late_delete": [first, control(6, delete), control(10, {})],
        "expiry": [first, control(9, {}), control(10, {})],
        "lost": [control(0, loss)], "marked": [first, control(2, loss)],
    }
    for name, rows in cases.items():
        case = work / name
        (case / "capture").mkdir(parents=True)
        (case / "capture/rows.ndjson").write_bytes(b"".join(rows))
        shutil.copytree(RULES, case / "definitions")
        if name in ("equal", "above"):
            policy = case / "definitions/minute.policy.gkql.json"
            text = policy.read_text()
            assert text.count("1200000.0") == 1
            policy.write_text(text.replace("1200000.0", "1200634.0" if name == "equal" else "1200635.0"))
    return cases


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Enable Python assertions.")
    prepare(Path(sys.argv[1]))
