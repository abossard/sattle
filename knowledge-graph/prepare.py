import json
import shutil
import sys
from hashlib import sha256
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
RUN = ROOT / ".work/knowledge-graph/study"


def read(name):
    return [json.loads(line) for line in (HERE / name).read_text().splitlines()]


def records():
    initial = []
    tags = {r["key"]: r for r in read("classifications.ndjson")}
    assigned = {r["submission"]: r["question"] for r in tags.values()}
    for person in read("investigators.ndjson"):
        author = person["alias"]
        data = (HERE / person["file"]).read_bytes()
        if len(data) != person["bytes"] or sha256(data).hexdigest() != person["sha256"]:
            raise ValueError(f"Changed submission from {author}")
        initial.append(("Investigator", author, person))
        for line, raw in enumerate(data.splitlines(keepends=True), 1):
            key = f"{author.lower()}-{line}"
            item = json.loads(raw)
            category = item.pop("type")
            if category == "idea":
                item.update(question=assigned[key], answer="")
            else:
                item.update(title=f"{author} · {item['question']}", workload="")
            item.update(key=key, category=category, author=author, line=line,
                        raw=raw.decode(), recordDigest=sha256(raw).hexdigest())
            initial.append(("Contribution", key, item))
    for item in read("questions.ndjson") + read("investigations.ndjson"):
        item.setdefault("expected", "Open")
        item.setdefault("source", "knowledge-graph/investigations.ndjson")
        initial.append(("Question", item["question"], item))
    for review in read("assessment.ndjson"):
        review["documented"] = review.pop("source")
        initial.append(("Review", review["key"], review))
    for key, tag in tags.items():
        initial.append(("Classification", key, tag))
    for limit in read("limits.ndjson"):
        initial.append(("Limit", limit["area"], limit))

    queue = "research/release/evaluation/queue/README.md"
    paused, = (line for line in (ROOT / queue).read_text().splitlines() if line.startswith("| Submit with the consumer paused |"))
    resume, = (line for line in (HERE / "PROTOCOL.md").read_text().splitlines() if line.startswith("| Resume |"))
    if "one document with the unique test token" not in resume:
        raise ValueError("Check the token count in the Resume question.")
    initial.append(("Reading", "Pause", dict(key="Pause", question="Pause", scope="Whole collection", source=queue,
                                             total=int(paused.split("|")[-2]), samples=1, raw=paused, observed="2026-11-25T10:00:00Z")))
    initial.append(("Reading", "Resume", dict(key="Resume", question="Resume", scope="Matching token",
                                              source="knowledge-graph/PROTOCOL.md#common-questions", total=1, samples=1,
                                              raw=resume, observed="2026-11-25T10:00:00Z")))
    metric = "lab/collector/recordings/app-metrics.ndjson"
    sample = json.loads((ROOT / metric).read_text().splitlines()[0])["response"][0]["payload"]["records"][0]
    original = ("Reading", "Recorded", dict(key="Recorded", question="Threshold", scope="Sample total", total=sample["total"],
                samples=sample["count"], observed=sample["time"], source=metric + "#L1", raw=json.dumps(sample, separators=(",", ":"))))
    control = [("Reading", "Control", dict(key="Control", question="Threshold", scope="Sample total", total=total, samples=2,
                observed=sample["time"], source="Controlled input", raw=f"Two samples with a total of {total}."))
               for total in (2399998, 2400000)]
    change = dict(tags["cedar-9"], pattern="Name and destination differ",
                  reason="The two addresses distinguish routes with the same alias.")
    return [initial, [original], [control[0]], [control[1]], [("Reading", "Control", None)],
            [("Reading", "Recorded", None)], [("Classification", "cedar-9", change)], [original]]


def prepare(folder, reverse=False, retry=False, split=False):
    definitions = folder / "definitions"
    definitions.mkdir(parents=True, exist_ok=True)
    for path in [*HERE.glob("definitions/*.gkql.json"), ROOT / "engine/definitions/sattle.doc.module.gkql.json"]:
        shutil.copyfile(path, definitions / path.name)
    capture = folder / "capture"
    capture.mkdir(exist_ok=True)
    with (capture / "research.ndjson").open("w") as output:
        for cut, group in enumerate(records(), 1):
            for _ in range(2 if retry else 1):
                for index, (kind, key, values) in enumerate(reversed(group) if reverse else group):
                    payload = dict(key=key, values=values) if values else dict(key=key, deleted=True)
                    row = dict(v=1, source=f"records:{kind}Row", capturedAt=f"2026-11-25T10:{cut:02}:00Z",
                               key=f"{cut}/{kind}/{key}", payload=payload,
                               meta=dict(receiptGroup=f"study-{cut}", index=index, size=len(group)))
                    if split and cut == 1:
                        if index == 0:
                            row["meta"].update(receiptGroup="intro", size=1)
                        else:
                            row["meta"].update(index=index - 1, size=len(group) - 1)
                    print(json.dumps(row, ensure_ascii=False, separators=(",", ":")), file=output)


if __name__ == "__main__":
    prepare(Path(sys.argv[1]) if len(sys.argv) > 1 else RUN)
