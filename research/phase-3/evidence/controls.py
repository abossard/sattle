"""Make control inputs in memory. Keep the public recording unchanged."""

from contextlib import redirect_stderr
from copy import deepcopy
from hashlib import sha256
from io import StringIO
import json
from pathlib import Path
import sys

LAB = Path(__file__).resolve().parents[3] / "lab/collector"
sys.path.insert(0, str(LAB))
try:
    import collect
finally:
    sys.path.pop(0)


def prepare_controls(work: Path) -> dict[str, list[bytes]]:
    """Return one list of envelopes per test. The caller writes the files in work."""
    raw = (LAB / "recordings/app-metrics.ndjson").read_bytes().splitlines(True)[0]
    assert sha256(raw).hexdigest() == "bcb8821f5587e16efef69a54cc8c06b378dc26d39f0451bbf9cfbb3bb142bf90"
    poll = json.loads(raw)
    streams = json.loads((LAB / "streams.json").read_text())
    stream, = (s for s in streams if s["name"] == poll["stream"])
    captured = poll["capturedAt"]
    event = poll["response"][:1]
    assert event[0]["key"] == "eventhub:metrics/0/3338"

    def encode(row):
        return (collect.compact(row) + "\n").encode()

    def stamp(minute):
        return f"2026-11-25T10:{minute:02}:00Z"

    # The full poll moves the cursor past the first event by more than 300 s.
    # Use only that event for the controls to keep its position in the overlap.
    empty = collect.Cursor(None, {})
    full, end = collect.poll(stream, empty, captured, poll["response"])
    group, cursor = collect.poll(stream, empty, captured, event)
    assert len(group) == 4 and group == full[:4]
    assert end.last - cursor.last > collect.setting(stream, "overlap")
    original = group[0]
    first = encode(original)
    assert sha256(first).hexdigest() == "16ec81de0255eebe4df893a991dec6c7a20e9dcbc3ee3ac72a117a81b818dcb1"
    key = original["key"]
    assert key == original["payload"]["key"] and key in cursor.seen

    def change(**fields):
        test = deepcopy(event)
        test[0]["payload"]["records"][0].update(fields)
        return test

    revised = change(total=2000000, count=2, minimum=1000000, maximum=1000000, average=1000000)

    # After the full poll all four positions are outside the overlap.
    # The collector gives a heartbeat and keeps its cursor. The correction is lost.
    diagnostic = StringIO()
    with redirect_stderr(diagnostic):
        (heartbeat,), retained = collect.poll(stream, end, stamp(2), revised)
    assert diagnostic.getvalue() == "azure-monitor-hub:app-metrics: outside overlap: 4\n"
    assert heartbeat == collect.heartbeat(stream, stamp(2)) and retained == end

    def revision(at):
        (row,), after = collect.poll(stream, cursor, at, revised)
        assert row["key"] == row["payload"]["key"] == key and row["meta"] == original["meta"]
        assert after.last == cursor.last and after.seen[key] != cursor.seen[key]
        return encode(row), after

    correction, after = revision(stamp(2))
    (restored,), _ = collect.poll(stream, after, stamp(3), event)
    assert restored == dict(original, capturedAt=stamp(3))
    late, _ = revision(stamp(6))
    conflict, _ = revision(captured)

    # The collector gives a heartbeat for unchanged data. Repeat delivery after collection.
    (unchanged,), _ = collect.poll(stream, cursor, stamp(1), event)
    assert unchanged == collect.heartbeat(stream, stamp(1))
    duplicate = encode(dict(original, capturedAt=stamp(1)))

    # Change one field at a time to test the two conditions of oneMinute.
    zero, _ = collect.poll(stream, empty, captured, change(count=0))
    grain, _ = collect.poll(stream, empty, captured, change(timeGrain="PT2M"))
    assert zero[0]["key"] == key and zero[0]["payload"]["values"]["count"] == 0
    assert grain[0]["key"] != key and grain[0]["payload"]["values"]["grain"] == 120

    def delete(minute):
        return encode({"v": 1, "source": original["source"], "key": f"control/{minute}",
                       "capturedAt": stamp(minute), "payload": {"key": key, "deleted": True}})

    return {
        "revision": [first, correction, encode(restored)],
        "late_revision": [first, late, delete(7)],
        "duplicate": [first, duplicate, delete(2)],
        "conflict": [first, conflict],
        "group": [*map(encode, group), delete(2), encode(collect.heartbeat(stream, stamp(10)))],
        "zero": [encode(zero[0])],
        "grain": [encode(grain[0])],
    }
