// The test copy has a fake transport and cannot import the Azure SDK.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('consumer exits unsuccessfully on subscription error, target failure and incomplete drain', t => {
  const dir = mkdtempSync(join(tmpdir(), 'consumer-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'lib'));
  for (const f of ['eh-consume.mjs', 'lib/envelope.mjs', 'lib/drain.mjs']) {
    copyFileSync(new URL('../capture/' + f, import.meta.url), join(dir, f));
  }
  writeFileSync(join(dir, 'lib/eventhub.mjs'), `
    export const earliestEventPosition = {}, latestEventPosition = {};
    const scenario = process.env.SCENARIO;
    let now = 0;
    Date.now = () => (now += 150000);
    export function consumer() {
      return {
        subscribe({processError}) {
          if (scenario === 'error') processError(new Error('sensitive'));
          return {close() {}};
        },
        getPartitionIds() {
          if (scenario === 'failed') throw new Error('sensitive');
          return ['0'];
        },
        getPartitionProperties() {
          return {isEmpty: scenario !== 'behind', lastEnqueuedSequenceNumber: 3};
        },
        close() {}
      };
    }
  `);
  for (const scenario of ['empty', 'error', 'failed', 'behind']) {
    const started = Date.now();
    const run = spawnSync(process.execPath, ['eh-consume.mjs', '--seconds', '0'], {
      cwd: dir, env: {SCENARIO: scenario}, encoding: 'utf8'
    });
    if (Date.now() - started > 8000) t.diagnostic('Warning. The consumer took more than 8 s.');
    assert.equal(run.status, scenario === 'empty' ? 0 : 1, scenario + ' ' + run.stderr);
    assert.doesNotMatch(run.stderr, /sensitive/);
  }
});
