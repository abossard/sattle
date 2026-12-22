"""Answers the docker commands of run.py from a small simulation of the shop, without containers."""
import json
import os
from pathlib import Path
import signal
import sys
import time

STATE = Path(os.environ['FAKE_DOCKER_STATE'])
READY = {
    'documentdb': 'DocumentDB is ready!',
    'rabbitmq': 'Server startup complete',
    'order-service': 'Server listening at http://127.0.0.1:3000',
    'makeline-service': 'AMQP consumer connected to queue: orders',
}
SETTINGS = dict(ORDER_QUEUE_NAME='orders', ORDER_DB_URI='mongodb://documentdb', ORDER_DB_NAME='orderdb',
                ORDER_DB_COLLECTION_NAME='orders', ORDER_DB_USERNAME='username', ORDER_DB_PASSWORD='password')


def options(args, *flags, values=()):
    found = {}
    while args and args[0].startswith('-'):
        name, _, value = args.pop(0).partition('=')
        if name in values:
            found.setdefault(name, []).append(value or args.pop(0))
        elif name not in flags:
            raise SystemExit(f'unknown flag: {name}')
    return found


def deliver(state):
    if state['messages'] and not state['paused']:
        state['documents'] += state.pop('messages')
        state['messages'] = []


def execute(state, args):
    found = options(args, '-T', values=('--env', '--user'))
    environment = dict(pair.split('=', 1) for pair in found.get('--env', []))
    service, program = args[:2]
    if service not in state['running'] or service == 'makeline-service' and state['paused']:
        raise SystemExit(f'{service} cannot run a command')
    if (service, program) == ('order-service', 'node'):
        state['messages'].append(json.loads(environment['ORDER'])['customerId'])
        deliver(state)
        return 201
    if (service, program, found.get('--user')) == ('rabbitmq', 'rabbitmqctl', ['rabbitmq']):
        waiting = max(0, len(state['messages']) - 1)
        return json.dumps([dict(name=SETTINGS['ORDER_QUEUE_NAME'], messages_ready=waiting,
                                messages_unacknowledged=len(state['messages']) - waiting)])
    database = {name: value for name, value in SETTINGS.items() if name.startswith('ORDER_DB_')}
    if (service, program) == ('documentdb', 'mongosh') and database.items() <= environment.items():
        return state['documents'].count(environment['CUSTOMER'])
    raise SystemExit(f'unknown command: {args}')


def compose(state, args):
    project = options(args, values=('--project-name', '--file'))
    name = args.pop(0)
    if name == 'config':
        return json.dumps(dict(services={'makeline-service': dict(environment=SETTINGS)}))
    state['project'], = project['--project-name']
    if name == 'exec':
        return execute(state, args)
    options(args, '--detach', '--no-color', '--volumes', '--remove-orphans', values=('--timeout',))
    if name == 'up':
        state['running'] += args
    elif name == 'logs':
        return '\n'.join(READY[service] for service in args or state['running'])
    elif name in ('pause', 'unpause') and args == ['makeline-service'] and state['paused'] == (name == 'unpause'):
        state['paused'] = name == 'pause'
        deliver(state)
    elif name == 'down' and not state['paused']:
        state['running'] = []
    else:
        raise SystemExit(f'unknown command: {name} {args}')


def main(args):
    signal.signal(signal.SIGINT, signal.SIG_DFL)  # The docker client stops, although its parent ignores the signal.
    state = json.loads(STATE.read_text())
    state['calls'].append(dict(at=time.monotonic(), args=args))
    STATE.write_text(json.dumps(state))
    for fault in (state['faults'][name] for name in args if name in state['faults']):
        time.sleep(fault.get('delay', 0))
        if 'error' in fault:
            raise SystemExit(fault['error'])
    result = None
    if args[0] == 'compose':
        result = compose(state, args[1:])
    elif args[0] in ('ps', 'network', 'volume') and f'label=com.docker.compose.project={state["project"]}' in args:
        result = '\n'.join(state['running']) if args[0] == 'ps' else ''
    elif args == ['info', '--format', '{{.ServerVersion}}']:
        result = 'simulation (fake_docker.py)'
    else:
        raise SystemExit(f'unknown command: {args}')
    STATE.write_text(json.dumps(state))
    if result is not None:
        print(result)


if __name__ == '__main__':
    main(sys.argv[1:])
