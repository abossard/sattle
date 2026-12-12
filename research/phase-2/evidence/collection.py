"""Synthetic boundary probes against 69ddfcd. Pass the built export root as the only argument."""
from copy import deepcopy
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

from pods import CLI, lines, run, write

if not __debug__:
    sys.exit("Run without -O")
root = Path(sys.argv[1]).resolve()
sys.path.insert(0, str(root/"lab/collector"))
import capture
from test_capture import REPLICA_SET, listed, native
from test_relist import marker, relist, replace_uid, watch
from test_replacement_replay import CLIENT, NEW, OLD, flow, ordered, time, write_records


def rows(events):
    with TemporaryDirectory() as d:
        return write_records(events, d)


def binding(records):
    [values] = [r["payload"]["values"] for r in records if r["source"] == "records:FlowRow"]
    return values["srcUid"], values["dstUid"]


def graph(folder, case, chunk):
    out = folder/f"result-{chunk}"
    log = run(root, "dotnet", CLI, "replay", str(folder/"converted"), "--defs", "engine/tutorial",
              "--space", "azureTutorial", "--chunk", str(chunk), "--out", str(out))
    assert "rejected records: 0 " in log and "conflicts: 0 property, 0 element, 0 window, 0 uniqueness" in log
    extent = json.loads((out/"master.final.snapshot.json").read_text())["extent"]
    ready = [p["value"]["value"] for e in extent["entities"] for p in e["properties"]
             if p["property"]["value"] == "ready"]
    edges = [r["type"]["value"] for r in extent["relationships"]]
    print(case, chunk, ready, edges)
    return ready, edges


def test(case, events, extra=None, packet=None):
    with TemporaryDirectory() as tmp:
        folder = Path(tmp).resolve()
        src, dst = folder/"input", folder/"converted"
        write(src, events)
        if extra:
            (src/"fixed.ndjson").rename(src/"k.ndjson")
            (src/extra).write_text(json.dumps(packet or dict(flow(2), capturedAt=time(2)))+"\n")
        capture.main([str(src), str(dst)])
        retained = [r for path in sorted(dst.glob("*.ndjson")) for r in lines(path)]
        answer = graph(folder, case, 1)
        assert answer == graph(folder, case, 50)
        return retained, answer


base = [listed("Pod", CLIENT), listed("Pod", OLD)]
full = ordered(*base, marker("watch-expired"), *relist(CLIENT, OLD))
f = dict(flow(7), capturedAt=time(7), seq=7)
yes, unknown = ("client", "pod-1"), (None, None)
assert rows(full) == rows(full[:-1]) and len(rows(full)) == 5
assert [binding(rows(trace+[f])) for trace in (full, full[:-1])] == [yes, unknown]
print("Same five records, different future binding")

for seq, expected in ((2, yes), (3, unknown)):
    wrapped = [dict(native("eventhub:sattle-ingest", e, dict(partitionId="0", sequenceNumber=i)),
                    capturedAt=e["capturedAt"]) for e, i in zip(
        ordered(*base, native("sattle-forwarder", dict(event="stats"))), [0, 1, seq], strict=True)]
    rs = rows(wrapped+[f])
    assert binding(rs) == expected and all("lost" not in r["payload"] for r in rs)
print("Sequence hole inhibits binding without writing a loss")

on = watch(deepcopy(OLD), "MODIFIED")
on["payload"]["object"]["metadata"]["resourceVersion"] = "43"
off = deepcopy(on)
off["payload"]["object"]["status"]["conditions"][0]["status"] = "False"
for pair, first in (((on, off), True), ((off, on), False)):
    rs, (ready, _) = test("same version", ordered(*pair))
    assert len(rs) == 2 and ready == [first]

owners = []
for uid in ("rs-1", "rs-2"):
    pod = deepcopy(OLD)
    pod["metadata"]["ownerReferences"][0]["uid"] = uid
    rs, (_, links) = test("owner "+uid, ordered(listed("ReplicaSet", REPLICA_SET),
                           listed("ReplicaSet", replace_uid(REPLICA_SET, "rs-2")), listed("Pod", pod)))
    assert "PodOwnedBy" in links
    owners.append(rs)
assert owners[0] == owners[1]

for filename, target in (("a.ndjson", "pod-1"), ("z.ndjson", "new")):
    rs, (_, links) = test(filename, ordered(*base, watch(NEW)), filename)
    assert binding(rs) == ("client", target)
    assert ("PodCalls" in links) == (target == "new")


for scoped in (False, True):
    expiry = marker("watch-expired") if scoped else native("sattle-forwarder", {"event": "watch-expired"})
    rs, (_, links) = test(f"scoped={scoped}", ordered(*base, expiry, flow(3)))
    [loss] = [r for r in rs if "lost" in r["payload"]]
    assert loss["source"] == ("records:PodRow" if scoped else "records:KubernetesLinkRow")
    assert binding(rs) == (unknown if scoped else yes)
    assert ("PodCalls" in links) == (not scoped)


def offset(i, step):
    return time(2).replace("Z", f".{i*step:09d}Z")


for step in (1, 1000):
    events = ordered(*base, watch(NEW))
    events[-1]["capturedAt"] = offset(1, step)
    packet = dict(flow(2), capturedAt=offset(3, step))
    packet["payload"]["flow"]["time"] = offset(2, step)
    for filename in ("a.ndjson", "z.ndjson"):
        rs, (_, links) = test(f"{filename} {step}ns", events, filename, packet)
        old = step == 1 and filename == "a.ndjson"
        assert binding(rs) == ("client", "pod-1" if old else "new")
        assert ("PodCalls" in links) == (not old)
