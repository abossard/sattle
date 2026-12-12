"""Check the name slot of pod p after each patch. Use the built export of 69ddfcd."""
from copy import deepcopy
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

from pods import CLI, lines, receipts, run, write


def check(folder, threshold, cluster, before, after, expected):
    full = receipts()["full"]
    extra = []
    for i in range(before + after):
        pod = deepcopy(full[0])
        uid = f"q{i}"
        pod["key"] = f"PodList/{uid}/1"
        pod["payload"]["metadata"].update(name=uid, uid=uid)
        pod["meta"]["cluster"] = cluster
        extra.append(pod)
    # Keep all records in one file. The first pods have the same capture time.
    events = extra[:before] + full[:1] + extra[before:] + full[1:]
    for i, event in enumerate(events):
        event["seq"] = i
    src, dst, out = folder/"input", folder/"records", folder/"out"
    write(src, events)
    run(root, sys.executable, "-B", "lab/collector/capture.py", str(src), str(dst))
    records = lines(dst/"fixed.ndjson")
    assert all(r["source"] == "records:PodRow" for r in records)
    keys = [f"{cluster}/q{i}" for i in range(len(extra))]
    keys.insert(before, "c/u")
    assert [r["payload"]["key"] for r in records[:len(keys)]] == keys
    assert records[len(keys)]["payload"] == dict(lost=0, reason="watch-expired")
    changes = records[len(keys)+1:]
    removed = sorted(keys) if cluster == "c" else ["c/u"]
    assert [r["payload"] for r in changes[:-1]] == [dict(key=k, deleted=True) for k in removed]
    assert changes[-1]["payload"]["key"] == "c/v"
    assert all(r["meta"]["position"] == full[-1]["capturedAt"] for r in changes)

    options = ["--chunk", "50"] if threshold == 50 else []
    log = run(root, "dotnet", CLI, "replay", str(dst), "--defs", "engine/tutorial",
              "--space", "azureTutorial", *options, "--out", str(out))
    assert "rejected records: 0 " in log and "conflicts: 0 property, 0 element, 0 window, 0 uniqueness" in log
    state, trace = {}, ""
    for patch in lines(out/"master.patches.ndjson"):
        for edit in patch["edits"]:
            if edit["kind"] == "entity":
                key = edit["id"]["value"]
                assert state.pop(key, None) == edit["before"]
                if edit["after"] is not None:
                    state[key] = edit["after"]
        pods = [{p["property"]["value"]: p["value"]["value"] for p in e["properties"]} for e in state.values()]
        slot = [p["uid"] for p in pods if (p["cluster"], p["namespace"], p["tutorial.name"]) == ("c", "n", "p")]
        assert len(slot) <= 1
        trace += slot[0] if slot else "-"
    final = json.loads((out/"master.final.snapshot.json").read_text())["extent"]["entities"]
    assert len(final) == len(state) == len(keys) - len(removed) + 1
    assert all(state[e["id"]["value"]] == e for e in final)
    print(threshold, cluster, before, after, len(removed), trace, flush=True)
    assert trace == expected, expected


if not __debug__:
    sys.exit("Run without -O")
root = Path(sys.argv[1]).resolve()
print("threshold cluster before_u after_u withdrawals p")
for size in (50, 2000):
    cases = [
        ("d", size-3, 0, "v"),
        ("d", size-2, 0, "-v"),
        ("d", size-1, 0, "uv"),
        ("d", size, 0, "-v"),
        ("c", size-2, 0, "uv"),
        ("c", size-1, 0, "u-v"),
        ("c", size, 0, "-uv"),
        ("d", size-1, size-2, "uv"),
        ("d", size-1, size-1, "u-v"),
        ("d", size-1, size, "uuv"),
    ]
    for case in cases:
        with TemporaryDirectory() as tmp:
            check(Path(tmp).resolve(), size, *case)
