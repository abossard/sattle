import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { prepare, verify } from './plan.mjs';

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
    { run: '---' }, { observerGroup: 'target' }, { dnsGroup: 'target' }, { dailyQuotaGb: 0 },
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
