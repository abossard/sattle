#!/usr/bin/env -S python3 -B
"""Small lifecycle checks. No GitHub, board or pane writes."""
import contextlib
import importlib
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import freehand_harness
import issue
from lifecycle import transition

finish_worker = importlib.import_module('finish-worker')


class LifecycleTest(unittest.TestCase):
    def test_issue_events(self):
        for state, event, result in [
            ('planned', 'claim', 'doing'), ('doing', 'check', 'verify'), ('verify', 'submit', 'review'),
            ('review', 'record_pass', 'review'), ('review', 'merge', 'merged'), ('review', 'block', 'blocked'),
            ('blocked', 'resume', 'doing'), ('merged', 'claim', None), ('doing', 'merge', None),
            ('unknown', 'record_pass', None), ('review', 'check_exit', None),
        ]:
            with self.subTest(state=state, event=event):
                self.assertEqual(transition('issue', state, event), result)

    def test_pane_events(self):
        for state, event, result in [
            ('starting', 'work', 'working'), ('working', 'ask', 'needs_input'), ('needs_input', 'work', 'working'),
            ('working', 'wait', 'idle'), ('idle', 'finish', 'done'), ('working', 'error', 'errored'),
            ('errored', 'check_exit', 'errored'), ('done', 'check_exit', 'done'), ('idle', 'check_exit', 'idle'),
            ('needs_input', 'check_exit', None), ('working', 'check_exit', None), ('unknown', 'check_exit', None),
            (None, 'check_exit', None), ('done', 'merge', None),
        ]:
            with self.subTest(state=state, event=event):
                self.assertEqual(transition('pane', state, event), result)
        self.assertIsNone(transition('other', 'idle', 'check_exit'))

    def test_hook_requires_a_known_observation_from_this_pane(self):
        row = dict(success=True, state='working', window_id='pane', agent_session_id='worker')
        for change in [dict(state=None), dict(state='unknown'), dict(success=False), dict(window_id='elsewhere'),
                       dict(agent_session_id='another worker')]:
            with self.subTest(change=change), patch.dict(freehand_harness.os.environ, TUIOS_PANE_ID='pane',
                    TUIOS_SESSION='run'), patch.object(freehand_harness.subprocess, 'check_output',
                    return_value=json.dumps({**row, **change})), patch.object(freehand_harness.subprocess, 'run') as write:
                freehand_harness.report('finish', 'worker', 'fixture result')
                write.assert_not_called()

    def test_missing_criteria_do_not_close_an_issue(self):
        self.assertFalse(issue.all_ticked("No criteria."))

    def test_verdict(self):
        project = 'github.com/abossard/sattle'
        card = dict(id='t1', title='#1 fixture', project=project, stage='review', blocked=None)
        body = '- [ ] A1 first\n- [ ] A2 second\n'
        for cards, ids, allowed, closed in [
            ([card], ['A1'], True, False), ([card], ['A1', 'A2'], True, True),
            ([dict(card, stage='doing')], [], False, False), ([dict(card, blocked='wait')], [], False, False),
            ([dict(card, stage='unknown')], [], False, False), ([card, card], [], False, False),
            ([dict(card, project='other')], [], False, False),
        ]:
            with self.subTest(cards=cards, ids=ids), tempfile.TemporaryDirectory() as tmp:
                report = Path(tmp) / 'report'
                report.write_text('fixture')
                writes = []

                def github(path, method='GET', payload=None):
                    if method == 'GET':
                        return dict(state='open', body=body, updated_at='same')
                    writes.append((method, payload))
                    return dict(html_url='fixture')

                with patch.dict(issue.os.environ, TUIOS_SESSION='fixture'), patch.object(issue, 'gh',
                        side_effect=github), patch.object(issue.subprocess, 'check_output',
                        return_value=json.dumps(dict(success=True, tasks=cards))) as read, patch.object(
                        issue.subprocess, 'run') as command, contextlib.redirect_stdout(io.StringIO()):
                    args = ['verdict', '1', 'pass', str(report), *ids]
                    if allowed:
                        issue.main(args)
                    else:
                        with self.assertRaisesRegex(SystemExit, 'cannot (identify|record)'):
                            issue.main(args)
                    read.assert_called_once_with(['tuios', 'task', 'ls', '-s', 'fixture', '--json'], text=True)
                    checked = '- [x] A1 first\n' + ('- [x]' if closed else '- [ ]') + ' A2 second\n'
                    expected = [('POST', {'body': 'fixture'}), ('PATCH', {'body': checked})] if allowed else []
                    if closed:
                        expected.append(('PATCH', {'state': 'closed'}))
                        command.assert_called_once_with(['tuios', 'task', 'done', 't1', '-s', 'fixture'], check=True)
                    else:
                        command.assert_not_called()
                    self.assertEqual(writes, expected)

    def test_finish_requires_observation_and_exit(self):
        pane = '00000000-0000-0000-0000-000000000001'
        for observed, can_check_exit in [('working', False), ('needs_input', False), ('unknown', False),
                                         ('starting', False), ('none', True), ('idle', True), ('done', True),
                                         ('errored', True)]:
            window = dict(window_id=pane, cwd='tree', started_by=dict(session='run', window='lead'), agent_state=observed)
            reads = []

            def board(command):
                reads.append(command[1])
                if command[1] == 'list-windows':
                    return json.dumps(dict(success=True, windows=[window]))
                self.assertEqual(command[1:3], ['wait-for', 'window-exit'])
                return json.dumps(dict(success=False))

            with self.subTest(observed=observed), patch.dict(finish_worker.os.environ, TUIOS_SESSION='run',
                    TUIOS_PANE_ID='lead'), patch.object(Path, 'read_text', return_value=f'run\nlead\ntree\n{pane}'), \
                    patch.object(finish_worker.subprocess, 'check_output', side_effect=board), \
                    patch.object(finish_worker.subprocess, 'run') as command:
                with self.assertRaisesRegex(ValueError, 'did not confirm' if can_check_exit else 'not at rest'):
                    finish_worker.finish('1', 't1', pane)
                self.assertEqual(reads, ['list-windows', 'wait-for'] if can_check_exit else ['list-windows'])
                command.assert_not_called()


if __name__ == '__main__':
    unittest.main()
