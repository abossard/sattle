import tables from './platform.json' with { type: 'json' };

const endpoint = 'https://api.loganalytics.azure.com';

export async function poll({ workspace, credentials, emit, start, end, signal, request = fetch }) {
  if (!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(workspace) || !(start < end)) {
    throw new Error('Invalid workspace or interval.');
  }
  const pending = Object.keys(tables).reverse().map(table => [table, start, end]);
  while (pending.length) {
    if (signal?.aborted) return;
    const [table, low, high] = pending.pop();
    const from = new Date(low).toISOString(), until = new Date(high).toISOString();
    const query = table + ' | where TimeGenerated >= datetime(' + from + ') and TimeGenerated < datetime(' + until +
      ') | project ' + tables[table] + ' | order by TimeGenerated asc, _ItemId asc | take 10001';
    let payload;
    try {
      const { token } = await credentials.getToken(endpoint + '/.default', { abortSignal: signal });
      const response = await request(endpoint + '/v1/workspaces/' + workspace + '/query', {
        method: 'POST', redirect: 'error', signal,
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, timespan: from + '/' + until }),
      });
      if (!response.ok) throw new Error('Query failed.');
      const data = await response.json();
      const primary = data.tables.filter(t => t.name === 'PrimaryResult');
      if (data.error || data.errorMessage || data.errorCode && data.errorCode !== 'Success' ||
          primary.length !== 1 || !Array.isArray(primary[0].rows)) {
        throw new Error('Incomplete results.');
      }
      const { rows } = primary[0];
      if (rows.length > 10000) {
        const first = Date.parse(rows[0][0]), last = Date.parse(rows.at(-1)[0]);
        if (!(low <= first && first < last && last < high)) throw new Error('Cannot split the query interval.');
        const middle = low + Math.floor((high - low) / 2);
        pending.push([table, middle, high], [table, low, middle]);
        continue;
      }
      payload = { tables: primary };
    } catch {
      if (signal?.aborted) return;
      payload = { lost: 0, time: from };
    }
    emit(table, payload, { from, until });
  }
}
