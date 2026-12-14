import json
from pathlib import Path


def brief(cut, answers):
    study = Path(__file__).resolve().parent
    blocks = {}

    def add(order, sources, **fields):
        kind = "stat" if "text" in fields else "row"
        if "n" in fields:
            fields["n"] = str(fields["n"])
        block = dict(order=order, kind=kind, **fields)
        previous, origins = blocks.setdefault(order, (block, []))
        if previous != block:
            raise ValueError(f"Different rows have the same order {order}.")
        origins.extend(source for source in sources if source not in origins)

    for row in answers["priorities"]["Experiment"]:
        probe = row["probe"]
        step, label = ("first", "First") if row["priority"] == 1 else ("next", "Also needed")
        add(f"12/{step}/{probe}", [("Experiment", probe)], text=f"{label}. {probe}", n=row["open"])
    for row in answers["support"]["Finding"]:
        question = row["question"]
        add(f"23/{question}", [("Finding", question)], a=row["claim"], b=row["result"],
            c=row["reason"], n=row["yes"] + row["no"])
    for row in answers["comparison"]["Score"]:
        author, correct = row["author"], row["correct"]
        add(f"33/{author}", [("Score", author)], a=author, b=f"{correct}/{row['answered']}" if row["answered"] else "Undefined",
            c=f"{correct}/{row['possible']}" if row["possible"] else "Undefined", n=row["rank"])
    agreement = answers["comparison"]["Agreement"]
    add("34/all", [("Agreement", row["question"]) for row in agreement],
        text="Questions with different answers", n=sum(row["variants"] > 1 for row in agreement))

    topics = {(row["axis"], row["term"]): row for row in answers["topics"]["Topic"]}
    titles = {row["key"]: row["title"] for row in answers["topics"]["Member"]}
    workloads = {key: term for axis, term, key in answers["topics"]["Includes"] if axis == "workload"}
    for line in (study / "classifications.ndjson").read_text().splitlines():
        tag = json.loads(line)
        key, proposal = tag["key"], tag["submission"]
        workload = workloads[proposal]
        pattern = "Name and destination differ" if cut >= 7 and key == "cedar-9" else tag["pattern"]
        symptom, cause, difficulty = tag["symptom"], tag["cause"], tag["difficulty"]
        add(f"42/{pattern}/{proposal}", [("Topic", "pattern", pattern), ("Tag", key, "pattern")],
            a=pattern, b=workload, c=titles[proposal], n=topics["pattern", pattern]["workloads"])
        add(f"53/{symptom}/{cause}", [("Topic", "symptom", symptom), ("Tag", key, "symptom")],
            a=symptom, b=cause, c=tag["protection"], n=topics["symptom", symptom]["causes"])
        add(f"62/{workload}/{difficulty}", [("Topic", "difficulty", difficulty), ("Tag", key, "difficulty")],
            a=workload, b=difficulty, c=cause, n=topics["difficulty", difficulty]["questions"])
    causes = [topic for topic in topics.values() if topic["axis"] == "cause"]
    add("54/all", [("Topic", "cause", row["term"]) for row in causes],
        text="Causes with more than one symptom", n=sum(row["symptoms"] > 1 for row in causes))
    for line in (study / "limits.ndjson").read_text().splitlines():
        row = json.loads(line)
        area = row["area"]
        add(f"72/{area}", [("Limit", area)], a=area, b=row["limit"], c=row["check"], d=row["source"])
    return blocks
