"""Private, offline analysis. Print only counts for each retained lab capture."""
from collections import Counter, defaultdict
from datetime import datetime
import json
from pathlib import Path

paths = sorted(Path("lab/captures").glob("*/hubble/flows.ndjson"))
if not paths:
    raise SystemExit("Local Hubble captures unavailable")
for path in paths:
    points, counts = defaultdict(list), Counter()
    with path.open() as stream:
        for line in stream:
            payload = json.loads(line)["payload"]
            counts["records"] += 1
            if "flow" not in payload:
                counts["no_flow"] += 1
                if "lost_events" in payload:
                    counts["lost_events"] += int(payload["lost_events"].get("num_events_lost", 0))
                continue
            flow = payload["flow"]
            counts["l7"] += int("l7" in flow)
            tcp = flow.get("l4", {}).get("TCP", {})
            if flow.get("is_reply") or tcp.get("destination_port") != 8080:
                continue
            a, b = flow.get("source", {}), flow.get("destination", {})
            if a.get("namespace") != "sattle-demo" or b.get("namespace") != "sattle-demo":
                continue
            if not a.get("pod_name", "").startswith("intruder-"):
                continue
            if not b.get("pod_name", "").startswith(("api-", "db-")):
                continue
            pair = flow["traffic_direction"], flow["verdict"]
            counts[pair] += 1
            counts["syn"] += int(bool(tcp.get("flags", {}).get("SYN")))
            key = (flow["IP"]["source"], tcp["source_port"],
                   flow["IP"]["destination"], tcp["destination_port"])
            points[key].append((pair, datetime.fromisoformat(flow["time"].replace("Z", "+00:00"))))
    for group in points.values():
        for pair, time in group:
            if pair == ("EGRESS", "FORWARDED"):
                counts["also_dropped"] += int(any(
                    q == ("INGRESS", "DROPPED") and abs((t - time).total_seconds()) < 1
                    for q, t in group))
    print(dict(counts))
