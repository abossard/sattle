from contextlib import suppress
import copy
import json
import os
from pathlib import Path
import pty
import re
import shlex
import shutil
import subprocess
import sys
import tempfile
import time
import unittest

from check import HERE, NUMBERS, READINGS, answer, expected, graph, load, moments, numbers
from run import schedule

ROOT = HERE.parents[3]
RECORDING = HERE / 'recordings/2026-12-14-transcribed'
WAIT = 0.4


def python(script, *args, **options):
    return subprocess.run([sys.executable, '-B', HERE / script, *map(str, args)], text=True, capture_output=True, **options)


class CheckTests(unittest.TestCase):
    rows = load(RECORDING)

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)

    def graph(self, rows, **options):
        (self.folder / 'rows.ndjson').write_text('\n'.join(map(json.dumps, rows)))
        return graph(self.folder, rows[-1]['capturedAt'], **options)

    def test_recording_has_the_numbers_of_the_published_table(self):
        text = (HERE.parent / 'queue/README.md').read_text().split('## Local order delivery on 14 December 2026')[1]
        table = [[cell.strip() for cell in line.split('|')[2:6]] for line in text.splitlines() if line.startswith('| ')][2:]
        published = [tuple(int(cell) if cell.isdigit() else None for cell in line) for line in table]
        self.assertEqual(published, NUMBERS['paused'])
        self.assertEqual([numbers(records) for _, records, _ in moments(self.rows)], published)
        self.assertTrue(all(row['meta']['origin'].startswith('transcribed') for row in self.rows))

    def test_answer(self):
        for readings, sent, result in [
            ((201, 0, 0, 0), 1, 'No'), ((201, 0, 1, 0), 1, 'No'), ((201, 0, 0, 1), 1, 'Yes'), ((201, 0, 1, 1), 1, 'Unknown'),
            ((201, 0, 0, 1), 2, 'Unknown'), ((201, 0, 1, 2), 2, 'Unknown'), ((201, 0, 0, 2), 2, 'Yes'), ((500, 0, 0, 0), 1, 'No'),
            ((None, 0, 0, 1), 1, 'Unknown'), ((201, None, 0, 1), 1, 'Unknown'), ((201, 0, None, 1), 1, 'Unknown'),
            ((201, 0, 0, None), 1, 'Unknown'),
        ]:
            with self.subTest(readings=readings, sent=sent):
                self.assertEqual(answer(readings, sent), result)
                rows = copy.deepcopy([history for _, _, history in moments(self.rows)][sent + 1])
                for name, value in zip(READINGS, readings):
                    last = [row for row in rows if row['payload']['key'].endswith(f'/{name}')][-1]
                    last['payload']['values']['value'] = value
                    if value is None:
                        last['payload'] = dict(key=last['payload']['key'], deleted=True)
                facts = self.graph(rows)
                self.assertEqual(facts, expected(rows))
                self.assertEqual(facts['paused-1', f'order {sent}']['inDatabase'], result)

    def test_expected_facts_at_each_moment(self):
        orders = [[], ['No'], ['Yes'], ['Yes', 'Yes']]
        for (now, _, history), answers, readings in zip(moments(self.rows), orders, NUMBERS['paused'], strict=True):
            with self.subTest(moment=now['moment']):
                self.assertEqual(expected(history), {
                    ('paused-1', 'queue'): dict(moment=now['moment'], waiting=readings[1], withoutReceipt=readings[2]),
                    ('paused-1', 'database'): dict(moment=now['moment'], documents=readings[3]),
                    **{('paused-1', f'order {number}'): dict(accepted='Yes', AcceptedBy='queue', inDatabase=result,
                                                             StoredIn='database' if result == 'Yes' else None)
                       for number, result in enumerate(answers, 1)}})

    def test_each_absent_reading_gives_unknown(self):
        for now, records, history in moments(self.rows):
            for row in records:
                if row['source'] != 'records:Reading':
                    continue
                with self.subTest(moment=now['moment'], reading=row['payload']['values']['name']):
                    rest = [other for other in history if other is not row]
                    facts = self.graph(rest)
                    self.assertEqual(facts, expected(rest))
                    if sent := sum(other['source'] == 'records:Submission' for other in history):
                        order = facts['paused-1', f'order {sent}']
                        self.assertEqual((order['inDatabase'], order['StoredIn']), ('Unknown', None))

    def test_a_changed_rule_gives_a_different_graph(self):
        source = HERE / 'definitions/pausedOrder.shop.gkql.json'
        for old, new, absent in [
            ('"default": 201', '"default": 200', None),
            ('"args": [{"ref": "documents"}, {"lit": 0}]', '"args": [{"ref": "documents"}, {"lit": 9}]', None),
            ('"args": [{"ref": "readings"}, {"lit": 3}]', '"args": [{"ref": "readings"}, {"lit": 0}]', 'order sent/waiting'),
        ]:
            with self.subTest(change=new):
                definitions = self.folder / 'definitions'
                shutil.copytree(HERE / 'definitions', definitions, dirs_exist_ok=True)
                self.assertEqual(source.read_text().count(old), 1)
                (definitions / source.name).write_text(source.read_text().replace(old, new))
                rows = [row for row in self.rows[:10] if absent is None or not row['key'].endswith(absent)]
                self.assertNotEqual(self.graph(rows, definitions=definitions), expected(rows))

    def test_a_folder_without_records_is_not_a_pass(self):
        foreign = [json.dumps(row) for row in self.rows if row['source'] != 'records:Moment']
        for name, lines in [('absent', None), ('empty', []), ('different experiment', foreign)]:
            with self.subTest(name):
                folder = self.folder / name
                if lines is not None:
                    folder.mkdir()
                    (folder / 'rows.ndjson').write_text('\n'.join(lines))
                result = python('check.py', folder)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(f'No records of this experiment in {folder}', result.stderr)


class RunTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)
        self.state = self.folder / 'state.json'
        self.out = self.folder / 'out'
        command = self.folder / 'docker'
        command.write_text(f'#!/bin/sh\nexec "{sys.executable}" -B "{HERE / "fake_docker.py"}" "$@"\n')
        command.chmod(0o755)
        self.environment = {**os.environ, 'PATH': f'{self.folder}:{os.environ["PATH"]}', 'FAKE_DOCKER_STATE': str(self.state)}

    def prepare(self, **faults):
        shutil.rmtree(self.out, ignore_errors=True)
        self.state.write_text(json.dumps(dict(running=[], paused=False, messages=[], documents=[], calls=[], faults=faults)))

    def calls(self, *names):
        return [name for call in json.loads(self.state.read_text())['calls'] for name in names if name in call['args']]

    def test_schedule_has_each_case_in_each_pair_and_follows_the_seed(self):
        for seed in range(20):
            trials = schedule(4, seed)
            self.assertEqual(trials, schedule(4, seed))
            for number in range(4):
                self.assertEqual(set(trials[2*number:2*number + 2]), {f'paused-{number + 1}', f'running-{number + 1}'})
        self.assertEqual({schedule(1, seed)[0] for seed in range(20)}, {'paused-1', 'running-1'})

    def test_four_moments_of_both_cases(self):
        self.prepare()
        result = python('run.py', '--repeat', 2, '--wait', WAIT, '--seed', 7, '--out', self.out, env=self.environment)
        self.assertEqual((result.returncode, result.stderr), (0, ''), result.stdout)
        found = {}
        for now, records, _ in moments(load(self.out)):
            found.setdefault(now['trial'], []).append(numbers(records))
        self.assertEqual(list(found), schedule(2, 7))
        self.assertEqual(found, {trial: NUMBERS[trial.split('-')[0]] for trial in found})
        self.assertEqual(self.calls('pause', 'unpause', 'down'), ['pause', 'unpause'] * 2 + ['down'])
        calls = json.loads(self.state.read_text())['calls']
        gaps = [call['at'] - before['at'] for before, call in zip(calls, calls[1:]) if 'rabbitmqctl' in call['args']]
        self.assertTrue(all(gap >= WAIT for number, gap in enumerate(gaps) if number % 4), gaps)
        result = python('check.py', self.out)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        for line in ('with Docker simulation (fake_docker.py)', 'at 0 of 16 moments',
                     'paused consumer that show the expected numbers: 2 of 2',
                     'running consumer that show the expected numbers: 2 of 2'):
            self.assertIn(line, result.stdout)

    def test_a_failed_reading_is_absent(self):
        for command, absent in [('node', {0}), ('rabbitmqctl', {1, 2}), ('mongosh', {3})]:
            with self.subTest(command=command):
                self.prepare(**{command: dict(error='no answer')})
                result = python('run.py', '--wait', 0, '--out', self.out, env=self.environment)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertIn('No reading of the', result.stderr)
                for _, records, history in moments(load(self.out)):
                    readings = numbers(records)
                    self.assertTrue(all((readings[n] is None) == (n in absent) for n in (1, 2, 3)))
                    answers = {fact['inDatabase'] for fact in expected(history).values() if 'inDatabase' in fact}
                    self.assertLessEqual(answers, {'Unknown'})

    def test_containers_are_removed_after_a_fault_or_a_signal(self):
        paused_first = next(str(seed) for seed in range(20) if schedule(1, seed)[0] == 'paused-1')
        close = dict(node=lambda process, screen: screen.close())
        for name, faults, actions in [
            ('fault', dict(up=dict(error='no image')), {}),
            ('terminate', dict(node=dict(delay=60)), dict(node=lambda process, screen: process.terminate())),
            ('close the terminal', dict(node=dict(delay=60)), close),
            ('nohup', dict(node=dict(delay=1)), close),
            ('Ctrl+C two times', dict(node=dict(delay=60), down=dict(delay=3)),
             dict.fromkeys(['node', 'down'], lambda process, screen: screen.write(b'\x03'))),
        ]:
            with self.subTest(name):
                self.prepare(**faults)
                screen, terminal = pty.openpty()
                command = [sys.executable, '-B', HERE / 'run.py', '--seed', paused_first, '--wait', '0', '--out', self.out]
                process = subprocess.Popen(['nohup', *command] if name == 'nohup' else command, cwd=self.folder,
                                           env=self.environment, preexec_fn=lambda: os.login_tty(terminal))
                os.close(terminal)
                with open(screen, 'r+b', buffering=0) as screen:
                    for command, action in actions.items():
                        while process.poll() is None and not self.state_has(command):
                            time.sleep(0.05)
                        action(process, screen)
                    with suppress(OSError, ValueError):
                        while screen.read(1024):
                            pass
                    self.assertEqual(process.wait(60) == 0, name == 'nohup')
                self.assertEqual(self.calls('pause', 'unpause', 'down'), ['pause', 'unpause', 'down'] if actions else ['down'])
                self.assertEqual(json.loads(self.state.read_text())['running'], [])

    def test_a_failed_removal_gives_a_command_that_removes_the_containers(self):
        for error in ('daemon busy', 0):
            with self.subTest(error=error):
                self.prepare(rabbitmq=dict(error='no image'), down=dict(error=error))
                result = python('run.py', '--out', self.out, env=self.environment)
                self.assertNotEqual(result.returncode, 0)
                command = shlex.split(result.stderr.splitlines()[-1])
                self.assertEqual(command[:3], ['docker', 'compose', '--project-name'])
                state = json.loads(self.state.read_text())
                self.assertEqual(state['running'], ['documentdb'])
                self.state.write_text(json.dumps({**state, 'faults': {}}))
                subprocess.run(command, check=True, env=self.environment)
                self.assertEqual(json.loads(self.state.read_text())['running'], [])

    def state_has(self, name):
        try:
            return bool(self.calls(name))
        except ValueError:
            return False

    def test_no_container_starts_without_docker_or_with_an_incorrect_option(self):
        for faults, options, message in [(dict(info=dict(error='no daemon')), [], 'Start Docker'),
                                         ({}, ['--repeat', 0], '--repeat must be 1 or more'),
                                         ({}, ['--wait', -1], '--wait must be 0 or more')]:
            with self.subTest(message):
                self.prepare(**faults)
                result = python('run.py', *options, '--out', self.out, env=self.environment)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(message, result.stderr)
                self.assertEqual(self.calls('compose'), [])
                self.assertFalse(self.out.exists())


class ComposeTests(unittest.TestCase):
    def test_images_are_the_pinned_public_images(self):
        text = (HERE / 'compose.yaml').read_text()
        pins = {f'{entry["image"]}@{entry["linux_amd64"]}'
                for entry in json.loads((ROOT / 'research/phase-1/sample-images.json').read_text())}
        images = re.findall(r'^    image: (\S+)$', text, re.MULTILINE)
        self.assertEqual(len(images), 4)
        self.assertLessEqual(set(images), pins)
        self.assertNotIn('ports:', text)

    @unittest.skipUnless(shutil.which('docker'), 'needs the docker command, but no running Docker')
    def test_docker_reads_the_compose_file(self):
        command = ['docker', 'compose', '--file', HERE / 'compose.yaml', 'config', '--format', 'json']
        environment = {**os.environ, 'DOCKER_HOST': 'unix:///no-docker'}
        config = json.loads(subprocess.run(command, check=True, capture_output=True, env=environment).stdout)
        self.assertEqual(list(config['networks'].values())[0]['internal'], True)
        self.assertEqual({name: list(service['networks']) for name, service in config['services'].items()},
                         {name: ['shop'] for name in ('documentdb', 'rabbitmq', 'order-service', 'makeline-service')})


if __name__ == '__main__':
    unittest.main()
