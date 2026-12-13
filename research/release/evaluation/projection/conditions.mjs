import { createDiscovery } from '../../../../lab/discovery/convert.mjs';
import { watchPaths } from '../../../../lab/capture/lib/watch.mjs';

const all = 'IPKNMLQ';
const conditions = new Map([
  ['G', all], ['I', 'IPK'], ['N', 'N'], ['N+K', 'NK'], ['G-Hubble', all], ['G-VNet', all],
  ['no-declarations', all], ['strict', all.replace('P', '')], ['no-owner', all],
  ...[...all].map(family => ['G-' + family, all.replace(family, '')]),
]);

export function comparison(name, secret) {
  const families = conditions.get(name);
  if (!families || !Buffer.isBuffer(secret)) throw new Error('Missing source selection or run key.');
  const convert = createDiscovery({ families, owners: name !== 'no-owner', secret });
  return row => {
    const { source, payload, meta } = row;
    if (name === 'G-Hubble' && (source === 'hubble' || payload.event === 'hubble-reconnect')) return [];
    if (name === 'G-VNet' && source === 'vnet-flow-log') return [];
    if (name === 'strict') {
      const kind = source === 'kubernetes-watch' ? payload.object?.kind :
        (meta?.list?.kind ?? watchPaths.get(payload.path ?? meta?.path))?.replace(/List$/, '');
      if (kind === 'Service' || kind === 'EndpointSlice') return [];
    }
    return convert(row);
  };
}
