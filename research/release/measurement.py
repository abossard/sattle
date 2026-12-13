"""Compare the candidate with the recorded measurement and control inputs."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from copy import deepcopy
from decimal import Decimal
from hashlib import sha256

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
STUDY = HERE.parent / "phase-3/evidence"
sys.path.insert(0, str(STUDY))
from check import CLI, GRAPHS, OPTIONS, RULE, apply_patch, challenge_patches, compare_snapshot, digest, host, replay
from controls import collect
from extra import CASES, expected
from inputs import SOURCE, encode
from oracle import expected as original

BROWSER = {"base", "late", "withdraw", "late_delete", "late_revision", "expiry", "lost", "marked"}


def inputs():
    streams = json.loads((ROOT / "lab/collector/streams.json").read_text())
    poll = json.loads(SOURCE.read_bytes().splitlines()[0])
    stream, = (s for s in streams if s["name"] == poll["stream"])
    empty = collect.Cursor(None, {})
    captured = poll["capturedAt"]
    event = poll["response"][:1]
    assert event[0]["key"] == "eventhub:metrics/0/3338"
    full, high = collect.poll(stream, empty, captured, poll["response"])
    group, low = collect.poll(stream, empty, captured, event)
    assert group == full[:4] and len(group) == 4
    row = group[0]
    key = row["payload"]["key"]
    first = encode(row)

    def stamp(minute):
        return f"2026-11-25T10:{minute:02}:00Z"

    def control(minute, payload):
        return encode({"v": 1, "source": row["source"], "key": f"control/{minute}",
                       "capturedAt": stamp(minute) if minute else captured, "payload": payload})

    def changed(**fields):
        edited = deepcopy(event)
        edited[0]["payload"]["records"][0].update(fields)
        return edited

    revised = changed(total=2000000, minimum=1000000, maximum=1000000, average=1000000)
    gaps, retained = collect.poll(stream, high, stamp(2), revised)
    assert retained == high and gaps and all(x["payload"]["reason"] == "outsideOverlap" for x in gaps)
    assert any(x["payload"]["time"] == row["payload"]["values"]["at"] for x in gaps)
    (correction,), after = collect.poll(stream, low, stamp(2), revised)
    (restore,), _ = collect.poll(stream, after, stamp(3), event)
    (late,), _ = collect.poll(stream, low, stamp(6), revised)
    (conflict,), _ = collect.poll(stream, low, captured, revised)
    (unchanged,), _ = collect.poll(stream, low, stamp(1), event)
    assert unchanged == collect.heartbeat(stream, stamp(1))
    zero, _ = collect.poll(stream, empty, captured, changed(count=0))
    grain, _ = collect.poll(stream, empty, captured, changed(timeGrain="PT2M"))
    delete = {"key": key, "deleted": True}
    loss = {"lost": 1, "time": row["payload"]["values"]["at"], "reason": "sourceLoss"}
    return {
        "base": [first], "equal": [first], "above": [first],
        "limit": [encode(dict(row, capturedAt=stamp(5)))],
        "late": [encode(dict(row, capturedAt=stamp(6)))],
        "withdraw": [first, control(2, delete)],
        "late_delete": [first, control(6, delete), control(10, {})],
        "expiry": [first, control(9, {}), control(10, {})],
        "lost": [control(0, loss)], "marked": [first, control(2, loss)],
        "revision": [first, encode(correction), encode(restore)],
        "late_revision": [first, encode(late), control(7, delete)],
        "duplicate": [first, encode(dict(row, capturedAt=stamp(1))), control(2, delete)],
        "conflict": [first, encode(conflict)],
        "group": [*map(encode, group), control(2, delete), encode(collect.heartbeat(stream, stamp(10)))],
        "zero": [encode(zero[0])], "grain": [encode(grain[0])],
    }


def properties(item):
    result = {}
    for pair in item["properties"]:
        name = pair["property"]["value"]
        field = {"minute.name": "name", "minute.threshold": "threshold", "minute.unit": "unit"}.get(name, name)
        assert field not in result
        assert name == {"name": "minute.name", "threshold": "minute.threshold", "unit": "minute.unit"}.get(field, field)
        kind = ("decimal" if field in {"total", "count", "mean", "threshold", "seconds"}
                else "instant" if field == "at" else "text")
        value = pair["value"]
        assert value["kind"] == kind, pair
        result[field] = Decimal(value["value"]) if kind == "decimal" else value["value"]
    return result


def check_elements(graphs, active, ids, threshold):
    resource, readings, signals = expected()
    for k in active:
        reading = readings[k]
        reading.update(subject=resource["name"], seconds=60)
        if k != "D":
            signal = signals[k]
            assert signal["mean"] * reading["count"] == reading["total"]
            signal.update(reading, unit="nanocores", policy="Test threshold", threshold=threshold,
                          state="Unhealthy" if signal["mean"] >= threshold else "Healthy")
    wanted = {}
    if active:
        wanted["Resource"] = resource
    for k in active:
        suffix = "A" if k == "R" else k
        wanted["Reading" + suffix] = readings[k]
        if k != "D":
            wanted["Signal" + suffix] = signals[k]
    for graph, items in graphs.items():
        for key, item in items.items():
            label = item["type"]["value"]
            if label == "Reports":
                continue
            assert key == item["id"]["value"]
            assert graph == ("health" if label == "Signal" else "master")
            props = properties(item)
            matches = [name for name, values in wanted.items() if name.startswith(label) and props == values]
            assert len(matches) == 1, (label, props, wanted)
            match, = matches
            assert ids.setdefault(match, key) == key
            del wanted[match]
    assert not wanted, wanted
    links = {ids["Reading" + k] for k in active.replace("R", "A")}
    for key, item in graphs["master"].items():
        if item["type"]["value"] == "Reports":
            assert item["source"]["value"] == ids["Resource"] and not properties(item)
            target = item["target"]["value"]
            links.remove(target)
            assert ids.setdefault("Reports" + target, key) == key
    assert not links and len(ids) == len(set(ids.values()))


def expectations():
    cases = {}
    for name, cuts in original(evidence=True).items():
        cases[name] = [("A" if c["master"]["entities"] else "", c["frontier"][11:16],
                        int(name != "lost") + int(name in {"withdraw", "late_delete"} and i > 0),
                        c["lateRows"]) for i, c in enumerate(cuts)]
    cases.update(CASES)
    cases["late_revision"] = [CASES["revision"][0], ("R", "10:05", 3, 2), ("", "10:06", 4, 3)]
    cases["conflict"] = [CASES["revision"][0], ("", "09:59", 2, 0)]
    assert sum(map(len, cases.values())) == 35
    return cases


def check_cut(get, name, n, prior, current, history, ids, state, cause):
    active, clock, rows, late = current
    when = "2026-11-25T" + clock + ":00Z"
    info, status = get("space"), get("health")
    assert info["input"]["logicalTime"] == when and int(info["input"]["rows"]) == rows
    assert status["digest"] == state and int(status["counters"]["lateRows"]) == late
    graphs = {}
    for g in GRAPHS:
        before = history[g]
        patches = get(f"graphs/{g}/patches?after=0", lines=True)
        changed = active != prior if g == "master" else active.replace("D", "") != prior.replace("D", "")
        assert patches[:len(before)] == before and len(patches) == len(before) + int(changed), (name, n, g)
        if changed:
            assert patches[-1]["cause"]["inputs"] == [{"value": cause}], (name, n, g, cause, patches[-1]["cause"])
            assert get(f"graphs/{g}/revisions?after={len(before)}", True) == [
                {"revision": str(len(patches)), "time": when}]
        replica = {}
        compare_snapshot(get, replica, g, 0)
        for rev, patch in enumerate(patches):
            apply_patch(replica, patch, g, rev)
            compare_snapshot(get, replica, g, rev + 1)
        history[g] = patches
        graphs[g] = replica
    threshold = {"equal": 1200634, "above": 1200635}.get(name, 1200000)
    check_elements(graphs, active, ids, threshold)
    evidence = get("evidence")
    assert info["run"] == evidence["run"]
    cut = evidence["cuts"][-1]
    pending = [c["receipt"]["version"] for c in evidence["cuts"] if c.get("receipt", {}).get("lateChange")]
    minutes = {"late_delete": [6], "late_revision": [6, 7]}.get(name, [])[:n - 1]
    assert pending == [f"2026-11-25T10:{minute:02}:00Z" for minute in minutes], (name, n, pending)
    if name == "revision" and n > 1 or name == "late_revision" and n == 2:
        assert cut["input"] == "Group" and cut["sources"] == ["metrics"]
        assert not any(c["input"] == "Advance" and c["logicalTime"] == when for c in evidence["cuts"])
    assert (cut["logicalTime"], int(cut["lateRows"]), int(cut["rows"])) == (when, late, rows)
    assert all(int(cut["revisions"][g]) == len(history[g]) for g in GRAPHS)
    lost = name == "lost" or name == "marked" and n == 2
    if lost:
        assert {w["graph"] for w in cut["partialWindows"]} == set(GRAPHS)
    if name == "conflict" and n == 2:
        assert {(p["graph"], p["windowStart"], p["reason"]) for p in cut["partialWindows"]} == {
            (g, "2026-11-25T09:39:00Z", "recordConflict") for g in GRAPHS}
    if name == "withdraw" and n == 2:
        challenge_patches(history)
    if name in BROWSER and name != "lost":
        earlier = next(c for c in evidence["cuts"] if c["revisions"]["health"] == "1")
        selection = f'&run={info["run"]}&cut={earlier["cut"]}'
        for label in ("Signal", "Reading"):
            graph = "master" if label == "Reading" else "health"
            key = ids[label + "A"]
            response = get(f"graphs/{graph}/lineage?element={key}" + selection)
            assert response["rule"] == RULE[label] and response["cut"] == earlier["cut"]
            assert response["projectionDigest"] and response["run"] == info["run"]
            if label == "Signal":
                assert [s["element"] for s in response["sources"]] == [ids["ReadingA"]]
            else:
                assert response["inputs"] == ["MetricRow"]
                assert [r["key"] for r in response["records"]] == [expected()[1]["A"]["receiptKey"]]
                rev = get(f"graphs/master/lineage/reverse?element={key}" + selection)
                assert [s["element"] for s in rev["partOf"]] == [ids["SignalA"]]


def run(work, pictures):
    cases = inputs()
    prior_inputs = json.loads((STUDY / "results.json").read_text())["versions"]
    prior_inputs.update(json.loads((STUDY / "extra.json").read_text())["controls"])
    for name, lines in cases.items():
        assert sha256(b"".join(lines)).hexdigest() == prior_inputs[name]["input"], name
    expected_cuts = expectations()
    assert expected_cuts.keys() == cases.keys()
    print("SHA-256", {p.name: digest(p) for p in [CLI, CLI.with_name("Sattle.Runtime.dll"), SOURCE]})
    for name, lines in cases.items():
        case = work / name
        defs = case / "definitions"
        defs.mkdir(parents=True, exist_ok=True)
        for path in sorted((HERE / "definitions").glob("*.json")):
            text = path.read_text().replace("1200000.0", {"equal": "1200634.0", "above": "1200635.0"}.get(name, "1200000.0"))
            (defs / path.name).write_text(text)
        subprocess.run(["dotnet", CLI, "check", "--defs", defs, "--plan"], check=True)
        print(name, {f.name: digest(f) for f in sorted(defs.glob("*.json"))})
        history, ids, prior, seq, last_clock = {g: [] for g in GRAPHS}, {}, "", 0, None
        for n, (line, current) in enumerate(zip(lines, expected_cuts[name], strict=True), 1):
            prefix = case / str(n)
            prefix.mkdir()
            capture = prefix / "rows.ndjson"
            capture.write_bytes(b"".join(lines[:n]))
            payload = json.loads(line)["payload"]
            replacement = name in {"revision", "late_revision"} and n > 1 and "values" in payload
            write = "key" in payload and not (name == "duplicate" and n == 2)
            seq += int(last_clock != current[1] and not replacement) + int(write)
            last_clock = current[1]
            cause = ("metrics" if write else "advance") + "#" + str(seq)
            state = replay(case, prefix, n, int(name == "conflict" and n == 2))
            with host(case, n) as (get, port):
                check_cut(get, name, n, prior, current, history, ids, state, cause)
                print(name, n, current, digest(capture), state, flush=True)
                if pictures and n == len(lines) and name in BROWSER:
                    subprocess.run(["node", HERE / "canvas.mjs", str(port), pictures, defs],
                                   env=dict(os.environ, TEST_CASE=name), cwd=ROOT, check=True)
            if pictures and name == "base":
                with host(case, n) as (_, port):
                    subprocess.run(["node", HERE / "canvas.mjs", str(port), pictures, defs],
                                   env=dict(os.environ, TEST_CASE="editor"), cwd=ROOT, check=True)
            if pictures and name == "above":
                subprocess.run(["node", ROOT / "canvas/scripts/check-reconnect.mjs", work / "base/1",
                                work / "base/definitions", defs, pictures], cwd=ROOT, check=True)
            if pictures and name == "revision" and n == len(lines):
                with host(case, n, options=[*OPTIONS, "--retain-patches", "1"]) as (_, port):
                    subprocess.run(["node", HERE / "canvas.mjs", str(port), pictures, defs],
                                   env=dict(os.environ, TEST_CASE="retained"), cwd=ROOT, check=True)
            prior = current[0]


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Enable Python assertions.")
    parser = argparse.ArgumentParser()
    parser.add_argument("--pictures", type=Path)
    args = parser.parse_args()
    if args.pictures:
        args.pictures.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as folder:
        run(Path(folder).resolve(), args.pictures.resolve() if args.pictures else None)
