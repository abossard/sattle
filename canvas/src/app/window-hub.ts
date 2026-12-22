// Windows state of one graph: the quantized store, the displayed tick, and the metric chosen for each visual channel.
// Tick k is aligned with revision k, so one tick drives both the window frame and the structural revision.
import { LIVE, shownTime, type Timeline } from "./timeline";
import type { Graph } from "../core/graph";
import { WindowStore } from "../core/windows";
import type { Meter, WindowBatch, WindowFeed } from "../source/types";

export type EdgeChannel = "width" | "flow" | "state";
export type NodeChannel = "ring" | "size" | "state";
/** channel order in the GPU attributes */
export const EDGE_CHANNELS: EdgeChannel[] = ["width", "flow", "state"];
export const NODE_CHANNELS: NodeChannel[] = ["ring", "size", "state"];

export interface Reading { meter: Meter; value: number; warn: boolean }

export class WindowHub {
  readonly store: WindowStore;
  edge: Record<EdgeChannel, string | null>;
  node: Record<NodeChannel, string | null>;
  enabled = true;
  flow = true;
  /** displayed time in seconds */
  time = 0;
  /** the space's timeline (timeline.ts): following, the displayed time moves with the newest window */
  timeline: Timeline = LIVE;
  hasData = false;
  private snapNodeIds: (string | undefined)[];
  private snapEdgeIds: (string | undefined)[];
  private listeners = new Set<() => void>();

  constructor(private readonly graph: Graph, feed: Pick<WindowFeed, "meters"> & { defaults: Partial<WindowFeed["defaults"]> }, window = 61) {
    this.store = new WindowStore(feed.meters.map((m) => ({ ...m })), window);
    const nz = <T extends Record<string, string>>(o: T) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v || null])) as { [K in keyof T]: string | null };
    this.edge = nz(feed.defaults.edge ?? {}) as Record<EdgeChannel, string | null>;
    this.node = nz(feed.defaults.node ?? {}) as Record<NodeChannel, string | null>;
    this.fillDefaults();
    this.snapNodeIds = graph.nodes.map((n) => n?.id);
    this.snapEdgeIds = graph.edges.map((e) => e?.id);
    this.store.setValidity(new Uint8Array(this.snapNodeIds.length).fill(1), new Uint8Array(this.snapEdgeIds.length).fill(1));
  }

  onChange(cb: () => void): () => void { this.listeners.add(cb); return () => this.listeners.delete(cb); }
  private emit(): void { for (const l of this.listeners) l(); }

  get lastTime(): number { return this.store.lastTime; }
  get firstTime(): number { return this.store.firstTime; }

  /** Channels the source left open get the first metric of the right target; state channels get the first metric with a threshold. */
  fillDefaults(): void {
    const e = this.store.metersOf("edge"), n = this.store.metersOf("node");
    if (e.length) { this.edge.width ??= e[0].id; this.edge.flow ??= e[0].id; this.edge.state ??= e.find((m) => m.warn !== undefined)?.id ?? null; }
    if (n.length) { this.node.ring ??= n[0].id; this.node.size ??= n[0].id; this.node.state ??= n.find((m) => m.warn !== undefined)?.id ?? null; }
  }

  /** Create a metric the source did not declare (live engine): range from the values seen, default channels from the first metrics. */
  private ensureMeter(b: WindowBatch): void {
    if (this.store.meter(b.target, b.property)) return;
    let min = Infinity, max = -Infinity;
    for (const v of b.values) if (Number.isFinite(v)) { min = Math.min(min, v); max = Math.max(max, v); }
    if (min > max) return;
    this.store.addMeter({ id: b.property, target: b.target, label: b.property.replace(/^.*\./, ""), unit: "", min, max, auto: true });
    if (b.target === "edge") { this.edge.width ??= b.property; this.edge.flow ??= b.property; }
    else { this.node.ring ??= b.property; this.node.size ??= b.property; }
  }

  ingest(b: WindowBatch): void {
    this.ensureMeter(b);
    const g = this.graph;
    this.store.ingest(b, (target, id) => (target === "node" ? g.nodeSlot.get(id) : g.edgeSlot.get(id)), Math.max(g.nodes.length, g.edges.length) + 16);
    this.hasData = true;
    if (this.timeline.k === "live" && b.t > this.time) this.time = b.t;
    this.emit();
  }

  /** Show the values of the time the space shows; following, the newest window as it arrives. */
  show(tl: Timeline): void {
    this.timeline = tl;
    this.time = shownTime(tl, this.store.lastTime);
    this.emit();
  }

  /** Mark slots whose element is no longer the snapshot element they held; their dense values are ignored. */
  revalidate(nodeSlots: Iterable<number>, edgeSlots: Iterable<number>): void {
    const g = this.graph;
    const vn = this.store.validNode as Uint8Array, ve = this.store.validEdge as Uint8Array;
    // a slot that holds another element than the one the snapshot had (a slot reused after a deletion, say) starts without a value
    for (const s of nodeSlots) if (s < vn.length) { vn[s] = g.nodes[s] && !g.isStub(s) && g.nodes[s]!.id === this.snapNodeIds[s] ? 1 : 0; if (!vn[s]) this.store.forgetSlot("node", s); }
    for (const s of edgeSlots) if (s < ve.length) { ve[s] = g.edges[s] && g.edges[s]!.id === this.snapEdgeIds[s] ? 1 : 0; if (!ve[s]) this.store.forgetSlot("edge", s); }
  }
  revalidateAll(): void {
    this.revalidate(this.snapNodeIds.keys(), this.snapEdgeIds.keys());
  }

  setMeterWarn(target: "node" | "edge", id: string, warn: number | undefined): void {
    const m = this.store.meter(target, id);
    if (m) { m.warn = warn; this.emit(); }
  }

  poke(): void { this.emit(); }

  /** Drop stored windows after a re-activation; declarations and channel choices stay. */
  reset(): void { this.store.clear(); this.hasData = false; this.emit(); }

  /** The first time after `t` at which the graph draws other window values; undefined when none follows, or when windows are not drawn. */
  nextChange(t: number): number | undefined {
    if (!this.enabled) return undefined;
    const drawn = (["edge", "node"] as const).flatMap((target) => [...new Set(Object.values(this[target]))].flatMap((id) => (id ? this.store.nextChange(target, id, t) ?? [] : [])));
    return drawn.length ? Math.min(...drawn) : undefined;
  }

  /** Quantized frame for a channel at the displayed tick, or null when the channel is off. */
  frame(target: "node" | "edge", channel: number): Uint8Array | null {
    const id = target === "edge" ? this.edge[EDGE_CHANNELS[channel]] : this.node[NODE_CHANNELS[channel]];
    if (!id) return null;
    const frame = this.store.frameAtTime(target, id, this.time);
    if (!frame || channel !== 2) return frame?.data ?? null;
    const warn = this.store.meter(target, id)?.warn;
    if (warn === undefined) return null;
    return Uint8Array.from(frame.values, v => Number.isFinite(v) && v >= warn ? 255 : 0);
  }
  warnByteOf(target: "node" | "edge"): number {
    const id = target === "edge" ? this.edge.state : this.node.state;
    const m = id ? this.store.meter(target, id) : undefined;
    return m?.warn === undefined ? 256 : 255;
  }

  /** Values of every metric of the target kind for one slot at the displayed tick. */
  readings(target: "node" | "edge", slot: number): Reading[] {
    const out: Reading[] = [];
    for (const m of this.store.metersOf(target)) {
      const f = this.store.frameAtTime(target, m.id, this.time);
      const v = f?.values[slot];
      if (v === undefined || !Number.isFinite(v)) continue;
      out.push({ meter: m, value: v, warn: m.warn !== undefined && v >= m.warn });
    }
    return out;
  }
}

export function formatValue(m: Meter, v: number): string {
  const digits = Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : Math.abs(v) >= 1 ? 2 : 3;
  const percent = !m.unit && m.percentage;
  const value = percent ? v * 100 : v;
  const base = value !== 0 && Math.abs(value) < (percent ? 0.1 : 0.001) ? value.toPrecision(3) : value.toFixed(percent ? 1 : digits);
  return m.unit ? `${base} ${m.unit}` : percent ? `${base}%` : base;
}
