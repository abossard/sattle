import argparse
import json
from pathlib import Path
import subprocess
import tempfile

HERE = Path(__file__).resolve().parent
CLI = HERE.parents[3] / 'engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll'
READINGS = ['response', 'waiting', 'withoutReceipt', 'documents']
NUMBERS = {
    'paused': [(None, 0, 0, 0), (201, 0, 1, 0), (None, 0, 0, 1), (201, 0, 0, 2)],
    'running': [(None, 0, 0, 0), (201, 0, 0, 1), (None, 0, 0, 1), (201, 0, 0, 2)],
}


def load(capture):
    return [json.loads(line) for path in sorted(capture.glob('*.ndjson')) for line in path.read_text().splitlines()]


def moments(rows):
    starts = [n for n, row in enumerate(rows) if row['source'] == 'records:Moment']
    for start, end in zip(starts, starts[1:] + [len(rows)]):
        yield rows[start]['payload']['values'], rows[start:end], rows[:end]


def numbers(records):
    found = {row['payload']['values']['name']: row['payload']['values']['value']
             for row in records if row['source'] == 'records:Reading'}
    return tuple(found.get(name) for name in READINGS)


def answer(readings, sent):
    if None in readings:
        return 'Unknown'
    _, waiting, without_receipt, documents = readings
    if documents == 0:
        return 'No'
    return 'Yes' if documents >= sent and waiting + without_receipt == 0 else 'Unknown'


def expected(rows):
    current = {}
    for row in rows:
        payload = row['payload']
        current[row['source'], payload['key']] = {} if payload.get('deleted') else payload['values']
    kinds = {kind: [values for (source, _), values in current.items() if source == f'records:{kind}' and values]
             for kind in ('Moment', 'Submission', 'Reading')}
    value = {(r['trial'], r['moment'], r['name']): r['value'] for r in kinds['Reading']}
    facts = {}
    for trial, now in ((row['trial'], row['moment']) for row in kinds['Moment']):
        orders = {row['order']: row['moment'] for row in kinds['Submission'] if row['trial'] == trial}
        waiting, without_receipt, documents = (value.get((trial, now, name)) for name in READINGS[1:])
        facts[trial, 'queue'] = dict(moment=now, waiting=waiting, withoutReceipt=without_receipt)
        facts[trial, 'database'] = dict(moment=now, documents=documents)
        for order, moment in orders.items():
            response = value.get((trial, moment, 'response'))
            stored = answer((response, waiting, without_receipt, documents), len(orders))
            facts[trial, order] = dict(accepted={None: 'Unknown', 201: 'Yes'}.get(response, 'No'), inDatabase=stored,
                                       AcceptedBy='queue' if response == 201 else None,
                                       StoredIn='database' if stored == 'Yes' else None)
    return facts


def graph(capture, until, definitions=HERE / 'definitions'):
    if not CLI.exists():
        raise SystemExit('Build the engine first: dotnet build engine/src/Sattle.Cli -c Release')
    with tempfile.TemporaryDirectory() as out:
        run = subprocess.run(['dotnet', CLI, 'replay', capture, '--defs', definitions, '--until', until, '--out', out],
                             text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        if run.returncode or 'rejected records: 0 ' not in run.stdout:
            raise SystemExit(run.stdout)
        extent = json.loads((Path(out) / 'shop.final.snapshot.json').read_text())['extent']
    fields = dict(Order=['accepted', 'inDatabase', 'AcceptedBy', 'StoredIn'], Queue=['moment', 'waiting', 'withoutReceipt'],
                  Database=['moment', 'documents'])
    names, facts = {}, {}
    for entity in extent['entities']:
        values = {p['property']['value'].split('.')[-1]: p['value'] for p in entity['properties']}
        values = {name: int(v['value']) if v['kind'] == 'integer' else v['value'] for name, v in values.items()}
        names[entity['id']['value']] = values['trial'], values['name']
        facts[values['trial'], values['name']] = {name: values.get(name) for name in fields[entity['type']['value']]}
    for edge in extent['relationships']:
        source, target = names[edge['source']['value']], names[edge['target']['value']]
        facts[source][edge['type']['value']] = target[1] if source[0] == target[0] else target
    return facts


def main():
    parser = argparse.ArgumentParser(description='Compare the graph with a calculation that uses no GKQL, at each moment.')
    parser.add_argument('capture', type=Path, help='folder with the records')
    capture = parser.parse_args().capture
    rows = load(capture)
    steps = list(moments(rows))
    if not steps:
        raise SystemExit(f'No records of this experiment in {capture}.')
    print('Source of the numbers:', ', '.join(sorted({row['meta']['origin'] for row in rows})))
    print(f'{"Trial":<12}{"Moment":<20}{"Response":>9}{"Waiting":>9}{"No receipt":>12}{"Documents":>11}  '
          f'{"Order 1":<9}{"Order 2":<9}Graph')
    differences, trials = [], {}
    for now, records, history in steps:
        facts = expected(history)
        differences.append(facts != graph(capture, history[-1]['capturedAt']))
        found = numbers(records)
        trials.setdefault(now['trial'], []).append(found)
        response, *others = ('absent' if number is None else number for number in found)
        if not any(row['source'] == 'records:Submission' for row in records):
            response = '-'
        first, second = (facts.get((now['trial'], order), dict(inDatabase='-'))['inDatabase'] for order in ('order 1', 'order 2'))
        print(f'{now["trial"]:<12}{now["moment"]:<20}{response:>9}{others[0]:>9}{others[1]:>12}{others[2]:>11}  '
              f'{first:<9}{second:<9}{"DIFFERENT" if differences[-1] else "same"}')
    print(f'The graph differs from the separate calculation at {sum(differences)} of {len(differences)} moments.')
    for case, table in NUMBERS.items():
        found = [rows for trial, rows in trials.items() if trial.startswith(case)]
        print(f'Trials with a {case} consumer that show the expected numbers: {found.count(table)} of {len(found)}.')
    raise SystemExit(any(differences))


if __name__ == '__main__':
    main()
