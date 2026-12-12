"""Check the additional histories from controls.md against patches and snapshots."""

import json
import shutil
import sys
import tempfile
from decimal import Decimal
from pathlib import Path

from check import GRAPHS, apply_patch, compare_snapshot, digest, host, properties, replay
from controls import prepare_controls
from inputs import RULES, SOURCE, encode, prepare

# One entry per envelope. Each entry gives the active readings, the logical
# time, the cumulative number of input rows and the number of late rows.
A = ("A", "09:59", 1, 0)
CASES = {
    "revision": [A, ("R", "10:01", 3, 0), ("A", "10:02", 5, 0)],
    "late_revision": [A, ("A", "10:05", 3, 2), ("A", "10:06", 4, 3)],
    "duplicate": [A, ("A", "10:00", 1, 0), ("", "10:01", 2, 0)],
    "conflict": [A, A],
    "group": [A, ("AB", "09:59", 2, 0), ("ABC", "09:59", 3, 0), ("ABCD", "09:59", 4, 0),
              ("BCD", "10:01", 5, 0), ("BC", "10:09", 5, 0)],
    "zero": [("", "09:59", 1, 0)],
    "grain": [("", "09:59", 1, 0)],
}


def expected():
    native = json.loads(SOURCE.read_bytes().splitlines()[0])["response"][0]["payload"]["records"]
    resource = native[0]["resourceId"].lower()
    readings = {}
    for letter, row in zip("ABCD", native, strict=True):
        assert row["resourceId"].lower() == resource and row["count"] == 2
        at = row["time"].split(".")[0]
        parts = [resource, row["metricName"], at + ".000000Z", 60.0]
        readings[letter] = dict(name=row["metricName"], at=at + "Z", total=row["total"],
                                count=2, receiptKey="app-metrics/" + json.dumps(parts, separators=(",", ":")))
    readings["R"] = dict(readings["A"], total=2000000)
    signals = {k: dict(name="UsageNanoCores", mean=mean, threshold=1200000,
                       state="Healthy" if k == "R" else "Unhealthy")
               for k, mean in zip("ABCR", [1200634, 1225932, Decimal("1233382.5"), 1000000], strict=True)}
    return {"name": resource}, readings, signals


def compare(get, graphs, active, ids):
    resource, readings, signals = expected()
    for g, elements in graphs.items():
        for key, item in elements.items():
            label = item["type"]["value"]
            props = properties(item)
            if label == "Resource":
                assert g == "master" and props == resource
                identity = "resource"
            elif label in ("Reading", "Signal"):
                assert g == ("master" if label == "Reading" else "health")
                values = readings if label == "Reading" else signals
                letter, = [k for k in active if values.get(k) == props]
                identity = label + letter.replace("R", "A")
            else:
                assert g == "master" and label == "Reports" and not props
                continue
            assert ids.setdefault(identity, key) == key
    live = active.replace("R", "A")
    for key, item in graphs["master"].items():
        if item["type"]["value"] == "Reports":
            assert item["source"]["value"] == ids["resource"]
            letter, = [k for k in live if ids["Reading" + k] == item["target"]["value"]]
            assert ids.setdefault("Reports" + letter, key) == key
    assert len(set(ids.values())) == len(ids)
    wanted = {ids["resource"]} if live else set()
    wanted.update(ids[label + k] for k in live for label in ["Reading", "Reports"])
    assert set(graphs["master"]) == wanted
    assert set(graphs["health"]) == {ids["Signal" + k] for k in live if k != "D"}
    for k in live.replace("D", ""):
        reply = get("graphs/health/lineage?element=" + ids["Signal" + k])
        assert [x["element"] for x in reply["sources"]] == [ids["Reading" + k]]


def controls(work):
    histories = prepare_controls(work)
    assert histories.keys() == CASES.keys()
    report, ids = {}, {}
    for case, lines in histories.items():
        print(case, flush=True)
        folder = work / case
        shutil.copytree(RULES, folder / "definitions")
        history = {g: [] for g in GRAPHS}
        prior = ""
        results = []
        for n, (_, (active, clock, rows, late)) in enumerate(zip(lines, CASES[case], strict=True), 1):
            prefix = folder / str(n)
            prefix.mkdir()
            capture = prefix / "rows.ndjson"
            capture.write_bytes(b"".join(lines[:n]))
            rejected = int(case == "conflict" and n == 2)
            state = replay(folder, prefix, n, rejected)
            with host(folder, n) as (get, _):
                info, status = get("space")["input"], get("health")
                assert info["logicalTime"] == f"2026-11-25T{clock}:00Z"
                assert int(info["rows"]) == rows and int(status["counters"]["lateRows"]) == late
                assert status["digest"] == state
                graphs, changed = {}, {}
                for g in GRAPHS:
                    replica = {}
                    compare_snapshot(get, replica, g, 0)
                    patches = get(f"graphs/{g}/patches?after=0", lines=True)
                    old = len(history[g])
                    assert history[g] == patches[:old]
                    change = active != prior if g == "master" else active.replace("D", "") != prior.replace("D", "")
                    assert len(patches) == old + int(change), (case, n, g, len(patches))
                    for rev, patch in enumerate(patches):
                        apply_patch(replica, patch, g, rev)
                        compare_snapshot(get, replica, g, rev + 1)
                    history[g] = patches
                    graphs[g] = replica
                    changed[g] = len(patches[-1]["edits"]) if change else 0
                    if case == "revision" and n > 1:
                        edit, = patches[-1]["edits"]
                        before, after = properties(edit["before"]), properties(edit["after"])
                        fields = {field for field in before if before[field] != after[field]}
                        assert fields == ({"total"} if g == "master" else {"mean", "state"})
                compare(get, graphs, active, ids)
                results.append(dict(time=clock, rows=rows, late=late, rejected=rejected, edits=changed,
                                    readings=active, digest=state))
                prior = active
        report[case] = {"input": digest(capture), "cuts": results}
    return report


def defaults(work):
    run = work / "defaults"
    run.mkdir()
    tests = prepare(run)
    first, delete = map(json.loads, tests["withdraw"])
    delete["capturedAt"] = "2026-11-25T10:00:19.394725Z"
    samples = {"expiry": tests["expiry"][:2], "withdraw": [encode(first), encode(delete)]}
    result = {}
    for name, inputs in samples.items():
        case = run / name
        path = case / "pair"
        path.mkdir()
        (path / "rows.ndjson").write_bytes(b"".join(inputs))
        options = ["--space", "metricTest"]
        if name == "withdraw":
            options.append("--no-flush")
        with host(case, 2, path, options) as (get, _):
            clock = get("space")["input"]["logicalTime"]
            length = 2 if name == "expiry" else 0
            assert clock == ("2026-11-25T10:11:00Z" if length else "2026-11-25T09:59:00Z")
            for g in GRAPHS:
                replica = {}
                patches = get(f"graphs/{g}/patches?after=0", lines=True)
                assert len(patches) == length
                for i, patch in enumerate(patches):
                    apply_patch(replica, patch, g, i)
                assert not replica
            result[name] = dict(clock=clock, patchesPerGraph=length)
        if name == "withdraw":
            with host(case, 2, path) as (get, _):
                for g in GRAPHS:
                    patches = get(f"graphs/{g}/patches?after=0", lines=True)
                    assert len(patches) == 2
                    replica = {}
                    for i, patch in enumerate(patches):
                        apply_patch(replica, patch, g, i)
                    assert not replica
    return result


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Enable Python assertions.")
    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory).resolve()
        output = {"controls": controls(root), "defaults": defaults(root)}
    with Path(sys.argv[1]).open("x") as out:
        print(json.dumps(output, indent=2), file=out)
    print("The seven additional tests and the CLI controls passed.")
