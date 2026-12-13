import { readFileSync } from 'node:fs';
import { prepare, verify } from './plan.mjs';

const text = x => typeof x === 'string' && x.trim().length > 0;
const number = x => Number.isSafeInteger(x) && x >= 0;
const positive = x => number(x) && x > 0;
const lower = x => x.toLowerCase();
const complete = x => x?.complete === true && !x.error && !x.nextLink && !x.partial && !x.truncated;
const remaining = (q, n) => number(q?.used) && number(q.limit) && q.used + n <= q.limit;
const minute = () => Math.floor(Date.now()/60000);

function capacity(request, option, data, provisioned) {
  const sizes = option.sizes;
  if (!Array.isArray(sizes) || !sizes.length || sizes.some(x => !text(x.sku) || !positive(x.count)) ||
      new Set(sizes.map(x => lower(x.sku))).size !== sizes.length) throw new Error('Invalid sizes.');
  const families = new Map();
  const receipts = new Set();
  let cores = 0, instances = 0, hourly = 0;
  const resources = sizes.map(({ sku, count }) => {
    const found = data.skus.filter(x => x.sku === sku);
    const entry = found.length === 1 && found[0];
    const listed = entry?.advertised === true && Array.isArray(entry.restrictions) && !entry.restrictions.length;
    const known = text(entry?.family) && positive(entry.cores);
    const family = known ? lower(entry.family) : undefined;
    const needed = known ? count * entry.cores : NaN;
    families.set(family, (families.get(family) ?? 0) + needed);
    instances += count;
    cores += needed;
    hourly += number(entry?.hourlyMicros) ? count * entry.hourlyMicros : NaN;
    const same = r => r.sku === sku && r.zone === option.zone && r.region === option.region && r.scope === request.scope;
    const reserved = (data.reservations ?? []).some(r => same(r) && r.kind === 'capacity' && text(r.receipt) &&
      positive(r.count) && r.count >= count && r.state === 'Succeeded' && number(r.until) && r.until >= request.stop);
    const allocations = (data.allocations ?? []).filter(r => same(r) && r.kind === 'allocation' && r.run === request.run);
    const failed = allocations.some(r => r.state === 'Failed');
    const allocated = allocations.every(r => {
      if (!text(r.receipt) || receipts.has(r.receipt) || !positive(r.count) || r.state !== 'Succeeded') return false;
      receipts.add(r.receipt);
      return true;
    }) && allocations.reduce((sum, r) => sum + r.count, 0) === count;
    return { listed, reserved, allocated, failed };
  });
  const fitsLimit = (quota, needed) => provisioned && data.quota?.includesRun === true
    ? remaining(quota, 0) && quota.used >= needed : remaining(quota, needed);
  const fits = positive(cores) && positive(instances) && fitsLimit(data.quota?.regionalCores, cores) &&
    fitsLimit(data.quota?.machines, instances) &&
    [...families].every(([name, n]) => fitsLimit(data.quota?.families?.[name], n));
  return { resources, fits, hourly };
}

function estimate(request, option, costs, hourly) {
  const { setupMinutes, executionMinutes, teardownMinutes, start, stop } = request;
  if (![setupMinutes, executionMinutes, teardownMinutes, start, stop].every(positive)) return { warning: 'time-limit' };
  if (stop-start < setupMinutes+executionMinutes+teardownMinutes ||
      executionMinutes < (request.matched === true ? 560 : request.campaign === true ? 280 : 0)) return { problem: 'time-window' };
  if (!positive(request.dailyLimitMicros) || !number(costs?.committedPeakMicros)) return { warning: 'daily-limit' };
  const retention = Math.max(option.policy?.workspaceDays, option.policy?.flow?.days ?? 0);
  if (costs.currency !== 'USD' || !text(costs.source) || !number(costs.asOf) || costs.asOf > start ||
      !number(costs.until) || costs.until < stop + retention*1440) return { warning: 'rates' };
  const sum = (part, fields) => fields.reduce((n, k) => n + (number(part?.[k]) ? part[k] : NaN), 0);
  const once = sum(costs.fixed, ['setup', 'teardown']);
  const rate = hourly + sum(costs.hourly, ['network', 'observer', 'measurement', 'reservation', 'other']);
  const daily = sum(costs.daily, ['ingestion', 'queries', 'export', 'egress', 'flowLogs', 'other']);
  const retained = sum(costs.retained, ['logRetention', 'storage']);
  const duration = stop-start;
  const hours = Math.ceil(duration/60);
  const days = Math.ceil(duration/1440);
  const peakMicros = costs.committedPeakMicros + once + rate*Math.min(hours, 24) + daily + retained;
  const totalMicros = once + rate*hours + daily*days + retained*(days+retention);
  if (!number(peakMicros) || !positive(totalMicros)) return { warning: 'rates' };
  if (request.totalLimitMicros !== undefined && !positive(request.totalLimitMicros)) return { warning: 'total-limit' };
  return { peakMicros, totalMicros, problem: peakMicros > request.dailyLimitMicros ? 'over-limit'
    : totalMicros > request.totalLimitMicros ? 'total-limit' : null };
}

function isolated(request, option, data, step) {
  const { policy, expectedBindings } = option;
  const plan = prepare(policy.targetGroup, data.inventory, policy);
  if (step === 'access' && (plan.parameters.settings.length || plan.recording)) {
    verify(policy.targetGroup, data.inventory, policy, data.installed, 'installed');
  }
  const owner = data.isolation;
  if (policy.run !== request.run || policy.region !== option.region || !complete(owner) ||
      owner.run !== request.run || owner.scope !== request.scope || !text(owner.evaluatorGroup) ||
      !text(owner.evaluatorPrincipal) || !text(owner.workloadPrincipal) || lower(owner.evaluatorPrincipal) === lower(owner.workloadPrincipal) ||
      !Array.isArray(data.inventory.deployments) || !Array.isArray(owner.bindings) ||
      !Array.isArray(expectedBindings) || expectedBindings.length === 0) return false;
  const groups = [policy.observerGroup, policy.targetGroup, policy.networkGroup, policy.dnsGroup,
    policy.flow?.watcherGroup].filter(Boolean).map(lower);
  if (groups.includes(lower(owner.evaluatorGroup)) ||
      data.inventory.resources.some(r => r.run !== request.run || !text(r.digest))) return false;
  const blocked = new Set(plan.parameters.settings.map((_, i) =>
    lower(policy.targetGroup) + '/' + plan.workspace + '-diagnostic-' + i));
  if (policy.flow) blocked.add(lower(policy.flow.watcherGroup) + '/' + plan.workspace + '-flow');
  for (const d of data.inventory.deployments) {
    if (!text(d.group) || !text(d.name) || !text(d.digest) || lower(d.group) === lower(policy.observerGroup) ||
        (lower(d.group) === lower(policy.targetGroup) && d.run !== request.run) ||
        blocked.has(lower(d.group + '/' + d.name))) return false;
  }
  const binding = r => {
    if (![r.principal, r.role, r.scope].every(text) || [owner.workloadPrincipal, owner.evaluatorPrincipal].some(p => lower(p) === lower(r.principal)) ||
        !groups.includes(lower(r.scope.split('/')[0])) ||
        r.scope.split('/').some(part => !part || part === '.' || part === '..' || part.includes('*')) || r.inherited) {
      throw new Error('Invalid assignment scope.');
    }
    return JSON.stringify([r.principal, r.role, r.scope].map(lower));
  };
  const expected = new Set(expectedBindings.map(binding));
  const observed = new Set(owner.bindings.map(binding));
  return expected.size === expectedBindings.length && observed.size === owner.bindings.length &&
    expected.size === observed.size && [...expected].every(k => observed.has(k));
}

export function preflight(request, evidence, now = minute(), step = 'groups') {
  const provisioned = step === 'monitor' || step === 'access';
  if (!provisioned && !['groups', 'networks'].includes(step)) throw new Error('Invalid step.');
  if (!text(request.scope) || !text(request.run) || !Array.isArray(request.options) || !request.options.length ||
      request.options.some(o => !text(o.region) || !text(o.zone)) || !Array.isArray(evidence) ||
      new Set(request.options.map(o => lower(o.region))).size !== request.options.length) throw new Error('Invalid scope.');
  return request.options.map((option, index) => {
    const candidates = evidence.filter(row => row.scope === request.scope && row.region === option.region && row.zone === option.zone);
    const data = candidates.length === 1 && candidates[0];
    const limits = [], warnings = [];
    if (![request.setupMinutes, request.executionMinutes, request.teardownMinutes, request.start, request.stop].every(positive)) {
      warnings.push('time-limit');
    } else if (request.stop <= request.start || now >= request.stop || step === 'groups' && request.start <= now) limits.push('time-window');
    if (!complete(data) || !number(data.asOf) || data.asOf > now || !number(data.until) ||
        data.until < Math.max(now, request.start ?? now) || provisioned && now >= request.start && data.asOf < request.start) {
      return { index, limits, warnings: [...warnings, 'missing-or-stale-evidence'], status: 'unverified' };
    }
    let result;
    try { result = capacity(request, option, data, provisioned); }
    catch { return { index, limits, warnings: [...warnings, 'incomplete-capacity'], status: 'unverified' }; }
    const { resources, fits, hourly } = result;
    if (resources.some(r => !r.listed)) limits.push('sku');
    if (resources.some(r => r.failed)) limits.push('allocation-failed');
    if (provisioned && resources.some(r => !r.allocated)) limits.push('allocation-unverified');
    if (!fits) limits.push('quota');
    const cost = estimate(request, option, data.costs, hourly);
    if (cost.problem && !limits.includes(cost.problem)) limits.push(cost.problem);
    if (cost.warning && !warnings.includes(cost.warning)) warnings.push(cost.warning);
    let safe = false;
    try { safe = isolated(request, option, data, step); } catch { safe = false; }
    if (!safe) limits.push('isolation-or-roles');
    return { index, resources, quotaFits: fits, cost, limits, warnings,
      status: limits.length ? 'outside-limits' : warnings.length ? 'unverified' : 'checked' };
  });
}

if (import.meta.main) {
  try {
    const [request, evidence] = process.argv.slice(2).map(path => JSON.parse(readFileSync(path, 'utf8')));
    console.log(JSON.stringify(preflight(request, evidence), null, 2));
  } catch {
    console.error('Check the private request and evidence files.');
    process.exitCode = 1;
  }
}
