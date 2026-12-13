import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { prepare } from '../monitor/infra/plan.mjs';
import { preflight } from '../monitor/infra/preflight.mjs';

const roles = ['target', 'observer', 'evaluator', 'monitor'];
const requireState = (ok, reason) => { if (!ok) throw new Error(reason); };
const text = value => typeof value === 'string' && value.length > 0 && value === value.trim();
const intact = row => row && !row.partial && !row.truncated && !row.error && !row.nextLink &&
  !row['@odata.nextLink'] && !row.continuationToken && row.complete !== false;

export function check({ step, request, evidence, index, baseline, current, site }, now = Math.floor(Date.now()/60000)) {
  const { run, scope } = request;
  requireState(/^[a-z0-9]{8,16}$/.test(run) && typeof scope === 'string' && scope, 'Invalid run.');
  const prefix = 'sattle-' + run;
  const names = roles.map(plane => prefix + '-' + plane);
  const reserved = [...names, ...names.slice(0, 3).map(group => group + '-nodes')];
  const groups = observation => {
    requireState(intact(observation) && observation.scope === scope && observation.complete === true &&
      text(observation.outsideDigest) && Array.isArray(observation.groups) &&
      observation.groups.every(g => intact(g) && text(g.name)), 'Incomplete inventory.');
    const byName = new Map(observation.groups.map(g => [g.name.toLowerCase(), g]));
    requireState(byName.size === observation.groups.length, 'Duplicate group.');
    return byName;
  };
  const before = groups(baseline);
  const live = groups(current);
  requireState(!reserved.some(name => before.has(name)), 'An existing group has a reserved name.');
  requireState(baseline.outsideDigest === current.outsideDigest, 'External resources changed.');
  for (const [name, item] of before) {
    requireState(text(item.digest), 'Missing original group digest.');
    requireState(isDeepStrictEqual(live.get(name), item), 'An existing group changed.');
  }
  if (step === 'restored') {
    requireState(isDeepStrictEqual(before, live), 'Remaining resources.');
    return { step, restored: true };
  }
  requireState(['groups', 'networks', 'monitor', 'access'].includes(step), 'Unknown step.');
  const option = request.options[index];
  const { region, zone } = option;
  const collectorCluster = { group: names[1], name: names[1] };
  requireState(!option.policy.collectorCluster || isDeepStrictEqual(option.policy.collectorCluster, collectorCluster),
    'The reader must use the new observer cluster.');
  const policy = { ...option.policy, collectorCluster };
  const { firstBlock, kubernetesVersion, pools, createWatcher } = site;
  requireState(Number.isInteger(firstBlock) && firstBlock >= 1 && firstBlock <= 247 &&
    typeof kubernetesVersion === 'string' && kubernetesVersion.length && typeof createWatcher === 'boolean', 'Invalid profile.');
  requireState(policy.run === run && policy.targetGroup === names[0] && policy.observerGroup === names[3] &&
    policy.networkGroup === names[1] && policy.dnsGroup === names[1] && policy.observerNetwork === names[1] &&
    policy.subnet === 'endpoints', 'Wrong monitor scope.');
  if (policy.flow) requireState(createWatcher && policy.flow.watcherGroup === names[0] &&
    policy.flow.watcherName === prefix + '-watcher' && policy.flow.virtualNetwork === names[0], 'Wrong flow scope.');

  const sizes = new Map();
  requireState(pools.observer && Object.keys(pools).every(p => roles.slice(0, 3).includes(p)), 'Invalid pools.');
  for (const pool of Object.values(pools)) {
    requireState(typeof pool.sku === 'string' && pool.sku && Number.isSafeInteger(pool.count) && pool.count > 0, 'Invalid size.');
    sizes.set(pool.sku, (sizes.get(pool.sku) ?? 0) + pool.count);
  }
  for (const [sku, count] of sizes) {
    requireState(option.sizes.some(s => s.sku === sku && s.count >= count), 'Missing capacity estimate.');
  }

  const remaining = new Set([...live.keys()].filter(name => !before.has(name)));
  if (step !== 'groups') {
    for (const [i, name] of names.entries()) {
      const group = live.get(name);
      requireState(group?.run === run && group.region === region && group.plane === roles[i], 'Incorrect group ownership.');
      if (step === 'networks' || i === 3 && step === 'monitor') requireState(group.empty === true, 'Group is not empty.');
      remaining.delete(name);
      if (step !== 'networks' && pools[roles[i]]) {
        const nodes = live.get(name + '-nodes');
        requireState(nodes?.managedBy === name && nodes.region === region, 'Incorrect managed node group.');
        remaining.delete(nodes.name.toLowerCase());
      }
    }
  }
  requireState(!remaining.size, 'Unexpected group.');
  if (createWatcher && ['groups', 'networks'].includes(step)) {
    requireState(current.watcherAvailable === true, 'Network Watcher scope is not available.');
  }
  const parameters = { step, run, region, zone, firstBlock, pools, kubernetesVersion, createWatcher, activate: false };
  const options = request.options.map(entry => entry === option ? { ...entry, policy } : entry);
  const readiness = preflight({ ...request, options }, evidence, now, step)[index];
  const data = evidence.find(x => x.region === region && x.scope === scope && x.zone === zone);
  requireState(!readiness.limits.length && readiness.quotaFits && data.isolation.evaluatorGroup === names[2],
    'The capacity or isolation check did not pass.');
  const warnings = readiness.warnings;
  if (step === 'monitor') {
    const plan = prepare(names[0], data.inventory, policy);
    requireState(!plan.unavailable.length && (plan.parameters.settings.length || plan.recording), 'No verified collection scope.');
    parameters.monitoring = plan.parameters;
  }
  if (step === 'access') {
    const ingress = current.ingress;
    const proof = data.ingressReceipts;
    for (const entry of [ingress, proof]) {
      requireState(pools.target && pools.evaluator && intact(entry) && entry.run === run && entry.publicDenied === true &&
        entry.target === names[0] && entry.evaluator === names[2] && Array.isArray(entry.services) &&
        entry.services.length === 2, 'Unverified ingress.');
    }
    requireState(proof.complete === true && proof.scope === scope && proof.region === region && proof.zone === zone &&
      Number.isSafeInteger(proof.asOf) && proof.asOf >= 0 && proof.asOf <= now &&
      Number.isSafeInteger(proof.until) && proof.until >= now &&
      !(request.start <= now && proof.asOf < request.start) && text(proof.denialReceipt), 'Missing or stale ingress evidence.');
    const ids = new Set(), receipts = new Set([proof.denialReceipt.toLowerCase()]);
    const validPort = n => Number.isInteger(n) && n >= 30000 && n <= 32767;
    for (const proposed of ingress.services) {
      const actual = proof.services.find(s => s.uid === proposed.uid);
      requireState(intact(proposed) && intact(actual) && intact(actual.probe) && text(proposed.uid) &&
        text(proposed.receipt) && text(proposed.probeReceipt) && actual.type === 'LoadBalancer' &&
        actual.protocol === 'Tcp' && proposed.protocol === actual.protocol && actual.receipt === proposed.receipt &&
        validPort(actual.nodePort) && actual.nodePort === proposed.nodePort && actual.probe.uid === actual.uid &&
        actual.probe.protocol === 'Tcp' && actual.probe.receipt === proposed.probeReceipt &&
        validPort(actual.probe.port) && actual.probe.port === proposed.probePort, 'Invalid probe or service evidence.');
      ids.add(actual.uid.toLowerCase());
      receipts.add(actual.receipt.toLowerCase());
      receipts.add(actual.probe.receipt.toLowerCase());
    }
    requireState(ids.size === 2 && receipts.size === 5, 'Duplicate ingress evidence.');
    parameters.servicePorts = ingress.services.map(s => s.nodePort);
    parameters.probePorts = ingress.services.map(s => s.probePort);
    requireState(new Set(parameters.servicePorts).size === 2 && new Set(parameters.probePorts).size === 2 &&
      !ingress.services.some((s, i) => s.probePort === parameters.servicePorts[1-i]), 'Conflicting ingress ports.');
  }
  return { warnings, parameters };
}

if (import.meta.main) {
  try {
    const result = check(JSON.parse(readFileSync(process.argv[2], 'utf8')));
    if (!result.parameters) console.log(JSON.stringify(result));
    else {
      for (const warning of result.warnings) console.error('Unverified:', warning);
      console.log(JSON.stringify({
        $schema: 'https://schema.management.azure.com/schemas/2019-04-01/deploymentParameters.json#',
        contentVersion: '1.0.0.0',
        parameters: Object.fromEntries(Object.entries(result.parameters).map(([key, value]) => [key, { value }])),
      }, null, 2));
    }
  } catch {
    console.error('Check the private profile, resource ownership, approval scope and evidence.');
    process.exitCode = 1;
  }
}
