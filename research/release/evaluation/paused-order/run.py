import argparse
from contextlib import suppress
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import random
import shlex
import signal
import subprocess
import sys
import time
import uuid

HERE = Path(__file__).resolve().parent
START_LIMIT = 300
# Ctrl+C also stops each docker command in the session of the terminal. The cleanup must continue.
CLEANUP = dict(start_new_session=True, timeout=120)
READY = {
    'documentdb': 'DocumentDB is ready!',
    'rabbitmq': 'Server startup complete',
    'order-service': 'Server listening at',
    'makeline-service': 'AMQP consumer connected to queue',
}
MOMENTS = [('before', None), ('order sent', 'order 1'), ('consumer runs', None), ('same input again', 'order 2')]
SEND_ORDER = """
const reply = await fetch('http://order-service:3000/', {method: 'POST', body: process.env.ORDER,
  headers: {'content-type': 'application/json'}, signal: AbortSignal.timeout(20000)})
console.log(reply.status)
"""
COUNT_DOCUMENTS = """
const connection = new Mongo(process.env.ORDER_DB_URI)
connection.getDB('admin').auth(process.env.ORDER_DB_USERNAME, process.env.ORDER_DB_PASSWORD)
const orders = connection.getDB(process.env.ORDER_DB_NAME).getCollection(process.env.ORDER_DB_COLLECTION_NAME)
print(orders.find({}).toArray().filter(order => order.customerid === process.env.CUSTOMER).length)
"""


def schedule(repeat, seed):
    order = random.Random(seed)
    return [f'{case}-{number}' for number in range(1, repeat + 1) for case in order.sample(['paused', 'running'], 2)]


def on_signal(action):
    for name in (signal.SIGINT, signal.SIGTERM, signal.SIGHUP):
        if signal.getsignal(name) != signal.SIG_IGN:  # The user can start the script with nohup.
            signal.signal(name, action)


def interrupt(*_):
    on_signal(signal.SIG_IGN)
    sys.exit('A signal stopped the run.')


def docker(*args, **options):
    return subprocess.run(['docker', *args], check=True, text=True, stdout=subprocess.PIPE, **options).stdout


class Shop:
    def __init__(self):
        self.project = 'paused-order-' + uuid.uuid4().hex[:8]
        self.arguments = ['compose', '--project-name', self.project, '--file', str(HERE / 'compose.yaml')]
        self.paused = False
        config = json.loads(self.compose('config', '--format', 'json'))
        self.settings = config['services']['makeline-service']['environment']

    def compose(self, *args, **options):
        return docker(*self.arguments, *args, **options)

    def execute(self, service, *command, user=(), **environment):
        variables = [f'--env={name}={value}' for name, value in environment.items()]
        return self.compose('exec', '-T', *user, *variables, service, *command, timeout=60)

    def log(self, *services, **options):
        return self.compose('logs', '--no-color', *services, stderr=subprocess.STDOUT, **options)

    def start(self):
        for service, line in READY.items():
            print(f'Start {service}', flush=True)
            self.compose('up', '--detach', service)
            limit = time.monotonic() + START_LIMIT
            while line not in self.log(service):
                if time.monotonic() > limit:
                    raise SystemExit(f'{service} was not ready after {START_LIMIT} seconds.')
                time.sleep(1)

    def pause(self):
        self.compose('pause', 'makeline-service')
        self.paused = True

    def resume(self, **options):
        self.compose('unpause', 'makeline-service', **options)
        self.paused = False

    def order(self, customer):
        body = dict(customerId=customer, items=[dict(productId=1, quantity=2, price=9.99)])
        return int(self.execute('order-service', 'node', '--input-type=module', '--eval', SEND_ORDER,
                                ORDER=json.dumps(body)))

    def messages(self):
        # Another user than rabbitmq can create the cookie file that the broker must read.
        rows = json.loads(self.execute('rabbitmq', 'rabbitmqctl', 'list_queues', '--quiet', 'name', 'messages_ready',
                                       'messages_unacknowledged', '--formatter', 'json', user=('--user', 'rabbitmq')))
        queue = {row['name']: row for row in rows}[self.settings['ORDER_QUEUE_NAME']]
        return queue['messages_ready'], queue['messages_unacknowledged']

    def documents(self, customer):
        database = {name: value for name, value in self.settings.items() if name.startswith('ORDER_DB_')}
        return int(self.execute('documentdb', 'mongosh', '--quiet', '--nodb', '--eval', COUNT_DOCUMENTS,
                                CUSTOMER=customer, **database))

    def stop(self, log):
        on_signal(signal.SIG_IGN)
        with suppress(OSError):
            print('The script removes the containers and the network. Wait.', flush=True)
        try:
            if self.paused:
                self.resume(stderr=subprocess.PIPE, **CLEANUP)
            log.write_text(self.log(**CLEANUP))
        except subprocess.SubprocessError as error:
            print(f'The log is not complete: {error}', file=sys.stderr)
        finally:
            self.remove()

    def remove(self):
        down = ['down', '--volumes', '--remove-orphans', '--timeout', '5']
        label = f'label=com.docker.compose.project={self.project}'
        try:
            self.compose(*down, stderr=subprocess.PIPE, **CLEANUP)
            left = ''.join(docker(*kind, '--quiet', '--filter', label, **CLEANUP)
                           for kind in (['ps', '--all'], ['network', 'ls'], ['volume', 'ls'])).strip()
        except subprocess.SubprocessError as error:
            left = error.stderr or error
        if left:
            raise SystemExit(f'Docker did not remove all containers, networks and volumes:\n{left}\n'
                             f'Run this command:\n{shlex.join(["docker", *self.arguments, *down])}')


class Recording:
    def __init__(self, path, meta):
        self.file = path.open('x')
        self.meta = meta
        self.count = 0
        self.last = datetime.min.replace(tzinfo=timezone.utc)

    def add(self, kind, *path, key=None, **values):
        self.last = max(datetime.now(timezone.utc), self.last + timedelta(milliseconds=1))
        natural = '/'.join(path)
        envelope = dict(v=1, source=f'records:{kind}', capturedAt=self.last.strftime('%Y-%m-%dT%H:%M:%S.%fZ'),
                        seq=self.count, key=f'records:{kind}/{natural}', meta=self.meta,
                        payload=dict(key=key or natural, values=values))
        self.file.write(json.dumps(envelope) + '\n')
        self.file.flush()
        self.count += 1


def reading(name, read, *args):
    try:
        return read(*args)
    except (subprocess.SubprocessError, ValueError, KeyError) as error:
        print(f'No reading of the {name}: {error}', file=sys.stderr)


def measure(shop, recording, trial, wait):
    customer = str(uuid.uuid4())
    consumer_paused = trial.startswith('paused')
    for moment, order in MOMENTS:
        recording.add('Moment', trial, moment, key=trial, trial=trial, moment=moment)
        if consumer_paused and moment == 'order sent':
            shop.pause()
        if consumer_paused and moment == 'consumer runs':
            shop.resume()
        response = None
        if order:
            recording.add('Submission', trial, order, trial=trial, order=order, moment=moment)
            response = reading('response', shop.order, customer)
        if moment != 'before':
            time.sleep(wait)
        waiting, without_receipt = reading('queue', shop.messages) or (None, None)
        numbers = dict(response=response, waiting=waiting, withoutReceipt=without_receipt,
                       documents=reading('database', shop.documents, customer))
        for name, value in numbers.items():
            if value is not None:
                recording.add('Reading', trial, moment, name, trial=trial, moment=moment, name=name, value=value)
        print(f'{trial}, {moment}: {numbers}', flush=True)


def main():
    parser = argparse.ArgumentParser(description='Send orders with a paused consumer and with a running consumer. '
                                                 'Record what the shop, the queue and the database show.')
    parser.add_argument('--repeat', type=int, default=1, help='number of trials for each of the two cases')
    parser.add_argument('--wait', type=float, default=5, help='seconds before each reading, the same in both cases')
    parser.add_argument('--seed', type=int, default=20261214, help='number that sets the random sequence of the cases')
    parser.add_argument('--out', type=Path, help='new folder for the records')
    args = parser.parse_args()
    if args.repeat < 1 or args.wait < 0:
        parser.error('--repeat must be 1 or more, and --wait must be 0 or more.')
    info = subprocess.run(['docker', 'info', '--format', '{{.ServerVersion}}'], text=True, stdout=subprocess.PIPE)
    if info.returncode:
        raise SystemExit('Docker does not answer. Start Docker, then run this command again.')
    on_signal(interrupt)
    started = datetime.now(timezone.utc)
    out = args.out or HERE.parents[3] / 'out/paused-order' / started.strftime('%Y%m%dT%H%M%SZ')
    out.mkdir(parents=True)
    shop = Shop()
    origin = f'measured by run.py with Docker {info.stdout.strip()}'
    recording = Recording(out / 'run.ndjson', dict(origin=origin, seed=args.seed, waitSeconds=args.wait))
    try:
        shop.start()
        for trial in schedule(args.repeat, args.seed):
            measure(shop, recording, trial, args.wait)
    finally:
        shop.stop(out / 'containers.log')
    print(f'All containers and the network are gone. Compare the graph with your records:\n'
          f'python3 -B {HERE / "check.py"} {out}')


if __name__ == '__main__':
    main()
