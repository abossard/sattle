"""Add the GQL replay to the built site at docs/learn/gql."""

import argparse
import json
from pathlib import Path
import shutil
import sys


ROOT = Path(__file__).resolve().parents[1]
GUIDE = Path("docs/learn")
REDIRECT = """<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>Sattle</title>
<meta http-equiv="refresh" content="0; url=../../">
<p>The guides are now on the <a href="../../">Sattle site</a>.</p>
</html>
"""


def transport(element):
    # JSON numbers cannot carry nanosecond instants exactly into JavaScript.
    return {key: str(value) if key.endswith("_ns") else value for key, value in element.items()}


def package_gql(site):
    lab_dir = ROOT / "lab/gql"
    sys.path.insert(0, str(lab_dir))
    try:
        from gql_lab import CRITICAL_PERCENT, STALE_AFTER_NS, WARNING_PERCENT, GqlHealthLab, instant_ns
    finally:
        sys.path.pop(0)

    source = lab_dir / "replay"
    target = site / GUIDE / "gql"
    target.mkdir(parents=True, exist_ok=True)
    for name in ("index.html", "replay.css", "replay.mjs", "page.mjs", "grafeo-license.txt"):
        shutil.copyfile(source / name, target / name)

    vendor = target / "vendor"
    vendor.mkdir(exist_ok=True)
    wasm = source / "node_modules/@grafeo-db/wasm"
    shutil.copyfile(wasm / "grafeo_wasm_bg.js", vendor / "grafeo_wasm_bg.mjs")
    shutil.copyfile(wasm / "grafeo_wasm_bg.wasm", vendor / "grafeo_wasm_bg.wasm")

    scenario = json.loads((source / "scenario.json").read_text(encoding="utf-8"))
    with GqlHealthLab() as lab:
        lab.load_envelopes(scenario["capture"])
        nodes = lab.query("master", "MATCH (n) RETURN n AS node ORDER BY n.id")
        edges = lab.query(
            "master", "MATCH (a)-[e]->(b) RETURN a.id AS source, e AS edge, b.id AS target "
            "ORDER BY a.id, b.id, type(e)")
    seed = {
        "checkpoints": [{**stop, "ns": str(instant_ns(stop["at"]))} for stop in scenario["checkpoints"]],
        "ontology": (lab_dir / "azure_ontology.gql").read_text(encoding="utf-8"),
        "projection": (lab_dir / "projection.gql").read_text(encoding="utf-8").strip().rstrip(";"),
        "policy": {
            "warning_percent": WARNING_PERCENT,
            "critical_percent": CRITICAL_PERCENT,
            "stale_after_ns": str(STALE_AFTER_NS),
        },
        "nodes": [transport(row["node"]) for row in nodes],
        "edges": [{**row, "edge": transport(row["edge"])} for row in edges],
    }
    (target / "replay.json").write_text(json.dumps(seed, separators=(",", ":")) + "\n", encoding="utf-8")
    (site / GUIDE / "index.html").write_text(REDIRECT, encoding="utf-8")
    print(f"Packaged the GQL replay in {site / GUIDE / 'gql'}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site", type=Path, help="the folder of the built site")
    package_gql(parser.parse_args().site)
