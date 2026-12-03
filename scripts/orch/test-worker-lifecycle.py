#!/usr/bin/env python3
"""Small installed-tool check. The outer process owns the private daemon, not a live session."""
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
from queue import Queue
import shlex
import subprocess
import sys
import tempfile
import threading
import time
import uuid

HERE = Path(__file__).resolve()
SCRIPTS = HERE.parent


def cmd(*args, **kw):
    return subprocess.check_output(args, text=True, **kw).strip()


def board(*args):
    return json.loads(cmd('tuios', *args, '-s', 'fixture', '--json'))


def ids():
    return {w['window_id'] for w in board('list-windows')['windows']}


@contextmanager
def model():
    """First call: inspect the brief in the actual worker shell. Second: use its output."""
    observed, proceed = Queue(), Queue()
    child, release = threading.Event(), threading.Event()

    class Reply(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def answer(self, data, status=200):
            payload = json.dumps(data).encode()
            self.send_response(status)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)

        def do_GET(self):
            assert self.path == '/child'
            child.set()
            release.wait(45)
            self.answer('done')

        def do_POST(self):
            assert self.path == '/v1/chat/completions'
            data = json.loads(self.rfile.read(int(self.headers['content-length'])))
            messages = data['messages']
            start = max(i for i, m in enumerate(messages) if m['role'] == 'user' and
                        'Claim card ' in m['content'])
            card, n = re.search(r'Claim card (t\d+) for issue #(\d+)', messages[start]['content']).groups()
            tools = [m for m in messages[start+1:] if m['role'] == 'tool']
            if n == '1' and tools:
                observed.put(len(tools))
                proceed.get(timeout=45)
            if not tools or (n == '1' and len(tools) < 3):
                shell = (f'set -e; tuios task claim {card}; cat tmp/briefs/{n}.md; '
                         'git branch --show-current; git rev-parse HEAD; basename "$FREEHAND_SESSION"')
                if n == '1':
                    shell = [shell + '; tuios set-agent-state working', 'tuios set-agent-state needs_input',
                             'tuios set-agent-state idle'][len(tools)]
                if n == '2':
                    shell += '; ' + shlex.join([sys.executable, str(HERE), '--edit-context'])
                if n == '3':
                    shell += '; ' + shlex.join([sys.executable, str(HERE), '--spawn-child', base + '/child'])
                args = dict(command=shell, description='Check the card, brief, branch and base', timeout_s=15)
                name = next(t['function']['name'] for t in data['tools'] if t['function']['name'].endswith('bash'))
                message = dict(role='assistant', content='', tool_calls=[dict(id=f'call_{n}_{len(tools)}', type='function',
                               function=dict(name=name, arguments=json.dumps(args)))])
                reason = 'tool_calls'
            else:
                if n == '3':
                    self.answer({'error': {'message': 'fixture failure'}}, 400)
                    return
                if n == '2':
                    # Check what the next model turn actually received after the edit.
                    if any('for issue #1.' in str(m['content']) for m in messages) or (
                            'Fixture rule: check the branch.' not in str(messages[start]['content'])):
                        self.answer({'error': {'message': 'Context edit not observed: ' + str(tools[0]['content'])}}, 400)
                        return
                reason = 'stop'
                message = dict(role='assistant', content=tools[0]['content'])
            self.answer(dict(choices=[dict(index=0, message=message, finish_reason=reason)]))

    with ThreadingHTTPServer(('127.0.0.1', 0), Reply) as http:
        base = f'http://127.0.0.1:{http.server_port}'
        thread = threading.Thread(target=http.serve_forever)
        thread.start()
        try:
            yield base, observed, proceed, child, release
        finally:
            for _ in range(3):
                proceed.put(True)
            release.set()
            http.shutdown()
            thread.join()


def setup(home, tree, base):
    cmd('git', 'init', '-qb', 'main')
    Path('.gitignore').write_text('/tmp/\n')
    skill = Path('.agents/skills/hallmark/SKILL.md')
    skill.parent.mkdir(parents=True)
    skill.write_text('---\nname: hallmark\ndescription: fixture skill\n---\nFixture.\n')
    cmd('git', 'add', '.gitignore', skill)
    cmd('git', '-c', 'user.name=fixture', '-c', 'user.email=fixture', 'commit', '-qm', 'base')
    cmd('git', 'worktree', 'add', '-qb', 'wip/1', tree)
    tip = cmd('git', 'rev-parse', 'HEAD')
    cmd('git', '-c', 'user.name=fixture', '-c', 'user.email=fixture', 'commit', '--allow-empty', '-qm', 'next base')
    cmd('git', 'clone', '-q', '--bare', '.', home/'upstream')
    cmd('git', 'remote', 'add', 'origin', home/'upstream')
    # The only GitHub reads in the launch script: local issue state and merged tip.
    gh = home/'bin/gh'
    gh.write_text('#!/bin/sh\ncase "$*" in\n"issue view 1 --json state -q .state") echo CLOSED;;\n'
                  '"pr list --head wip/1 --base main --state merged --json headRefOid,mergeCommit,isCrossRepository") '
                  f"echo '[{{\"isCrossRepository\":false,\"headRefOid\":\"{tip}\",\"mergeCommit\":{{\"oid\":\"{tip}\"}}}}]' ;;\n"
                  '*) exit 2;; esac\n')
    gh.chmod(0o700)
    fh = Path(os.environ['FREEHAND_HOME'])
    fh.mkdir(exist_ok=True)
    (fh/'config.json').write_text(json.dumps(dict(provider='openai-chat', api_base=base+'/v1', auth='none',
                                                model='fixture', projects={str(tree): 'trusted'})))
    Path('tmp/orch').mkdir(parents=True)
    Path('tmp/orch/lead').write_text(os.environ['TUIOS_PANE_ID'] + '\n')
    return tip, cmd('git', 'rev-parse', 'HEAD')


def exercise():
    home = Path.home()
    tree = home/'worker'
    with model() as (base, observed, proceed, child, release):
        tip, next_base = setup(home, tree, base)
        assert tip != next_base
        before = ids()

        def launch(issue, *resume, title_issue=None):
            brief = tree/f'tmp/briefs/{issue}.md'
            brief.parent.mkdir(parents=True, exist_ok=True)
            brief.write_text(f'Fixture rule: check the branch.\nFixture issue #{issue}: A{issue}.\n')
            card = board('task', 'add', f'#{title_issue or issue} fixture', '--project', 'github.com/abossard/sattle')['id']
            pane = cmd(SCRIPTS/'start-worker.sh', tree, str(issue), card, *resume)
            assert ids() == before | {pane}
            return pane, Path(f'tmp/orch/workers/{issue}/{card}/{pane}'), [SCRIPTS/'finish-worker.py', str(issue), card, pane]

        def refused(args, reason):
            snapshot = ids()
            result = subprocess.run(args, capture_output=True, text=True)
            assert result.returncode and reason in result.stderr, (reason, result.stderr)
            assert ids() == snapshot

        def wait(pane):
            return board('wait-for', 'window-exit', '-w', pane, '--timeout', '30000')['exit_code']

        def completed(args, code):
            result = subprocess.run(args, text=True, capture_output=True)
            assert result.returncode == code and 'Closed the owned pane' in result.stdout, result
            assert ids() == before and board('task', 'get', args[2])['holder'] is None

        first, old, finish = launch(1)
        for turn, state in enumerate(['working', 'needs_input', 'idle'], 1):
            assert observed.get(timeout=15) == turn
            assert board('get-agent-state', '-w', first)['state'] == state
            refused(finish, 'window-exit' if state == 'idle' else 'not at rest')
            assert board('task', 'get', finish[2])['holder']['window'] == first
            proceed.put(True)
        assert wait(first) == 0
        sid, = (f.name for f in (Path(os.environ['FREEHAND_HOME'])/'sessions').iterdir() if f.is_dir())
        proof = {p.name: p.read_bytes() for p in old.iterdir()}
        for text in ['Fixture issue #1: A1.', 'wip/1', tip, sid]:
            assert text in proof['answer'].decode(), proof['answer']
        for path in [old.with_suffix('.owner'), old/'result.json']:
            saved = path.read_bytes()
            path.unlink()
            refused(finish, 'No such file')
            path.write_bytes(saved)
        data = json.loads(proof['result.json'])
        (old/'result.json').write_text(json.dumps(dict(data, exit_code=7)))
        refused(finish, 'Result does not match')
        (old/'result.json').write_bytes(proof['result.json'])
        # Even an owner file naming a real unrelated pane cannot replace daemon ownership.
        other, = before - {os.environ['TUIOS_PANE_ID']}
        bogus = old.with_name(other + '.owner')
        bogus.write_text(old.with_suffix('.owner').read_text().replace(first, other))
        refused([*finish[:-1], other], 'Not the launched worker pane')
        bogus.unlink()
        completed(finish, 0)
        print('PASS fresh exit, durable answer, release and removal of only the owned pane')
        print('PASS busy, needs input, idle without exit, unrelated pane, missing and inconsistent records')

        (tree/'tmp/briefs/1.md').rename(home/'old-brief')
        pane, current, finish = launch(2, sid)
        assert wait(pane) == 0
        answer = (current/'answer').read_text()
        for text in ['Fixture issue #2: A2.', 'wip/2', next_base, sid]:
            assert text in answer, answer
        assert sid in {line.split()[0] for line in cmd('freehand', 'sessions', 'list', cwd=tree).splitlines() if line.strip()}
        assert proof == {p.name: p.read_bytes() for p in old.iterdir()}
        completed(finish, 0)
        print('PASS same full session and worktree, edited context, new issue, criteria, branch and base; old proof unchanged')

        # Independent failure case. No switch of an active worker.
        tree = home/'failed'
        cmd('git', 'worktree', 'add', '-qb', 'wip/3', tree)
        config = Path(os.environ['FREEHAND_HOME'])/'config.json'
        settings = json.loads(config.read_text())
        settings['projects'][str(tree)] = 'trusted'
        config.write_text(json.dumps(settings))
        pane, failed, finish = launch(3)
        code = wait(pane)
        assert code != 0 and json.loads((failed/'result.json').read_text())['exit_code'] == code
        assert child.wait(2)
        refused(finish, 'process uses the worktree')
        assert board('task', 'get', finish[2])['holder']['window'] == pane
        release.set()
        # Wait for the child to give up the directory, not a PID or screen marker.
        for _ in range(50):
            if subprocess.run(['lsof', '-nP', '-t', '+D', tree], capture_output=True).returncode == 1:
                break
            time.sleep(.05)
        completed(finish, code)
        assert json.loads((failed/'result.json').read_text())['exit_code'] == code
        print('PASS detached child with worktree open prevents closure; nonzero exit preserved after it leaves')

        tree = home/'mismatch'
        cmd('git', 'worktree', 'add', '-qb', 'wip/4', tree)
        settings['projects'][str(tree)] = 'trusted'
        config.write_text(json.dumps(settings))
        pane, _, finish = launch(4, title_issue=5)
        assert wait(pane) == 0
        refused(finish, 'expected issue card')
        assert board('task', 'get', finish[2])['holder']['window'] == pane
        print('PASS card for a different issue does not authorize closure')


def isolated():
    with tempfile.TemporaryDirectory(prefix='sat-', dir='/tmp') as tmp:
        home = Path(tmp).resolve()
        (home/'main').mkdir()
        (home/'bin').mkdir()
        name = 'sat-' + uuid.uuid4().hex[:10]
        env = dict(HOME=str(home), FREEHAND_HOME=str(home/'fh'), PATH=str(home/'bin')+':'+os.environ['PATH'],
                   TUIOS_SERVER=name, SHELL='/bin/sh', TERM='xterm-256color', ZDOTDIR=str(home),
                   GIT_CONFIG_NOSYSTEM='1', GIT_CONFIG_GLOBAL='/dev/null', TMPDIR=str(home))
        with (home/'daemon.log').open('w') as log:
            daemon = subprocess.Popen(['tuios', '--server', name, 'daemon', '--no-restore'], env=env,
                                      cwd=home, stdout=log, stderr=subprocess.STDOUT)
            try:
                for _ in range(100):
                    assert daemon.poll() is None, (home/'daemon.log').read_text()
                    if subprocess.run(['tuios', '--server', name, 'ls'], env=env, cwd=home,
                                      capture_output=True).returncode == 0:
                        break
                    time.sleep(.05)
                cmd('tuios', '--server', name, 'new', 'fixture', '--detach', env=env, cwd=home)
                lead = cmd('tuios', '--server', name, 'new-window', '-s', 'fixture', 'lead', '--cwd', home/'main',
                           '--print-id', '--keep-open', '--', sys.executable, HERE, '--lead', env=env, cwd=home)
                exit_event = json.loads(cmd('tuios', '--server', name, 'wait-for', 'window-exit', '-s', 'fixture',
                                            '-w', lead, '--json', '--timeout', '120000', env=env, cwd=home))
                if exit_event['exit_code']:
                    windows = json.loads(cmd('tuios', '--server', name, 'list-windows', '-s', 'fixture', '--json', env=env))
                    for w in windows['windows']:
                        print(cmd('tuios', '--server', name, 'capture-pane', '-s', 'fixture', w['window_id'], '--scrollback', '--lines', '40', env=env))
                    raise RuntimeError((home/'lead.log').read_text())
                print((home/'lead.log').read_text(), end='')
            finally:
                daemon.terminate()
                daemon.wait(timeout=10)


if __name__ == '__main__':
    if not __debug__:
        sys.exit('Run with assertions enabled.')
    if sys.argv[1:] and not (re.fullmatch(r'sat-[0-9a-f]{10}', os.getenv('TUIOS_SERVER', ''))
                             and os.getenv('TUIOS_SESSION') == 'fixture'
                             and Path.home() == Path(os.environ.get('TMPDIR', '/'))):
        sys.exit('Internal fixture actions require the private daemon and home.')
    if sys.argv[1:] == ['--edit-context']:
        # Executed by Freehand's bash tool, inside the resumed fixture session.
        transcript = Path(os.environ['FREEHAND_SESSION'])/'transcript.json'
        data = json.loads(transcript.read_text())
        latest = next(i for i in reversed(data['items']) if i.get('role') == 'user')
        text = latest['content']
        assert 'for issue #2.' in text
        latest['content'] = Path('tmp/briefs/2.md').read_text() + text
        data['items'] = [latest]
        transcript.write_text(json.dumps(data))
    elif sys.argv[1:2] == ['--spawn-child']:
        subprocess.Popen([sys.executable, __file__, '--child', sys.argv[2]], start_new_session=True,
                         stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    elif sys.argv[1:2] == ['--child']:
        import urllib.request
        with urllib.request.urlopen(sys.argv[2], timeout=50) as reply:
            reply.read()
    elif sys.argv[1:] == ['--lead']:
        import traceback
        with (Path.home()/'lead.log').open('w', buffering=1) as sys.stdout:
            try:
                exercise()
            except Exception:
                traceback.print_exc(file=sys.stdout)
                sys.exit(1)
    elif not sys.argv[1:]:
        isolated()
    else:
        sys.exit('Run without arguments.')
