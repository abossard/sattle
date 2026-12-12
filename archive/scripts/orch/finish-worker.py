#!/usr/bin/env -S python3 -B
"""From the lead pane: finish-worker.py ISSUE CARD FULL_PANE_ID. Never send keys."""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys

from lifecycle import transition


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def run(folder, command):
    """Pane entry point. Keep Freehand's progress on stderr and its answer in a private file."""
    os.umask(0o077)
    pane = os.environ['TUIOS_PANE_ID']
    run = Path(folder) / pane
    run.mkdir()
    with (run / 'answer').open('xb') as answer:
        code = subprocess.run(command, stdout=answer).returncode
    if code < 0:
        code = 128 - code
    # The launcher does not read this until tuios reports that this process exited.
    result = dict(session=os.environ['TUIOS_SESSION'], pane=pane, tree=os.getcwd(),
                  issue=run.parents[1].name, card=run.parent.name, pid=os.getpid(),
                  group=os.getpgrp(), exit_code=code, answer=digest(run / 'answer'))
    (run / 'result.json').write_text(json.dumps(result) + '\n')
    print(f'Worker exited with status {code}. Answer and result: {run}', flush=True)
    return code


def finish(issue, card, pane):
    require(re.fullmatch(r'[1-9]\d*', issue) and re.fullmatch(r't\d+', card) and
            re.fullmatch(r'[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}', pane), __doc__)
    session, lead = os.environ['TUIOS_SESSION'], os.environ['TUIOS_PANE_ID']
    run = Path('tmp/orch/workers') / issue / card / pane
    s, owner, tree, launched = run.with_suffix('.owner').read_text().splitlines()
    require((s, owner, launched) == (session, lead, pane), 'Not this launch or lead.')

    def tuios(*args):
        data = json.loads(subprocess.check_output(['tuios', *args, '-s', session, '--json']))
        require(data['success'] is True, 'The daemon did not confirm the read.')
        return data

    matches = [w for w in tuios('list-windows')['windows'] if w['window_id'] == pane]
    require(len(matches) == 1, 'Cannot identify one launched pane by its full ID.')
    window = matches[0]
    require(window['cwd'] == tree and window['started_by'] == {'session': s, 'window': lead},
            'Not the launched worker pane.')
    # Translate only known daemon observations. In particular, 'unknown' is not 'none'.
    state = {'none': 'starting', 'working': 'working', 'idle': 'idle', 'needs_input': 'needs_input',
             'done': 'done', 'errored': 'errored'}.get(window['agent_state'])
    require(transition('pane', state, 'check_exit') is not None, 'The pane is not at rest.')
    # This event also matches an already exited --keep-open pane. A timeout is not an exit.
    event = tuios('wait-for', 'window-exit', '-w', pane, '--timeout', '1000')
    r = json.loads((run / 'result.json').read_text())
    code = r['exit_code']
    require(event['matched'] is True and event['window'] == pane and type(code) is int and
            event['exit_code'] == code and r['pid'] == window['pid'] and
            (r['session'], r['pane'], r['tree'], r['issue'], r['card']) == (s, pane, tree, issue, card)
            and r['answer'] == digest(run / 'answer'), 'Result does not match the launch and exit.')
    require(type(r['group']) is int and r['group'] == r['pid'] and r['group'] > 1,
            'Cannot identify the pane process group.')
    try:
        os.killpg(r['group'], 0)
    except ProcessLookupError:
        pass
    else:
        raise ValueError('A process still uses the pane process group.')
    owners = subprocess.run(['lsof', '-nP', '-t', '+D', tree], capture_output=True)
    require((owners.returncode, owners.stdout, owners.stderr) == (1, b'', b''),
            'A process uses the worktree, or the process check failed.')
    held = [t for t in tuios('task', 'ls')['tasks'] if t['holder'] and t['holder']['window'] == pane]
    require(len(held) == 1 and held[0]['id'] == card and held[0]['project'] == 'github.com/abossard/sattle'
            and held[0]['title'].startswith(f'#{issue} '),
            'The pane does not hold only the expected issue card.')
    # Closing this exited pane releases its card. Never release by card ID on its own.
    subprocess.run(['tuios', 'close-window', '-s', session, pane], check=True)
    require(tuios('task', 'get', card)['holder'] is None and
            all(w['window_id'] != pane for w in tuios('list-windows')['windows']), 'Cannot confirm closure and release.')
    print(f'Closed the owned pane and released {card}. Worker exit: {code}. Result: {run}')
    return code


if __name__ == '__main__':
    try:
        if sys.argv[1:2] == ['--run']:
            sys.exit(run(sys.argv[2], sys.argv[3:]))
        require(len(sys.argv) == 4, __doc__)
        sys.exit(finish(*sys.argv[1:]))
    except (OSError, KeyError, ValueError, subprocess.CalledProcessError) as e:
        sys.exit(f'Cannot complete worker: {e}')
