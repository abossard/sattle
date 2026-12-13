import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { watchPaths } from '../../capture/lib/watch.mjs';
import { reviewSettings } from './restoration.mjs';

const run = 'control';
const id = '11111111-1111-1111-1111-111111111111';
const namespace = 'sattle-' + run;
const settings = {
  apiAddress: '192.0.2.1',
  images: Object.fromEntries(['collector', 'engine', 'canvas'].map(name => [name, 'example.invalid/' + name + '@sha256:' + 'a'.repeat(64)])),
  storage: { stateClass: 'private', rowsClass: 'private', rowsGi: 1, stateGi: 1 },
};
const relay = { enabled: true, address: '192.0.2.2', tlsName: 'relay.invalid', clusterName: 'opaque' };
const metrics = { enabled: true, namespace: namespace + '-example', hubAddress: '192.0.2.3', identityAddress: '192.0.2.4', clientId: id, tenantId: id };
const command = (executable, args, input) => spawnSync(executable, args, { cwd: import.meta.dirname, input, encoding: 'utf8' });
const render = (values, ns = namespace) => command('helm', ['template', namespace, 'chart', '--namespace', ns, '-f', '-'], JSON.stringify(values));
const manifests = values => {
  const output = render(values);
  assert.equal(output.status, 0, output.stderr);
  const yaml = command('yq', ['eval-all', '-o=json', '[.]', '-'], output.stdout);
  assert.equal(yaml.status, 0, yaml.stderr);
  return JSON.parse(yaml.stdout);
};

test('all image inputs have digests and the collector uses the public converter', () => {
  const recipe = readFileSync(new URL('Dockerfile', import.meta.url), 'utf8');
  const bases = [...recipe.matchAll(/^FROM (\S+) AS (\S+)$/gm)].map(([, base]) => base).filter(base => base !== 'node');
  assert.equal(bases.length, 3);
  for (const base of bases) assert.match(base, /@sha256:[a-f0-9]{64}$/);
  assert.match(recipe, /^FROM node AS collector$/m);
  const validator = readFileSync(new URL('../../../canvas/src/core/validate.ts', import.meta.url), 'utf8');
  for (const [, schema] of validator.matchAll(/from "\.\.\/\.\.\/\.\.\/(brainstorm\/contracts\/schemas\/[^"]+)"/g)) {
    assert.ok(recipe.includes('COPY ' + schema + ' /app/brainstorm/contracts/schemas/'), schema);
  }
  for (const tool of ['kubectl', 'hubble']) {
    const source = recipe.split('\n').find(s => s.startsWith('ADD ') && s.includes('/tmp/' + tool));
    assert.match(source, /^ADD --checksum=sha256:[a-f0-9]{64} https:\/\//);
  }
  for (const source of ['convert.mjs', 'azure/convert.mjs', 'deploy/observe.mjs']) {
    assert.ok(recipe.includes('COPY lab/discovery/' + source + ' /app/lab/discovery/' + source));
  }
  assert.doesNotMatch(recipe, /^COPY (?:\.|lab |canvas |engine |lab\/captures|lab\/\.kube|lab\/demo)/m);
});

test('the target has only the read permissions for the watched kinds', () => {
  const [role, binding] = manifests({ plane: 'target', readerGroup: id });
  assert.equal(role.kind, 'ClusterRole');
  assert.equal(binding.kind, 'ClusterRoleBinding');
  assert.equal(binding.roleRef.name, role.metadata.name);
  assert.deepEqual(binding.subjects, [{ kind: 'Group', name: id, apiGroup: 'rbac.authorization.k8s.io' }]);
  const resources = [];
  for (const r of role.rules) {
    assert.deepEqual(r.verbs, ['list', 'watch']);
    for (const resource of r.resources) resources.push((r.apiGroups[0] ? '/apis/' + r.apiGroups[0] : '/api') + '/v1/' + resource);
  }
  assert.deepEqual(resources.sort(), [...watchPaths.keys()].filter(p => p !== '/api/v1/events').sort());
});

test('the engine cannot mount credentials, write observations or use the collector network policy', () => {
  for (const inputs of [{}, { relay }, { metrics }, { relay, metrics }]) {
    const objects = manifests({ ...settings, ...inputs });
    assert.equal(objects.length, 8);
    assert.ok(objects.every(o => o.metadata.namespace === namespace));
    assert.doesNotMatch(JSON.stringify(objects), /sattle-demo|BACKUP_URL|authoring|--write-definitions|hostNetwork|hostPath|LoadBalancer/);
    const find = (kind, name) => objects.find(o => o.kind === kind && o.metadata.name === name).spec;
    const deny = find('NetworkPolicy', 'isolate');
    assert.deepEqual(deny, { podSelector: {}, policyTypes: ['Ingress', 'Egress'] });
    const sources = find('NetworkPolicy', 'sources');
    assert.deepEqual(sources.podSelector.matchLabels, { app: 'collector' });
    const egress = sources.egress.flatMap(r => r.to.map(p => p.ipBlock?.cidr).filter(Boolean));
    const expected = [settings.apiAddress, inputs.relay?.address, inputs.metrics?.hubAddress, inputs.metrics?.identityAddress];
    assert.deepEqual(egress, expected.filter(Boolean).map(ip => ip + '/32'));
    const observer = find('Deployment', 'engine').template.spec;
    const reader = find('Deployment', 'collector').template.spec;
    for (const pod of [observer, reader]) {
      assert.equal(pod.automountServiceAccountToken, false);
      assert.equal(pod.securityContext.runAsNonRoot, true);
      for (const c of pod.containers) {
        assert.equal(c.securityContext.readOnlyRootFilesystem, true);
        assert.equal(c.securityContext.allowPrivilegeEscalation, false);
        assert.deepEqual(c.securityContext.capabilities.drop, ['ALL']);
      }
    }
    assert.notEqual(observer.serviceAccountName, reader.serviceAccountName);
    assert.ok(observer.volumes.every(v => !v.secret && !v.projected));
    assert.equal(observer.volumes.find(v => v.name === 'rows').persistentVolumeClaim.readOnly, true);
    assert.equal(observer.containers[0].volumeMounts.find(v => v.name === 'rows').readOnly, true);
    assert.equal(reader.volumes.some(v => v.name === 'relay'), !!inputs.relay);
    assert.equal(reader.volumes.some(v => v.name === 'identity'), !!inputs.metrics);
    assert.ok(reader.volumes.every(v => v.name !== 'state'));
    assert.match(reader.containers[0].args[0], /\| node \/app\/lab\/discovery\/convert.mjs >> \/rows\/input.ndjson/);
    assert.ok(observer.containers[0].args.includes('/rows/input.ndjson'));
    assert.ok(observer.containers[0].args.includes('--read-only'));
  }
  for (const invalid of [{ plane: 'target' }, { apiAddress: '0.0.0.0/0' }, { apiAddress: '192.0.2.256' },
                          { images: { ...settings.images, engine: 'local:latest' } }, { relay: { enabled: true } },
                          { metrics: { ...metrics, namespace: 'sattle-other-run' } }]) {
    assert.notEqual(render({ ...settings, ...invalid }).status, 0);
  }
  assert.notEqual(render(settings, 'default').status, 0);
});

test('the compiled templates separate hub reception from diagnostic setup', () => {
  const compile = name => {
    const out = command('bicep', ['build', '--no-restore', '--stdout', name + '.bicep']);
    assert.equal(out.status, 0, out.stderr);
    return JSON.parse(out.stdout);
  };
  const sink = compile('sink');
  const find = type => sink.resources.find(r => r.type === type);
  const ns = find('Microsoft.EventHub/namespaces');
  assert.equal(ns.properties.publicNetworkAccess, 'Disabled');
  assert.equal(ns.properties.disableLocalAuth, true);
  assert.equal(find('Microsoft.EventHub/namespaces/eventhubs').properties.partitionCount, 1);
  assert.equal(sink.resources.filter(r => r.type.endsWith('/roleAssignments')).length, 1);
  assert.equal(sink.variables.receiver, 'a638d3c7-ab3a-418d-83e6-5f17a39d4fde');
  const access = find('Microsoft.Authorization/roleAssignments');
  assert.match(access.scope, /Microsoft.EventHub\/namespaces\/eventhubs/);
  assert.match(access.properties.roleDefinitionId, /variables\('receiver'\)/);
  const trust = find('Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials');
  assert.match(trust.properties.subject, /:collector/);
  assert.doesNotMatch(JSON.stringify(sink), /listKeys|connectionString/i);
  const setup = compile('diagnostics');
  assert.equal(setup.resources.length, 1);
  const [resource] = setup.resources;
  assert.equal(resource.type, 'Microsoft.Insights/diagnosticSettings');
  assert.match(resource.scope, /Microsoft.ContainerService\/managedClusters/);
  assert.deepEqual(resource.properties.metrics, [{ category: 'AllMetrics', enabled: true }]);
  assert.equal(resource.properties.logs, undefined);
});

test('restoration requires the original inventory and one exact additional setting', () => {
  const prefix = '/subscriptions/' + id + '/resourceGroups/scope/providers/';
  const targetId = prefix + 'Microsoft.ContainerService/managedClusters/target';
  const ruleId = prefix + 'Microsoft.EventHub/namespaces/' + metrics.namespace + '/authorizationRules/RootManageSharedAccessKey';
  const original = { id: targetId + '/providers/Microsoft.Insights/diagnosticSettings/prior', properties: { logs: [] } };
  const before = { targetId, run, ruleId, settings: [original] };
  const next = reviewSettings(before);
  assert.equal(next.state, 'absent');
  const setting = { id: next.id, properties: { eventHubName: 'metrics', eventHubAuthorizationRuleId: ruleId,
    metrics: [{ category: 'AllMetrics', enabled: true }] } };
  assert.equal(reviewSettings(before, [setting, original]).state, 'present');
  assert.equal(reviewSettings(before, [original]).state, 'restored');
  assert.throws(() => reviewSettings({ ...before, settings: [setting] }), /already/);
  assert.throws(() => reviewSettings(before, [setting]), /Other/);
  assert.throws(() => reviewSettings(before, [original, original]), /duplicate/);
  assert.throws(() => reviewSettings(before, [original, { ...setting, properties: { ...setting.properties, workspaceId: 'wrong' } }]), /match/);
});
