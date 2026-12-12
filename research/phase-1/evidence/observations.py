"""Offline rechecks. Optional --local reads private Hubble files, printing counts only."""
from collections import Counter, defaultdict
from datetime import datetime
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

# Per ordered address/port tuple retain only counts, never the tuple, time, or identifier.
# Bucket nearest deltas rather than releasing exact timings.
def summarize(path):
    groups = defaultdict(lambda: ([], []))
    with path.open() as lines:
        for line in lines:
            f = json.loads(line)['payload'].get('flow', {})
            a, b = f.get('source', {}), f.get('destination', {})
            tcp = f.get('l4', {}).get('TCP', {})
            if not (a.get('namespace') == b.get('namespace') == 'sattle-demo'
                    and a.get('pod_name', '').startswith('intruder-')
                    and b.get('pod_name', '').startswith(('api-', 'db-'))
                    and tcp.get('destination_port') == 8080):
                continue
            key = f['IP']['source'], tcp['source_port'], f['IP']['destination'], tcp['destination_port']
            direction = (f.get("traffic_direction"), f.get("verdict"), f.get("is_reply", "absent"))
            kind = [('EGRESS', 'FORWARDED', False), ('INGRESS', 'DROPPED', 'absent')].index(direction)
            groups[key][kind].append(datetime.fromisoformat(f['time'].replace('Z', '+00:00')))
    histogram = Counter()
    for fs, ds in groups.values():
        near = sum(any(abs((f - d).total_seconds()) < 0.01 for d in ds) for f in fs)
        multiple = sum(sum(abs((f - d).total_seconds()) < 1 for d in ds) > 1 for f in fs)
        histogram[len(fs), len(ds), near, multiple] += 1
    return [[*key, n] for key, n in sorted(histogram.items())]


fixture = Path(__file__).with_name('flow-counts.json')
if '--local' in sys.argv:
    paths = sorted((ROOT / 'lab/captures').glob('*/hubble/flows.ndjson'))
    if len(paths) != 2:
        raise SystemExit('Expected two retained recordings')
    actual = [summarize(path) for path in paths]
    if actual != json.loads(fixture.read_text()):
        raise AssertionError('private counts differ')

histograms = json.loads(fixture.read_text())
for histogram, expected in zip(histograms, [(129, 512, 129, 129), (80, 322, 80, 80)], strict=True):
    totals = tuple(sum(row[i] * row[4] for row in histogram) for i in range(4))
    if totals != expected:
        raise AssertionError(totals)
    print('Stored aggregate: forwards, drops, nearby, multiple', totals)
