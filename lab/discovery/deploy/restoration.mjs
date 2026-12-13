import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

export function reviewSettings({ targetId, ruleId, run, settings }, current) {
  if (!/^[a-z0-9]{6,16}$/.test(run)
      || !/^\/subscriptions\/[a-f0-9-]{36}\/resourceGroups\/[\w.-]+\/providers\/Microsoft\.ContainerService\/managedClusters\/[\w.-]+$/i.test(targetId)
      || !/^\/subscriptions\/[a-f0-9-]{36}\/resourceGroups\/[\w.-]+\/providers\/Microsoft\.EventHub\/namespaces\/[a-z0-9-]+\/authorizationRules\/RootManageSharedAccessKey$/i.test(ruleId)
      || !ruleId.includes('/sattle-' + run + '-')) throw new Error('Invalid scope or run ID.');
  const prefix = targetId.toLowerCase() + '/providers/microsoft.insights/diagnosticsettings/';
  const id = prefix + 'sattle-' + run;
  const inventory = items => {
    const index = new Map();
    for (const item of items) {
      const key = item.id.toLowerCase();
      if (!key.startsWith(prefix) || key.slice(prefix.length).includes('/') || index.has(key) || !item.properties) {
        throw new Error('Invalid or duplicate setting.');
      }
      index.set(key, item.properties);
    }
    return index;
  };
  const original = inventory(settings);
  if (original.has(id)) throw new Error('The setting already exists.');
  if (current === undefined) return { state: 'absent', id };
  const observed = inventory(current);
  const extra = observed.get(id);
  observed.delete(id);
  if (!isDeepStrictEqual(original, observed)) throw new Error('Other settings changed.');
  if (!extra) return { state: 'restored', id };
  if (extra.eventHubAuthorizationRuleId?.toLowerCase() !== ruleId.toLowerCase() || extra.eventHubName !== 'metrics'
      || extra.metrics?.length !== 1 || extra.metrics[0].category !== 'AllMetrics' || extra.metrics[0].enabled !== true
      || extra.logs?.some(log => log.enabled) || extra.storageAccountId || extra.workspaceId || extra.marketplacePartnerId) {
    throw new Error('The setting does not match this run.');
  }
  return { state: 'present', id };
}

if (import.meta.main) {
  const [before, current] = process.argv.slice(2);
  const read = file => JSON.parse(readFileSync(file, 'utf8'));
  console.log(JSON.stringify(reviewSettings(read(before), current ? read(current) : undefined)));
}
