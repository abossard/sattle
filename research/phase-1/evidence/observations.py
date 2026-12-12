"""Offline rechecks. Optional --local reads private Hubble files, printing counts only."""
from collections import Counter
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[3]
LAB = ROOT / "lab/collector"
sys.path.insert(0, str(LAB))
import collect

streams = json.loads((LAB / "streams.json").read_text())
cursors = {s['name']: collect.Cursor(None, {}) for s in streams}
counts = Counter()
for s, t, read in collect.replay_ticks(streams, LAB / "recordings"):
    rows, cursors[s['name']] = collect.poll(s, cursors[s['name']], t, read(None))
    counts['responses'] += 1
    for r in rows:
        counts[r['source'] if r['payload'] else 'heartbeats'] += 1
print(counts)
if counts != dict(responses=19, **{'records:RequestRow': 11, 'records:SampleRow': 91,
                                   'records:UsageRow': 24, 'records:MetricRow': 80}):
    raise AssertionError('unexpected scrubbed replay')

if '--local' in sys.argv:
    paths = sorted((ROOT / 'lab/captures').glob('*/hubble/flows.ndjson'))
    if len(paths) != 2:
        raise SystemExit('Expected two retained recordings')
    for path in paths:
        flags = Counter()
        with path.open() as lines:
            for line in lines:
                f = json.loads(line)['payload'].get('flow', {})
                a, b = f.get('source', {}), f.get('destination', {})
                tcp = f.get('l4', {}).get('TCP', {})
                if (a.get('namespace') == b.get('namespace') == 'sattle-demo'
                    and a.get('pod_name', '').startswith('intruder-')
                    and b.get('pod_name', '').startswith(('api-', 'db-'))
                    and tcp.get('destination_port') == 8080):
                    flags[(f.get('verdict'), f.get('is_reply', 'absent'),
                           bool(tcp.get('flags', {}).get('ACK')))] += 1
        print(flags)
