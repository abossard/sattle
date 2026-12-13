"""Construct the constant comparison answers from the independent roster."""
from collections import defaultdict


def controls(roster):
    slots = sorted((r for r in roster if r.get("cohort", "scored") == "scored"),
                   key=lambda r: (r["start"], r["id"]))
    receivers = {r["destination"] for r in slots if r["target"] == "received"}
    outputs = {"unknown": [], "negative": [], "healthy": [], "unhealthy": [], "all-pairs": []}
    outputs.update(("constant/"+uid, []) for uid in sorted(receivers))
    seen = defaultdict(set)
    for r in slots:
        target, source = r["target"], r["source"]
        if target in ("latency", "quality"):
            continue
        identity = {"receipt": r["receipt"]} if "receipt" in r else (
            {"observed": r["observed"]} if "observed" in r else {})
        if not identity:
            continue
        if "receipt" in identity:
            scope = (source, target)
            if identity["receipt"] in seen[scope]:
                raise ValueError("Ambiguous comparison receipt")
            seen[scope].add(identity["receipt"])
        answer = dict(id=r["id"], source=source, target=target, at=max(r["start"], r.get("observed", r["start"])),
                      **identity)
        outputs["negative"].append(answer | {"value": False})
        if target == "health":
            outputs["healthy"].append(answer | {"value": True})
            outputs["unhealthy"].append(answer | {"value": False})
        if target not in ("received", "transport"):
            continue
        if source == r["destination"]:
            raise ValueError("A controller pair must have distinct endpoints")
        outputs["all-pairs"].append(answer | {"value": True})
        if target == "received":
            for uid in receivers:
                outputs["constant/"+uid].append(answer | {"value": r["destination"] == uid})
    for records in outputs.values():
        records.sort(key=lambda p: (p["at"], p["id"]))
        for cut, record in enumerate(records, 1):
            record["cut"] = cut
    return outputs
