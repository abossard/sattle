"""Freehand hook (JSON on stdin), or --worker followed by Freehand print-mode arguments."""
import json
import os
from pathlib import Path
import subprocess
import sys

from command_guard import refusal
from lifecycle import transition


def report(event, sid, message):
    """Report only to this pane, conditional on the state we just read."""
    pane, session = (os.getenv(k) for k in ('TUIOS_PANE_ID', 'TUIOS_SESSION'))
    if not (pane and session and sid and event):
        return
    target = ['-s', session, '-w', pane]
    try:
        data = json.loads(subprocess.check_output(['tuios', 'get-agent-state', *target, '--json'], timeout=3))
        if (data.get('success') is not True or data.get('window_id') != pane or
                data.get('agent_session_id') not in ('', sid)):
            return
        current = data.get('state')
        after = transition('pane', 'starting' if current == 'none' else current, event)
        if after:
            subprocess.run(['tuios', 'set-agent-state', after, *target, '--if-state', current,
                            '--agent-session-id', sid, '--harness', 'freehand', '-m', message], check=True, timeout=3)
    except (OSError, ValueError, subprocess.SubprocessError):
        # State reports do not decide whether a command or a worker succeeded.
        print('Cannot report the Freehand pane state.', file=sys.stderr)


def hook(data):
    name, sid = data.get('event'), data.get('session')
    if name == 'pre_bash':
        reason = refusal(data['command'], Path(data['cwd']))
        if reason:
            sys.exit('Sattle refused: ' + reason)
    if name in ('on_session_start', 'pre_bash'):
        report('work', sid, 'Freehand worker running')


def worker(args):
    # Print mode does not emit post_turn. Consume its native result, never the prose or exit code as a state.
    with subprocess.Popen(['freehand', '--json', *args], env={**os.environ, 'SATTLE_WORKER': '1'},
                          stdout=subprocess.PIPE, text=True) as proc:
        sid, summary = None, None
        for line in proc.stdout:
            try:
                record = json.loads(line)
            except ValueError:
                continue
            if not isinstance(record, dict):
                continue
            kind = record.get('type')
            if kind == 'session' and record.get('schema') == 1:
                sid = record.get('id')
            elif kind == 'result':
                status = record.get('status')
                session_path = record.get('session')
                if sid and isinstance(session_path, str) and Path(session_path).name == sid:
                    event = {'done': 'finish', 'replied': 'finish', 'error': 'error',
                             'stopped_usage_limit': 'error', 'stopped_refusal': 'error'}.get(status)
                    report(event, sid, f'Freehand: {status}')
                summary = record.get('summary')
            elif kind in ('model_call', 'tool_start', 'tool_end', 'context_edit'):
                print(f'Freehand: {kind}', file=sys.stderr, flush=True)
        code = proc.wait()
        if summary:
            print(summary, file=sys.stderr if code else sys.stdout)
        return code if code >= 0 else 128 - code


if __name__ == '__main__':
    if sys.argv[1:2] == ['--worker']:
        sys.exit(worker(sys.argv[2:]))
    if os.getenv('SATTLE_WORKER') == '1':
        hook(json.load(sys.stdin))
