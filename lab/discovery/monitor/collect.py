"""Read one bounded Log Analytics interval and pass only converted observations to stdout."""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import subprocess
import sys
from uuid import UUID

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "collector"))
import sources

PLATFORM = json.loads((HERE / "platform.json").read_text())
ENDPOINT = "https://api.loganalytics.azure.com"
SPANS = ["AppRoleName", "AppRoleInstance", "Id", "OperationId", "ParentId", "DurationMs", "Success", "ItemCount"]
TRACES = {name: ", ".join(["TimeGenerated", "_ResourceId", "_ItemId=tostring(column_ifexists('_ItemId', ''))", *SPANS])
          for name in ("AppDependencies", "AppRequests")}


def read(workspace, start, end, assisted):
    tables = PLATFORM | TRACES if assisted else PLATFORM
    for seq, (table, fields) in enumerate(tables.items()):
        query = (f"{table} | where TimeGenerated >= datetime({sources.iso(start)}) "
                 f"and TimeGenerated < datetime({sources.iso(end)}) | project {fields} "
                 "| order by TimeGenerated asc, _ItemId asc | take 10001")
        try:
            response = sources.az_rest(ENDPOINT + "/v1/workspaces/" + str(workspace) + "/query",
                                       audience=ENDPOINT,
                                       body={"query": query, "timespan": f"{sources.iso(start)}/{sources.iso(end)}"})
            sources.check_query(response)
            result, = [x for x in response["tables"] if x["name"] == "PrimaryResult"]
            if len(result["rows"]) > 10000:
                raise sources.ReadError("Truncated")
        except (sources.ReadError, subprocess.TimeoutExpired, ValueError, KeyError, TypeError):
            response = {"lost": 0, "time": sources.iso(start)}
        yield {"v": 1, "seq": seq, "source": table, "capturedAt": sources.iso(datetime.now(timezone.utc)),
               "meta": {"from": sources.iso(start), "until": sources.iso(end)}, "payload": response}


def convert(records, assisted):
    command = ["node", HERE.parent / "convert.mjs"]
    if assisted:
        command.append("--assisted")
    with subprocess.Popen(command, stdin=subprocess.PIPE, text=True, encoding="utf-8") as converter:
        for record in records:
            print(sources.compact(record), file=converter.stdin, flush=True)
        converter.stdin.close()
    if converter.returncode:
        raise SystemExit("Conversion failed. Discard the incomplete result.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--workspace", type=UUID)
    mode.add_argument("--replay", type=Path)
    parser.add_argument("--start", type=sources.instant)
    parser.add_argument("--end", type=sources.instant)
    parser.add_argument("--assisted", action="store_true")
    args = parser.parse_args()
    if args.workspace:
        if not args.start or not args.end or args.start >= args.end:
            parser.error("Set one increasing UTC interval with --start and --end.")
        convert(read(args.workspace, args.start, args.end, args.assisted), args.assisted)
    else:
        with args.replay.open(encoding="utf-8") as lines:
            convert((json.loads(line) for line in lines if line.strip()), args.assisted)
