import json
from collections import defaultdict
from pathlib import Path


def expected(cut):
    study = Path(__file__).resolve().parent
    records = {
        name: [json.loads(line) for line in (study / f"{name}.ndjson").read_text().splitlines()]
        for name in ("questions", "investigations", "investigators", "assessment", "classifications")
    }
    queue = study.parent / "research/release/evaluation/queue/README.md"
    documents = {}
    for line in queue.read_text().splitlines():
        if line.startswith(("| Submit with the consumer paused |", "| Resume the consumer |")):
            fields = line.split("|")
            documents[fields[1].strip()] = int(fields[-2])
    with (study.parent / "lab/collector/recordings/app-metrics.ndjson").open() as metrics:
        sample = json.loads(next(metrics))["response"][0]["payload"]["records"][0]
    observed = {
        "Pause": documents["Submit with the consumer paused"] > 0,
        "Resume": documents["Resume the consumer"] == 1,
        "Threshold": sample["total"] >= 1_200_000 * sample["count"],
    }
    key = dict.fromkeys(("Submission", "Repeat", "Traffic"), "Unknown")
    key.update({q: "Yes" if value else "No" for q, value in observed.items()})
    if {row["question"]: row["expected"] for row in records["questions"]} != key:
        raise ValueError("The answer key differs from the protocol and the recorded observations.")

    readings = {q: [value] for q, value in observed.items()}
    if cut in (1, 6, 7):
        readings["Threshold"].clear()
    if cut in (3, 4):
        total = 2_399_998 if cut == 3 else 2_400_000
        readings["Threshold"].append(total >= 1_200_000 * 2)
    findings = []
    pending = defaultdict(set)
    for row in records["questions"] + records["investigations"]:
        question, probe, reason = row["question"], row["probe"], row["reason"]
        votes = readings.get(question, [])
        yes, no = votes.count(True), votes.count(False)
        if yes and no:
            result, reason = "Conflict", "The readings disagree."
        elif votes:
            result = "Yes" if yes else "No"
        else:
            result = "Unknown"
            if question in observed:
                reason = "No current reading."
        if result in ("Unknown", "Conflict"):
            pending[probe].add(question)
        findings.append(dict(question=question, claim=row["claim"], result=result,
                             yes=yes, no=no, probe=probe, reason=reason))
    experiments = [
        dict(probe=probe, open=len(questions),
             priority=1 + sum(len(other) > len(questions) for other in pending.values()))
        for probe, questions in pending.items()
    ]

    reviews = {row["key"]: row for row in records["assessment"]}
    answers = {q: {} for q in key}
    ideas = {}
    scores = []
    order = []
    for investigator in records["investigators"]:
        author = investigator["alias"]
        source = study / investigator["file"]
        proposals = []
        correct = wrong = missed = justified = unjustified = 0
        for number, line in enumerate(source.read_text().splitlines(), 1):
            row = json.loads(line)
            submission = f"{source.stem}-{number}"
            review = reviews[submission]
            if row["type"] == "idea":
                ideas[submission] = row
                proposals.append(review)
                continue
            question, answer = row["question"], row["answer"]
            if author in answers[question]:
                continue
            answers[question][author] = answer
            if answer != "Unknown":
                correct += answer == key[question]
                wrong += answer != key[question]
            elif key[question] != "Unknown":
                missed += 1
            elif review["pair"]:
                justified += 1
            else:
                unjustified += 1
        scores.append(dict(
            author=author, correct=correct, wrong=wrong, missed=missed,
            justified=justified, unjustified=unjustified, answered=correct + wrong,
            possible=len(observed), ideas=len(proposals),
            paired=sum(p["pair"] for p in proposals),
            signals=sum(p["signal"] for p in proposals),
            sources=sum(p["source"] for p in proposals),
        ))
        order.append((wrong, -correct, -justified))
    for score, position in zip(scores, order):
        score["rank"] = 1 + sum(other < position for other in order)
    agreement = [
        dict(question=q, variants=len(set(replies.values())), authors=len(replies))
        for q, replies in answers.items()
    ]

    members = [dict(key=k, title=idea["title"]) for k, idea in ideas.items()]
    groups = defaultdict(list)
    for row in records["classifications"]:
        row["workload"] = ideas[row["submission"]]["workload"]
        if cut >= 7 and row["key"] == "cedar-9":
            row["pattern"] = "Name and destination differ"
        for axis in ("pattern", "cause", "symptom", "protection", "difficulty", "workload"):
            groups[axis, row[axis]].append(row)
    topics = []
    includes = []
    for (axis, term), group in groups.items():
        submissions = {row["submission"] for row in group}
        includes.extend((axis, term, k) for k in sorted(submissions))
        topics.append(dict(
            axis=axis, term=term, ideas=len(submissions),
            questions=len({row["question"] for row in group}),
            workloads=len({row["workload"] for row in group}),
            causes=len({row["cause"] for row in group}),
            symptoms=len({row["symptom"] for row in group}),
        ))
    return {
        "support": {"Finding": findings},
        "priorities": {"Experiment": experiments},
        "topics": {"Topic": topics, "Member": members, "Includes": includes},
        "comparison": {"Score": scores, "Agreement": agreement},
    }
