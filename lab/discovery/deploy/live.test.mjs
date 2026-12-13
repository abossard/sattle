import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { closeSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import test from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { envelope } from '../../capture/lib/envelope.mjs';
import { inspect } from './preview.mjs';

const root = resolve(import.meta.dirname, '../../..');
const cli = process.env.SATTLE_TEST_CLI ?? join(root, 'engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll');
const defs = join(root, 'lab/discovery/definitions');
const { chromium } = createRequire(import.meta.url)('playwright');
const { build } = await import(createRequire(join(root, 'canvas/package.json')).resolve('vite'));

for (const [source, script] of [
  ['collector', ['lab/discovery/convert.mjs']],
  ['assisted', ['lab/discovery/convert.mjs', '--assisted']],
  ['forwarder', ['lab/capture/eh-forward.mjs', '--discovery', '--stdin']],
]) test(`${source} observations reach the live graph, the browser and the inspector`, async t => {
  const warning = setTimeout(() => t.diagnostic('Warning. The browser check still runs after 180 s.'), 180000);
  t.after(() => clearTimeout(warning));
  const work = join(import.meta.dirname, '.work');
  mkdirSync(work, { recursive: true });
  const folder = mkdtempSync(join(work, 'live-'));
  let ui, browser, engine, collector;
  t.after(async () => {
    await browser?.close();
    await ui?.close();
    collector?.kill();
    if (engine && engine.exitCode === null && engine.kill()) {
      const force = setTimeout(() => engine.kill('SIGKILL'), 5000);
      await once(engine, 'exit');
      clearTimeout(force);
    }
    rmSync(folder, { recursive: true, force: true });
  });
  const outDir = join(folder, 'dist');
  process.env.VITE_CANVAS_EXAMPLES = 'off';
  await build({ root: join(root, 'canvas'), build: { outDir }, logLevel: 'error' });
  const plan = spawnSync('dotnet', [cli, 'check', '--plan', '--defs', defs, '--space', 'discovery'], { encoding: 'utf8' });
  assert.equal(plan.status, 0, plan.stderr);
  assert.match(plan.stdout, /plan connections/);

  const records = join(folder, 'input.ndjson');
  const output = openSync(records, 'ax');
  collector = spawn(process.execPath, [join(root, script[0]), ...script.slice(1)], {
    cwd: folder, stdio: ['pipe', output, 'inherit'],
  });
  closeSync(output);
  engine = spawn('dotnet', [cli, 'serve', '--live', '--read-only', '--follow', records, '--store', 'sqlite=' + join(folder, 'space.db'),
    '--live-out', folder, '--defs', defs, '--space', 'discovery', '--chunk', '1', '--lateness', '0s', '--port', '0'],
    { cwd: folder, stdio: ['ignore', 'pipe', 'inherit'] });
  const log = createInterface({ input: engine.stdout });
  let enginePort;
  for await (const line of log) {
    const port = line.match(/serving http:\/\/127\.0\.0\.1:(\d+)/)?.[1];
    if (port) { enginePort = Number(port); break; }
  }
  assert.ok(enginePort);
  ui = await inspect({ engine: enginePort, port: 0, outDir });
  const base = ui.resolvedUrls.local[0];
  const denied = await fetch('http://127.0.0.1:' + enginePort + '/drafts', { method: 'POST' });
  assert.equal(denied.status, 403);
  assert.match(await denied.text(), /ReadOnly/);
  assert.equal((await fetch(base + 'engine/drafts', { method: 'POST' })).status, 405);
  assert.equal((await fetch(base + 'engine/space')).status, 200);

  const cluster = 'scope-private';
  const emit = (source, payload, seq, meta = {}) => collector.stdin.write(JSON.stringify(envelope({
    source, payload, seq, meta: { cluster, ...meta }, capturedAt: new Date(Date.UTC(2026, 0, 1, 0, 0, seq)).toISOString(),
  })) + '\n');
  const assisted = source === 'assisted';
  const graph = assisted ? 'operations' : 'connections';
  const common = { TimeGenerated: '2026-01-01T00:00:01.1234567Z', _ResourceId: '/private',
    OperationId: 'operation-private', ItemCount: 1 };
  const receiver = { ...common, AppRoleName: 'server-private', Id: 'b', ParentId: 'a',
    _ItemId: 'request-private', DurationMs: 40.5, Success: true };
  const pod = i => ({
    kind: 'Pod', metadata: { resourceVersion: '10', uid: 'p' + i, ownerReferences: [{ controller: true, uid: 'c' + i, kind: 'Deployment' }] },
    status: { podIP: '192.0.2.' + i },
  });
  if (assisted) {
    emit('AppDependencies', { ...common, Id: 'a', _ItemId: 'dependency-private', DurationMs: 125.75,
      Success: false, AppRoleName: 'client-private', Target: 'wrong-private' }, 2);
    emit('AppRequests', receiver, 3);
  } else {
    for (const i of [1, 2]) {
      emit('kubernetes-list', { metadata: { uid: 'c' + i, resourceVersion: '9' } }, i * 2, { list: { kind: 'DeploymentList' } });
      emit('kubernetes-list', pod(i), i * 2 + 1, { list: { kind: 'PodList' } });
    }
    emit('hubble', { flow: {
      uuid: 'packet-private', time: '2026-01-01T00:00:06Z', verdict: 'FORWARDED', traffic_direction: 'EGRESS',
      trace_observation_point: 'FROM_ENDPOINT', is_reply: false, IP: { source: '192.0.2.1', destination: '192.0.2.2' },
      source: { cluster_name: cluster }, destination: { cluster_name: cluster }, l4: { TCP: { flags: { SYN: true, ACK: false } } },
    } }, 6);
    const path = '/api/v1/pods';
    emit('sattle-forwarder', { event: 'relist-start', path }, 7);
    for (const i of [1, 2]) emit('kubernetes-list', pod(i), 7 + i,
      { path, relist: 'confirm', list: { kind: 'PodList', resourceVersion: '10' } });
    emit('sattle-forwarder', { event: 'relist-end', path, resourceVersion: '10', count: 2 }, 10);
  }

  const snapshot = async n => {
    for (let i = 0; ; i++) {
      assert.equal(engine.exitCode, null);
      if (collector.exitCode !== null) assert.equal(collector.exitCode, 0);
      if (i === 100) t.diagnostic('Warning. The graph still has a different size after 100 checks.');
      const response = await fetch(base + 'engine/graphs/' + graph + '/snapshot');
      if (response.ok && (await response.json()).extent.relationships.length === n) return;
      await wait(100);
    }
  };
  await snapshot(assisted ? 2 : 1);
  assert.doesNotMatch(readFileSync(records, 'utf8'), /private|192\.0\.2\./);
  browser = await chromium.launch({ timeout: 0, channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(0);
  await page.goto(base + '#source=engine&view=data');
  await page.getByRole('tab', { name: 'Elements', exact: true }).click();
  await page.getByRole('combobox', { name: 'Graph', exact: true }).selectOption(graph);
  const inspector = page.locator('aside[aria-label="Inspector"]');
  if (assisted) {
    const operation = page.getByRole('grid').getByRole('row').filter({ hasText: 'Operation' });
    const lineage = page.waitForResponse(r => new URL(r.url()).pathname === '/engine/graphs/operations/lineage');
    await operation.click();
    const evidence = await (await lineage).json();
    assert.equal(evidence.rule, 'receiptFromSpans');
    assert.ok(evidence.sources.length >= 3);
    await inspector.getByText('userOutcome', { exact: true }).first().waitFor();
    await inspector.getByText('Loading lineage…').waitFor({ state: 'hidden' });
    const text = await inspector.innerText();
    for (const field of ['125.75', '40.5', 'milliseconds', 'Succeeded', 'Failed', 'Unknown', 'receiptFromSpans']) {
      assert.ok(text.includes(field), field);
    }
    assert.doesNotMatch(text, /private/);
    await page.screenshot({ path: join(work, 'application-insights.png') });
    emit('AppRequests', { ...receiver, _ItemId: 'second-private', Id: 'c', AppRoleName: 'other-private' }, 4);
    collector.stdin.end();
    await snapshot(0);
    await operation.waitFor({ state: 'hidden' });
    assert.deepEqual(errors, []);
    console.log(browser.version(), 'Application Insights, two durations, two states, ambiguous receiver');
    return;
  }
  await page.getByRole('combobox', { name: 'List', exact: true }).selectOption('relationship');
  const edge = page.getByRole('grid').getByRole('row').filter({ hasText: 'ObservedTransport' });
  const lineage = page.waitForResponse(r => new URL(r.url()).pathname === '/engine/graphs/connections/lineage');
  await edge.click();
  const response = await lineage;
  assert.equal(response.status(), 200);
  const evidence = await response.json();
  assert.equal(evidence.rule, 'transportOnly');
  assert.ok(evidence.sources.length > 1);
  await inspector.getByText('userOutcome', { exact: true }).first().waitFor();
  assert.equal(await inspector.getByText('Unknown', { exact: true }).count(), 4);
  await inspector.getByText('Loading lineage…').waitFor({ state: 'hidden' });
  assert.match(await inspector.innerText(), /transportOnly/);
  await page.screenshot({ path: join(work, 'inspection.png') });
  const bounds = await edge.evaluate(row => {
    const element = [...row.querySelectorAll('*')].find(e => e.childElementCount === 0 && e.textContent === 'ObservedTransport');
    const cell = element.closest('[role="gridcell"]');
    const range = document.createRange();
    range.selectNodeContents(element);
    const right = Math.max(...[...range.getClientRects()].map(r => r.right));
    const box = cell.getBoundingClientRect();
    return { right, cell: box.right, overflow: right - box.right };
  });
  console.log('ObservedTransport', bounds);
  assert(bounds.overflow <= 0);
  emit('kubernetes-watch', { type: 'DELETED', object: pod(2) }, 11, { path: '/api/v1/pods' });
  collector.stdin.end();
  await snapshot(0);
  await edge.waitFor({ state: 'hidden' });
  assert.deepEqual(errors, []);
  console.log(browser.version(), 'ObservedTransport, 4 unknown results, lineage, withdrawal');
});
