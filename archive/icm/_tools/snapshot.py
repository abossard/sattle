#!/usr/bin/env python3
"""Build the repository file ledger, the all-state issue ledger, and the snapshot record."""

from collections import Counter
import csv
import datetime as dt
import json
from pathlib import Path
import subprocess
import sys


ROOT = Path(__file__).resolve().parents[2]
ICM = ROOT / "icm"
REPOSITORY_LEDGER = ICM / "sources/repository/files.csv"
ISSUE_LEDGER = ICM / "sources/github/issues.csv"
SNAPSHOT = ICM / "_meta/snapshot.json"
ISSUE_REVIEW = ICM / "_meta/issue-review.csv"

DIRECT_FILES = (
    "CLAUDE.md",
    "docs/agents/",
    "scripts/orch/",
    ".agents/skills/hallmark/SKILL.md",
    ".agents/skills/repowise/",
    ".agents/skills/sattle-orchestrate/",
    ".agents/skills/sattle-work/",
    ".agents/skills/tuios/",
    ".agents/skills/icm-architect/",
    ".github/workflows/ci.yml",
    ".github/workflows/heavy.yml",
    "skills-lock.json",
)

RELATED_FILES = (
    "README.md",
    ".claude/",
    "docs/flow-discovery-and-ontology-coverage.md",
    "docs/evidence/",
    "scripts/review-flow.py",
    "scripts/package-learn.py",
    "lab/fixtures/scrub/core.mjs",
    "paper/glossary.md",
    ".github/skills/stop-slop/",
    ".github/workflows/pages.yml",
    ".github/workflows/architecture-review-pages.yml",
    "architecture-review/",
    "brainstorm/contracts/",
)

LEFTOVER_FILES = {
    ".claude/launch.json",
    ".claude/settings.json",
    ".github/workflows/heavy.yml",
    "scripts/orch/wait-status.sh",
}

FIELDS = (
    "number,title,state,stateReason,body,labels,author,createdAt,updatedAt,"
    "closedAt,comments,milestone,url,closedByPullRequestsReferences,parent,"
    "subIssues,subIssuesSummary"
).split(",")


def run(args, **kwargs):
    return subprocess.run(args, cwd=ROOT, text=True, check=True, **kwargs)


def repo_paths():
    output = subprocess.check_output(
        ["git", "ls-files", "--cached", "--others", "--exclude-standard", "-z"],
        cwd=ROOT,
    )
    paths = [item.decode("utf-8") for item in output.split(b"\0") if item]
    return sorted(path for path in paths if not path.startswith("icm/"))


def classify_file(path):
    direct = any(path == prefix or path.startswith(prefix) for prefix in DIRECT_FILES)
    related = any(path == prefix or path.startswith(prefix) for prefix in RELATED_FILES)
    if direct:
        relevance, accuracy, confidence, reason = "direct", 98, 98, "explicit current process path"
    elif related:
        relevance, accuracy, confidence, reason = "related", 94, 90, "related process or publication path"
    else:
        relevance, accuracy, confidence, reason = "domain-only", 88, 82, "no process role found by path rules"

    lower = path.lower()
    if path in LEFTOVER_FILES or any(part in lower for part in ("/archive/", "/legacy/", "/obsolete/")):
        universe = "leftover"
        if "current process" in reason:
            reason = "explicit process path retained as a documented leftover"
    else:
        universe = "live"
    if lower.endswith(("/readme.md", "agents.md", "claude.md", "context.md")):
        role = "catalog"
    elif lower.startswith("docs/agents/") or lower.endswith("/skill.md") or lower == "claude.md":
        role = "contract"
    elif lower.startswith(".agents/skills/"):
        role = "reference" if lower.endswith((".md", ".txt", ".json")) else "implementation"
    elif "/test" in lower or lower.startswith("scripts/orch/test-") or lower.startswith(".github/workflows/"):
        role = "assurance"
    elif lower.startswith("scripts/orch/") or lower.startswith(".github/"):
        role = "implementation"
    elif lower.endswith((".md", ".txt", ".rst")):
        role = "evidence"
    else:
        role = "implementation"
    if lower.endswith("license") or "test" in Path(path).name.lower():
        confidence = min(confidence, 96)
    return relevance, role, universe, accuracy, confidence, reason


def write_repository_ledger():
    rows = []
    for path in repo_paths():
        relevance, role, universe, accuracy, confidence, reason = classify_file(path)
        rows.append({
            "path": path,
            "area": path.split("/", 1)[0],
            "role": role,
            "universe": universe,
            "process_relevance": relevance,
            "source_accuracy": 100,
            "accuracy": accuracy,
            "confidence": confidence,
            "basis": reason,
        })
    REPOSITORY_LEDGER.parent.mkdir(parents=True, exist_ok=True)
    with REPOSITORY_LEDGER.open("w", newline="", encoding="utf-8") as output:
        writer = csv.DictWriter(output, fieldnames=rows[0], lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    return rows


def load_issue_review():
    with ISSUE_REVIEW.open(newline="", encoding="utf-8") as source:
        rows = list(csv.DictReader(source))
    review = {int(row["number"]): row for row in rows}
    if len(review) != len(rows):
        raise RuntimeError("issue review has duplicate issue numbers")
    return review


def load_issues(path):
    if path:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    command = [
        "gh", "issue", "list", "--repo", "abossard/sattle", "--state", "all",
        "--limit", "1000", "--json", ",".join(FIELDS),
    ]
    return json.loads(subprocess.check_output(command, cwd=ROOT, text=True))


def write_issue_ledger(issues, review):
    issue_numbers = {issue["number"] for issue in issues}
    if set(review) != issue_numbers:
        raise RuntimeError(
            f"issue review mismatch: missing={sorted(issue_numbers - set(review))[:5]}, "
            f"extra={sorted(set(review) - issue_numbers)[:5]}"
        )
    rows = []
    for issue in sorted(issues, key=lambda value: value["number"]):
        assessment = review.get(issue["number"])
        if assessment is None:
            raise RuntimeError(f"issue review is missing #{issue['number']}")
        if assessment["state"] != issue["state"]:
            raise RuntimeError(f"issue review state is stale for #{issue['number']}")
        rows.append({
            "number": issue["number"],
            "title": issue.get("title") or "",
            "state": issue.get("state") or "",
            "state_reason": issue.get("stateReason") or "",
            "universe": assessment["universe"],
            "process_relevance": assessment["process_relevance"],
            "source_accuracy": 100,
            "accuracy": int(assessment["accuracy"]),
            "confidence": int(assessment["confidence"]),
            "labels": ";".join(label["name"] for label in issue.get("labels") or []),
            "comment_count": len(issue.get("comments") or []),
            "closed_by_pr_count": len(issue.get("closedByPullRequestsReferences") or []),
            "created_at": issue.get("createdAt") or "",
            "updated_at": issue.get("updatedAt") or "",
            "closed_at": issue.get("closedAt") or "",
            "url": issue.get("url") or "",
            "basis": assessment["assessment_basis"],
        })
    ISSUE_LEDGER.parent.mkdir(parents=True, exist_ok=True)
    with ISSUE_LEDGER.open("w", newline="", encoding="utf-8") as output:
        writer = csv.DictWriter(output, fieldnames=rows[0], lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    return rows


def write_source_indexes(files, issues, revision):
    counts = {
        "file_count": len(files),
        "file_class_count": dict(Counter(row["process_relevance"] for row in files)),
        "file_universe_count": dict(Counter(row["universe"] for row in files)),
        "issue_count": len(issues),
        "issue_state_count": dict(Counter(row["state"] for row in issues)),
        "issue_class_count": dict(Counter(row["process_relevance"] for row in issues)),
    }
    github = ICM / "sources/github/_index.md"
    repository = ICM / "sources/repository/_index.md"
    header = (
        "---\n"
        "type: catalog\n"
        "status: generated\n"
        "accuracy: 100\n"
        "confidence: 100\n"
        f"assessed_at: {dt.datetime.now(dt.timezone.utc).date().isoformat()}\n"
        'assessment_basis: "Generated by icm/_tools/snapshot.py from Git and GitHub metadata."\n'
        "---\n"
        "<!-- generated by _tools/snapshot.py; do not edit -->\n\n"
    )
    github.write_text(
        header
        + "# GitHub issue sources\n\n"
        + "- [Folder contract](CONTEXT.md)\n"
        + f"- [Complete issue ledger](issues.csv) - {counts['issue_count']} issues, "
        + f"{counts['issue_state_count'].get('OPEN', 0)} open and "
        + f"{counts['issue_state_count'].get('CLOSED', 0)} closed, with all available comments counted.\n"
        + f"- [Reviewed classifications](../../_meta/issue-review.csv) - "
        + f"{counts['issue_class_count'].get('direct', 0)} direct, "
        + f"{counts['issue_class_count'].get('related', 0)} related, and "
        + f"{counts['issue_class_count'].get('domain-only', 0)} domain-only issues.\n"
        + "- [Review method](../../_meta/issue-review.md) - scope, universe rules, privacy, and check.\n"
        + "- [State issue](https://github.com/abossard/sattle/issues/122) - global ledger of process decisions.\n"
        + f"\nSnapshot revision: `{revision}`.\n",
        encoding="utf-8",
    )
    repository.write_text(
        header
        + "# Repository sources\n\n"
        + "- [Folder contract](CONTEXT.md)\n"
        + f"- [Complete file ledger](files.csv) - {counts['file_count']} eligible Git paths.\n"
        + "- [Project rules](../../../CLAUDE.md)\n"
        + "- [Worker contracts](../../../docs/agents/github-flow.md)\n"
        + "- [Orchestration implementation](../../../scripts/orch/lifecycle.py)\n"
        + "- [Default CI](../../../.github/workflows/ci.yml)\n"
        + f"\nSnapshot revision: `{revision}`.\n",
        encoding="utf-8",
    )


def main():
    issue_path = sys.argv[sys.argv.index("--issues-json") + 1] if "--issues-json" in sys.argv else None
    files = write_repository_ledger()
    review = load_issue_review()
    issues = write_issue_ledger(load_issues(issue_path), review)
    revision = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    write_source_indexes(files, issues, revision)
    now = dt.datetime.now(dt.timezone.utc).isoformat().replace("+00:00", "Z")
    record = {
        "type": "source",
        "status": "generated",
        "accuracy": 99,
        "confidence": 97,
        "assessed_at": now,
        "assessment_basis": "Git and gh metadata were copied at the source. A complete review classifies every issue and comment.",
        "repository_revision": revision,
        "issue_count": len(issues),
        "issue_comment_count": sum(int(row["comment_count"]) for row in issues),
        "issue_review_count": len(review),
        "issue_state_count": dict(Counter(row["state"] for row in issues)),
        "issue_class_count": dict(Counter(row["process_relevance"] for row in issues)),
        "issue_universe_count": dict(Counter(row["universe"] for row in issues)),
        "file_count": len(files),
        "file_class_count": dict(Counter(row["process_relevance"] for row in files)),
        "file_universe_count": dict(Counter(row["universe"] for row in files)),
        "ledgers": [
            "sources/github/issues.csv",
            "sources/repository/files.csv",
            "_meta/issue-review.csv",
        ],
    }
    SNAPSHOT.write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {len(files)} repository rows and {len(issues)} issue rows")


if __name__ == "__main__":
    main()
