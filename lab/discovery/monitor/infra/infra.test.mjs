import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { prepare, verify } from './plan.mjs';
import { preflight } from './preflight.mjs';

const policy = {
  run: 'test0001', targetGroup: 'target', observerGroup: 'observer', region: 'regionone',
  networkGroup: 'private', observerNetwork: 'readers', subnet: 'monitor', dnsGroup: 'private',
  workspaceDays: 30, dailyQuotaGb: 1,
  allow: [
    { type: 'Microsoft.Storage/storageAccounts/blobServices', logs: ['StorageRead', 'StorageDelete'] },
    { type: 'Microsoft.Web/sites', metrics: ['AllMetrics'] },
  ],
  flow: { watcherGroup: 'watchers', watcherName: 'watcher', virtualNetwork: 'network', days: 3 },
};
const before = {
  group: 'target', complete: true,
  observer: { group: 'observer', complete: true, resources: [], grants: [] },
  watcher: { group: 'watchers', name: 'watcher', region: 'regionone', complete: true, flows: [] },
  resources: [
    { type: 'Microsoft.Storage/storageAccounts/blobServices', name: 'store/default',
      categories: [{ name: 'StorageRead', categoryType: 'Logs' }, { name: 'StorageWrite', categoryType: 'Logs' }],
      settings: [{ name: 'previous', digest: 'original' }] },
    { type: 'Microsoft.Web/sites', name: 'web',
      categories: [{ name: 'AllMetrics', categoryType: 'Metrics' }], settings: [] },
    { type: 'Microsoft.Insights/components', name: 'application',
      categories: [{ name: 'AppRequests', categoryType: 'Logs' }], settings: [] },
    { type: 'Microsoft.Network/virtualNetworks', name: 'network', region: 'regionone', categories: [], settings: [] },
  ],
};

test('the private inventory permits only the specified intersection of types and categories', () => {
  const result = prepare('target', before, policy);
  assert.equal(result.parameters.activate, false);
  assert.equal(result.parameters.collectorCluster, null);
  assert.equal(result.observer.federation, undefined);
  const collectorCluster = { name: 'standalone', group: 'network' };
  const reader = prepare('target', before, { ...policy, collectorCluster });
  assert.deepEqual(reader.parameters.collectorCluster, collectorCluster);
  assert.equal(reader.observer.federation.subject, 'system:serviceaccount:sattle-test0001:collector');
  assert.deepEqual(result.parameters.settings, [
    { path: 'Microsoft.Storage/storageAccounts/store/blobServices/default', logs: ['StorageRead'], metrics: [] },
    { path: 'Microsoft.Web/sites/web', logs: [], metrics: ['AllMetrics'] },
  ]);
  assert.deepEqual(result.unavailable, [{ path: 'Microsoft.Storage/storageAccounts/store/blobServices/default', category: 'StorageDelete' }]);
  assert.ok(result.excluded.includes('Microsoft.Insights/components/application'));
  const reversed = structuredClone(before);
  reversed.resources.reverse();
  assert.deepEqual(prepare('target', reversed, policy).parameters, result.parameters);
  const reduced = prepare('target', before, { ...policy, allow: [], flow: null });
  assert.deepEqual(reduced.parameters.settings, []);
  assert.equal(reduced.parameters.flowEnabled, false);
  assert.equal(reduced.recording, undefined);
  assert.equal(reduced.observer.grants.length, 1);
  assert.ok(!reduced.observer.resources.some(r => r.type === 'Microsoft.Storage/storageAccounts'));
});

test('wrong scope, telemetry, partial discovery, duplicate settings and flow log overlap fail closed', () => {
  for (const alter of [
    i => i.group = 'other',
    i => i.complete = false,
    i => i.nextLink = 'more',
    i => i.error = { code: 'partial' },
    i => i.observer.nextLink = 'more',
    i => i.watcher.error = { code: 'denied' },
    i => i.resources[0].categories[0].error = 'unavailable',
    i => i.resources[0].group = 'other',
    i => i.resources[0].name = 'store/default/extra',
    i => i.resources[0].nextLink = 'more',
    i => i.resources[0].categories = undefined,
    i => i.resources.push(i.resources[1]),
    i => i.resources[0].settings.push({ name: 'PREVIOUS' }),
    i => i.resources[0].settings.push({ name: 'sattle-test0001' }),
    i => i.resources[0].settings = Array.from({ length: 5 }, (_, n) => ({ name: String(n) })),
    i => i.observer.resources.push({ name: 'prior' }),
    i => i.watcher.complete = false,
    i => i.watcher.region = 'other',
    i => i.watcher.flows.push({ name: 'earlier', targetGroup: 'target', virtualNetwork: 'network' }),
  ]) {
    const inventory = structuredClone(before);
    alter(inventory);
    assert.throws(() => prepare('target', inventory, policy));
  }
  for (const change of [
    { run: '---' }, { run: 'seven77' },
    { observerIssuer: 'untrusted' }, { collectorCluster: { name: 'external', group: 'target' } },
    { collectorCluster: { name: 'external', group: 'network', issuer: 'untrusted' } }, { observerGroup: 'target' }, { dnsGroup: 'target' }, { dailyQuotaGb: 0 },
    { workspaceDays: 29 }, { flow: { ...policy.flow, days: 0 } }, { flow: { ...policy.flow, virtualNetwork: 'other' } },
    { allow: [{ type: 'Microsoft.Insights/components', logs: ['AppRequests'] }] },
    { allow: [{ type: 'Microsoft.Web/sites', logs: ['OpenTelemetry'] }] },
    { allow: [{ type: 'Microsoft.Web/sites', logs: ['*'] }] },
    { allow: [{ type: 'Microsoft.Web/sites', categoryGroup: 'allLogs' }] },
    { allow: [{ type: 'Microsoft.Web/sites', logs: ['allLogs'] }] },
  ]) assert.throws(() => prepare('target', before, { ...policy, ...change }));
});

test('the independent after-state must preserve prior records and remove all new grants and resources', () => {
  const installed = structuredClone(before);
  installed.resources[0].settings.push({ name: 'sattle-test0001', workspace: 'sattle-test0001', workspaceGroup: 'observer',
    logs: ['StorageRead'], metrics: [] });
  installed.resources[1].settings.push({ name: 'sattle-test0001', workspace: 'sattle-test0001', workspaceGroup: 'observer',
    logs: [], metrics: ['AllMetrics'] });
  installed.watcher.flows.push({ name: 'sattle-test0001', targetGroup: 'target', virtualNetwork: 'network', storageGroup: 'observer',
    storage: 'sattletest0001', days: 3, enabled: true, format: 'JSON', version: 2 });
  installed.observer.resources = [
    ['Microsoft.ManagedIdentity/userAssignedIdentities', 'sattle-test0001-reader'],
    ['Microsoft.OperationalInsights/workspaces', 'sattle-test0001'],
    ['Microsoft.Insights/privateLinkScopes', 'sattle-test0001'],
    ['Microsoft.Network/privateEndpoints', 'sattle-test0001-monitor'],
    ['Microsoft.Network/privateEndpoints', 'sattle-test0001-flows'],
    ['Microsoft.Storage/storageAccounts', 'sattletest0001'],
  ].map(([type, name]) => ({ type, name, run: 'test0001' }));
  installed.observer.grants = [
    { principal: 'sattle-test0001-reader', role: 'Storage Blob Data Reader', scope: 'sattletest0001' },
    { principal: 'sattle-test0001-reader', role: 'Log Analytics Data Reader', scope: 'sattle-test0001' },
  ];
  assert.equal(verify('target', before, policy, installed, 'installed').settings, 2);
  const cluster = { name: 'standalone', group: 'network' };
  const connected = { ...policy, collectorCluster: cluster };
  const current = structuredClone(installed);
  assert.throws(() => verify('target', before, connected, current, 'installed'), /federation/);
  current.observer.federation = { principal: 'sattle-test0001-reader', cluster, issuerVerified: true,
    subject: 'system:serviceaccount:sattle-test0001:collector', audience: 'api://AzureADTokenExchange' };
  assert.equal(verify('target', before, connected, current, 'installed').settings, 2);
  current.observer.federation.subject = 'system:serviceaccount:sattle-test0001:engine';
  assert.throws(() => verify('target', before, connected, current, 'installed'), /federation/);
  assert.throws(() => verify('target', before, policy, installed, 'restored'));
  assert.equal(verify('target', before, policy, structuredClone(before), 'restored').stage, 'restored');
  for (const alter of [
    i => i.resources[0].settings[0].digest = 'changed',
    i => i.resources[3].region = 'different',
    i => i.resources[0].settings[1].logs.push('StorageWrite'),
    i => i.resources[1].settings[0].workspaceGroup = 'other',
    i => i.observer.grants[0].role = 'Contributor',
    i => i.watcher.flows[0].storage = 'other',
  ]) {
    const changed = structuredClone(installed);
    alter(changed);
    assert.throws(() => verify('target', before, policy, changed, 'installed'));
  }
});

test('offline parameters match the compiled scope, disabled defaults, private endpoints and read roles', t => {
  const work = join(import.meta.dirname, '.work');
  mkdirSync(work, { recursive: true });
  const folder = mkdtempSync(join(work, 'plan-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const inputs = [before, policy].map((value, i) => {
    const file = join(folder, i + '.json');
    writeFileSync(file, JSON.stringify(value));
    return file;
  });
  const invoke = group => spawnSync(process.execPath, ['plan.mjs', 'parameters', group, ...inputs],
    { cwd: import.meta.dirname, encoding: 'utf8' });
  assert.notEqual(invoke('other').status, 0);
  const parameters = JSON.parse(invoke('target').stdout).parameters;
  const compile = name => {
    const result = spawnSync('bicep', ['build', '--no-restore', '--stdout', name + '.bicep'],
      { cwd: import.meta.dirname, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, '');
    return JSON.parse(result.stdout);
  };
  const main = compile('main');
  const flow = compile('flow');
  assert.deepEqual(Object.keys(parameters).sort(), Object.keys(main.parameters).sort());
  assert.equal(parameters.activate.value, false);
  assert.equal(main.parameters.activate.defaultValue, false);
  assert.equal(main.parameters.collectorCluster.nullable, true);
  assert.equal(main.parameters.observerIssuer, undefined);
  const { federation, issuer } = main.resources;
  assert.equal(issuer.existing, true);
  assert.match(issuer.name, /collectorCluster.*name/);
  assert.match(issuer.resourceGroup, /collectorCluster.*group/);
  assert.match(federation.condition, /permitted.*collectorCluster.*null/);
  assert.equal(federation.properties.issuer, "[reference('issuer').oidcIssuerProfile.issuerURL]");
  assert.match(federation.properties.subject, /system:serviceaccount:.*:collector/);
  assert.deepEqual(federation.properties.audiences, ['api://AzureADTokenExchange']);
  assert.deepEqual(federation.dependsOn, ['issuer', 'reader']);
  assert.match(main.outputs.workspaceId.value, /permitted.*workspace.*customerId/);
  assert.match(main.outputs.readerClientId.value, /permitted.*reader.*clientId/);
  assert.match(main.outputs.readerPrincipalId.value, /permitted.*reader.*principalId/);
  assert.equal(flow.parameters.activate.defaultValue, false);
  assert.match(main.variables.permitted, /parameters\('activate'\)/);
  assert.match(main.variables.flows, /variables\('permitted'\).*parameters\('flowEnabled'\)/);
  for (const resource of Object.values(main.resources)) assert.match(resource.condition, /variables\('(permitted|flows)'\)/);
  const { workspace, monitor, storage, readLogs, readFlows, diagnostics } = main.resources;
  assert.equal(workspace.properties.retentionInDays, "[parameters('workspaceDays')]");
  assert.equal(workspace.properties.publicNetworkAccessForQuery, 'Disabled');
  assert.equal(workspace.properties.publicNetworkAccessForIngestion, 'Disabled');
  assert.equal(workspace.properties.features.disableLocalAuth, true);
  assert.equal(monitor.properties.accessModeSettings.queryAccessMode, 'PrivateOnly');
  assert.equal(storage.properties.publicNetworkAccess, 'Disabled');
  assert.equal(storage.properties.allowSharedKeyAccess, false);
  assert.equal(storage.properties.allowBlobPublicAccess, false);
  assert.equal(main.variables.logReader, '3b03c2da-16b3-4a49-8834-0f8130efdd3b');
  assert.equal(main.variables.blobReader, '2a2b9908-6ea1-4ae2-8e65-a410df84e7d1');
  assert.match(readLogs.scope, /Microsoft.OperationalInsights\/workspaces/);
  assert.match(readFlows.scope, /Microsoft.Storage\/storageAccounts/);
  assert.equal(diagnostics.resourceGroup, "[parameters('targetGroup')]");
  const extension = diagnostics.properties.template;
  assert.equal(extension.parameters.activate.defaultValue, false);
  assert.equal(extension.resources.length, 1);
  assert.match(extension.resources[0].scope, /resourceGroup\(\).id.*parameters\('path'\)/);
  assert.equal(extension.resources[0].type, 'Microsoft.Insights/diagnosticSettings');
  assert.deepEqual(extension.resources[0].properties.copy.map(x => x.name), ['logs', 'metrics']);
  assert.equal(flow.resources.length, 1);
  assert.equal(flow.resources[0].type, 'Microsoft.Network/networkWatchers/flowLogs');
  assert.match(flow.resources[0].condition, /parameters\('activate'\)/);
  assert.match(flow.resources[0].properties.targetResourceId, /Microsoft.Network\/virtualNetworks/);
  assert.match(flow.resources[0].properties.storageId, /Microsoft.Storage\/storageAccounts/);
  assert.equal(flow.resources[0].properties.retentionPolicy.days, "[parameters('flowDays')]");
});

test('quota, a listed size, reserved capacity and allocation are separate observations', t => {
  const request = { run: policy.run, scope: 'scope-private', dailyLimitMicros: 82000,
    campaign: true, start: 60, stop: 420, setupMinutes: 15, executionMinutes: 280, teardownMinutes: 15, options: [] };
  const evidence = [];
  for (const region of ['option-a', 'option-b', 'option-c']) {
    const bindings = [{ principal: 'setup', role: 'install', scope: policy.observerGroup }];
    const option = { region, zone: 'zone', policy: { ...policy, region }, expectedBindings: bindings,
      sizes: [{ sku: 'small', count: 2 }, { sku: 'tiny', count: 1 }] };
    request.options.push(option);
    const inventory = structuredClone(before);
    inventory.watcher.region = region;
    inventory.deployments = [{ group: 'target', name: 'workload', run: policy.run, digest: 'prior' }];
    for (const r of inventory.resources) {
      r.run = policy.run;
      r.digest = 'previous';
      if (r.region) r.region = region;
    }
    const candidate = { region, zone: 'zone', scope: request.scope, sku: 'small', count: 2,
      state: 'Succeeded', run: request.run, receipt: 'receipt-private', until: 430 };
    evidence.push({ region, zone: 'zone', scope: request.scope, complete: true, asOf: 1, until: 125,
      inventory, isolation: { complete: true, scope: request.scope, run: request.run, evaluatorGroup: 'independent',
        evaluatorPrincipal: 'observer-test', workloadPrincipal: 'sample-test', bindings: structuredClone(bindings) },
      skus: [
        { sku: 'small', advertised: true, family: 'family', restrictions: [], cores: 2, hourlyMicros: 3000 },
        { sku: 'tiny', advertised: true, family: 'family', restrictions: [], cores: 1, hourlyMicros: 1000 },
      ],
      quota: { regionalCores: { used: 7, limit: 12 }, machines: { used: 1, limit: 4 },
        families: { family: { used: 3, limit: 8 } } },
      reservations: [{ ...candidate, kind: 'discount' }],
      allocations: [],
      costs: { currency: 'USD', committedPeakMicros: 4000, source: 'private-rates', asOf: 1, until: 60000,
        fixed: { setup: 300, teardown: 700 },
        hourly: { network: 100, observer: 200, measurement: 300, reservation: 400, other: 500 },
        daily: { ingestion: 1000, queries: 2000, export: 3000, egress: 4000, flowLogs: 5000, other: 6000 },
        retained: { logRetention: 2000, storage: 3000 } },
    });
  }

  const [first, second, third] = evidence;
  second.quota.families.family.used++;
  second.reservations[0].kind = 'capacity';
  third.skus[0].restrictions.push('restricted');
  third.allocations = [{ ...third.reservations[0], kind: 'allocation', state: 'Failed' }];
  const results = preflight(request, evidence, 5);
  assert.equal(results.length, 3);
  assert.deepEqual(results[0].resources[0], { listed: true, reserved: false, allocated: false, failed: false });
  assert.equal(results[0].status, 'checked');
  assert.deepEqual(results[0].cost, { peakMicros: 82000, totalMicros: 228000, problem: null });
  for (const totalLimitMicros of [227999, 228000]) {
    const [checked] = preflight({ ...request, totalLimitMicros }, evidence, 5);
    assert.equal(checked.cost.problem, totalLimitMicros < 228000 ? 'total-limit' : null);
  }
  const [tooShort] = preflight({ ...request, matched: true }, evidence, 5);
  assert.ok(tooShort.limits.includes('time-window'));
  assert.equal(results[1].resources[0].reserved, true);
  assert.equal(results[1].resources[0].allocated, false);
  assert.deepEqual(results[1].limits, ['quota']);
  assert.equal(results[2].resources[0].failed, true);
  assert.deepEqual(results[2].limits, ['sku', 'allocation-failed']);
  assert.doesNotMatch(JSON.stringify(results), /option-[abc]|scope-private|receipt-private|private-rates/);
  const snapshot = structuredClone(first);
  snapshot.allocations.push({ ...snapshot.reservations[0], kind: 'allocation' });
  assert.equal(preflight(request, [snapshot], 5)[0].resources[0].allocated, true);
  const partial = structuredClone(snapshot);
  partial.allocations[0].count = 1;
  partial.allocations[0].state = 'Failed';
  assert.ok(preflight(request, [partial], 5)[0].limits.includes('allocation-failed'));
  snapshot.allocations[0].region = 'other';
  assert.equal(preflight(request, [snapshot], 5)[0].resources[0].allocated, false);

  const live = structuredClone(first);
  live.asOf = 63;
  assert.ok(preflight(request, [live], 65, 'monitor')[0].limits.includes('allocation-unverified'));
  live.allocations = request.options[0].sizes.map(({ sku, count }) => ({
    ...first.reservations[0], sku, count, kind: 'allocation', receipt: 'assigned-' + sku,
  }));
  live.quota.includesRun = true;
  live.quota.regionalCores.used = 12;
  live.quota.machines.used = 4;
  live.quota.families.family.used = 8;
  assert.equal(preflight(request, [live], 65, 'monitor')[0].status, 'checked');
  assert.ok(preflight(request, [live], 65, 'access')[0].limits.includes('isolation-or-roles'));
  assert.ok(preflight(request, [live], 65)[0].limits.includes('time-window'));
  live.allocations[1].receipt = live.allocations[0].receipt;
  assert.ok(preflight(request, [live], 65, 'monitor')[0].limits.includes('allocation-unverified'));

  for (const field of ['start', 'stop', 'setupMinutes', 'executionMinutes', 'teardownMinutes', 'dailyLimitMicros']) {
    const missing = preflight({ ...request, [field]: undefined }, evidence, 5)[0];
    assert.equal(missing.status, 'unverified');
    assert.deepEqual(missing.warnings, [field === 'dailyLimitMicros' ? 'daily-limit' : 'time-limit']);
    assert.deepEqual(missing.limits, []);
    assert.equal(missing.cost.peakMicros, undefined);
  }
  for (const [change, limit] of [
    [{ stop: 120 }, 'time-window'], [{ dailyLimitMicros: 81999 }, 'over-limit'], [{ executionMinutes: 279 }, 'time-window'],
  ]) assert.ok(preflight({ ...request, ...change }, evidence, 5)[0].limits.includes(limit));
  const long = preflight({ ...request, stop: 2940 }, evidence, 5)[0];
  assert.deepEqual(long.cost, { peakMicros: 235000, totalMicros: 611000, problem: 'over-limit' });

  for (const alter of [
    r => r.scope = 'other',
    r => r.until = 50,
    r => r.quota.machines.limit--,
    r => r.quota.regionalCores.limit--,
    r => delete r.costs.daily.ingestion,
    r => delete r.costs.fixed.teardown,
    r => r.costs.retained.storage = -1,
    r => r.costs.until = 440,
    r => r.isolation.bindings.push({ principal: 'setup', role: 'other', scope: 'target' }),
    r => r.isolation.bindings[0].inherited = true,
    r => r.isolation.evaluatorGroup = 'observer',
    r => r.isolation.evaluatorPrincipal = 'setup',
    r => r.isolation.evaluatorPrincipal = 'SETUP',
    r => r.isolation.workloadPrincipal = r.isolation.evaluatorPrincipal.toUpperCase(),
    r => r.inventory.resources[0].run = 'different',
    r => r.inventory.deployments[0].name = 'sattle-test0001-diagnostic-0',
    r => r.inventory.deployments[0].group = 'observer',
    r => delete r.inventory.deployments,
  ]) {
    const altered = structuredClone(first);
    alter(altered);
    assert.notEqual(preflight(request, [altered], 5)[0].status, 'checked', String(alter));
  }
  mkdirSync(join(import.meta.dirname, '.work'), { recursive: true });
  const folder = mkdtempSync(join(import.meta.dirname, '.work', 'capacity-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const now = Math.floor(Date.now()/60000);
  const incomplete = { ...request, start: now+15, stop: undefined };
  const files = [incomplete, [{ ...first, asOf: now, until: now+60 }]].map((value, i) => {
    const path = join(folder, i + '.json');
    writeFileSync(path, JSON.stringify(value));
    return path;
  });
  const cli = spawnSync(process.execPath, ['preflight.mjs', ...files], { cwd: import.meta.dirname, encoding: 'utf8' });
  assert.equal(cli.status, 0);
  assert.doesNotMatch(cli.stdout + cli.stderr, /option-[abc]|scope-private|receipt-private|private-rates/);
  const [warning] = JSON.parse(cli.stdout);
  assert.equal(warning.status, 'unverified');
  assert.deepEqual(warning.limits, []);
  assert.deepEqual(warning.warnings, ['time-limit']);
  const drift = structuredClone(first.inventory);
  drift.deployments[0].digest = 'changed';
  assert.throws(() => verify('target', first.inventory, request.options[0].policy, drift, 'restored'));
});
