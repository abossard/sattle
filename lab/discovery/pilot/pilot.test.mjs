import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { check } from './check.mjs';

const compiled = spawnSync('bicep', ['build', '--no-restore', '--stdout', 'main.bicep'], { cwd: import.meta.dirname, encoding: 'utf8' });
assert.equal(compiled.status, 0, compiled.stderr);
assert.equal(compiled.stderr, '');
const main = JSON.parse(compiled.stdout);
const { groups, planeResources, monitoringResources, evaluatorPath } = main.resources;
const plane = planeResources.properties.template;
const monitor = monitoringResources.properties.template;
const access = evaluatorPath.properties.template;

test('only a new run can request group, network, cluster and collector resources', () => {
  for (const template of [main, plane, monitor, access]) {
    assert.equal(template.parameters.activate.defaultValue, false);
    for (const resource of Object.values(template.resources)) {
      if (resource.existing) continue;
      assert.ok(resource.condition);
      if (resource.type === 'Microsoft.Resources/deployments') assert.equal(resource.properties.mode, 'Incremental');
      else assert.deepEqual(resource['@options'].onlyIfNotExists, []);
    }
  }
  assert.equal(main.parameters.step.defaultValue, 'off');
  assert.equal(main.parameters.createWatcher.defaultValue, false);
  assert.deepEqual(main.variables.planes, ['target', 'observer', 'evaluator']);
  assert.match(main.variables.scopes, /'monitor'/);
  assert.match(groups.name, /prefix.*scopes/);
  assert.match(groups.condition, /'groups'/);
  assert.match(planeResources.resourceGroup, /prefix.*planes/);
  assert.match(planeResources.condition, /'networks'/);
  assert.match(plane.variables.approved, /resourceGroup\(\).name.*resourceGroup\(\).location.*'run'.*'plane'/);
  const { aks, identity, access: networkRole } = plane.resources;
  assert.match(aks.condition, /cluster/);
  assert.equal(aks.properties.apiServerAccessProfile.enablePrivateCluster, true);
  assert.equal(aks.properties.apiServerAccessProfile.enablePrivateClusterPublicFQDN, false);
  assert.equal(aks.properties.disableLocalAccounts, true);
  assert.equal(aks.properties.aadProfile.enableAzureRBAC, true);
  const [pool] = aks.properties.agentPoolProfiles;
  assert.equal(pool.enableNodePublicIP, false);
  assert.equal(pool.enableAutoScaling, false);
  assert.equal(pool.count, "[parameters('capacity').count]");
  assert.equal(pool.vmSize, "[parameters('capacity').sku]");
  assert.deepEqual(pool.availabilityZones, ["[parameters('zone')]"]);
  assert.equal(aks.location, "[parameters('region')]");
  assert.match(identity.name, /control.*group/);
  assert.equal(networkRole.scope, "[resourceId('Microsoft.Network/virtualNetworks', variables('group'))]");
  assert.equal(networkRole.properties.principalId, "[reference('identity').principalId]");
  assert.equal(plane.variables.networkContributor, '4d97b98b-1d4f-4787-a291-c67834d212e7');
  assert.equal(plane.variables.observer, "[equals(parameters('plane'), 'observer')]");
  assert.equal(aks.properties.oidcIssuerProfile.enabled, "[variables('observer')]");
  assert.equal(aks.properties.securityProfile.workloadIdentity.enabled, "[variables('observer')]");
  const [sinks] = Object.values(monitor.resources).filter(r => r.type === 'Microsoft.Resources/deployments');
  assert.equal(Object.values(monitor.resources).filter(r => r.type.endsWith('/federatedIdentityCredentials')).length, 0);
  assert.deepEqual(sinks.properties.parameters.collectorCluster.value,
    { group: "[variables('observer')]", name: "[variables('observer')]" });
  assert.equal(monitor.parameters.observerIssuer, undefined);
  const { issuer, federation: credential } = sinks.properties.template.resources;
  assert.equal(issuer.existing, true);
  assert.match(issuer.name, /collectorCluster.*name/);
  assert.equal(credential.properties.issuer, "[reference('issuer').oidcIssuerProfile.issuerURL]");
  assert.deepEqual(credential.properties.audiences, ['api://AzureADTokenExchange']);
  assert.match(credential.properties.subject, /system:serviceaccount:.*:collector/);
  assert.deepEqual(credential.dependsOn, ['issuer', 'reader']);
  assert.equal((compiled.stdout.match(/userAssignedIdentities\/federatedIdentityCredentials/g) ?? []).length, 1);
  for (const key of ['workspaceId', 'readerClientId', 'readerPrincipalId']) {
    assert.match(main.outputs[key].value, /monitoringResources/);
    assert.match(monitor.outputs[key].value, /-observations/);
  }
  assert.equal(sinks.properties.parameters.targetGroup.value, "[variables('target')]");
  assert.equal(sinks.properties.parameters.networkGroup.value, "[variables('observer')]");
  assert.equal(sinks.properties.parameters.observerGroup.value, "[variables('group')]");
  const rights = sinks.properties.template.resources;
  assert.match(rights.readLogs.scope, /OperationalInsights\/workspaces/);
  assert.match(rights.readFlows.scope, /Storage\/storageAccounts/);
  assert.match(rights.reader.name, /reader/);
  assert.doesNotMatch(compiled.stdout, /Microsoft.Resources\/deploymentScripts|listKeys|listClusterAdminCredential|password|kubeconfig/i);
});

test('the target subnet denies public traffic and separates verified probes from evaluator traffic', () => {
  assert.match(plane.resources.vnet.properties.subnets, /networkSecurityGroup.*Microsoft.Network\/networkSecurityGroups/);
  assert.match(planeResources.properties.parameters.block.value, /mul\(3, copyIndex\(\)\)/);
  assert.equal(main.parameters.firstBlock.maxValue, 247);
  assert.match(plane.variables.nodes, /10\.\{0\}\.0\.0\/20/);
  assert.match(plane.variables.pods, /10\.\{0\}\.0\.0\/16/);
  assert.deepEqual(main.parameters.probePorts.defaultValue, []);
  assert.deepEqual(main.parameters.servicePorts.defaultValue, []);
  assert.match(evaluatorPath.condition, /'access'.*servicePorts.*probePorts/);
  assert.doesNotMatch(evaluatorPath.resourceGroup, /observer/);
  const { target, evaluator, probes, evaluation, link } = access.resources;
  assert.match(target.name, /-target\/nodes/);
  assert.match(evaluator.name, /-evaluator\/nodes/);
  assert.deepEqual(access.parameters.plane.allowedValues, ['target', 'evaluator']);
  assert.equal(link.properties.allowForwardedTraffic, false);
  assert.equal(link.properties.allowGatewayTransit, false);
  assert.equal(link.properties.useRemoteGateways, false);
  for (const rule of [probes, evaluation]) {
    assert.match(rule.condition, /'target'/);
    assert.equal(rule.properties.destinationAddressPrefix, "[reference('target').addressPrefix]");
    assert.equal(rule.properties.protocol, 'Tcp');
  }
  assert.equal(probes.properties.sourceAddressPrefix, 'AzureLoadBalancer');
  assert.equal(evaluation.properties.sourceAddressPrefix, "[reference('evaluator').addressPrefix]");
  const ports = { probePorts: [32110, 32111], servicePorts: [31007, 31008] };
  const resolve = rule => {
    const p = rule.properties;
    const name = /parameters\('([^']+)'\)/.exec(p.copy[0].input)[1];
    assert.equal(p.copy[0].name, 'destinationPortRanges');
    assert.equal(p.destinationPortRange, undefined);
    return { ...p, destinationPorts: ports[name] };
  };
  const rules = plane.resources.filter.properties.securityRules.map(r => r.properties);
  assert.deepEqual(rules[0].sourceAddressPrefixes, ["[variables('nodes')]", "[variables('pods')]"]);
  assert.equal(rules[1].access, 'Deny');
  assert.equal(rules[1].sourceAddressPrefix, '*');
  assert.equal(rules[1].destinationAddressPrefix, '*');
  assert.equal(rules[1].destinationPortRange, '*');
  assert.equal(rules[1].protocol, '*');
  assert.ok(rules.every(p => p.priority < 65000 && p.direction === 'Inbound'));
  const withAccess = [...rules, resolve(probes), resolve(evaluation)].sort((a, b) => a.priority-b.priority);
  const permits = (set, source, port, protocol = 'Tcp') => set.find(r =>
    (r.sourceAddressPrefix === '*' || source === r.sourceAddressPrefix || r.sourceAddressPrefixes?.includes(source)) &&
    (r.protocol === '*' || r.protocol === protocol) &&
    (r.destinationPortRange === '*' || r.destinationPorts?.includes(port)))?.access === 'Allow';
  const reader = evaluation.properties.sourceAddressPrefix;
  for (const source of ['Internet', 'observer', 'other-peer', reader, 'AzureLoadBalancer']) {
    for (const port of [22, 80, 443, 8080, 8081, 31007, 31008, 32110, 32111]) {
      assert.equal(permits(rules, source, port), false);
      const expected = (source === reader && [31007, 31008].includes(port)) ||
        (source === 'AzureLoadBalancer' && [32110, 32111].includes(port));
      assert.equal(permits(withAccess, source, port), expected);
      assert.equal(permits(withAccess, source, port, 'Udp'), false);
    }
  }
});

test('private inputs match capacity and names, and restoration preserves the baseline', t => {
  const run = 'control1', region = 'region-a', scope = 'account';
  const [target, observer, evaluator, sink] = ['target','observer','evaluator','monitor'].map(role => 'sattle-' + run + '-' + role);
  const policy = { run, region, targetGroup: target, observerGroup: sink, networkGroup: observer, observerNetwork: observer,
    dnsGroup: observer, subnet: 'endpoints', workspaceDays: 30, dailyQuotaGb: 2 };
  const bindings = [{ principal: 'installer', role: 'setup', scope: sink }];
  const request = { run, scope, options: [{ region, zone: '1', policy, sizes: [{ sku: 'shape', count: 3 }], expectedBindings: bindings }] };
  const site = { firstBlock: 15, kubernetesVersion: 'test', createWatcher: true,
    pools: Object.fromEntries(['target','observer','evaluator'].map(p => [p, { sku: 'shape', count: 1 }])) };
  const inventory = { group: target, complete: true, observer: { group: sink, complete: true, resources: [], grants: [] },
    deployments: [], resources: [] };
  const observation = { scope, region, zone: '1', complete: true, asOf: 1, until: 25, inventory,
    isolation: { scope, run, complete: true, workloadPrincipal: 'owner', evaluatorPrincipal: 'eval', evaluatorGroup: evaluator, bindings },
    skus: [{ sku: 'shape', advertised: true, restrictions: [], family: 'sample', cores: 4 }],
    quota: { regionalCores: { used: 1, limit: 13 }, machines: { used: 0, limit: 3 }, families: { sample: { used: 0, limit: 12 } } } };
  const baseline = { scope, complete: true, outsideDigest: 'before', groups: [], watcherAvailable: true };
  const data = { request, site, baseline, current: baseline, evidence: [observation], step: 'groups', index: 0 };
  const result = check(data, 3);
  assert.equal(result.parameters.activate, false);
  assert.ok(result.warnings.includes('time-limit'));
  assert.equal(result.parameters.region, region);
  assert.equal(result.parameters.pools.target.count, 1);
  assert.throws(() => check({ ...data, current: { ...baseline, groups: [{ name: target }] } }, 3));
  assert.throws(() => check({ ...data, current: { ...baseline, watcherAvailable: false } }, 3));
  assert.throws(() => check({ ...data, site: { ...site, firstBlock: 248 } }, 3));
  assert.throws(() => check({ ...data, site: { ...site, pools: { ...site.pools, observer: { sku: 'shape', count: 2 } } } }, 3));
  const current = { ...baseline, groups: [target, observer, evaluator, sink].map((name, i) =>
    ({ name, plane: ['target','observer','evaluator','monitor'][i], run, region, empty: true })) };
  assert.equal(check({ ...data, current, step: 'networks' }, 3).parameters.step, 'networks');
  current.groups[0].empty = false;
  assert.throws(() => check({ ...data, current, step: 'networks' }, 3), /empty/);
  for (const name of [target, observer, evaluator]) current.groups.push({ name: name + '-nodes', managedBy: name, region });
  const network = { type: 'Microsoft.Network/virtualNetworks', name: target, region, run, digest: 'new', categories: [], settings: [] };
  const watcher = { group: target, name: 'sattle-control1-watcher', region, complete: true, flows: [] };
  const allocated = { ...observation, allocations: [{ scope, region, zone: '1', run, sku: 'shape', count: 3,
    kind: 'allocation', state: 'Succeeded', receipt: 'machines' }] };
  const monitoring = { ...data, current, step: 'monitor',
    request: { ...request, options: [{ ...request.options[0], policy: { ...policy,
      flow: { watcherGroup: target, watcherName: watcher.name, virtualNetwork: target, days: 3 } } }] },
    evidence: [{ ...allocated, inventory: { ...inventory, watcher, resources: [network] } }] };
  const plan = check(monitoring, 3).parameters.monitoring;
  assert.equal(plan.flowEnabled, true);
  assert.deepEqual(plan.collectorCluster, { name: observer, group: observer });
  const foreign = structuredClone(monitoring);
  foreign.request.options[0].policy.collectorCluster = { name: 'other', group: observer };
  assert.throws(() => check(foreign, 3), /observer cluster/);
  assert.equal(plan.activate, false);
  assert.equal(plan.watcherGroup, target);
  assert.throws(() => check({ ...data, current, step: 'access' }, 3));
  const ingress = { run, target, evaluator, publicDenied: true, services: [
    { uid: 'one', protocol: 'Tcp', nodePort: 31007, probePort: 32110, receipt: 'a', probeReceipt: 'probe-a' },
    { uid: 'two', protocol: 'Tcp', nodePort: 31008, probePort: 32111, receipt: 'b', probeReceipt: 'probe-b' }] };
  const ingressReceipts = { run, scope, region, zone: '1', target, evaluator, asOf: 1, until: 25, complete: true,
    publicDenied: true, denialReceipt: 'public-control', services: [
      { uid: 'two', type: 'LoadBalancer', protocol: 'Tcp', nodePort: 31008, receipt: 'b',
        probe: { uid: 'two', protocol: 'Tcp', port: 32111, receipt: 'probe-b' } },
      { uid: 'one', type: 'LoadBalancer', protocol: 'Tcp', nodePort: 31007, receipt: 'a',
        probe: { uid: 'one', protocol: 'Tcp', port: 32110, receipt: 'probe-a' } },
    ] };
  const path = { ...data, current: { ...current, ingress }, step: 'access', evidence: [{ ...allocated, ingressReceipts }] };
  const initial = structuredClone(path);
  const access = check(path, 3);
  assert.equal(access.parameters.activate, false);
  assert.deepEqual(access.warnings, ['time-limit']);
  assert.deepEqual(access.parameters.probePorts, [32110, 32111]);
  assert.deepEqual(access.parameters.servicePorts, [31007, 31008]);
  assert.deepEqual(path, initial);
  const reordered = structuredClone(path);
  reordered.evidence[0].ingressReceipts.services.reverse();
  reordered.evidence.push({ ...observation, scope: 'unrelated' });
  assert.deepEqual(check(reordered, 3), access);
  for (const alter of [
    p => p.evidence = [],
    p => p.evidence[0].until = 2,
    p => p.evidence[0].allocations = [],
    p => p.evidence[0].isolation.bindings = [{ principal: 'installer', role: 'changed', scope: sink }],
    p => p.evidence[0].isolation.evaluatorPrincipal = 'INSTALLER',
    p => p.evidence[0].ingressReceipts = undefined,
    p => p.evidence[0].ingressReceipts.truncated = true,
    p => p.evidence[0].ingressReceipts.scope = 'other',
    p => p.evidence[0].ingressReceipts.until = 2,
    p => p.evidence[0].ingressReceipts.publicDenied = false,
    p => p.evidence[0].ingressReceipts.services[0].probe.uid = 'one',
    p => p.current.ingress.services[0].receipt = false,
    p => p.current.ingress.services[0].uid = 'two',
    p => p.current.ingress.services[0].probePort = 32112,
    p => p.current.ingress.services[0].nodePort = 31005,
    p => p.current.ingress.services[1].receipt = p.evidence[0].ingressReceipts.services[0].receipt = 'a',
    p => p.current.ingress.services[1].probeReceipt = p.evidence[0].ingressReceipts.services[0].probe.receipt = 'probe-a',
    p => p.current.ingress.services[1].probePort = p.evidence[0].ingressReceipts.services[0].probe.port = 32110,
    p => p.current.ingress.services[1].probePort = p.evidence[0].ingressReceipts.services[0].probe.port = 22,
  ]) {
    const changed = structuredClone(path);
    alter(changed);
    assert.throws(() => check(changed, 3), String(alter));
  }
  const monitored = { ...monitoring, current: path.current, step: 'access',
    evidence: [{ ...monitoring.evidence[0], ingressReceipts }] };
  assert.throws(() => check(monitored, 3), /isolation/);
  const installed = structuredClone(monitored.evidence[0].inventory);
  installed.observer.resources = [
    ['Microsoft.ManagedIdentity/userAssignedIdentities', 'sattle-control1-reader'],
    ['Microsoft.OperationalInsights/workspaces', 'sattle-control1'],
    ['Microsoft.Insights/privateLinkScopes', 'sattle-control1'],
    ['Microsoft.Network/privateEndpoints', 'sattle-control1-monitor'],
    ['Microsoft.Network/privateEndpoints', 'sattle-control1-flows'],
    ['Microsoft.Storage/storageAccounts', 'sattlecontrol1'],
  ].map(([type, name]) => ({ type, name, run }));
  installed.observer.federation = { principal: 'sattle-control1-reader', cluster: { name: observer, group: observer },
    issuerVerified: true, subject: 'system:serviceaccount:sattle-control1:collector', audience: 'api://AzureADTokenExchange' };
  installed.observer.grants = [
    { principal: 'sattle-control1-reader', role: 'Log Analytics Data Reader', scope: 'sattle-control1' },
    { principal: 'sattle-control1-reader', role: 'Storage Blob Data Reader', scope: 'sattlecontrol1' },
  ];
  installed.watcher.flows.push({ name: 'sattle-control1', targetGroup: target, virtualNetwork: target, storageGroup: sink,
    storage: 'sattlecontrol1', days: 3, enabled: true, format: 'JSON', version: 2 });
  monitored.evidence[0].installed = installed;
  assert.deepEqual(check(monitored, 3).parameters, access.parameters);
  installed.observer.grants[0].role = 'Contributor';
  assert.throws(() => check(monitored, 3), /isolation/);
  const costed = structuredClone(path);
  Object.assign(costed.request, { start: 1, stop: 361, setupMinutes: 20, executionMinutes: 280, teardownMinutes: 20,
    dailyLimitMicros: 2200 });
  costed.evidence[0].skus[0].hourlyMicros = 120;
  costed.evidence[0].costs = { currency: 'USD', source: 'rates', asOf: 1, until: 50000, committedPeakMicros: 0,
    fixed: { setup: 0, teardown: 40 }, hourly: { network: 0, observer: 0, measurement: 0, reservation: 0, other: 0 },
    daily: { ingestion: 0, queries: 0, export: 0, egress: 0, flowLogs: 0, other: 0 }, retained: { logRetention: 0, storage: 0 } };
  assert.deepEqual(check(costed, 3).warnings, []);
  costed.evidence[0].costs.fixed.teardown++;
  assert.throws(() => check(costed, 3), /capacity/);
  costed.evidence[0].costs.fixed.teardown--;
  costed.request.totalLimitMicros = 2199;
  assert.throws(() => check(costed, 3), /capacity/);
  const prior = { ...baseline, groups: [{ name: 'existing', digest: 'old' }] };
  assert.equal(check({ ...data, baseline: prior, current: structuredClone(prior), step: 'restored' }, 3).restored, true);
  for (const change of [{ partial: true }, { truncated: true }, { complete: false }, { nextLink: 'more' },
    { groups: [{ name:'existing' }] }, { groups: [{ name:'existing', digest:' ' }] },
    { groups: [{ name:'existing', digest:'old', partial:true }] }]) {
    const bad = { ...prior, ...change };
    assert.throws(() => check({ ...data, baseline: bad, current: structuredClone(bad), step:'restored' }, 3));
    assert.throws(() => check({ ...data, baseline: prior, current: bad, step:'restored' }, 3));
  }
  const folder = mkdtempSync(join(tmpdir(), 'scope-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const input = join(folder, 'synthetic.json');
  const minute = Math.floor(Date.now()/60000);
  const active = structuredClone(path);
  for (const evidence of [active.evidence[0], active.evidence[0].ingressReceipts]) {
    evidence.asOf = minute;
    evidence.until = minute + 10;
  }
  writeFileSync(input, JSON.stringify(active));
  const output = spawnSync(process.execPath, ['check.mjs', input], { cwd: import.meta.dirname, encoding: 'utf8' });
  assert.equal(output.status, 0);
  assert.match(output.stderr, /time-limit/);
  const parameters = JSON.parse(output.stdout).parameters;
  assert.ok(Object.keys(parameters).every(name => Object.hasOwn(main.parameters, name)));
  assert.equal(parameters.activate.value, false);
  assert.deepEqual(parameters.servicePorts.value, [31007, 31008]);
  writeFileSync(input, JSON.stringify({ ...active, evidence: [] }));
  const refused = spawnSync(process.execPath, ['check.mjs', input], { cwd: import.meta.dirname, encoding: 'utf8' });
  assert.notEqual(refused.status, 0);
  assert.equal(refused.stdout, '');
  assert.throws(() => check({ ...path, current: { ...current, ingress: { ...ingress,
    services: [ingress.services[0], { ...ingress.services[1], nodePort: 443 }] } } }, 3));
  assert.throws(() => check({ ...path, current: { ...current, ingress: { ...ingress, publicDenied: false } } }, 3));
  assert.throws(() => check({ ...data, current, step: 'restored' }, 3), /Remaining/);
  assert.throws(() => check({ ...data, current: { ...baseline, outsideDigest: 'drift' }, step: 'restored' }, 3), /External/);
  assert.equal(check({ ...data, step: 'restored' }, 3).restored, true);
});
