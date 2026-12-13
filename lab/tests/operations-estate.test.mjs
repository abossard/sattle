import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

test('the operations benchmark admits each record once and builds the six expected graphs', t => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const dir = mkdtempSync(join(tmpdir(), 'sattle-operations-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const lab = 'lab/sattle-lab/bin/Release/net11.0/sattle-lab.dll';
  const cli = 'engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll';
  const definitions = ['--defs', 'engine/definitions'];
  const generate = [lab, 'bench', 'gen-estate', '--format', 'operations', '--nodes', '100', '--minutes', '10'];
  const preflight = [...generate, '--preflight', dir, ...definitions];
  function run(args, status = 0) {
    const result = spawnSync('dotnet', args, { cwd: root, encoding: 'utf8', env: { ...process.env, DOTNET_PROCESSOR_COUNT: '2' } });
    assert.equal(result.status, status, result.error?.message ?? result.stdout + result.stderr);
    return result.stdout;
  }
  run(['build', 'lab/sattle-lab', '-c', 'Release', '-m:1', '-p:NuGetAudit=false']);
  run([cli, 'check', ...definitions, '--plan']);
  run([...generate, '--out', dir]);
  const input = createHash('sha256');
  for (const file of readdirSync(dir, { recursive: true }).filter(name => name.endsWith('.ndjson')).sort())
    input.update(readFileSync(join(dir, file)));
  assert.equal(input.digest('hex'), '0c76cebfe8c1d48fb4da95998d154567dc121780b8a6f5071ab38214e3108c9e');
  const admitted = run(preflight);
  assert.match(admitted, /^records 1019 rows 1019 skipped 0 rejected 0 unbound 0 late 0$/m);
  const sources = {
    accounts: 12, activity: 6, audit: 0, caps: 4, diagActivity: 0, endpoints: 30, events: 9, flowLogs: 0, flows: 510,
    hostRefs: 18, instances: 30, metrics: 40, nodes: 1, realizes: 3, resourceMetrics: 250, resources: 64, selections: 12, services: 18, units: 12,
  };
  for (const [name, n] of Object.entries(sources))
    assert.ok(admitted.split('\n').includes(`source ${name} expected ${n} records ${n} rows ${n}`));

  const replay = run([cli, 'replay', dir, ...definitions]);
  const bench = run([cli, 'bench', 'phases', '--capture', dir, ...definitions, '--graph-workers', '1', '--timing-only']);
  assert.match(replay, /^rejected records: 0 /m);
  assert.match(replay, /late rows 0; skipped emits 2, uniqueness rejections 0/);
  assert.match(bench, /1,019 records, 1,019 rows in \d+ ingests, 12 advances/);
  const expected = {
    master: [216, 244, 1332], authored: [4, 5, 0], readiness: [12, 6, 0],
    readinessReport: [16, 0, 0], serviceTree: [24, 24, 360], capabilities: [4, 3, 30],
  };
  const seen = {};
  for (const [, name, revision, entities, edges, windows] of replay.replaceAll(',', '').matchAll(/^graph (\w+): revision (\d+) (\d+) entities (\d+) relationships event samples (\d+)/gm)) {
    assert.ok(Number(revision) > 0);
    seen[name] = [Number(entities), Number(edges), Number(windows)];
    assert.ok(bench.replaceAll(',', '').split('\n').includes([name, entities, edges, revision, windows].join(' | ')));
  }
  assert.deepEqual(seen, expected);
  const digest = /^state digest sha256:[a-f0-9]{64}$/m;
  assert.match(replay, digest);
  assert.equal(bench.match(digest)?.[0], replay.match(digest)[0]);

  const flows = join(dir, 'hubble', 'flows.ndjson');
  const lines = readFileSync(flows, 'utf8').split('\n');
  lines[1] = lines[0];
  writeFileSync(flows, lines.join('\n'));
  assert.match(run(preflight, 1), /^source flows expected 510 records 510 rows 509$/m);
});
