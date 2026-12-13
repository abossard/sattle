import { createRequire } from 'node:module';

const { SaxesParser } = createRequire(new URL('../../capture/package.json', import.meta.url))('saxes');

function page(xml) {
  const parser = new SaxesParser(), path = [], names = [];
  let value, next, encoded, blobs = 0, entries = 0;
  parser.on('doctype', () => { throw new Error('Unexpected document type.'); });
  parser.on('opentag', node => {
    path.push(node.name);
    if (path.join('/') === 'EnumerationResults/Blobs') blobs++;
    if (path.join('/') === 'EnumerationResults/Blobs/Blob') entries++;
    encoded = node.attributes.Encoded;
    value = '';
  });
  parser.on('text', text => { value += text; });
  parser.on('closetag', () => {
    const element = path.join('/');
    if (element === 'EnumerationResults/Blobs/Blob/Name') {
      const name = encoded === 'true' ? decodeURIComponent(value) : value;
      if (name.split('/').some(part => !part || part === '.' || part === '..')) throw new Error('Invalid blob name.');
      names.push(name);
    } else if (element === 'EnumerationResults/NextMarker') {
      if (next !== undefined) throw new Error('Repeated marker.');
      next = value;
    }
    path.pop();
  });
  parser.write(xml).close();
  if (blobs !== 1 || entries !== names.length || next === undefined) throw new Error('Incomplete blob list.');
  return { names, next };
}

export function flowReader({ account, credentials, emit, signal, request = fetch }) {
  if (!/^sattle[a-z0-9]{8,16}$/.test(account)) throw new Error('Invalid flow storage account.');
  const base = 'https://' + account + '.blob.core.windows.net/insights-logs-flowlogflowevent';
  const versions = new Map();
  const read = async (url, headers = {}) => {
    const { token } = await credentials.getToken('https://storage.azure.com/.default', { abortSignal: signal });
    const response = await request(url, { redirect: 'error', signal, headers: {
      Authorization: 'Bearer ' + token, 'x-ms-date': new Date().toUTCString(), 'x-ms-version': '2023-11-03', ...headers,
    } });
    if (response.status === 304 && headers['If-None-Match']) return null;
    if (response.status !== 200) throw new Error('Blob read failed.');
    return response;
  };
  return async () => {
    const markers = new Set(), seen = new Set();
    let marker = '';
    try {
      do {
        if (markers.has(marker)) throw new Error('Repeated marker.');
        markers.add(marker);
        const query = new URLSearchParams({ restype: 'container', comp: 'list', maxresults: '500' });
        if (marker) query.set('marker', marker);
        const listing = await read(base + '?' + query);
        const { names, next } = page(await listing.text());
        for (const name of names) {
          if (seen.has(name)) throw new Error('Repeated blob name.');
          seen.add(name);
          const prior = versions.get(name);
          const url = base + '/' + name.split('/').map(encodeURIComponent).join('/');
          const blob = await read(url, prior ? { 'If-None-Match': prior } : {});
          if (!blob) continue;
          const version = blob.headers.get('etag');
          const { records } = await blob.json();
          if (!version || !Array.isArray(records)) throw new Error('Invalid flow log.');
          for (const record of records) emit('vnet-flow-log', record, { blob: name, etag: version });
          versions.set(name, version);
        }
        marker = next;
      } while (marker);
      for (const name of versions.keys()) if (!seen.has(name)) versions.delete(name);
    } catch {
      if (!signal?.aborted) emit('vnet-flow-log', { lost: 0 });
    }
  };
}
