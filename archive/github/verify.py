"""Check the immutable issue snapshot offline. Run with Python 3.10+."""
import hashlib
import json
from datetime import datetime
from pathlib import Path

root = Path(__file__).resolve().parent
manifest = json.loads((root / "manifest.json").read_bytes())


def check(ok, subject):
    if not ok:
        raise ValueError(subject)


for name, digest in manifest["sha256"].items():
    check(hashlib.sha256((root / name).read_bytes()).hexdigest() == digest, name)

files = sorted((root / "issues").glob("*.json"))
rows = {int(p.stem): json.loads(p.read_bytes()) for p in files}
check({f"issues/{n}.json" for n in rows} == {
    p for p in manifest["sha256"] if p.startswith("issues/")
}, "issue set")
ids, comments, events, children, blockers = set(), set(), set(), set(), set()
index = (root / "README.md").read_text(encoding="utf8")
for n, record in rows.items():
    issue = record["issue"]
    rel = record["relationships"]
    check(issue["number"] == n and issue["id"] not in ids, n)
    ids.add(issue["id"])
    check(issue["html_url"] == f"https://github.com/abossard/sattle/issues/{n}", n)
    check(f"[#{n}](issues/{n}.json)" in index, n)
    check((issue["state"] == "open") == (issue["closed_at"] is None), n)
    check(issue["comments"] == len(record["comments"]), n)
    for item in [issue, *record["comments"]]:
        start, end = (datetime.fromisoformat(item[k].replace("Z", "+00:00"))
                      for k in ("created_at", "updated_at"))
        check(start <= end and item["body"].strip() and item["user"]["login"], n)
    for comment in record["comments"]:
        check(comment["id"] not in comments, n)
        comments.add(comment["id"])
        check(comment["html_url"] == issue["html_url"] + "#issuecomment-" + str(comment["id"]), n)
    for event in record["timeline"]:
        check(event["node_id"] not in events, n)
        events.add(event["node_id"])
    check({e["node_id"] for e in record["timeline"] if e["event"] == "commented"}
          == {c["node_id"] for c in record["comments"]}, n)
    for child in rel["subIssues"]:
        children.add((n, child["number"]))
    for target in rel["blocking"]:
        blockers.add((n, target["number"]))
check(children == {(r["relationships"]["parent"]["number"], n)
                   for n, r in rows.items() if r["relationships"]["parent"]}, "parents")
check(blockers == {(b["number"], n) for n, r in rows.items()
                   for b in r["relationships"]["blockedBy"]}, "dependencies")
check(sorted(n for n, r in rows.items() if r["issue"]["state"] == "open")
      == manifest["open_numbers"], "open issues")
counts = dict(issues=len(ids), open=len(manifest["open_numbers"]),
              closed=len(ids) - len(manifest["open_numbers"]), comments=len(comments),
              timeline_entries=len(events), parent_child=len(children), blocking=len(blockers))
check(counts == manifest["counts"], counts)
print("Verified", len(manifest["sha256"]), "files", counts)
