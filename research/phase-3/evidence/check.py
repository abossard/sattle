"""Compare each published graph with the independent calculation at each cut."""

import argparse
import json
import os
import socket
import subprocess
import sys
import tempfile
import time
from contextlib import contextmanager
from copy import deepcopy
from decimal import Decimal
from hashlib import sha256
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import ProxyHandler, build_opener

from inputs import HERE, ROOT, RULES, SOURCE, encode, prepare

CLI = ROOT / "engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll"
OPTIONS = ["--space", "metricTest", "--chunk", "1", "--advance-every", "60s", "--lateness", "60s", "--no-flush"]
GRAPHS = {"master": "ingest", "health": "policy"}
EMPTY = {"entities": {}, "relationships": []}
RULE = {"Resource": "resourceName", "Reading": "recordReading", "Reports": "connectReading", "Signal": "compareMean"}
HTTP = build_opener(ProxyHandler({}))


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def replay(case, folder, count, rejected=0):
    # The host can advance the clock for an envelope that the adapter rejects.
    cmd = ["dotnet", CLI, "replay", folder, "--defs", case / "definitions", *OPTIONS]
    report = subprocess.check_output(cmd, cwd=ROOT, text=True, timeout=60).splitlines()
    assert f"records by source: records:MetricRow={count}" in report, report
    assert (f"rejected records: {rejected} (0 malformed capture line(s), "
            f"{rejected} adapter rejection(s))") in report, report
    assert "conflicts: 0 property, 0 element, 0 window, 0 uniqueness" in report
    return next(line.removeprefix("state digest ") for line in report if line.startswith("state digest "))


@contextmanager
def host(case, n, folder=None, options=OPTIONS):
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]

    def get(route, lines=False):
        with HTTP.open(f"http://127.0.0.1:{port}/{route}", timeout=10) as response:
            if lines:
                return [json.loads(line) for line in response if line.strip()]
            return json.load(response)

    folder = folder or case / str(n)
    cmd = ["dotnet", CLI, "serve", folder, "--defs", case / "definitions", "--port", str(port), *options]
    log = case / f"{folder.name}.log"
    with log.open("w") as stream:
        server = subprocess.Popen(cmd, cwd=ROOT, stdout=stream, stderr=subprocess.STDOUT)
        try:
            for _ in range(400):
                if server.poll() is not None:
                    raise RuntimeError(log.read_text())
                try:
                    if get("health")["done"]:
                        break
                except URLError:
                    pass
                time.sleep(0.05)
            else:
                raise TimeoutError(log.read_text())
            yield get, port
        finally:
            server.terminate()
            try:
                server.wait(timeout=5)
            except subprocess.TimeoutExpired:
                server.kill()
                server.wait()
    assert f"replay finished: {n} records," in log.read_text(), log.read_text()


def version(graph, revision):
    return {"tenant": {"value": "lab"}, "graph": {"value": graph}, "revision": {"value": str(revision)}}


def properties(element):
    result = {}
    for pair in element["properties"]:
        field = pair["property"]["value"]
        key = {"minute.name": "name", "minute.threshold": "threshold"}.get(field, field)
        assert field == {"name": "minute.name", "threshold": "minute.threshold"}.get(key, key), field
        assert key not in result
        kind = "decimal" if key in {"mean", "total", "count", "threshold"} else "instant" if key == "at" else "text"
        assert pair["value"]["kind"] == kind, pair
        value = pair["value"]["value"]
        result[key] = Decimal(value) if kind == "decimal" else value
    return result


def logical_graph(replica, ids):
    names = {key: item["type"]["value"] for key, item in replica.items()}
    entities, edges = {}, []
    for key, item in replica.items():
        label = names[key]
        assert ids.setdefault(label, key) == key and key == item["id"]["value"]
        if key.startswith("e:"):
            assert set(item) == {"id", "type", "properties"} and label not in entities
            entities[label] = properties(item)
        else:
            assert key.startswith("r:") and not item["properties"]
            edges.append([label, names[item["source"]["value"]], names[item["target"]["value"]]])
    assert len(ids) == len(set(ids.values()))
    return {"entities": entities, "relationships": edges}


def apply_patch(replica, patch, g, rev):
    assert patch["from"] == version(g, rev) and patch["to"] == version(g, rev + 1)
    assert patch["schemaVersion"] == "1.0" and patch["profile"] == "extensionalFinite"
    assert patch["cause"]["configurationVersion"] == "2"
    assert patch["projection"]["value"] == GRAPHS[g]
    changed = set()
    for edit in patch["edits"]:
        key = edit["id"]["value"]
        assert key not in changed and edit["before"] == replica.get(key), edit
        changed.add(key)
        assert edit["kind"] == ("entity" if key.startswith("e:") else "relationship")
        assert edit["before"] != edit["after"]
        if edit["after"] is None:
            del replica[key]
        else:
            replica[key] = edit["after"]
    assert changed


def compare_snapshot(get, replica, graph, rev):
    snap = get(f"graphs/{graph}/snapshot?revision={rev}")
    assert snap["descriptor"]["version"] == version(graph, rev)
    extent = snap["extent"]
    assert all(item["id"]["value"].startswith("e:") for item in extent["entities"])
    assert all(item["id"]["value"].startswith("r:") for item in extent["relationships"])
    items = extent["entities"] + extent["relationships"]
    assert not extent["references"] and len(items) == len(replica)
    assert {item["id"]["value"]: item for item in items} == replica


def challenge_patches(history):
    for g, (add, remove) in history.items():
        present = {}
        apply_patch(present, add, g, 0)
        for fault in ("before", "duplicate", "revision"):
            bad = deepcopy(remove)
            if fault == "before":
                bad["edits"][0]["before"] = None
            elif fault == "duplicate":
                bad["edits"].append(bad["edits"][0])
            else:
                bad["from"] = version(g, 0)
            try:
                apply_patch(present.copy(), bad, g, 1)
            except AssertionError:
                continue
            raise AssertionError((g, fault))
        apply_patch(present, remove, g, 1)
        assert not present


def check_history(get, g, cuts, ids, previous):
    # Start with no elements. Only edits can change this copy of the graph.
    replica = {}
    compare_snapshot(get, replica, g, 0)
    patches = get(f"graphs/{g}/patches?after=0", lines=True)
    assert patches[:len(previous)] == previous
    revisions = get(f"graphs/{g}/revisions?after=0", lines=True)
    rev = 0
    prior = EMPTY
    for cut in cuts:
        expected = cut[g]
        if expected != prior:
            assert rev < len(patches), (g, rev, cut["frontier"])
            apply_patch(replica, patches[rev], g, rev)
            rev += 1
            assert revisions[rev-1] == {"revision": str(rev), "time": cut["frontier"]}
            compare_snapshot(get, replica, g, rev)
        actual = logical_graph(replica, ids)
        assert actual == expected, (g, cut["frontier"], actual, expected)
        prior = expected
    assert len(patches) == len(revisions) == rev
    assert get(f"graphs/{g}/descriptor")["version"] == version(g, rev)
    return patches, actual


def lineage(get, ids):
    answers = {}
    for label, key in ids.items():
        graph = "health" if label == "Signal" else "master"
        answer = get(f"graphs/{graph}/lineage?element={key}")
        assert answer["element"] == key and answer["graph"] == graph and answer["rule"] == RULE[label]
        assert answer["complete"] and answer["next"] is None
        if graph == "health":
            assert answer["sources"] == [{"graph": "master", "element": ids["Reading"], "kind": "entity", "role": "m"}]
        else:
            assert answer["sources"] == [] and answer["inputs"] == ["MetricRow"]
        answers[label] = answer
    reverse = get("graphs/master/lineage/reverse?element=" + ids["Reading"])
    assert [x["element"] for x in reverse["partOf"]] == [ids["Signal"]]
    answers["reverse"] = reverse
    return answers


def check_cut(get, cuts, inputs, ids, history, evidence=None):
    current = cuts[-1]
    info, status = get("space"), get("health")
    assert status["done"] and info["input"]["logicalTime"] == current["frontier"]
    rows = sum("key" in json.loads(line)["payload"] for line in inputs)
    assert int(info["input"]["rows"]) == rows and info["input"]["dropped"] == []
    counters = status["counters"]
    assert not any(map(int, counters["faults"].values()))
    assert int(counters["lateRows"]) == current["lateRows"]
    assert int(counters["identity"]["conflicts"]) == 0
    loss = get("graphs/master/windows")["partialWindows"]
    assert get("graphs/master/windows?format=batches", lines=True) == []
    assert loss == ([{"windowStart": "2026-11-25T09:39:00Z", "count": str(current["lost"]),
                      "reason": "sourceLoss"}] if current["lost"] else [])
    other = get("graphs/health/windows")["partialWindows"]
    assert other == []
    actual = {}
    for graph in GRAPHS:
        history[graph], actual[graph] = check_history(get, graph, cuts, ids, history[graph])
    state = actual["health"]["entities"].get("Signal", {}).get("state", "Unknown")
    assert state == current["state"]
    assert [p["cause"] for p in history["master"]] == [p["cause"] for p in history["health"]]
    mismatch = []
    if evidence:
        assert evidence["frontier"] == current["frontier"]
        for graph, gaps in (("master", loss), ("health", other)):
            if evidence[graph] != actual[graph]:
                mismatch.append(graph)
            if evidence["gap"][graph] != bool(gaps):
                mismatch.append(graph + ".gap")
        if state != evidence["state"]:
            mismatch.append("state")
    return {
        "evidenceDifferences": mismatch, "healthPartialWindows": other,
        "time": info["input"]["logicalTime"], "rows": rows, "late": int(counters["lateRows"]),
        "partialWindows": loss, "state": state, "digest": status["digest"],
        "revisions": {g: len(history[g]) for g in GRAPHS},
        "causes": [p["cause"]["inputs"][0]["value"] for p in history["master"]],
    }


def heartbeat_control(case, inputs, expected, ids, history, measured):
    # Use the same clock and envelope. Remove only the marker.
    last = dict(json.loads(inputs[-1]), payload={})
    rows = inputs[:-1] + [encode(last)]
    folder = case / "heartbeat"
    folder.mkdir()
    (folder / "rows.ndjson").write_bytes(b"".join(rows))
    alternate = expected[:-1] + [dict(expected[-1], lost=0)]
    with host(case, len(rows), folder) as (get, _):
        result = check_cut(get, alternate, rows, ids, history.copy())
    assert result == dict(measured, partialWindows=[], evidenceDifferences=[])
    assert replay(case, folder, len(rows)) == result["digest"]
    return result


def run(work, pictures):
    frozen = HERE / "expected.json"
    assert digest(frozen) == "5f275fc356dd5b113285574604e21892c0cf2dbaa2255e2316b4568b706d11ff"
    assert subprocess.check_output([sys.executable, "-B", HERE / "oracle.py"]) == frozen.read_bytes()
    oracle = json.loads(frozen.read_bytes())
    subprocess.run([sys.executable, "-B", HERE / "oracle.py", "--self-test"], check=True)
    target = subprocess.check_output([sys.executable, "-B", HERE / "oracle.py", "--evidence"])
    assert target == (HERE / "evidence-model.json").read_bytes()
    authority = json.loads(target)
    cases = prepare(work)
    assert cases.keys() == oracle.keys()
    files = [SOURCE, SOURCE.parent.parent / "streams.json", *sorted(RULES.glob("*.json"))]
    ids, observed = {}, {}
    versions, controls = {}, {}
    results = {"files": {str(f.relative_to(ROOT)): digest(f) for f in files}, "ids": ids,
               "versions": versions, "cuts": observed, "withoutLoss": controls}
    for name, inputs in cases.items():
        expected = oracle[name]
        assert len(inputs) == len(expected)
        case = work / name
        versions[name] = {"input": digest(case / "capture/rows.ndjson"),
                          "policy": digest(case / "definitions/minute.policy.gkql.json")}
        history = {g: [] for g in GRAPHS}
        observed[name] = []
        for n in range(1, len(inputs) + 1):
            print(name, n, flush=True)
            prefix = case / str(n)
            prefix.mkdir()
            (prefix / "rows.ndjson").write_bytes(b"".join(inputs[:n]))
            replay_digest = replay(case, prefix, n)
            with host(case, n) as (get, port):
                cut = check_cut(get, expected[:n], inputs[:n], ids, history, authority[name][n-1])
                assert cut["digest"] == replay_digest
                observed[name].append(cut)
                if cut["state"] != "Unknown":
                    answers = lineage(get, ids)
                    assert results.setdefault("lineage", answers) == answers
                if name == "withdraw" and n == 2:
                    challenge_patches(history)
                    results["withdrawal"] = history
                    try:
                        get("graphs/health/lineage?element=" + ids["Signal"])
                    except HTTPError as error:
                        assert error.code == 404 and json.load(error)["error"]["code"] == "UnknownElement"
                    else:
                        raise AssertionError("Examine the lineage of the removed signal.")
                if pictures and name in ("base", "withdraw", "marked", "late", "late_delete", "lost", "expiry") and n == len(inputs):
                    env = dict(os.environ, TEST_CASE=name, WITHDRAWAL="0", MARKED="0")
                    subprocess.run(["node", HERE / "canvas.mjs", str(port), pictures],
                                   env=env, check=True, cwd=ROOT, timeout=150)
        if name in ("lost", "marked"):
            controls[name] = heartbeat_control(case, inputs, expected, ids, history, observed[name][-1])
        if name == "expiry":
            invalid = case / "invalid"
            invalid.mkdir()
            bad = encode(dict(json.loads(inputs[1]), payload={"invalid": 1}))
            (invalid / "rows.ndjson").write_bytes(inputs[0] + bad)
            assert replay(case, invalid, 2, rejected=1) == observed[name][1]["digest"]
    assert observed["base"][0]["digest"] == observed["marked"][-1]["digest"]
    assert observed["late"][0]["digest"] == observed["lost"][0]["digest"]
    differences = {(case, n): cut["evidenceDifferences"] for case, cuts in observed.items()
                   for n, cut in enumerate(cuts, 1) if cut["evidenceDifferences"]}
    assert differences == {
        ("late", 1): ["master", "health", "state"], ("late_delete", 2): ["master", "health", "state"],
        ("lost", 1): ["health.gap"], ("marked", 2): ["health.gap"],
    }, differences
    return results


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Enable Python assertions.")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pictures", type=Path, help="Run the browser tests. Keep the pictures in this directory.")
    parser.add_argument("--output", type=Path, required=True, help="Write the results to a new file.")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as directory:
        report = run(Path(directory).resolve(), args.pictures.resolve() if args.pictures else None)
    with args.output.open("x") as out:
        print(json.dumps(report, indent=2), file=out)
    print("10 tests and 16 cuts passed.")
