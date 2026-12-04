#!/usr/bin/env -S python3 -B
"""Observe installed Freehand and tuios in one private daemon. No model service or live settings."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import threading
import time

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parents[1] / 'docs/agents/harness'
HOOK = HERE / 'freehand_harness.py'


class Reply(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        data = json.loads(self.rfile.read(int(self.headers['content-length'])))
        messages = data['messages']
        case = self.path.split('/')[1]
        code, reason = 200, 'stop'
        if case == 'error':
            code, body = 400, {'error': {'message': 'fixture error'}}
        elif case == 'refusal':
            msg, reason = {'role': 'assistant', 'content': '', 'refusal': 'fixture refusal'}, 'content_filter'
        elif not any(m['role'] == 'tool' for m in messages):
            # Even if the hook is absent, false prevents the git command from running.
            args = dict(command='false && git add -A', timeout_s=5, description='Check the fixture guard')
            tool = next(t['function']['name'] for t in data['tools'] if t['function']['name'].endswith('bash'))
            msg = dict(role='assistant', content='', tool_calls=[dict(type='function', id='guard',
                       function=dict(name=tool, arguments=json.dumps(args)))])
            reason = 'tool_calls'
        elif 'Sattle refused: add named paths only' in str([m.get('content') for m in messages if m['role'] == 'tool']):
            msg = dict(role='assistant', content='guard observed')
        else:
            code, body = 400, {'error': {'message': 'missing guard refusal'}}
        if code == 200:
            body = dict(choices=[dict(index=0, message=msg, finish_reason=reason)])
        # Hold the first model response until the test reads the live working state.
        self.server.release.wait(10)
        encoded = json.dumps(body).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(encoded)))
        self.end_headers()
        self.wfile.write(encoded)


def exercise(home, server):
    name = home.name
    env = dict(HOME=str(home), FREEHAND_HOME=str(home/'fh'), TUIOS_HARNESS_DIR=str(home/'manifests'),
               TUIOS_SERVER=name, PATH=os.environ['PATH'], TMPDIR=str(home), ZDOTDIR=str(home),
               SHELL='/bin/sh', TERM='xterm-256color', GIT_CONFIG_NOSYSTEM='1', GIT_CONFIG_GLOBAL='/dev/null')
    (home/'manifests').mkdir()
    shutil.copy(ASSETS/'freehand.toml', home/'manifests')
    (home/'fh').mkdir()
    installed = home/'.freehand/hooks/sattle'
    installed.mkdir(parents=True)
    for script in (HOOK, HERE/'command_guard.py', HERE/'lifecycle.py'):
        shutil.copy(script, installed)
    hooks = json.loads((ASSETS/'hooks.json').read_text())['hooks']
    cli = ['tuios', '--server', name]

    def read(*args):
        return subprocess.check_output([*cli, *args], env=env, cwd=home, text=True, timeout=15).strip()

    daemon = subprocess.Popen([*cli, 'daemon', '--no-restore'], env=env, cwd=home, stdout=subprocess.DEVNULL,
                              stderr=subprocess.DEVNULL)
    try:
        for _ in range(100):
            assert daemon.poll() is None
            if subprocess.run([*cli, 'ls'], cwd=home, env=env, capture_output=True).returncode == 0:
                break
            time.sleep(.05)
        else:
            raise AssertionError('Private daemon did not start')
        read('new', 'fixture', '--detach')
        doctor = json.loads(read('doctor', 'agents', '--json'))
        assert not doctor['manifest_errors'] and [(m['id'], m['path']) for m in doctor['user_manifests']] == [
            ('freehand', str(home/'manifests/freehand.toml'))]
        for case, code, state, status in [('success', 0, 'done', 'done'), ('error', 1, 'errored', 'error'),
                                         ('refusal', 0, 'errored', 'stopped_refusal')]:
            server.release.clear()
            config = dict(provider='openai-chat', api_base=f'http://127.0.0.1:{server.server_port}/{case}',
                          auth='none', model='fixture', hooks=hooks)
            (home/'fh/config.json').write_text(json.dumps(config))
            pane = read('new-window', '-s', 'fixture', case, '--cwd', str(home), '--print-id', '--keep-open',
                        '--', sys.executable, '-BEs', HOOK, '--worker', '-p', 'Exercise the fixture.')
            target = ['-s', 'fixture', '-w', pane]

            def observed(expected):
                row = json.loads(read('get-agent-state', *target, '--json'))
                return (row['success'] and row['window_id'] == pane and row['state'] == expected and
                        row['source'] == 'report' and row['harness_id'] == 'freehand'), row

            for _ in range(80):
                ok, row = observed('working')
                if ok:
                    break
                time.sleep(.05)
            else:
                raise AssertionError(('no working report', row, read('capture-pane', *target)))
            server.release.set()
            exit_event = json.loads(read('wait-for', 'window-exit', *target, '--timeout', '10000', '--json'))
            ok, row = observed(state)
            assert ok and row['message'] == 'Freehand: ' + status, (row, read('capture-pane', *target))
            assert exit_event['matched'] and exit_event['window'] == pane and exit_event['exit_code'] == code
            if case == 'success':
                assert 'guard observed' in read('capture-pane', *target)
            print(f'PASS {case}: working -> {state}; native {status}; separate process exit {code}')
    finally:
        server.release.set()
        daemon.terminate()
        daemon.wait(timeout=10)


if __name__ == '__main__':
    if not __debug__:
        sys.exit('Run with assertions enabled.')
    with tempfile.TemporaryDirectory(prefix='sat-', dir='/tmp') as tmp, ThreadingHTTPServer(('127.0.0.1', 0), Reply) as srv:
        srv.release = threading.Event()
        thread = threading.Thread(target=srv.serve_forever)
        thread.start()
        try:
            exercise(Path(tmp).resolve(), srv)
        finally:
            srv.shutdown()
            thread.join()
