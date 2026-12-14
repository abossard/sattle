import json
import subprocess
import tempfile
from pathlib import Path
from urllib.request import urlopen

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
CLI = ROOT / "engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll"
FILES = {f.name: f.read_text() for f in (HERE / "definitions").glob("*.json")}
ROWS = [json.loads(line) for line in (HERE / "capture/works.ndjson").read_text().splitlines()]


def prepare(folder, module="museum", item="Work of art", relation="Cites"):
    definitions = folder / "definitions"
    definitions.mkdir(parents=True)
    for name, text in FILES.items():
        renamed = text.replace("museum", module).replace("Work of art", item).replace("Cites", relation)
        (definitions / name.replace("museum", module)).write_text(renamed)
    (folder / "capture").mkdir()
    return definitions


def replay(folder, rows):
    target = folder / "capture" / "works.ndjson"
    target.write_text("".join(json.dumps(row) + "\n" for row in rows))
    args = ["dotnet", CLI, "replay", target.parent, "--defs", folder / "definitions", "--out", folder]
    result = subprocess.run(args, text=True, capture_output=True, timeout=30)
    (folder / "replay.log").write_text(result.stdout + result.stderr)
    if result.returncode:
        raise RuntimeError((folder / "replay.log").read_text())
    return result.stdout


def compare(collection, report):
    titles = {e["id"]["value"]: e["properties"][0]["value"]["value"] for e in collection["entities"]}
    links = [(titles[e["source"]["value"]], titles[e["target"]["value"]]) for e in collection["relationships"]]
    assert sorted(titles.values()) == ["East", "West", "孤"], titles
    assert sorted(links) == [("East", "East"), ("East", "West"), ("West", "East")], links
    assert [e["properties"][0]["value"]["value"] for e in report["entities"]] == ["3"], report


def live(folder, names):
    cmd = ["dotnet", CLI, "serve", folder / "capture", "--defs", folder / "definitions", "--read-only", "--port", "0"]
    with subprocess.Popen(cmd, stdout=subprocess.PIPE, text=True) as process:
        try:
            for line in process.stdout:
                if line.startswith("serving "):
                    origin = line.split()[1]
                if line.startswith("replay finished:"):
                    break
            else:
                raise RuntimeError("Replay did not finish.")
            result = []
            for name in names:
                with urlopen(f"{origin}/graphs/{name}/snapshot", timeout=10) as response:
                    result.append(json.load(response)["extent"])
            compare(*result)
        finally:
            process.terminate()
            process.wait(timeout=10)


def extent(folder, name):
    return json.loads((folder / f"{name}.final.snapshot.json").read_text())["extent"]


def run(work):
    for module, item, relation in [("museum", "Work of art", "Cites"), ("trade", "Merchant", "Pays"), ("acme.ops", "Service", "Talks")]:
        folder = work / module
        prepare(folder, module, item, relation)
        log = replay(folder, ROWS)
        assert "rejected records: 0 " in log
        compare(extent(folder, "collection"), extent(folder, "report"))
        live(folder, ["collection", "report"])
        lineage = json.loads((folder / "report.lineage.ndjson").read_text())
        assert lineage["complete"] and len(lineage["sources"]) == 3
        print(f"{module} kept the isolated node, self-loop, both directions and three sources for the count.")

    folder = work / "second-citation"
    prepare(folder)
    second = dict(ROWS[3]["payload"], key="second")
    replay(folder, ROWS + [dict(ROWS[3], payload=second)])
    records = [json.loads(line)["records"] for line in (folder / "collection.lineage.ndjson").read_text().splitlines()]
    print("Four citations produced", len(extent(folder, "collection")["relationships"]), "links.")
    print("Source keys for the first citation", next(sorted(r["key"] for r in group) for group in records if any(r["key"] == "first" for r in group)))

    for name, shortcut in [("chain", False), ("triangle", True)]:
        folder = work / name
        path = prepare(folder) / "museum.count.gkql.json"
        view = json.loads(path.read_text())
        view["verbs"].insert(1, {"id": "walk", "verb": "traverse", "graph": "collection",
                                 "traverse": {"edge": "Cites", "from": "work", "to": "end", "min": 2, "max": 2}})
        view["wires"][:1] = [{"from": "read", "to": "walk", "port": "in"}, {"from": "walk", "to": "total", "port": "in"}]
        path.write_text(json.dumps(view))
        rows = json.loads(json.dumps(ROWS[:5 + shortcut]))
        rows[4]["payload"]["values"]["cited"] = "孤"
        if shortcut:
            rows[5]["payload"]["values"]["cited"] = "孤"
        replay(folder, rows)
        print(name, "two steps", [e["properties"][0]["value"]["value"] for e in extent(folder, "report")["entities"]])

    folder = work / "case"
    module = prepare(folder) / "museum.module.gkql.json"
    module.write_text(module.read_text().replace(': "collection"', ': "Report"'))
    live_graphs = ["Report", "report"]
    log = replay(folder, ROWS)
    assert all(f"graph {name}:" in log for name in live_graphs)
    live(folder, live_graphs)
    print("Live graphs", live_graphs, "exported files", sorted(p.name for p in folder.glob("*.final.snapshot.json")))


if __name__ == "__main__":
    output = ROOT / ".work/knowledge-graph"
    output.mkdir(parents=True, exist_ok=True)
    run(Path(tempfile.mkdtemp(dir=output, prefix="generality-")))
