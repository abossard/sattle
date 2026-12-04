#!/usr/bin/env -S python3 -B
"""The one writer of abossard/sattle issue bodies and review verdicts.

  issue.py decide N "text" [--reason FILE]     post the reason, append the next D-id, print it
  issue.py verdict N pass|fail FILE A1 A3 ...  post FILE; pass needs the review card, ticks ids, closes when all
                                               A-ids are ticked and marks the card done;
                                               fail reopens a closed issue
  issue.py new FILE --title T --area X [--milestone M]   new issue; refuses a body without A1
  issue.py edit N OLD NEW                      replace OLD (must occur once) with NEW

Every write re-reads the body just before it saves and retries if someone else saved
in between. Every outgoing text is scanned for ids, addresses and local paths.
"""
import os, json, re, subprocess, sys, datetime

from lifecycle import transition

REPO = "repos/abossard/sattle"
SECRET = [
    (r"\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b", "a GUID"),
    (r"\b\d{1,3}(?:\.\d{1,3}){3}\b", "an IPv4 address"),
    (r"[\w.+-]+@[\w-]+\.[a-z]{2,}", "an e-mail address"),
    (r"/Users/", "a local path"),
    (r"/subscriptions/", "an Azure resource path"),
    (r"hm-anboahm", "the health lab folder"),
]

def die(msg):
    sys.exit(f"issue.py: {msg}")

def gh(path, method="GET", payload=None):
    cmd = ["gh", "api", "-X", method, path]
    if payload is not None:
        cmd += ["--input", "-"]
    r = subprocess.run(cmd, input=json.dumps(payload, ensure_ascii=False) if payload is not None else None,
                       capture_output=True, text=True)
    if r.returncode:
        die(f"gh {method} {path}: {r.stderr.strip()}")
    return json.loads(r.stdout) if r.stdout.strip() else {}

# ---- calculations ----

def scan(text):
    for pat, what in SECRET:
        m = re.search(pat, text)
        if m:
            die(f"refused: the text holds {what} ({m.group(0)[:12]}...)")
    return text

def replace_once(body, old, new):
    n = body.count(old)
    if n != 1:
        die(f"anchor found {n} times, need exactly 1: {old[:60]!r}")
    return body.replace(old, new)

def next_decision(body):
    ids = [int(x) for x in re.findall(r"^- D(\d+)\b", body, re.M)]
    return (max(ids) + 1) if ids else 1

def add_decision(body, line):
    """Insert line after the last D-entry of the '## Decisions' section (made if missing)."""
    m = re.search(r"^## Decisions.*$", body, re.M)
    if not m:
        return body.rstrip("\n") + "\n\n## Decisions\n" + line + "\n"
    end = re.search(r"^## ", body[m.end():], re.M)
    sec_end = m.end() + end.start() if end else len(body)
    section = body[m.end():sec_end]
    last = list(re.finditer(r"^- D\d+\b.*$", section, re.M))
    at = m.end() + (last[-1].end() if last else len(section.rstrip("\n")))
    return body[:at] + "\n" + line + body[at:]

def tick(body, ids):
    for i in ids:
        body = replace_once(body, f"- [ ] {i} ", f"- [x] {i} ")
    return body

def all_ticked(body):
    return (re.search(r"^- \[x\] A\d+\b", body, re.M) is not None and
            re.search(r"^- \[ \] A\d+\b", body, re.M) is None)

# ---- actions ----

def save(n, transform):
    """Read, transform, re-check the body did not move, save. Three tries."""
    for _ in range(3):
        issue = gh(f"{REPO}/issues/{n}")
        new = transform(issue["body"] or "")
        if gh(f"{REPO}/issues/{n}")["updated_at"] != issue["updated_at"]:
            continue
        scan(new)
        gh(f"{REPO}/issues/{n}", "PATCH", {"body": new})
        return new
    die(f"#{n} changed three times while saving; try again")

def comment(n, text):
    return gh(f"{REPO}/issues/{n}/comments", "POST", {"body": scan(text)})["html_url"]

def review_card(n, session):
    result = subprocess.check_output(["tuios", "task", "ls", "-s", session, "--json"],
                                     text=True)
    board = json.loads(result)
    cards = [t for t in board["tasks"] if t["project"] == "github.com/abossard/sattle"
             and t["title"].startswith(f"#{n} ")]
    if board["success"] is not True or len(cards) != 1:
        die("cannot identify one issue card")
    card, = cards
    state = "blocked" if card["blocked"] is not None else card["stage"]
    if transition("issue", state, "record_pass") is None:
        die(f"cannot record a pass for #{n} in state {state!r}")
    return card["id"]

def main(a):
    if not a:
        die(__doc__)
    verb = a[0]
    if verb == "decide":
        n, text = a[1], a[2]
        reason = open(a[a.index("--reason") + 1]).read() if "--reason" in a else text
        url = comment(n, reason)
        today = datetime.date.today().isoformat()
        holder = {}
        def t(body):
            d = next_decision(body)
            holder["d"] = d
            return add_decision(body, f"- D{d} {today}: {text} Reason: {url}")
        save(n, t)
        print(f"D{holder['d']}")
    elif verb == "verdict":
        n, kind, f, ids = a[1], a[2], a[3], a[4:]
        if kind not in {"pass", "fail"}:
            die("verdict must be pass or fail")
        session = os.environ.get("TUIOS_SESSION", "sattle-run")
        card = review_card(n, session) if kind == "pass" else None
        with open(f) as report:
            url = comment(n, report.read())
        state = gh(f"{REPO}/issues/{n}")["state"]
        if kind == "pass":
            body = save(n, lambda b: tick(b, ids)) if ids else gh(f"{REPO}/issues/{n}")["body"]
            if all_ticked(body):
                gh(f"{REPO}/issues/{n}", "PATCH", {"state": "closed"})
                subprocess.run(["tuios", "task", "done", card, "-s", session], check=True)
                print(f"closed #{n}, card {card}")
        elif kind == "fail" and state == "closed":
            gh(f"{REPO}/issues/{n}", "PATCH", {"state": "open"})
            print(f"reopened #{n}")
        print(url)
    elif verb == "new":
        body = open(a[1]).read()
        if "- [ ] A1 " not in body:
            die("the body needs criteria '- [ ] A1 ...'")
        title = a[a.index("--title") + 1]
        area = a[a.index("--area") + 1]
        ms = a[a.index("--milestone") + 1] if "--milestone" in a else "Next: weeks"
        miles = {m["title"]: m["number"] for m in gh(f"{REPO}/milestones?state=open&per_page=100")}
        if ms not in miles:
            die(f"no open milestone {ms!r}")
        r = gh(f"{REPO}/issues", "POST", {"title": scan(title), "body": scan(body),
                                          "labels": [f"area:{area}"], "milestone": miles[ms]})
        print(r["html_url"])
    elif verb == "edit":
        save(a[1], lambda b: replace_once(b, a[2], a[3]))
        print("ok")
    else:
        die(__doc__)

if __name__ == "__main__":
    main(sys.argv[1:])
