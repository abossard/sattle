import json
import subprocess
import tempfile
from collections import defaultdict
from contextlib import contextmanager
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

from brief import brief
from expected import CRITERIA, expected
from prepare import HERE, ROOT, RUN, prepare

CLI = ["dotnet", ROOT / "engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll"]
OPTIONS = ["--no-flush", "--lateness", "0s"]
GRAPHS = ("archive", "facts", "support", "topics", "totals", "comparison", "priorities", "brief")
KEYS = {
    "Investigator": "alias", "Question": "question", "Contribution": "key", "Review": "key",
    "Classification": "key", "Reading": "key", "Limit": "area", "Basis": "origin key",
    "Tag": "assignment axis", "Evaluation": "author category key", "Finding": "question",
    "Topic": "axis term", "Member": "key", "Tally": "author", "Demand": "probe",
    "Score": "author", "Agreement": "question", "Experiment": "probe", "Block": "order",
}


def at(cut):
    return f"2026-11-25T10:{cut:02}:00Z"


def properties(element):
    return {p["property"]["value"].split(".")[-1]: int(v["value"]) if v["kind"] == "integer" else v["value"]
            for p in element["properties"] for v in [p["value"]]}


def identify(kind, row):
    return (kind, *(row[f] for f in KEYS[kind].split()))


def index(graphs):
    ids, data = {}, {}
    for graph, extent in graphs.items():
        for element in extent["entities"]:
            row = properties(element)
            key = identify(element["type"]["value"], row)
            assert key not in data, key
            ids[graph, element["id"]["value"]] = key
            data[key] = row
        for edge in extent["relationships"]:
            key = (edge["type"]["value"], ids[graph, edge["source"]["value"]], ids[graph, edge["target"]["value"]])
            assert key not in data and not edge["properties"], key
            ids[graph, edge["id"]["value"]] = key
            data[key] = {}
    return ids, data


def inputs(cut):
    def rows(name):
        return [json.loads(line) for line in (HERE / f"{name}.ndjson").read_text().splitlines()]

    people = rows("investigators")
    files = {p.relative_to(HERE).as_posix() for p in (HERE / "submissions").glob("*.ndjson")}
    protocol = (HERE / "PROTOCOL.md").read_text()
    assignments = protocol.split("| Investigator | Common topic |")[1].split("## Common questions")[0]
    roster = [line.split("|")[1].strip() for line in assignments.splitlines() if line.startswith("| ") and "---" not in line]
    assert sorted(roster) == sorted(p["alias"] for p in people)
    assert files == {p["file"] for p in people} and len(files) == len(people)
    assert len({p["model"] for p in people}) == len(people)
    for person in people:
        yield "Investigator", person, 1
        assert Path(person["file"]).stem == person["alias"].lower()
        raw = (HERE / person["file"]).read_bytes()
        assert sha256(raw).hexdigest() == person["sha256"] and len(raw) == person["bytes"]
        for i, line in enumerate(raw.splitlines(keepends=True), 1):
            item = json.loads(line)
            key = f"{Path(person['file']).stem}-{i}"
            kind = item.pop("type")
            if kind == "answer":
                item.update(title=person["alias"] + " · " + item["question"], workload="")
            else:
                item.update(answer="", question="")
            yield "Contribution", dict(item, author=person["alias"], category=kind, key=key,
                                       raw=line.decode(), recordDigest=sha256(line).hexdigest(), line=i), 1
    for row in rows("questions"):
        assert (ROOT / row["source"].split("#")[0]).is_file(), row["source"]
        yield "Question", row, 1
    for row in rows("investigations"):
        yield "Question", dict(row, expected="Open", source="knowledge-graph/investigations.ndjson"), 1
    for row in rows("assessment"):
        row["documented"] = row.pop("source")
        yield "Review", row, 1
    for row in rows("classifications"):
        if cut >= 7 and row["key"] == "cedar-9":
            yield "Classification", dict(row, pattern="Name and destination differ",
                                         reason="The two addresses distinguish routes with the same alias."), 7
        else:
            yield "Classification", row, 1
    for row in rows("limits"):
        yield "Limit", row, 1
    queue = "research/release/evaluation/queue/README.md"
    row, = [r for r in (ROOT / queue).read_text().splitlines() if r.startswith("| Submit with the consumer paused |")]
    assert int(row.split("|")[-2]) == 0
    yield "Reading", dict(key="Pause", question="Pause", source=queue, total=0, samples=1,
                          raw=row, observed=at(0), scope="Whole collection"), 1
    text, = [r for r in protocol.splitlines() if r.startswith("| Resume |")]
    assert "one document with the unique test token" in text
    yield "Reading", dict(key="Resume", question="Resume", source="knowledge-graph/PROTOCOL.md#common-questions",
                          total=1, samples=1, raw=text, observed=at(0), scope="Matching token"), 1
    source = "lab/collector/recordings/app-metrics.ndjson"
    raw = json.loads((ROOT / source).read_text().splitlines()[0])["response"][0]["payload"]["records"][0]
    when = raw["time"].replace(".0000000Z", "Z")
    if cut in (2, 3, 4, 5, 8):
        yield "Reading", dict(key="Recorded", question="Threshold", scope="Sample total", source=source + "#L1", samples=raw["count"],
                              total=raw["total"], observed=when, raw=json.dumps(raw, separators=(",", ":"))), 8 if cut == 8 else 2
    if cut in (3, 4):
        total = 2_399_998 if cut == 3 else 2_400_000
        yield "Reading", dict(key="Control", question="Threshold", scope="Sample total", source="Controlled input", samples=2, total=total,
                              observed=when, raw=f"Two samples with a total of {total}."), cut


def reference(cut):
    answers = expected(cut)
    data, records = {}, defaultdict(list)
    sources = defaultdict(list)
    for kind, row, step in inputs(cut):
        key = identify(kind, row)
        data[key] = row
        records[key].append((kind[:1].lower() + kind[1:] + "Rows", key[1], at(step)))
        if kind == "Contribution":
            edges = [("Submitted", ("Investigator", row["author"]), key)]
            if row["category"] == "answer":
                edges.append(("Addresses", key, ("Question", row["question"])))
            else:
                sources["Member", key[1]].append(key)
        elif kind == "Reading":
            edges = [("Tests", key, ("Question", row["question"]))]
        elif kind == "Review":
            edges = [("Assesses", key, ("Contribution", row["key"]))]
        elif kind == "Classification":
            member = ("Contribution", row["submission"])
            edges = [("Classifies", key, member), ("Addresses", member, ("Question", row["question"]))]
        else:
            edges = []
        for edge in edges:
            records[edge].extend(records[key])
            data[edge] = {}

    disputed = set()
    for key, row in list(data.items()):
        kind = key[0]
        if kind in ("Reading", "Question"):
            question = ("Question", row["question"])
            item = {p: data[question][p] for p in ("question", "claim", "probe")}
            item["criterion"] = CRITERIA.get(question[1], data[question]["reason"])
            basis = ("Basis", kind, key[1])
            yes = kind == "Reading" and (row["total"] >= 1_200_000 * row["samples"] if key[1] in ("Control", "Recorded") else row["total"] == 1)
            prefix = kind if key[1] == question[1] else key[1]
            data[basis] = dict(item, key=key[1], title=f"{prefix} · {question[1]}", origin=kind,
                               yes=int(yes), no=int(kind == "Reading" and not yes))
            sources[basis] = [question] if kind == "Question" else [question, key, ("Tests", key, question)]
            sources["Finding", question[1]].append(basis)
        if kind == "Classification":
            member = ("Contribution", row["submission"])
            idea = data[member]
            for axis in ("symptom", "cause", "pattern", "protection", "difficulty", "workload"):
                term = idea[axis] if axis == "workload" else row[axis]
                tag = ("Tag", key[1], axis)
                topic = ("Topic", axis, term)
                ref = ("Member", member[1])
                data[tag] = dict(assignment=key[1], axis=axis, term=term, title=idea["title"], workload=idea["workload"],
                                 key=member[1], question=row["question"], cause=row["cause"], symptom=row["symptom"],
                                 protection=row["protection"])
                sources[tag] = [key, member, ("Classifies", key, member)]
                for result in (topic, ("Includes", topic, ref)):
                    sources[result].append(tag)
        if kind == "Addresses":
            _, key, question = key
            row = data[key]
            review = ("Review", key[1])
            author, category = row["author"], row["category"]
            assert row["recordDigest"] == data[review]["reviewedDigest"], review
            identity = question[1]
            ev = ("Evaluation", author, category, identity)
            evaluation = dict(key=identity, author=author, category=category, question=question[1],
                            expected=data[question]["expected"], answer=row["answer"],
                            **{p: data[review][p] for p in ("pair", "signal", "documented")})
            if data.setdefault(ev, evaluation) != evaluation:
                disputed.add(ev)
            if category == "answer":
                sources["Agreement", question[1]].append(key)
            if not sources[ev]:
                sources[ev].append(question)
                sources["Tally", author].append(ev)
            sources[ev].extend([key, review, ("Assesses", review, key), ("Addresses", key, question)])
    for ev in disputed:
        del data[ev], sources[ev]
        sources["Tally", ev[1]].remove(ev)
    for score in answers["comparison"]["Score"]:
        author = score["author"]
        for question in CRITERIA:
            ev = ("Evaluation", author, "assigned", question)
            data[ev] = dict(author=author, category="assigned", key=question, question=question, answer="",
                            expected=data["Question", question]["expected"], pair=False, signal=False, documented=False)
            sources[ev] = [("Investigator", author), ("Question", question)]
            sources["Tally", author].append(ev)
    for graph in answers.values():
        for kind, rows in graph.items():
            for row in rows:
                if kind == "Includes":
                    axis, term, member = row
                    data["Includes", ("Topic", axis, term), ("Member", member)] = {}
                    continue
                key = identify(kind, row)
                data[key] = row
                if kind == "Finding" and row["result"] in ("Unknown", "Conflict"):
                    sources["Demand", row["probe"]].append(key)
                if kind in ("Score", "Experiment"):
                    parent, label = ("Tally", "rank") if kind == "Score" else ("Demand", "priority")
                    data[parent, key[1]] = {k: v for k, v in row.items() if k != label}
                    sources[key] = [(parent, key[1])] + [(parent, identify(kind, v)[1]) for v in rows]
    for order, (row, links) in brief(cut, answers).items():
        data["Block", order] = dict(row, n=int(row["n"])) if "n" in row else row
        sources["Block", order] = links
    return data, records, sources


def check_cut(folder, cut):
    output = folder / f"step-{cut}"
    args = [*CLI, "replay", folder / "capture", "--defs", folder / "definitions", *OPTIONS,
            "--chunk", "1", "--until", at(cut), "--out", output]
    with (folder / f"step-{cut}.log").open("w") as log:
        subprocess.run(args, stdout=log, stderr=subprocess.STDOUT, check=True, timeout=90)
    graphs = {g: json.loads((output / f"{g}.final.snapshot.json").read_text())["extent"] for g in GRAPHS}
    ids, data = index(graphs)
    wanted, records, sources = reference(cut)
    fixed = {k: v for k, v in data.items() if k[0] == "Block" and v["kind"] not in ("row", "stat")}
    text = [{k: str(v) for k, v in fixed[key].items()} for key in sorted(fixed)]
    assert sha256(json.dumps(text, sort_keys=True).encode()).hexdigest() == "a9e6b49252a09d6cf2a795d450828ded442204ff86a8427447b5d3238f17e3f1"
    assert data.keys() == wanted.keys() | fixed.keys(), (cut, data.keys() ^ (wanted.keys() | fixed.keys()))
    for key, row in wanted.items():
        assert data[key] == row, (cut, key, row, data[key])
    visited = set()
    for graph in GRAPHS:
        for line in (output / f"{graph}.lineage.ndjson").read_text().splitlines():
            trace = json.loads(line)
            key = ids[graph, trace["element"]]
            assert key not in visited and trace["next"] is None, key
            visited.add(key)
            assert trace["complete"] == (key not in fixed), (cut, key, trace)
            assert trace["projection"] == graph and trace["projectionDigest"].startswith("sha256:")
            actual = [ids[s["graph"], s["element"]] for s in trace["sources"]]
            assert int(trace["sourceCount"]) == len(actual) and sorted(actual) == sorted(sources[key]), (cut, key, actual, sources[key])
            if graph == "archive":
                kind = key[0]
                rule = "connect" + kind if not data[key] else kind[:1].lower() + kind[1:] + "Record"
                if kind == "Addresses" and data[key[1]]["category"] == "idea":
                    rule = "assignQuestion"
                assert trace["rule"] == rule, (key, rule)
            receipts = [(r["source"], r["key"], r["version"]) for r in trace.get("records", [])]
            assert sorted(receipts) == sorted(records.get(key, [])), (cut, key, receipts)
    assert visited == data.keys()
    result = data["Finding", "Threshold"]
    print(f"Step {cut}  {result['result']}  {result['yes']} for  {result['no']} against  {len(visited)} elements checked", flush=True)
    return graphs


def check_patch(patch, graph, revision, state):
    assert patch["projection"]["value"] == graph
    for side, number in (("from", revision - 1), ("to", revision)):
        assert patch[side]["graph"]["value"] == graph and patch[side]["revision"]["value"] == str(number)
    changed = set()
    for edit in patch["edits"]:
        key = edit["id"]["value"]
        assert key not in changed and edit["before"] == state.get(key) and edit["before"] != edit["after"], (graph, revision, key)
        assert edit["kind"] == ("entity" if key.startswith("e:") else "relationship")
        changed.add(key)
        if edit["after"] is None:
            del state[key]
        else:
            assert edit["after"]["id"]["value"] == key
            state[key] = edit["after"]
    assert changed


@contextmanager
def host(folder, name, chunk, restart=False):
    cmd = [*CLI, "serve", *([] if restart else [folder / "capture"]), "--defs", folder / "definitions",
           "--read-only", "--port", "0", "--chunk", str(chunk), *OPTIONS]
    if name in ("initial", "restart"):
        cmd.extend(["--store", f"sqlite={folder / 'study.db'}", "--seal-every", "50"])
    with subprocess.Popen(cmd, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT) as server:
        try:
            with (folder / f"{name}.log").open("w") as log:
                for line in server.stdout:
                    log.write(line)
                    if line.startswith("serving "):
                        url = line.split()[1]
                        if restart:
                            break
                    if line.startswith("replay finished:"):
                        break
                else:
                    raise RuntimeError(f"See {log.name}")

            def get(path, mode="json"):
                with urlopen(f"{url}/{path}", timeout=45) as response:
                    if mode == "lines":
                        return [json.loads(line) for line in response if line.strip()]
                    return response.read() if mode == "bytes" else json.load(response)

            yield get
        finally:
            server.terminate()
            server.wait(timeout=20)


def history(get, snapshots, name):
    health = get("health")
    evidence = get("evidence")
    assert health["done"] and evidence["complete"] and not evidence["incompleteCapture"]
    cuts = {}
    for entry in evidence["cuts"]:
        rev = int(entry["revisions"]["archive"]) - (name == "split")
        if rev > 0 and rev not in cuts:
            cuts[rev] = entry
    assert list(cuts) == list(range(1, 9)) and int(cuts[8]["lateRows"]) > 0
    changes = 0
    for graph in GRAPHS:
        patches = get(f"graphs/{graph}/patches?after=0", "lines")
        replica = {}
        applied = 0
        for step, entry in cuts.items():
            rev = int(entry["revisions"][graph])
            while applied < rev:
                check_patch(patches[applied], graph, applied + 1, replica)
                changes += len(patches[applied]["edits"])
                applied += 1
            actual = get(f"graphs/{graph}/snapshot?revision={rev}")
            assert actual["descriptor"]["version"]["revision"]["value"] == str(rev)
            items = {x["id"]["value"]: x for rows in actual["extent"].values() for x in rows}
            target = {x["id"]["value"]: x for rows in snapshots[step][graph].values() for x in rows}
            assert replica == items == target, (name, graph, step, rev, items.keys() ^ target.keys())
            if graph == "brief":
                report = get(f"graphs/brief/document?revision={rev}&format=json")
                text = get(f"graphs/brief/document?revision={rev}", "bytes")
                assert report["digest"] == "sha256:" + sha256(text).hexdigest()
                assert [b["order"] for b in report["blocks"]] == sorted(properties(x)["order"] for x in items.values())
                for block in report["blocks"]:
                    row = properties(items[block["id"]])
                    assert {k: str(v) for k, v in row.items()} == {k: str(v) for k, v in block.items() if k != "id"}
        assert applied == len(patches)
    print(f"{name}  {changes} edits  {len(cuts)} steps  {health['digest']}", flush=True)
    return health["digest"], cuts, evidence["run"]


def inspect(get, snapshots, cuts, run):
    for step in (2, 3, 6, 8):
        ids, _ = index(snapshots[step])
        elements = {label: identity for identity, label in ids.items()}
        _, records, sources = reference(step)
        path = [("Finding", "Threshold")]
        for source in ("Recorded", "Control"):
            if ("Reading", source) in elements:
                path.extend([("Basis", "Reading", source), ("Reading", source)])
        for key in path:
            graph, element = elements[key]
            selected = cuts[step]["cut"]
            params = urlencode(dict(run=run, cut=selected, element=element))
            trace = get(f"graphs/{graph}/lineage?{params}")
            assert trace["run"] == run and trace["cut"] == selected and trace["complete"]
            assert sorted(ids[s["graph"], s["element"]] for s in trace["sources"]) == sorted(sources[key]), key
            if key in records:
                row, = trace["records"]
                assert (row["source"], row["key"], row["version"]) == records[key][0] and trace["rule"] == "readingRecord"
    events = [c["receipt"] for c in get("evidence")["cuts"] if c.get("receipt", {}).get("key") == "Recorded"]
    assert [(r["version"], r["withdrawal"]) for r in events] == [(at(2), False), (at(6), True), (at(8), False)]
    assert events[1]["lateChange"] and all(r["accepted"] for r in events)


def main():
    if not __debug__:
        raise RuntimeError("Run Python with assertions enabled.")
    RUN.parent.mkdir(parents=True, exist_ok=True)
    folder = Path(tempfile.mkdtemp(dir=RUN.parent, prefix="check-"))
    print(folder, flush=True)
    prepare(folder)
    snapshots = {cut: check_cut(folder, cut) for cut in range(1, 9)}
    with host(folder, "initial", 1) as get:
        digest, cuts, run = history(get, snapshots, "initial")
        inspect(get, snapshots, cuts, run)
        bad = get("graphs/support/patches?after=0&limit=1", "lines")[0]
        bad["edits"][0]["before"] = bad["edits"][0]["after"]
        try:
            check_patch(bad, "support", 1, {})
        except AssertionError:
            print("The check rejected an incorrect previous value.", flush=True)
        else:
            raise AssertionError("The check accepted an incorrect patch.")
    with host(folder, "restart", 1, restart=True) as get:
        recovered, cuts, new_run = history(get, snapshots, "restart")
        assert new_run != run and recovered == digest
        inspect(get, snapshots, cuts, new_run)
    for name, chunk in [("reverse", 1), ("retry", 1), ("split", 64)]:
        other = folder / name
        prepare(other, reverse=name == "reverse", retry=name == "retry", split=name == "split")
        with host(other, name, chunk) as get:
            actual, _, _ = history(get, snapshots, name)
            assert actual == digest


if __name__ == "__main__":
    main()
