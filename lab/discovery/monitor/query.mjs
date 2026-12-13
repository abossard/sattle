import tables from './platform.json' with { type: 'json' };

const endpoint = 'https://api.loganalytics.azure.com';

export async function poll({ workspace, credentials, emit, start, end, signal, request = fetch }) {
  if (!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(workspace) || !(start < end)) {
    throw new Error('Invalid workspace or interval.');
  }
  const from = new Date(start).toISOString(), until = new Date(end).toISOString();
  for (const [table, columns] of Object.entries(tables)) {
    if (signal?.aborted) return;
    const query = table + ' | where TimeGenerated >= datetime(' + from + ') and TimeGenerated < datetime(' + until +
      ') | project ' + columns + ' | order by TimeGenerated asc, _ItemId asc | take 10001';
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
          primary.length !== 1 || !Array.isArray(primary[0].rows) || primary[0].rows.length > 10000) {
        throw new Error('Incomplete results.');
      }
      payload = { tables: primary };
    } catch {
      if (signal?.aborted) return;
      payload = { lost: 0, time: from };
    }
    emit(table, payload, { from, until });
  }
}
