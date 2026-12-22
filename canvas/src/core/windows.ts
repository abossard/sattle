// Windows store: 8-bit quantized frames per (target, metric) in a ring of recent ticks, indexed by graph slot.
// 8 bits is the GPU format (normalized unsigned byte attributes), so a frame is uploaded as is.
import type { Meter, WindowBatch } from "../source/types";

export const meterKey = (target: "node" | "edge", id: string): string => `${target}:${id}`;

export function quantize(m: Meter, v: number): number {
  if (!Number.isFinite(v)) return 0;
  const n = Math.min(1, Math.max(0, (v - m.min) / (m.max - m.min || 1)));
  return Math.round(255 * (m.scale === "sqrt" ? Math.sqrt(n) : n));
}
export function dequantize(m: Meter, b: number): number {
  const n = b / 255;
  return m.min + (m.scale === "sqrt" ? n * n : n) * (m.max - m.min);
}
export interface Frame { tick: number; t: number; data: Uint8Array; values: Float32Array | Float64Array }

export interface IngestStats { ticks: number; lastMs: number; avgMs: number }

export class WindowStore {
  readonly meters = new Map<string, Meter>();
  private frames = new Map<string, Frame[]>();
  /** 1 while the slot still holds the element it held in the snapshot (dense batches are aligned to the snapshot) */
  validNode: Uint8Array<ArrayBufferLike> = new Uint8Array(0);
  validEdge: Uint8Array<ArrayBufferLike> = new Uint8Array(0);
  firstTick = 0;
  lastTick = -1;
  readonly stats: IngestStats = { ticks: 0, lastMs: 0, avgMs: 0 };

  constructor(meters: Meter[], readonly window = 60) { for (const m of meters) this.meters.set(meterKey(m.target, m.id), m); }

  meter(target: "node" | "edge", id: string): Meter | undefined { return this.meters.get(meterKey(target, id)); }

  addMeter(m: Meter): void { this.meters.set(meterKey(m.target, m.id), m); }

  rescale(m: Meter, min: number, max: number): void {
    m.min = min;
    m.max = max;
    for (const f of this.frames.get(meterKey(m.target, m.id)) ?? []) for (let i = 0; i < f.data.length; i++) f.data[i] = quantize(m, f.values[i]);
  }
  metersOf(target: "node" | "edge"): Meter[] { return [...this.meters.values()].filter((m) => m.target === target); }

  setValidity(node: Uint8Array<ArrayBufferLike>, edge: Uint8Array<ArrayBufferLike>): void { this.validNode = node; this.validEdge = edge; }

  /**
   * Add a batch. `slotOf` resolves an element id to its slot (sparse batches); dense batches write by index.
   * `cap` is the current slot capacity so frames can be indexed by slot directly.
   */
  ingest(b: WindowBatch, slotOf: (target: "node" | "edge", id: string) => number | undefined, cap: number): void {
    const t0 = performance.now();
    const m = this.meter(b.target, b.property);
    if (!m) return;
    const key = meterKey(b.target, b.property);
    // engine 3.15: a window of an element that was retracted has no value any more; a window that is not held is nothing to drop
    if (b.removed?.length) {
      const held = this.frames.get(key)?.find((x) => x.t === b.t);
      if (held) for (const id of b.removed) { const s = slotOf(b.target, id); if (s !== undefined && s < held.data.length) { held.data[s] = 0; held.values[s] = NaN; } }
      if (!b.values.length) return;
    }
    if (m.auto) {
      let min = m.min, max = m.max;
      for (const v of b.values) if (Number.isFinite(v)) { min = Math.min(min, v); max = Math.max(max, v); }
      if (min < m.min || max > m.max) this.rescale(m, min, max > m.max && max > 0 ? max * 1.25 : max);
    }
    let list = this.frames.get(key);
    if (!list) { list = []; this.frames.set(key, list); }
    // frames are keyed by window start: a revised window updates its frame, a new one is inserted in time order
    let at = list.length;
    while (at > 0 && list[at - 1].t > b.t) at--;
    let f = at > 0 && list[at - 1].t === b.t ? list[at - 1] : undefined;
    const precision = b.values instanceof Float64Array || f?.values instanceof Float64Array ? Float64Array : Float32Array;
    if (!f) {
      f = { tick: b.tick, t: b.t, data: new Uint8Array(cap), values: new precision(cap).fill(NaN) };
      list.splice(at, 0, f);
      while (list.length > this.window) list.shift();
    } else if (f.data.length < cap || !(f.values instanceof precision)) {
      const size = Math.max(cap, f.data.length);
      const data = new Uint8Array(size), values = new precision(size).fill(NaN);
      data.set(f.data); values.set(f.values);
      f.data = data; f.values = values;
    }
    const valid = b.target === "node" ? this.validNode : this.validEdge;
    for (let i = 0; i < b.values.length; i++) {
      const slot = b.ids ? slotOf(b.target, b.ids[i]) : i;
      if (slot === undefined || slot >= f.data.length) continue;
      const value = !b.ids && valid.length && !valid[i] ? NaN : b.values[i];
      f.values[slot] = value;
      f.data[slot] = quantize(m, value);
    }
    if (b.tick > this.lastTick) this.lastTick = b.tick;
    this.firstTick = this.oldestTick();
    const ms = performance.now() - t0;
    this.stats.ticks++; this.stats.lastMs = ms; this.stats.avgMs += (ms - this.stats.avgMs) / Math.min(this.stats.ticks, 50);
  }

  private oldestTick(): number {
    let o = Infinity;
    for (const l of this.frames.values()) if (l.length) o = Math.min(o, l[0].tick);
    return Number.isFinite(o) ? o : 0;
  }

  frameAt(target: "node" | "edge", id: string, tick: number): Frame | undefined {
    const l = this.frames.get(meterKey(target, id));
    if (!l?.length) return undefined;
    let best: Frame | undefined;
    for (const f of l) { if (f.tick <= tick) best = f; else break; }
    return best;
  }

  frameAtTime(target: "node" | "edge", id: string, t: number): Frame | undefined {
    const l = this.frames.get(meterKey(target, id));
    if (!l?.length) return undefined;
    let best: Frame | undefined;
    for (const f of l) { if (f.t <= t) best = f; else break; }
    return best;
  }

  /** The time of the first window after `t` with other quantized values than the window before it. */
  nextChange(target: "node" | "edge", id: string, t: number): number | undefined {
    const l = this.frames.get(meterKey(target, id)) ?? [];
    return l.find((f, i) => f.t > t && f.data.some((v, slot) => v !== (l[i - 1]?.data[slot] ?? 0)))?.t;
  }

  frameTimes(): number[] {
    const times = new Set<number>();
    for (const list of this.frames.values()) for (const frame of list) times.add(frame.t);
    return [...times].sort((a, b) => a - b);
  }

  get firstTime(): number { return this.frameTimes()[0] ?? 0; }
  get lastTime(): number { const t = this.frameTimes(); return t.length ? t[t.length - 1] : 0; }

  series(target: "node" | "edge", id: string, slot: number): { times: number[]; values: (number | null)[] } {
    const times = this.frameTimes();
    const frames = new Map(this.frames.get(meterKey(target, id))?.map(f => [f.t, f.values[slot]]));
    const values = times.map(t => {
      const value = frames.get(t);
      return value !== undefined && Number.isFinite(value) ? value : null;
    });
    return { times, values };
  }

  get tickCount(): number { return this.lastTick + 1; }

  /** The slot holds another element now: no window holds a value for it until one arrives. */
  forgetSlot(target: "node" | "edge", slot: number): void {
    for (const [key, list] of this.frames) if (key.startsWith(`${target}:`)) for (const f of list) if (slot < f.data.length) { f.data[slot] = 0; f.values[slot] = NaN; }
  }

  /** Forget every stored frame (the engine re-activated the space and its windows may differ). Meters stay. */
  clear(): void { this.frames.clear(); this.firstTick = 0; this.lastTick = -1; }
}

export function sparkPath(values: readonly (number | null)[], w: number, h: number, min: number, max: number): string {
  const span = max - min || 1;
  return values.map((v, i) => {
    if (v === null) return "";
    const x = values.length === 1 ? w / 2 : (i / (values.length - 1)) * w;
    const y = h - Math.min(1, Math.max(0, (v - min) / span)) * h;
    const point = `${x.toFixed(1)},${y.toFixed(1)}`;
    return (i === 0 || values[i - 1] === null ? "M" + point + "l0,0" : "L" + point);
  }).join("");
}
