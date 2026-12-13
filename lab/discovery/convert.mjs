import { randomBytes } from 'node:crypto';
import { closeSync, fstatSync, readFileSync } from 'node:fs';
import { opaqueId } from '../fixtures/scrub/opaque.mjs';
import { isIP } from 'node:net';
import { createInterface } from 'node:readline';
import { createAzure } from './azure/convert.mjs';
import { watchPaths } from '../capture/lib/watch.mjs';

const controllers = new Set(['Deployment', 'ReplicaSet', 'StatefulSet', 'DaemonSet', 'Job', 'CronJob']);
const kinds = new Set([...controllers, 'Pod', 'Node', 'Service', 'EndpointSlice', 'Namespace']);
const measures = new Map([
  ['UsageNanoCores', 'nanocores'], ['WorkingSetBytes', 'bytes'], ['CpuPercentage', 'percent'],
  ['node_cpu_usage_percentage', 'percent'], ['apiserver_cpu_usage_percentage', 'percent'],
  ['node_memory_working_set_bytes', 'bytes'], ['RestartCount', 'count'], ['Availability', 'percent'],
  ['BytesIn', 'bytes'], ['BytesOut', 'bytes'], ['IncomingMessages', 'count'], ['OutgoingMessages', 'count'],
  ['ActiveMessages', 'count'], ['CompleteMessage', 'count'], ['ServerSendLatency', 'milliseconds'],
]);
const broker = new Set(['IncomingMessages', 'OutgoingMessages', 'ActiveMessages', 'CompleteMessage', 'ServerSendLatency']);
const nonempty = (v) => typeof v === 'string' && v.trim().length > 0;
const boolean = (v) => typeof v === 'boolean' ? v : undefined;
const choice = (value, allowed) => allowed.includes(value) ? value : undefined;
const time = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?Z$/.test(v)
  && Number.isFinite(Date.parse(v)) ? v : undefined;
const ticks = (v) => BigInt(Date.parse(v)) * 1_000_000n + BigInt((v.split('.')[1]?.slice(0, -1) ?? '').padEnd(9, '0').slice(3));
const order = (a, b) => a.subject < b.subject ? -1 : a.subject > b.subject ? 1 : 0;

export function createDiscovery({ families = 'IPKNMLQ', owners = true, assisted = false, secret = randomBytes(32), observer } = {}) {
  if (!/^[IPKNMLQ]*$/.test(families) || !Buffer.isBuffer(secret) || secret.length < 32) throw new Error('Invalid discovery configuration.');
  const aliases = new Map();
  const opaque = (...parts) => {
    const id = JSON.stringify(parts);
    const token = opaqueId(secret, id);
    if (aliases.has(token) && aliases.get(token) !== id) throw new Error('Identity conflict.');
    aliases.set(token, id);
    return token;
  };

  const azure = createAzure({ opaque, families, assisted, measures, broker });
  let epoch, generation = 0, sequence = 0, introduced = false;
  const objects = new Map(), lists = new Map(), packets = new Map(), pending = new Map(), blocked = new Set();
  const retired = new Set(), latestLists = new Map(), releasedAt = new Map();
  const uid = (cluster, value) => nonempty(cluster) && nonempty(value) ? opaque('uid', cluster, value) : undefined;
  const ownerOf = (child, at) => {
    const owner = objects.get(child?.owner);
    if (owner && owner.kind === child.ownerKind && owner.since <= at
        && !blocked.has(opaque('list', owner.scope, owner.kind))) return owner;
  };

  return (native) => {
    const { source, capturedAt, payload: p, meta = {} } = native;
    if (native.v !== 1 || !time(capturedAt) || !p || typeof p !== 'object') throw new Error('Invalid native envelope.');
    const marker = source === 'sattle-forwarder' ? p.event : undefined;
    const rows = [], conflicts = [];
    const emit = (type, payload, family, receipt, version) => {
      if (!introduced) {
        introduced = true;
        emit('EpochRow', { key: 'active', values: { active: epoch } }, 'epoch', epoch);
      }
      rows.push({ v: 1, source: 'records:' + type, capturedAt, seq: sequence++, key: receipt, payload,
        meta: { source: family, sourceId: receipt, sourceVersion: version, position: capturedAt, coverage: 'unknown' } });
    };
    const write = (record, deleted = false) => {
      const { family, subject, version } = record;
      const key = opaque('record', epoch, family, subject);
      const receipt = opaque('receipt', key, version, capturedAt, deleted);
      emit('EvidenceRow', deleted ? { key, deleted: true } : { key, values: { ...record, epoch, receipt } },
        family, receipt, version);
    };
    const gap = (family, reason, count, at = capturedAt) => {
      if (family === 'A' ? !assisted : !families.includes(family)) return;
      const known = Number.isSafeInteger(count) && count >= 0;
      const subject = opaque('gap', epoch, family, reason, capturedAt, sequence);
      emit('EvidenceRow', { lost: known ? count : 0, time: at, reason }, family, subject);
      if (reason === 'pollFailed') rows.at(-1).meta.until = meta.until;
      write({ family, subject, kind: 'Gap', at, reason, count: known ? count : undefined });
    };
    const release = (old, current = []) => {
      for (const ip of old.ips) if (!current.includes(ip)) releasedAt.set(ip, ticks(capturedAt));
    };
    const withdraw = (object) => {
      release(object);
      objects.delete(object.subject);
      write(object, true);
    };
    const interrupt = (cluster, kind) => {
      const scope = nonempty(cluster) ? opaque('cluster', cluster) : undefined;
      for (const [id, packet] of pending) {
        if (scope && packet.scope !== scope) continue;
        if (!kind || kind === 'Pod' || packet.owners.includes(kind)) pending.delete(id);
      }
      for (const [key, list] of lists) {
        if ((!scope || list.scope === scope) && (!kind || kind === list.kind)) {
          lists.delete(key);
          blocked.add(key);
        }
      }
      for (const object of objects.values()) {
        if ((!scope || object.scope === scope) && (!kind || object.kind === kind)) {
          blocked.add(opaque('list', object.scope, object.kind));
          withdraw(object);
        }
      }
      blocked.add(opaque('list', scope, kind));
      gap('K', 'inventoryGap');
    };
    if (!epoch || marker === 'start') {
      objects.clear();
      lists.clear();
      packets.clear();
      pending.clear();
      blocked.clear();
      retired.clear();
      latestLists.clear();
      releasedAt.clear();
      epoch = observer ? opaque('epoch', observer.process, generation++) : opaque('epoch', generation++);
      introduced = marker === 'start';
      if (introduced) emit('EpochRow', { key: 'active', values: { active: epoch } }, 'epoch', epoch);
      if (observer?.restart || observer && generation > 1) {
        emit('EvidenceRow', { lost: 0, time: capturedAt, reason: 'collectorRestart' }, 'epoch', opaque('restart', epoch), epoch);
        rows.at(-1).meta.countKnown = false;
      }
    }

    const inventory = (cluster, kind, obj, deleting, batch) => {
      const m = obj?.metadata;
      const subject = uid(cluster, m?.uid);
      if (!kinds.has(kind) || !subject || !nonempty(m?.resourceVersion)) return interrupt(cluster, kind);
      const scope = opaque('cluster', cluster);
      const key = opaque('list', scope, kind);
      if (retired.has(subject)) {
        if (batch) interrupt(cluster, kind);
        return;
      }
      const parent = owners && Array.isArray(m.ownerReferences) ? m.ownerReferences.filter(r => r.controller === true) : [];
      const ref = parent.length === 1 && controllers.has(parent[0].kind) ? parent[0] : undefined;
      const ready = obj.status?.conditions?.find(c => c.type === 'Ready')?.status;
      const addresses = kind === 'Pod' ? [obj.status?.podIP, ...(obj.status?.podIPs ?? []).map(a => a.ip)] : [];
      const ips = [...new Set(addresses.filter(ip => isIP(ip)).map(ip => opaque('address', scope, ip)))].sort();
      const record = { family: 'K', kind, scope, subject, version: opaque('version', scope, kind, m.resourceVersion),
        owner: uid(cluster, ref?.uid), ownerKind: ref?.kind, ready: ready === 'True' ? true : ready === 'False' ? false : undefined,
        at: capturedAt, addresses: ips.length ? JSON.stringify(ips) : undefined };
      const entry = { record, ips, rv: m.resourceVersion };
      if (batch) {
        const list = lists.get(key);
        if (!list || list.version && list.version !== batch || list.members.has(subject)) return interrupt(cluster, kind);
        list.version = batch;
        list.members.set(subject, entry);
      } else if (!blocked.has(key)) {
        if (lists.has(key)) return interrupt(cluster, kind);
        const last = latestLists.get(key);
        if (last && /^\d+$/.test(last) && /^\d+$/.test(entry.rv) && BigInt(entry.rv) < BigInt(last)) return;
        const current = objects.get(subject);
        if (current && /^\d+$/.test(current.rv) && /^\d+$/.test(entry.rv) && BigInt(entry.rv) < BigInt(current.rv)) return;
        if (deleting) {
          retired.add(subject);
          if (current) withdraw({ ...current, version: record.version });
        } else {
          commit(entry);
        }
      }
    };
    const commit = ({ record, ips, rv }) => {
      const old = objects.get(record.subject);
      const state = JSON.stringify([{ ...record, at: undefined }, ips]);
      if (old?.version === record.version) {
        if (old.state !== state) {
          withdraw(old);
          blocked.add(opaque('list', record.scope, record.kind));
          gap('K', 'versionConflict');
        }
        return;
      }
      if (old) release(old, ips);
      const same = old?.kind === record.kind && old.addresses === record.addresses
        && old.owner === record.owner && old.ownerKind === record.ownerKind;
      const since = same ? old.since : ticks(capturedAt);
      record.binding = same ? old.binding : opaque('binding', epoch, record.subject, record.version, capturedAt, sequence);
      objects.set(record.subject, { ...record, ips, rv, since, state });
      write(record);
    };
    const cluster = meta.cluster;
    if (source === 'sattle-forwarder') {
      const kind = watchPaths.get(p.path)?.replace(/List$/, '');
      if (marker === 'dropped') {
        if (families.includes('K')) interrupt();
        for (const family of families) if (family !== 'K') gap(family, 'deliveryGap');
      } else if (marker === 'hubble-reconnect') gap('N', 'networkGap');
      else if (marker === 'poll-failed') gap(p.poll === 'resource-graph' ? 'I' : 'M', 'pollGap');
      else if (families.includes('K') && kind !== 'Event') {
        const scope = nonempty(cluster) ? opaque('cluster', cluster) : undefined;
        const key = opaque('list', scope, kind);
        if (['watch-error', 'watch-expired', 'relist-failed'].includes(marker)) interrupt(cluster, kind);
        if (marker === 'relist-start') {
          if (!scope || !kind || lists.has(key)) interrupt(cluster, kind);
          if (scope && kind) lists.set(key, { kind, scope, start: ticks(capturedAt), members: new Map() });
        }
        if (marker === 'relist-end') {
          const list = lists.get(key);
          const old = latestLists.get(key);
          const stale = old && /^\d+$/.test(old) && /^\d+$/.test(p.resourceVersion) && BigInt(old) > BigInt(p.resourceVersion);
          if (!list || !nonempty(p.resourceVersion) || p.continue || p.remainingItemCount || stale
              || list.members.size !== p.count || list.version && list.version !== p.resourceVersion) interrupt(cluster, kind);
          else {
            latestLists.set(key, p.resourceVersion);
            lists.delete(key);
            blocked.delete(key);
            const first = rows.length;
            for (const object of objects.values()) {
              if (object.kind === kind && object.scope === scope && !list.members.has(object.subject)) {
                retired.add(object.subject);
                withdraw(object);
              }
            }
            for (const entry of [...list.members.values()].sort((a, b) => order(a.record, b.record))) commit(entry);
            const version = opaque('listVersion', scope, kind, p.resourceVersion);
            if (kind === 'Pod' && !blocked.has(key)) {
              const byAddress = new Map();
              for (const { record, ips } of list.members.values()) {
                for (const ip of ips) byAddress.set(ip, byAddress.has(ip) ? null : record.subject);
              }
              for (const [id, packet] of pending) {
                if (packet.scope !== scope) continue;
                const { record } = packet;
                const event = ticks(record.at);
                const stable = (uid, address, binding, ownerBinding, rootBinding) => {
                  const pod = objects.get(uid);
                  const owner = ownerOf(pod, ticks(capturedAt));
                  const root = owner?.kind === 'ReplicaSet' ? ownerOf(owner, ticks(capturedAt)) : owner;
                  return byAddress.get(address) === uid && pod?.binding === binding
                    && owner?.binding === ownerBinding && root?.binding === rootBinding
                    && (!releasedAt.has(address) || releasedAt.get(address) < event);
                };
                if (event + 60000000000n <= ticks(capturedAt)) pending.delete(id);
                else if (!stable(record.src, record.srcAddress, record.srcBinding, record.srcOwnerBinding, record.srcRootBinding)
                    || !stable(record.dst, record.dstAddress, record.dstBinding, record.dstOwnerBinding, record.dstRootBinding)) {
                  pending.delete(id);
                  gap('N', 'bindingChanged', 0, record.at);
                } else if (packet.arrived < list.start) {
                  pending.delete(id);
                  write({ ...record, version: opaque('confirmation', id, version), reason: 'consistentBindings' });
                  rows.at(-1).meta.listVersion = version;
                }
              }
            }
            if (rows.length === first) emit('EvidenceRow', {}, 'K', opaque('listReceipt', version, capturedAt), version);
            for (const row of rows.slice(first)) if (row.meta.source === 'K') row.meta.listVersion = version;
          }
        }
      }
    } else if (source === 'kubernetes-list' || source === 'kubernetes-watch') {
      const list = source === 'kubernetes-list';
      const obj = list ? p : p.object;
      const kind = list ? meta.list?.kind?.replace(/List$/, '') : obj?.kind;
      if (families.includes('K') && kind !== 'Event' && (list || p.type !== 'BOOKMARK')) {
        if ((meta.path && watchPaths.get(meta.path) !== kind + 'List') || meta.list?.continue
            || (meta.relist && !nonempty(meta.list?.resourceVersion)) || (!list && !['ADDED', 'MODIFIED', 'DELETED'].includes(p.type))) {
          interrupt(cluster, kind);
        } else inventory(cluster, kind, obj, p.type === 'DELETED', meta.relist && meta.list.resourceVersion);
      }
    } else if (source === 'hubble') {
      const f = p.flow;
      if (families.includes('N')) {
        if (p.lost_events) {
          const count = p.lost_events.num_events_lost;
          gap('N', 'networkGap', typeof count === 'string' && /^\d+$/.test(count) ? Number(count) : count);
        }
        else if (!f || !time(f.time) || !nonempty(f.uuid)) gap('N', 'unidentifiedFlow');
        else {
          const subject = opaque('flow', f.uuid);
          const resolve = (endpoint, ip) => {
            if (!nonempty(endpoint?.cluster_name) || !isIP(ip)) return {};
            const scope = opaque('cluster', endpoint.cluster_name);
            const address = opaque('address', scope, ip);
            const listing = opaque('list', scope, 'Pod');
            const event = ticks(f.time);
            if (blocked.has(listing) || event > ticks(capturedAt)) return { address };
            const candidates = [...objects.values()].filter(o => o.kind === 'Pod' && o.scope === scope && o.ips.includes(address));
            if (candidates.length !== 1 || candidates[0].since > event) return { address };
            const [pod] = candidates;
            const owner = ownerOf(pod, event);
            const root = owner?.kind === 'ReplicaSet' ? ownerOf(owner, event) : owner;
            return { address, id: pod.subject, scope, binding: pod.binding, version: pod.version,
              ownerBinding: owner?.binding, rootBinding: root?.binding, owners: [owner?.kind, root?.kind] };
          };
          const src = resolve(f.source, f.IP?.source), dst = resolve(f.destination, f.IP?.destination);
          const tcp = f.l4?.TCP;
          const port = v => Number.isInteger(v) && v >= 0 && v <= 65535 ? opaque('port', 'TCP', v) : undefined;
          const record = { family: 'N', subject, kind: 'Transport', at: f.time,
            srcAddress: src.address, dstAddress: dst.address, srcPort: port(tcp?.source_port), dstPort: port(tcp?.destination_port),
            verdict: choice(f.verdict, ['FORWARDED', 'DROPPED']), reply: boolean(f.is_reply),
            syn: boolean(tcp?.flags?.SYN), ack: boolean(tcp?.flags?.ACK),
            direction: choice(f.traffic_direction, ['EGRESS', 'INGRESS']),
            point: choice(f.trace_observation_point, ['FROM_ENDPOINT', 'TO_ENDPOINT', 'FROM_HOST', 'TO_HOST']) };
          const hash = JSON.stringify(record);
          if (!packets.has(subject)) {
            packets.set(subject, hash);
            write({ ...record, reason: 'unverifiedBinding' });
            if (src.id && dst.id && src.scope === dst.scope) {
              pending.set(subject, { scope: src.scope, owners: [...src.owners, ...dst.owners], arrived: ticks(capturedAt), record: {
                ...record, src: src.id, dst: dst.id, srcBinding: src.binding, dstBinding: dst.binding,
                srcVersion: src.version, dstVersion: dst.version,
                srcOwnerBinding: src.ownerBinding, dstOwnerBinding: dst.ownerBinding,
                srcRootBinding: src.rootBinding, dstRootBinding: dst.rootBinding,
              } });
            }
          } else if (packets.get(subject) !== hash && packets.get(subject) !== null) {
            pending.delete(subject);
            packets.set(subject, null);
            write(record, true);
            gap('N', 'flowConflict');
          }
        }
      }
    } else if (source === 'arg') {
      const deleting = p.properties?.changeType === 'Delete';
      const resource = deleting ? p.properties.targetResourceId : p.id;
      const assignment = p.type?.toLowerCase() === 'microsoft.authorization/roleassignments';
      if (nonempty(resource)) {
        const subject = opaque('resource', resource.toLowerCase());
        if (deleting) {
          for (const family of ['I', 'P']) if (families.includes(family)) write({ family, subject }, true);
        } else if (assignment && families.includes('P')) {
          if (nonempty(p.properties?.principalId) && nonempty(p.properties.scope) && nonempty(p.properties.roleDefinitionId)) {
            write({ family: 'P', subject, kind: 'Permission', at: capturedAt, scope: opaque('resource', p.properties.scope.toLowerCase()),
              principal: opaque('principal', p.properties.principalId), role: opaque('role', p.properties.roleDefinitionId) });
          } else gap('P', 'incompletePermission');
        } else if (!assignment && families.includes('I') && nonempty(p.type)) {
          write({ family: 'I', subject, kind: 'Resource', at: capturedAt, category: opaque('type', p.type.toLowerCase()) });
        }
      } else gap('I', 'unidentifiedResource');
    } else if (source === 'azure-metrics' || source === 'eventhub:metrics') {
      const point = (id, metric, at, grain, values, dimensions) => {
        const unit = measures.get(metric);
        const family = broker.has(metric) ? 'Q' : 'M';
        if (!unit || !families.includes(family)) return;
        const axes = Array.isArray(dimensions) ? dimensions.map(d => [d?.name?.value ?? d?.name, d?.value]) : [];
        if (!nonempty(id) || !time(at) || !/^PT[1-9]\d*[SMH]$/.test(grain) || !Array.isArray(dimensions)
            || axes.some(([k, v]) => !nonempty(k) || !nonempty(v)) || new Set(axes.map(([k]) => k)).size !== axes.length) {
          gap(family, 'incompleteMeasurement');
          return;
        }
        const scope = opaque('resource', id.toLowerCase());
        const partition = axes.length ? opaque('dimensions', scope, axes.sort(([a], [b]) => a < b ? -1 : 1)) : undefined;
        for (const aggregate of ['total', 'average', 'minimum', 'maximum', 'count']) {
          if (!Number.isFinite(values[aggregate])) continue;
          const subject = opaque('metric', scope, metric, at, grain, aggregate, partition);
          const value = values[aggregate];
          write({ family, subject, kind: 'Measurement', at, metric, scope, aggregate, grain, dimensions: partition,
            unit: aggregate === 'count' ? 'count' : unit, value, version: opaque('metricVersion', subject, value) });
        }
      };
      for (const m of p.value ?? []) for (const series of m.timeseries ?? []) for (const d of series.data ?? []) {
        point(meta.resourceId, m.name?.value, d.timeStamp, meta.interval, d, series.metadatavalues ?? []);
      }
      for (const r of p.records ?? []) point(r.resourceId, r.metricName, r.time, r.timeGrain, r, r.dimensions ?? []);
    } else if (source === 'eventhub:sattle-activity' || source === 'activity-log') {
      if (families.includes('L')) for (const r of p.records ?? [p]) {
        const at = time(r.time ?? r.eventTimestamp);
        const status = choice(r.resultType ?? r.status?.value, ['Succeeded', 'Failed', 'Started', 'Success', 'Failure']);
        if (!nonempty(r.resourceId) || !nonempty(r.operationId) || !at || !status) gap('L', 'incompleteActivity');
        else write({ family: 'L', kind: 'Activity', at, status, subject: opaque('activity', r.operationId, at, status),
          scope: opaque('resource', r.resourceId.toLowerCase()), operation: opaque('operation', r.operationId) });
      }
    } else if (!azure(native, { epoch, write, gap: (family, reason, ...rest) => {
      if (reason === 'versionConflict') conflicts.push([family, reason, ...rest]);
      else gap(family, reason, ...rest);
    } }) && !['prometheus', 'eventhub:sattle-aks'].includes(source)) {
      throw new Error('Unsupported discovery source.');
    }
    const group = start => {
      const receiptGroup = opaque('group', epoch, capturedAt, sequence);
      for (let i = start; i < rows.length; i++) Object.assign(rows[i].meta,
        { receiptGroup, index: i - start, size: rows.length - start });
    };
    if (conflicts.length) {
      const start = rows.length;
      for (const row of rows) Object.assign(row.meta, { receiptGroup: row.key, index: 0, size: 1 });
      for (const notice of conflicts) gap(...notice);
      group(start);
    } else group(0);
    return rows;
  };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const options = { assisted: args.includes('--assisted') };
  if (args.includes('--observer')) {
    try {
      const run = process.env.SATTLE_RUN;
      const file = fstatSync(3);
      if (!/^sattle-[a-z0-9]{8,16}$/.test(run) || !file.isFile() || file.size !== 32 || (file.mode & 0o137)
          || args.some(arg => !['--observer', '--restart'].includes(arg))) throw new Error();
      const material = readFileSync(3);
      closeSync(3);
      if (material.length !== 32) throw new Error();
      options.secret = Buffer.from(opaqueId(material, JSON.stringify(['observer', run])), 'hex');
      material.fill(0);
      options.observer = { process: randomBytes(32).toString('hex'), restart: args.includes('--restart') };
    } catch {
      console.error('Check the observer run and its private key file.');
      process.exit(1);
    }
  } else if (args.some(arg => arg !== '--assisted')) throw new Error('Unknown option.');
  const convert = createDiscovery(options);
  let first = true;
  for await (const line of createInterface({ input: process.stdin })) {
    if (!line.trim()) continue;
    try {
      const native = JSON.parse(line);
      if (first && options.observer && (native.source !== 'sattle-forwarder' || native.payload?.event !== 'start')) {
        throw new Error('Missing start record.');
      }
      first = false;
      for (const row of convert(native)) console.log(JSON.stringify(row));
    } catch {
      console.error('Rejected native envelope.');
      process.exitCode = 1;
      break;
    }
  }
}
