import { isIP } from 'node:net';

const tables = new Map([['app-dependencies', 'AppDependencies'], ['AppDependencies', 'AppDependencies'],
  ['app-requests', 'AppRequests'], ['AppRequests', 'AppRequests']]);
const text = x => typeof x === 'string' && x.trim().length > 0;
const uint = (x, max) => typeof x === 'string' && /^\d{1,20}$/.test(x) && BigInt(x) <= max;
const limit = 9223372036854775807n;
const status = ok => ok === true ? 'Succeeded' : ok === false ? 'Failed' : 'Unknown';

function instant(x) {
  if (!text(x) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/.test(x)) return;
  const ms = Date.parse(x);
  if (Number.isFinite(ms) && ms >= 0 && ms < Number(limit / 1000000n) &&
      new Date(ms).toISOString().slice(0, 19) === x.slice(0, 19)) return x;
}

function flows(blob, opaque, add, gap) {
  for (const r of Array.isArray(blob.records) ? blob.records : [blob]) {
    if (!instant(r?.time) || !text(r.targetResourceID) || !text(r.macAddress) || r.category !== 'FlowLogFlowEvent'
        || ![2, 4, 5].includes(r.flowLogVersion) || !Array.isArray(r.flowRecords?.flows)) {
      gap('incompleteFlowLog');
      continue;
    }
    const scope = opaque('resource', r.targetResourceID.toLowerCase());
    const point = opaque('nic', scope, r.macAddress.toLowerCase());
    for (const flow of r.flowRecords.flows) {
      if (!Array.isArray(flow?.flowGroups)) { gap('incompleteFlowLog'); continue; }
      for (const group of flow.flowGroups) {
        if (!Array.isArray(group?.flowTuples)) { gap('incompleteFlowLog'); continue; }
        for (const tuple of group.flowTuples) {
          const parts = text(tuple) ? tuple.split(',') : [];
          const [ms, src, dst, from, to, proto, dir, state] = parts;
          const counters = parts.slice(9, 13);
          if (parts.length !== (r.flowLogVersion === 5 ? 16 : 13) || !/^[1-9]\d{12}$/.test(ms) || !uint(ms, limit / 1000000n)
              || !isIP(src) || !isIP(dst) || !uint(from, 65535) || !uint(to, 65535) || !uint(proto, 255)
              || !['I', 'O'].includes(dir) || !['B', 'C', 'E', 'D'].includes(state)
              || counters.some(x => x !== '' && !uint(x, 18446744073709551615n))) {
            gap('invalidFlowTuple');
            continue;
          }
          const [packetsSent, bytesSent, packetsReceived, bytesReceived] = counters.map(x => x || undefined);
          const at = new Date(Number(ms)).toISOString();
          const subject = opaque('flowTuple', scope, point, r.time, parts.slice(0, 8), parts.slice(13));
          add({ family: 'N', kind: 'Flow', category: 'VNet', grain: 'flowTuple', subject, at, scope, point,
            srcAddress: opaque('address', scope, src), dstAddress: opaque('address', scope, dst),
            srcPort: opaque('port', proto, Number(from)), dstPort: opaque('port', proto, Number(to)),
            protocol: proto, direction: dir === 'I' ? 'INGRESS' : 'EGRESS', status: state,
            verdict: state === 'D' ? 'DENIED' : undefined, packetsSent, bytesSent, packetsReceived, bytesReceived },
          [r.flowLogVersion, r.time]);
        }
      }
    }
  }
}

function queryRows(payload, gap) {
  let rows = [payload];
  if ('tables' in payload) {
    const primary = Array.isArray(payload.tables) && payload.tables.filter(t => t?.name === 'PrimaryResult');
    const result = primary.length === 1 && primary[0];
    const names = Array.isArray(result?.columns) && result.columns.map(c => c?.name);
    if (!names?.length || !names.every(text) || names.length !== new Set(names).size || !Array.isArray(result.rows)
        || result.rows.some(r => !Array.isArray(r) || r.length !== names.length)) { gap('incompleteQuery'); return []; }
    rows = result.rows.map(row => Object.fromEntries(names.map((name, i) => [name, row[i]])));
  }
  return rows;
}

function platform(table, payload, opaque, add, gap, measures, broker, families) {
  for (const r of queryRows(payload, gap)) {
    const at = instant(r.TimeGenerated);
    if (!at || !text(r._ResourceId) || !text(r._ItemId)) { gap('incompleteRecord', undefined, at); continue; }
    const scope = opaque('resource', r._ResourceId.toLowerCase());
    const subject = opaque('item', table, scope, r._ItemId);
    if (table === 'AzureMetrics') {
      const metric = r.MetricName, grain = r.TimeGrain;
      const family = broker.has(metric) ? 'Q' : 'M';
      if (!families.includes(family)) continue;
      const unit = measures.get(metric);
      const fields = ['Total', 'Average', 'Minimum', 'Maximum', 'Count'].filter(k => r[k] != null);
      if (!unit || unit !== r.UnitName?.toLowerCase?.() || !/^PT[1-9]\d*[SMH]$/.test(grain)
          || !fields.length || fields.some(k => !Number.isFinite(r[k])) || r.Count < 0) {
        gap('incompleteMeasurement', undefined, at, family);
        continue;
      }
      add({ family, kind: 'Measurement', subject, at, scope, metric, grain, unit,
        aggregates: Object.fromEntries(fields.map(field => [field, r[field]])) });
      continue;
    }
    const activity = table === 'AzureActivity';
    const op = activity ? r.OperationId : r.OperationName;
    const result = activity ? r.ActivityStatusValue : r.ResultType;
    if (!text(op) || !activity && !text(r.Category)
        || r.DurationMs != null && (!Number.isFinite(r.DurationMs) || r.DurationMs < 0)) {
      gap('incompleteRecord', undefined, at);
      continue;
    }
    const category = activity ? r.CategoryValue : r.Category;
    add({ family: 'L', kind: activity ? 'Activity' : 'Diagnostic', subject, at, scope,
      minute: activity ? undefined : at.slice(0, 16) + ':00Z',
      operation: opaque('operation', table, scope, op), category: text(category) ? opaque('category', category) : undefined,
      status: ['Succeeded', 'Success'].includes(result) ? 'Succeeded' : ['Failed', 'Failure'].includes(result) ? 'Failed' : 'Unknown',
      value: r.DurationMs ?? undefined, unit: r.DurationMs != null ? 'milliseconds' : undefined });
  }
}

function insights(table, payload, opaque, add, gap) {
  for (const r of queryRows(payload, gap)) {
    if (r.windowStart || r.windowEnd) {
      const at = instant(r.windowStart), end = instant(r.windowEnd);
      const seconds = (Date.parse(end) - Date.parse(at)) / 1000;
      if (!(Number.isSafeInteger(seconds) && seconds > 0 && text(r.scopeId) && text(r.sourceComponent)
          && Number.isSafeInteger(r.calls) && r.calls >= 0 && Number.isSafeInteger(r.spanCount)
          && r.spanCount >= 0 && r.spanCount <= r.calls)) { gap('incompleteAggregate'); continue; }
      const scope = opaque('party', 'insights', r.scopeId.toLowerCase(), r.sourceComponent);
      const subject = opaque('aggregate', table, scope, at, end, r.destination, r.dependencyType, r.success);
      add({ family: 'A', kind: 'Aggregate', category: table, at, subject, scope, status: status(r.success),
        aggregate: 'count', grain: 'PT' + seconds + 'S', count: r.calls, value: r.spanCount, unit: 'spans' });
      continue;
    }
    const at = instant(r.TimeGenerated);
    const resource = text(r._ResourceId) ? r._ResourceId.toLowerCase() : undefined;
    const scope = resource && text(r.AppRoleName) ? opaque('party', 'insights', resource, r.AppRoleName,
      text(r.AppRoleInstance) ? r.AppRoleInstance : undefined) : undefined;
    const operation = text(r.OperationId) ? opaque('trace', 'insights', r.OperationId) : undefined;
    const span = id => operation && text(id) ? opaque('span', operation, id) : undefined;
    const binding = span(r.Id);
    const subject = text(r._ItemId) ? opaque('item', table, resource, r._ItemId)
      : binding && opaque('item', table, scope, binding);
    const count = r.ItemCount ?? undefined;
    if (!at || !subject || r.Type && r.Type !== table || r.Success != null && typeof r.Success !== 'boolean'
        || count !== undefined && (!Number.isSafeInteger(count) || count < 1)
        || r.DurationMs != null && (!Number.isFinite(r.DurationMs) || r.DurationMs < 0)) {
      gap('invalidTelemetry', undefined, at);
      continue;
    }
    add({ family: 'A', kind: table === 'AppRequests' ? 'Request' : 'Dependency', category: table,
      subject, scope, at, operation, binding, owner: span(r.ParentId), status: status(r.Success),
      grain: count > 1 ? 'sample' : 'span', count, value: r.DurationMs ?? undefined, unit: 'milliseconds',
      reason: !binding || !scope ? 'unlinked' : count > 1 ? 'sampled' : !count ? 'samplingUnknown' : undefined },
    instant(r._position));
  }
}

function traces(payload, opaque, add, gap) {
  if (!Array.isArray(payload.resourceSpans)) return gap('incompleteExport');
  for (const resource of payload.resourceSpans) {
    const attrs = new Map();
    let invalid = false;
    for (const a of Array.isArray(resource?.resource?.attributes) ? resource.resource.attributes : []) {
      if (!['service.name', 'service.namespace', 'service.instance.id'].includes(a?.key)) continue;
      if (attrs.has(a.key) || !text(a.value?.stringValue)) invalid = true;
      attrs.set(a.key, a.value?.stringValue);
    }
    const service = attrs.get('service.name');
    const scope = !invalid && service && !/^unknown_service(:|$)/.test(service)
      ? opaque('party', 'otel', attrs.get('service.namespace'), service, attrs.get('service.instance.id')) : undefined;
    if (!Array.isArray(resource?.scopeSpans)) { gap('incompleteExport'); continue; }
    for (const group of resource.scopeSpans) {
      if (!Array.isArray(group?.spans)) { gap('incompleteExport'); continue; }
      for (const s of group.spans) {
        const id = x => text(x) && /^[0-9a-f]{16}$/i.test(x) && !/^0+$/.test(x);
        const ns = x => uint(x, limit) || Number.isSafeInteger(x) && x >= 0;
        if (!text(s?.traceId) || !/^[0-9a-f]{32}$/i.test(s.traceId) || /^0+$/.test(s.traceId) || !id(s.spanId)
            || s.parentSpanId !== undefined && s.parentSpanId !== '' && !id(s.parentSpanId)
            || !ns(s.startTimeUnixNano) || !ns(s.endTimeUnixNano)
            || s.flags !== undefined && (!Number.isInteger(s.flags) || s.flags < 0 || s.flags > 0xffffffff)) {
          gap('invalidSpan');
          continue;
        }
        const start = BigInt(s.startTimeUnixNano), elapsed = BigInt(s.endTimeUnixNano) - start;
        if (elapsed < 0n || elapsed > Number.MAX_SAFE_INTEGER) { gap('invalidSpan'); continue; }
        const at = new Date(Number(start / 1000000n)).toISOString().slice(0, 19) + '.' + String(start % 1000000000n).padStart(9, '0') + 'Z';
        const operation = opaque('trace', 'otel', s.traceId.toLowerCase());
        const span = id => opaque('span', operation, id.toLowerCase());
        const binding = span(s.spanId);
        const kind = s.kind === 3 ? 'Dependency' : s.kind === 2 ? 'Request' : 'Span';
        add({ family: 'A', category: 'OpenTelemetry', subject: opaque('item', 'otel', scope, binding), scope, at,
          kind, operation, binding, owner: s.parentSpanId ? span(s.parentSpanId) : undefined,
          grain: 'span', value: Number(elapsed), unit: 'nanoseconds',
          status: s.status?.code === 1 ? 'Succeeded' : s.status?.code === 2 ? 'Failed' : 'Unknown',
          reason: !scope ? 'unlinked' : s.flags === undefined ? 'samplingUnknown' : (s.flags & 1) ? 'sampled' : 'notSampled' });
      }
    }
  }
}

export function createAzure({ opaque, families, assisted, measures, broker }) {
  let run;
  const latest = new Map(), groups = new Map(), pairs = new Map();
  return ({ source, capturedAt, payload, meta }, { epoch, write, gap }) => {
    const table = tables.get(source);
    const network = source === 'vnet-flow-log';
    const logs = source === 'AzureDiagnostics' || source === 'AzureActivity';
    const metrics = source === 'AzureMetrics';
    if (!network && !logs && !metrics && !table && source !== 'otlp-traces') return false;
    const selected = network ? 'N' : logs ? 'L' : metrics ? 'MQ' : 'A';
    const enabled = [...selected].filter(f => f === 'A' ? assisted : families.includes(f));
    if (!enabled.length) return true;
    if (run !== epoch) {
      run = epoch;
      latest.clear();
      groups.clear();
      pairs.clear();
    }
    const report = (reason, n, at, family) => {
      for (const f of family ? [family] : enabled) gap(f, reason, n, at);
    };
    if ('lost' in payload || payload.error || payload.errorCode && payload.errorCode !== 'Success'
        || payload.errorMessage || payload.partialSuccess) {
      const count = payload.lost ?? payload.partialSuccess?.rejectedSpans;
      if ((logs || metrics) && instant(meta?.from) && instant(meta.until)) report('pollFailed', undefined, meta.from);
      else report(network ? 'networkGap' : 'telemetryGap', uint(count, Number.MAX_SAFE_INTEGER) ? Number(count) : count, instant(payload.time));
      return true;
    }
    const affected = new Set(), updates = new Map();
    const stamp = capturedAt.slice(0, 19) + capturedAt.slice(20, -1).padEnd(9, '0');
    const add = (record, position) => {
      const { subject } = record;
      const old = latest.get(subject);
      if (old && stamp < old.stamp) return;
      const deleted = meta?.deleted === true;
      const version = opaque('version', position, deleted ? subject : record, deleted);
      if (old?.version === version && !old.conflict) { old.stamp = stamp; return; }
      if (old?.stamp === stamp && old.conflict) return;
      const conflict = old?.stamp === stamp;
      const active = !conflict && !deleted;
      const next = { ...record, version };
      latest.set(subject, { stamp, version, conflict, record: active ? next : undefined });
      if (conflict) report('versionConflict', 0, record.at, record.family);
      if (record.aggregates) {
        const { aggregates, ...measurement } = next;
        for (const field of Object.keys({ ...old?.record?.aggregates, ...aggregates })) {
          const key = opaque('field', subject, field);
          updates.set(key, [{ ...measurement, subject: key, aggregate: field.toLowerCase(), value: aggregates[field],
            unit: field === 'Count' ? 'count' : record.unit }, !active || !Object.hasOwn(aggregates, field)]);
        }
      } else updates.set(subject, [next, !active]);
      if (record.family !== 'A') return;
      for (const row of [old?.record, next]) {
        if (!row?.operation) continue;
        if (!groups.has(row.operation)) groups.set(row.operation, new Map());
        const group = groups.get(row.operation);
        group.delete(subject);
        if (row === next && active) group.set(subject, next);
        affected.add(row.operation);
      }
    };
    if (network) flows(payload, opaque, add, report);
    else if (logs || metrics) platform(source, payload, opaque, add, report, measures, broker, families);
    else if (table) insights(table, payload, opaque, add, report);
    else traces(payload, opaque, add, report);
    for (const [record, deleted] of updates.values()) write(record, deleted);
    for (const operation of affected) {
      const group = groups.get(operation);
      const rows = [...group.values()];
      const before = pairs.get(operation) ?? new Map();
      const after = new Map();
      for (const client of rows.filter(r => r.kind === 'Dependency' && r.binding && r.scope && r.grain === 'span')) {
        const children = rows.filter(r => r.kind === 'Request' && r.owner === client.binding);
        const [server] = children;
        if (!server) continue;
        if (children.length !== 1 || server.binding === client.binding || server.binding &&
            rows.filter(r => r.binding === client.binding || r.binding === server.binding).length !== 2) {
          report('ambiguousReceiver', 0, client.at);
          continue;
        }
        if (!server.binding || !server.scope || server.grain !== 'span') continue;
        const subject = opaque('pair', client.subject, server.subject);
        const version = opaque('pairVersion', client.version, server.version);
        const pair = { family: 'A', kind: 'OperationReceipt', category: client.category === 'OpenTelemetry' ? 'OpenTelemetry' : 'ApplicationInsights',
          grain: 'span', operation, subject, version,
          at: server.at, src: client.scope, dst: server.scope, srcBinding: client.subject, dstBinding: server.subject,
          srcVersion: client.version, dstVersion: server.version, value: client.value, unit: client.unit, status: client.status };
        after.set(subject, pair);
      }
      for (const row of before.values()) if (!after.has(row.subject)) write(row, true);
      for (const row of after.values()) if (before.get(row.subject)?.version !== row.version) write(row);
      if (after.size) pairs.set(operation, after); else pairs.delete(operation);
      if (!group.size) groups.delete(operation);
    }
    return true;
  };
}
