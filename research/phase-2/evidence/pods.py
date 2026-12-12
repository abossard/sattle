"""From a Git checkout with both commits, run with python3 -B. Scratch exports only."""
from copy import deepcopy
import json
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory

OLD = "b48a6af9349a45ef8b2230cb11e7df0b88015cea"
NEW = "69ddfcd3a942d6b71f576aaf36e5589b995f58e7"
ROOT = Path(__file__).resolve().parents[3]
CLI = "engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll"


def run(folder, *cmd):
    return subprocess.run(cmd, cwd=folder, check=True, stdout=subprocess.PIPE, text=True).stdout


def export(path, revision):
    path.mkdir()
    with TemporaryDirectory() as tmp:
        tar = str(Path(tmp)/"source.tar")
        run(ROOT, "git", "archive", "-o", tar, revision, "engine", "lab/collector", "research/phase-1")
        run(path, "tar", "xf", tar)
    print(run(path, "dotnet", "build", "engine/src/Sattle.Cli", "-c", "Release", "-v:q").strip())


def receipts():
    def event(seq, source, key, payload, **meta):
        return dict(v=1, seq=seq, source=source, key=key, payload=payload, meta=meta,
                    capturedAt=f"2026-12-12T00:00:0{seq}Z")

    def pod(uid, i):
        obj = dict(metadata=dict(namespace="n", name="p", uid=uid, resourceVersion=str(i+1)),
                   status=dict(conditions=[dict(type="Ready", status="True")]))
        return event(i, "kubernetes-list", f"PodList/{uid}/{i+1}", obj, cluster="c",
                     list=dict(kind="PodList", resourceVersion=str(i+1)))

    def marker(i, name, **extra):
        return event(i, "sattle-forwarder", f"marker-{i}", dict(event=name, **extra))

    u, v = pod("u", 0), pod("v", 3)
    deleted = event(2, "kubernetes-watch", "DELETED/Pod/u/2",
                    dict(type="DELETED", object=dict(pod("u", 1)["payload"], kind="Pod")), cluster="c")
    original = [u, marker(1, "watch-expired"), marker(2, "relist-start"), v, marker(4, "relist-end", count=1)]
    full = deepcopy(original)
    for i in (1, 2, 4):
        full[i]["meta"]["cluster"] = "c"
        full[i]["payload"].update(path="/api/v1/pods", reason="expired")
    full[3]["meta"].update(path="/api/v1/pods", relist="expired")
    full[4]["payload"]["resourceVersion"] = "4"
    empty = deepcopy(full[:3] + full[-1:])
    empty[-1]["payload"]["count"] = 0
    return dict(original=original, delete=[u, deleted, v], full=full, interrupted=full[:-1], empty=empty)


def lines(path):
    return [json.loads(s) for s in path.read_text().splitlines()]


def write(folder, items):
    folder.mkdir()
    (folder/"fixed.ndjson").write_text("".join(json.dumps(e)+"\n" for e in items))


def check_chain(out):
    """Independent guarded finite patch application. Do not silently collapse duplicate IDs."""
    def facts(snapshot):
        result = {}
        for kind in ("entity", "relationship"):
            for e in snapshot["extent"]["entities" if kind == "entity" else "relationships"]:
                key = kind, e["id"]["value"]
                assert key not in result
                result[key] = e
        return result

    first, last = (json.loads((out/f"master{s}.snapshot.json").read_text()) for s in ("", ".final"))
    version, state = first["descriptor"]["version"], facts(first)
    assert not state and version["revision"]["value"] == "0"
    ids, trace = {}, []
    for patch in lines(out/"master.patches.ndjson"):
        assert version == patch["from"]
        version = deepcopy(version)
        version["revision"]["value"] = str(int(version["revision"]["value"]) + 1)
        assert patch["to"] == version
        seen = set()
        for edit in patch["edits"]:
            key = edit["kind"], edit["id"]["value"]
            assert key not in seen and state.get(key) == edit["before"]
            seen.add(key)
            if edit["after"] is None:
                del state[key]
            else:
                assert edit["after"]["id"] == edit["id"]
                state[key] = edit["after"]
        pods = [e for (kind, _), e in state.items() if kind == "entity"]
        rels = [e for (kind, _), e in state.items() if kind == "relationship"]
        assert len(pods) == len(rels) <= 1
        if not pods:
            trace.append("-")
            continue
        e, rel = pods[0], rels[0]
        assert (e["type"]["value"], rel["type"]["value"], rel["target"]) == ("Pod", "NamespaceContainsPod", e["id"])
        props = {p["property"]["value"]: p["value"]["value"] for p in e["properties"]}
        assert props["ready"] is True and (props["cluster"], props["namespace"], props["tutorial.name"]) == ("c", "n", "p")
        uid = props.get("uid", "?")
        ids[uid] = e["id"]["value"]
        trace.append(uid)
    assert version == last["descriptor"]["version"] and state == facts(last)
    if state:
        [ref] = lines(out/"master.references.ndjson")
        assert ref["state"] == "absent" and ref["id"] == rel["source"]
        [entry] = [e for e in lines(out/"master.lineage.ndjson") if e["kind"] == "entity"]
        assert entry["element"] == ids[trace[-1]] and entry["complete"] and entry["inputs"] == ["PodRow"]
        assert (entry["projection"], entry["sink"], entry["rule"]) == ("ingest", "podNodes_1", "kubernetes")
        assert not entry["sources"] and entry["contributions"] == "0"
    return "".join(trace), ids, state


def replay(folder, src, out, chunk):
    log = run(folder, "dotnet", CLI, "replay", str(src), "--defs", "engine/tutorial",
              "--space", "azureTutorial", "--chunk", str(chunk), "--out", str(out))
    assert "rejected records: 0 " in log
    conflict, partial, digest = (re.search(rx, log)[1] for rx in (
        r"conflicts: (\d+) property", r"graph master: .*? (\d+) partial window", r"state digest sha256:(\w+)"))
    trace, ids, state = check_chain(out)
    return trace, ids, state, int(conflict), int(partial), digest


def matrix(folder, current):
    historical = json.loads(run(folder, sys.executable, "-B", "research/phase-1/evidence/pairs.py", "--dump"))
    heads, identities = {}, {}
    # Expected written rows and observed small/large graph traces. '-' is an empty graph,
    # '?' a Pod missing uid, '' no patch. The contract for a gap is discussed separately.
    expected = {
        "delete": ("u-v", "u-v", "v"),
        "original": ("u!-v", "u-v", "v"),
        "full": ("u!-v", "u-v", "v"),
        "interrupted": ("u!", "u", "u"),
        "empty": ("u!-", "u-", ""),
    }
    if not current:
        expected.update(dict.fromkeys(("original", "full", "interrupted"), ("uv", "u?", "?")))
        expected["empty"] = ("u", "u", "u")
    for name, events in receipts().items():
        src, dst = folder/("in-"+name), folder/("rows-"+name)
        write(src, events)
        run(folder, sys.executable, "-B", "lab/collector/capture.py", str(src), str(dst))
        records = lines(dst/"fixed.ndjson")
        if name == "delete" or name == ("full" if current else "original"):
            assert records == historical["with_delete" if name == "delete" else "replacement"]
        row_trace = ""
        for r in records:
            p = r["payload"]
            if "lost" in p:
                assert p == dict(lost=0, reason="watch-expired") and not r["meta"]["countKnown"]
                row_trace += "!"
            elif p.get("deleted"):
                assert p["key"] == "c/u"
                row_trace += "-"
            else:
                uid = p["values"]["uid"]
                assert p["key"] == "c/"+uid
                row_trace += uid
        assert row_trace == expected[name][0], (name, row_trace)
        if current and name in ("full", "original"):
            assert [r["meta"]["position"] for r in records[-2:]] == [events[-1 if name == "full" else 3]["capturedAt"]]*2
        for i, chunk in enumerate((1, 50), 1):
            trace, ids, state, conflicts, partial, digest = replay(folder, dst, folder/f"out-{name}-{chunk}", chunk)
            print(folder.name, name, chunk, row_trace, trace or "initial", conflicts, partial, digest, flush=True)
            if current and name == "full" and chunk == 1:
                patches = lines(folder/"out-full-1/master.patches.ndjson")
                assert [e["cause"] for e in patches] == [
                    dict(inputs=[dict(value=f"pods#{n}")], configurationVersion="3") for n in (2, 3, 4)]
            assert trace == expected[name][i] and conflicts == int("?" in trace)
            assert partial == int("!" in row_trace)
            assert heads.setdefault(name, (state, digest)) == (state, digest)
            for key, value in ids.items():
                assert identities.setdefault(key, value) == value
    print(identities)
    if current:
        assert identities["u"] != identities["v"]
        assert heads["full"] == heads["delete"] == heads["original"]
        assert heads["full"][1] == "aee73a9db2f68495ac802c9d62839b45fe5eb8542ce1fe3a7db88b03fe259dfb"
    else:
        assert len(set(identities.values())) == 1
        assert heads["original"][1] == "e3fce07b6e0fdd2d0a6bc00ccfb4bd284d1113ae97282f2c4d92ddc016963930"
        assert heads["delete"][1] == "77a59d6510eca9ebaef0c420838b18a92662257b652f17c4bafa5f4cc83f710c"


if __name__ == "__main__":
    if not __debug__:
        sys.exit("Run without -O")
    with TemporaryDirectory() as tmp:
        for rev in (OLD, NEW):
            base = Path(tmp).resolve()/rev[:7]
            export(base, rev)
            matrix(base, rev == NEW)
