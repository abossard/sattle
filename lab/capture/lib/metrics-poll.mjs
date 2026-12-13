import { isDeepStrictEqual } from 'node:util';
import { envelope as wrap } from './envelope.mjs';

const KEEP_MS = 2 * 3600 * 1000;
const hasValue = (d) => typeof d.average === 'number' || typeof d.total === 'number';

export function newSamples(state, e) {
  const samples = (e.payload?.value ?? []).flatMap((m) => (m.timeseries ?? []).flatMap((s) => (s.data ?? []).filter(hasValue).map((d) => ({
    at: Date.parse(d.timeStamp), point: d,
    envelope: wrap({
      source: e.source, capturedAt: e.capturedAt, seq: e.seq, meta: { ...e.meta, metrics: [m.name?.value] },
      payload: { ...e.payload, value: [{ ...m, timeseries: [{ ...s, data: [d] }] }] },
    }),
  }))));
  const next = new Map(state);
  const envelopes = [];
  let newest = -Infinity;
  for (const { at, point, envelope } of samples) {
    if (isDeepStrictEqual(next.get(envelope.key)?.point, point)) continue;
    next.set(envelope.key, { at, point });
    envelopes.push(envelope);
  }
  if (!envelopes.length) return { state, envelopes };
  for (const sample of next.values()) newest = Math.max(newest, sample.at);
  for (const [key, sample] of next) if (newest - sample.at > KEEP_MS) next.delete(key);
  return { state: next, envelopes };
}
