import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

const token = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;
const resourceType = /^Microsoft\.[A-Za-z0-9.]+(?:\/[A-Za-z][A-Za-z0-9]*)+$/i;
const assisted = /^Microsoft\.(Insights\/(components|dataCollectionRules|dataCollectionEndpoints)|OperationalInsights\/workspaces)(\/|$)/i;
const application = /^(AppRequests|AppDependencies|AppTraces|AppEvents|ApplicationInsights.*|OpenTelemetry.*|AppServiceAppLogs|AppServiceConsoleLogs|ContainerAppConsoleLogs|allLogs)$/i;
const byName = (a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0;

function requireValue(ok, message) {
  if (!ok) throw new Error(message);
}

function unique(items, key) {
  requireValue(Array.isArray(items), 'Missing inventory.');
  const values = new Map();
  for (const item of items) {
    const id = key(item).toLowerCase();
    requireValue(!values.has(id), 'Duplicate inventory entry.');
    values.set(id, item);
  }
  return values;
}

function resourcePath({ type, name }) {
  requireValue(typeof type === 'string' && resourceType.test(type) && typeof name === 'string', 'Invalid resource type or name.');
  const [provider, ...kinds] = type.split('/');
  const names = name.split('/');
  requireValue(names.length === kinds.length && names.every(part => token.test(part)), 'Invalid relative resource name.');
  return provider + '/' + kinds.map((kind, i) => kind + '/' + names[i]).join('/');
}

const clean = entry => !entry.error && !entry.nextLink && !entry.partial && !entry.truncated;
const complete = entry => entry?.complete === true && clean(entry);

function inventory(group, input) {
  requireValue(complete(input) && input.group === group && complete(input.observer),
    'Wrong group or incomplete inventory.');
  requireValue(Array.isArray(input.observer.resources) && Array.isArray(input.observer.grants),
    'Missing observer inventory.');
  for (const resource of input.resources) {
    requireValue(!resource.group || resource.group === group, 'Resource outside the group.');
    requireValue(!resource.id && clean(resource), 'Use complete group-relative records.');
    requireValue(Array.isArray(resource.settings) && resource.settings.every(clean), 'Missing settings.');
    unique(resource.settings, s => s.name);
    unique(resource.categories, c => c.name);
    for (const c of resource.categories) {
      requireValue(clean(c) && !c.categoryGroup && ['Logs', 'Metrics'].includes(c.categoryType) && token.test(c.name), 'Invalid category.');
    }
  }
  return unique(input.resources, resourcePath);
}

export function prepare(group, input, policy) {
  const { run, targetGroup, observerGroup, networkGroup, observerNetwork, subnet, dnsGroup, region,
    workspaceDays, dailyQuotaGb, allow = [], flow } = policy;
  requireValue(typeof run === 'string' && /^[a-z0-9]{8,16}$/.test(run), 'Invalid run ID.');
  const names = [targetGroup, observerGroup, networkGroup, observerNetwork, subnet, dnsGroup, region];
  requireValue(names.every(x => typeof x === 'string' && token.test(x)), 'Invalid group or network.');
  requireValue(group === targetGroup && input.observer?.group === observerGroup &&
    new Set([targetGroup, observerGroup, networkGroup].map(g => g.toLowerCase())).size === 3 &&
    ![targetGroup.toLowerCase(), observerGroup.toLowerCase()].includes(dnsGroup.toLowerCase()), 'Scopes overlap or differ.');
  requireValue(Number.isInteger(workspaceDays) && workspaceDays >= 30 && workspaceDays <= 730 &&
    Number.isInteger(dailyQuotaGb) && dailyQuotaGb > 0, 'Invalid retention or daily quota.');
  const resources = inventory(group, input);
  requireValue(!input.observer.resources.length && !input.observer.grants.length && !input.observer.federation,
    'The observer group is not empty.');
  requireValue(!('observerIssuer' in policy) && !('issuer' in policy), 'Use a cluster reference only.');
  const collectorCluster = policy.collectorCluster ?? null;
  if (collectorCluster !== null) {
    requireValue(Object.keys(collectorCluster).length === 2 &&
      [collectorCluster.group, collectorCluster.name].every(x => typeof x === 'string' && token.test(x)) &&
      ![targetGroup.toLowerCase(), observerGroup.toLowerCase()].includes(collectorCluster.group.toLowerCase()),
    'Use the separate observer cluster.');
  }
  const workspace = 'sattle-' + run;
  const storage = 'sattle' + run;
  const permissions = unique(allow, rule => rule.type);
  for (const rule of permissions.values()) {
    requireValue(Object.keys(rule).every(k => ['type', 'logs', 'metrics'].includes(k)) &&
      resourceType.test(rule.type) && !assisted.test(rule.type), 'The policy includes an excluded resource type.');
    for (const categories of [rule.logs ?? [], rule.metrics ?? []]) {
      requireValue(Array.isArray(categories) && categories.every(c => typeof c === 'string' && token.test(c)
        && !application.test(c)), 'Permit only individual platform categories.');
      unique(categories, c => c);
    }
  }

  const settings = [], excluded = [], unavailable = [];
  for (const r of resources.values()) {
    const path = resourcePath(r);
    const rule = permissions.get(r.type.toLowerCase());
    requireValue(!r.settings.some(s => s.name.toLowerCase() === workspace), 'The setting already exists.');
    if (!rule) {
      excluded.push(path);
      continue;
    }
    const selected = { path, logs: [], metrics: [] };
    for (const field of ['logs', 'metrics']) {
      for (const category of rule[field] ?? []) {
        if (r.categories.some(c => c.name === category && c.categoryType.toLowerCase() === field)) selected[field].push(category);
        else unavailable.push({ path, category });
      }
      selected[field].sort();
    }
    if (!selected.logs.length && !selected.metrics.length) continue;
    requireValue(r.settings.length < 5, 'No free diagnostic setting.');
    settings.push(selected);
  }
  settings.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  requireValue(settings.length <= 800, 'Too many diagnostic settings.');
  const parameters = { activate: false, run, observerGroup, targetGroup, region, networkGroup, observerNetwork, subnet,
    dnsGroup, workspaceDays, dailyQuotaGb, collectorCluster, settings, flowEnabled: false };
  const observer = {
    resources: [
      { type: 'Microsoft.ManagedIdentity/userAssignedIdentities', name: workspace + '-reader', run },
      { type: 'Microsoft.OperationalInsights/workspaces', name: workspace, run },
      { type: 'Microsoft.Insights/privateLinkScopes', name: workspace, run },
      { type: 'Microsoft.Network/privateEndpoints', name: workspace + '-monitor', run },
    ],
    grants: [{ principal: workspace + '-reader', role: 'Log Analytics Data Reader', scope: workspace }],
  };
  if (collectorCluster) observer.federation = {
    principal: workspace + '-reader', cluster: collectorCluster, issuerVerified: true,
    subject: 'system:serviceaccount:' + workspace + ':collector', audience: 'api://AzureADTokenExchange',
  };
  let recording;
  if (flow) {
    const { watcherGroup, watcherName, virtualNetwork, days } = flow;
    const { watcher } = input;
    requireValue([watcherGroup, watcherName, virtualNetwork].every(x => typeof x === 'string' && token.test(x))
      && complete(watcher) && watcher.group === watcherGroup && watcher.name === watcherName
      && watcher.region === region, 'Missing or incorrect Network Watcher.');
    const network = resources.get(('Microsoft.Network/virtualNetworks/' + virtualNetwork).toLowerCase());
    requireValue(network?.region === region && Number.isInteger(days) && days >= 1 && days <= 365, 'Invalid network, region or retention.');
    const flows = unique(watcher.flows, x => x.name);
    for (const existing of flows.values()) {
      requireValue(clean(existing) && existing.name.toLowerCase() !== workspace && existing.targetGroup && existing.virtualNetwork &&
        (existing.targetGroup.toLowerCase() !== targetGroup.toLowerCase() ||
          existing.virtualNetwork.toLowerCase() !== virtualNetwork.toLowerCase()), 'Flow log overlap or unknown target.');
    }
    Object.assign(parameters, { watcherGroup, watcherName, virtualNetwork, flowDays: days, flowEnabled: true });
    recording = { name: workspace, targetGroup, virtualNetwork, storageGroup: observerGroup, storage,
      days, enabled: true, format: 'JSON', version: 2 };
    observer.resources.push({ type: 'Microsoft.Storage/storageAccounts', name: storage, run },
      { type: 'Microsoft.Network/privateEndpoints', name: workspace + '-flows', run });
    observer.grants.push({ principal: workspace + '-reader', role: 'Storage Blob Data Reader', scope: storage });
  }
  return { parameters, workspace, observer, recording, excluded, unavailable };
}

export function verify(group, before, policy, current, stage) {
  const plan = prepare(group, before, policy);
  const present = stage === 'installed';
  requireValue(present || stage === 'restored', 'Unknown check.');
  const original = inventory(group, before);
  const now = inventory(group, current);
  requireValue(original.size === now.size && current.observer.group === policy.observerGroup, 'Inventory changed.');
  if (before.deployments) {
    const id = d => d.group + '/' + d.name;
    const previous = unique(before.deployments, id);
    const active = unique(current.deployments, id);
    for (const [name, record] of previous) {
      requireValue(isDeepStrictEqual(active.get(name), record), 'An existing deployment changed.');
    }
  }
  for (const [key, r] of original) {
    const next = now.get(key);
    requireValue(next && next.type === r.type && next.name === r.name && next.region === r.region &&
      next.run === r.run && next.digest === r.digest, 'Resource changed.');
    const settings = [...r.settings];
    const choice = plan.parameters.settings.find(s => s.path === resourcePath(r));
    if (present && choice) settings.push({ name: plan.workspace, workspace: plan.workspace, workspaceGroup: policy.observerGroup,
      logs: choice.logs, metrics: choice.metrics });
    requireValue(isDeepStrictEqual(settings.sort(byName), [...next.settings].sort(byName)), 'Diagnostic settings differ.');
  }
  const expected = present ? plan.observer : before.observer;
  for (const field of ['resources', 'grants']) {
    const key = field === 'resources' ? resourcePath : item => item.role + '/' + item.scope;
    requireValue(isDeepStrictEqual(unique(current.observer[field], key), unique(expected[field], key)), 'Observer resources or grants differ.');
  }
  requireValue(isDeepStrictEqual(current.observer.federation ?? null, expected.federation ?? null),
    'Collector federation differs.');
  if (plan.recording) {
    const wanted = structuredClone(before.watcher);
    if (present) wanted.flows.push(plan.recording);
    wanted.flows.sort(byName);
    requireValue(isDeepStrictEqual(wanted, { ...current.watcher, flows: [...current.watcher.flows].sort(byName) }),
      'Network Watcher configuration differs.');
  }
  return { stage, settings: plan.parameters.settings.length, flow: !!plan.recording };
}

if (import.meta.main) {
  const [command, group, original, policy, observed] = process.argv.slice(2);
  const read = path => JSON.parse(readFileSync(path, 'utf8'));
  try {
    const before = read(original), config = read(policy);
    let output;
    if (command === 'plan' || command === 'parameters') {
      const plan = prepare(group, before, config);
      output = command === 'plan' ? plan : {
        $schema: 'https://schema.management.azure.com/schemas/2019-04-01/deploymentParameters.json#',
        contentVersion: '1.0.0.0',
        parameters: Object.fromEntries(Object.entries(plan.parameters).map(([key, value]) => [key, { value }])),
      };
    } else output = verify(group, before, config, read(observed), command);
    console.log(JSON.stringify(output, null, 2));
  } catch {
    console.error('Check the scope, inventory, policy and current state.');
    process.exitCode = 1;
  }
}
