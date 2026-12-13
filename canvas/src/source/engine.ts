// EngineSource: the GraphSource seam over the Sattle engine, protocol version 3 (engine/PROTOCOL.md).
// History is read over HTTP from immutable, revision-addressed resources (the browser caches them), then one WebSocket follows the
// ordered event stream with `subscribe {graphs, after: seq}`. The connection reconnects with backoff and resumes from the last
// sequence number seen; anything the stream skipped is read back over HTTP. Invalid records are reported, never dropped silently.
import type { Patch, Snapshot } from "../core/model";
import { checkDescriptor, checkOntology, type Rejection } from "../core/validate";
import { RejectionBus } from "./base";
import {
  ENGINE_ENDPOINTS, batchFromWire, instantSeconds, parseEvidence, parseLineage, parseReferencePage, parseReverseLineage, parseMeters, parseModules, parseSpace, parseWsMessage, revisionTimes, subscribeMessage,
  type SpaceDoc, type SpaceGraph,
} from "./engine-protocol";
import { initialStream, transition, type Effect, type Event as StreamInput, type StreamState, type Why } from "./engine-stream";
import { readPresentation } from "./presentation";
import { parsePatch, parseRecords, parseSnapshot } from "./snapshot-file";
import type {
  ConnectionStatus, DefinitionService, DocumentText, EvidenceCut, GraphInfo, GraphMeta, GraphSource, Lineage, Reference, ReverseLineage, ModuleText, SpaceInfo, StreamEvent, WindowBatch,
} from "./types";

export interface EngineOptions {
  fetch?: typeof fetch;
  WebSocket?: typeof WebSocket;
  /** reconnect delays in ms; the last one repeats */
  backoff?: number[];
}

type Sink = (e: StreamEvent) => void;
const num = (r: string): number => Number(r);
function bindings(g: SpaceGraph) {
  return { inputs: g.inputs, inputPorts: g.inputPorts, projectionName: g.projection ?? undefined, projectionFile: g.projectionFile };
}
const sameIds = (a: SpaceDoc, b: SpaceDoc): boolean => {
  const ids = new Set(b.graphs.map((g) => g.id));
  return a.space === b.space && a.graphs.length === ids.size && ids.size === b.graphs.length && a.graphs.every((g) => ids.has(g.id));
};
const canonical = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical((value as Record<string, unknown>)[key])]));
  return value;
};
const sameMeta = (info: GraphInfo, meta: GraphMeta): boolean => {
  const { id: _id, ...current } = info;
  return JSON.stringify(canonical(current)) === JSON.stringify(canonical(meta));
};

export class EngineSource implements GraphSource {
  readonly name: string;
  readonly bus = new RejectionBus();
  readonly status: ConnectionStatus = { state: "connecting", detail: "not connected", gapsFilled: 0, reconnects: 0 };
  catalogGraph: string | undefined;
  readonly base: string;
  private doc: SpaceDoc | null = null;
  private info: SpaceInfo | null = null;
  private snaps = new Map<string, { snapshot: Snapshot; descriptor: GraphInfo["descriptor"] }>();
  private sinks = new Map<string, Set<Sink>>();
  /** the reason of a resync that came while no sink listened: the next subscriber gets it, and reloads */
  private unheardResync: string | undefined;
  /** head revision of each graph when the space was opened: history up to it is read from immutable URLs */
  private heads = new Map<string, string>();
  /** what the stream is: see engine-stream.ts */
  private stream: StreamState = initialStream([], undefined);
  /** the backoff timers of retries and reconnects */
  private timers = new Set<ReturnType<typeof setTimeout>>();
  /** graphs whose immutable history up to the opening head was read */
  private filled = new Set<string>();
  private ws: WebSocket | null = null;
  private listeners = new Set<() => void>();
  private activationRead = 0;

  /** `base` may be relative (a dev proxy such as /engine) or absolute. */
  constructor(base: string, private readonly opts: EngineOptions = {}) {
    this.base = new URL(base, globalThis.location?.href ?? "http://localhost/").href.replace(/\/$/, "");
    this.name = `Engine ${base}`;
  }

  get connection(): { status: ConnectionStatus; onChange(cb: () => void): () => void } {
    return { status: this.status, onChange: (cb) => { this.listeners.add(cb); return () => this.listeners.delete(cb); } };
  }
  get space(): SpaceDoc | null { return this.doc; }

  evidence?: EvidenceCut[];
  evidenceComplete?: boolean;
  incompleteCapture?: boolean;

  private async readEvidence(): Promise<void> {
    const report = JSON.parse(await this.text(ENGINE_ENDPOINTS.evidence));
    if (report.run !== this.doc?.run || !Array.isArray(report.cuts)) throw new Error("The evidence does not match the run.");
    const cuts: EvidenceCut[] = report.cuts.map(parseEvidence);
    this.evidenceComplete = report.complete !== false;
    this.incompleteCapture = report.incompleteCapture === true;
    const last = cuts.at(-1)?.cut;
    this.evidence = cuts.concat(this.evidence?.filter(c => last === undefined || BigInt(c.cut) > BigInt(last)) ?? []);
  }

  private evidenceChanged(): void {
    const graph = this.sinks.keys().next().value;
    if (graph !== undefined) this.emit(graph, { type: "evidence" });
  }

  private f(url: string, init?: RequestInit): Promise<Response> { return (this.opts.fetch ?? fetch)(url, init); }
  private url(path: string): string { return this.base + path; }
  private reject(r: Rejection): void { this.bus.emit(r); }
  private setStatus(state: ConnectionStatus["state"], detail: string): void {
    this.status.state = state; this.status.detail = detail;
    for (const l of this.listeners) l();
  }

  private async get(path: string): Promise<Response> {
    try { return await this.f(this.url(path)); } catch (e) { throw new Error(`engine not reachable at ${this.base}: ${(e as Error).message}`); }
  }
  private async text(path: string): Promise<string> {
    const res = await this.get(path);
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status} ${(await res.text()).slice(0, 160)}`);
    return res.text();
  }

  // ---- space and snapshots ----
  async open(): Promise<SpaceInfo> {
    if (this.info) return this.info;
    this.doc = parseSpace(JSON.parse(await this.text(ENGINE_ENDPOINTS.space)));
    if (this.doc.run) await this.readEvidence();
    for (const g of this.doc.graphs) this.heads.set(g.id, g.head);
    const graphs: GraphInfo[] = [];
    const seed: { id: string; revision: string | undefined; windows: boolean }[] = [];
    for (const g of this.doc.graphs) {
      const snap = await this.genesis(g.id);
      if (!snap) continue;
      const descriptor = this.descriptor(g, snap.descriptor);
      if (!descriptor) continue;
      const raw = JSON.parse(await this.text(ENGINE_ENDPOINTS.ontology(g.id)));
      const meta = this.graphMeta(g, descriptor, raw);
      if (!meta) continue;
      graphs.push({ id: g.id, ...meta });
      seed.push({ id: g.id, revision: snap.snapshot.version.revision, windows: g.role !== "catalog" });
    }
    // the stream resumes after the sequence number of the space document; history read later overlaps it and duplicates are dropped by revision
    this.stream = { ...initialStream(seed, this.doc.seq), space: this.doc.graphs.map((g) => g.id) };
    this.catalogGraph = graphs.find((g) => g.role === "catalog")?.id;
    this.info = { id: this.doc.space, graphs };
    return this.info;
  }

  private graphMeta(g: SpaceGraph, descriptor: GraphInfo["descriptor"], raw: unknown, definition?: GraphInfo["definition"]): GraphMeta | null {
    const { hints, tree, kinds, labels, restating, ontology: rawOntology } = readPresentation(raw);
    const ont = checkOntology(rawOntology);
    if (!ont.ok) {
      this.reject({ source: ENGINE_ENDPOINTS.ontology(g.id), where: `ontology of ${g.id}`, errors: ont.errors });
      // The kernel ontology uses valueKind "any", which OntologyDefinition.schema.json does not allow. The rejection stays
      // visible; the catalog graph is still loaded with the ontology as sent, because definitions are the point of this source.
      if (g.role !== "catalog") return null;
    }
    return {
      role: g.role,
      descriptor,
      ontology: (ont.ok ? ont.value : rawOntology) as GraphInfo["ontology"],
      presentation: hints.length ? hints : undefined,
      tree: tree ?? undefined,
      edgeKinds: Object.keys(kinds).length ? kinds : undefined,
      labels: Object.keys(labels).length ? labels : undefined,
      restating: restating.length ? restating : undefined,
      ...(definition ? { definition } : {}),
      ...bindings(g),
      direction: g.direction,
      editable: g.editable,
      description: g.description,
      document: g.document || undefined,
    };
  }

  private async genesis(graph: string) {
    const cached = this.snaps.get(graph);
    if (cached) return cached;
    let res = await this.get(ENGINE_ENDPOINTS.snapshot(graph, "0"));
    if (res.status === 410) {
      const gap = (await res.json()).error;
      if (gap?.code !== "Gap" || !/^\d+$/.test(gap.lastAvailable)) throw new Error(`Cannot find the first revision of ${graph}.`);
      res = await this.get(ENGINE_ENDPOINTS.snapshot(graph, gap.lastAvailable));
      if (!res.ok) throw new Error(`Cannot load revision ${gap.lastAvailable} of ${graph}.`);
    }
    if (!res.ok) { this.reject({ source: ENGINE_ENDPOINTS.snapshot(graph), where: `snapshot of ${graph}`, errors: [`HTTP ${res.status}`] }); return null; }
    const parsed = parseSnapshot(JSON.parse(await res.text()), ENGINE_ENDPOINTS.snapshot(graph), (r) => this.reject(r));
    if (parsed) this.snaps.set(graph, parsed);
    return parsed;
  }

  async snapshot(graph: string): Promise<Snapshot> {
    await this.open();
    const s = await this.genesis(graph);
    if (!s) throw new Error(`no snapshot for ${graph}`);
    return s.snapshot;
  }

  async meters(graph: string) {
    try { const m = parseMeters(JSON.parse(await this.text(ENGINE_ENDPOINTS.meters(graph)))); return m.meters.length ? m : null; } catch { return null; }
  }

  // ---- stream: the shell. What happens is `transition` (engine-stream.ts); this reads, sends and tells the sinks. ----
  subscribe(graph: string, sink: Sink): () => void {
    let set = this.sinks.get(graph);
    if (!set) this.sinks.set(graph, (set = new Set()));
    set.add(sink);
    const reason = this.unheardResync;
    this.unheardResync = undefined;
    if (reason !== undefined) sink({ type: "resync", reason });
    this.step({ t: "subscribed", graph });
    return () => {
      set!.delete(sink);
      if (!set!.size && this.sinks.get(graph) === set) this.sinks.delete(graph);
    };
  }

  private emit(graph: string, e: StreamEvent): void { for (const s of this.sinks.get(graph) ?? []) s(e); }
  private resync(reason: string): void {
    const active = [...this.sinks.values()].find((sinks) => sinks.size > 0);
    if (active) for (const sink of active) sink({ type: "resync", reason });
    else this.unheardResync = reason;
  }

  /** Fold one event into the stream state and run what the transition asks for. */
  private step(e: StreamInput): void {
    const r = transition(this.stream, e);
    this.stream = r.state;
    for (const f of r.effects) this.run(f);
  }

  private run(f: Effect): void {
    switch (f.k) {
      case "emit": this.emit(f.graph, f.event); return;
      case "resync": this.resync(f.reason); return;
      case "readActivation": void this.readActivation(); return;
      case "dropGraphs":
        for (const id of f.graphs) {
          this.sinks.delete(id);
          this.heads.delete(id);
          this.snaps.delete(id);
          this.filled.delete(id);
        }
        return;
      case "status": if (f.gapFilled) this.status.gapsFilled++; this.setStatus(f.state ?? this.status.state, f.detail); return;
      case "reject": this.reject({ source: this.base, where: f.where, errors: f.errors }); return;
      case "openSocket": this.openSocket(); return;
      case "closeSocket": this.ws?.close(); return;
      case "retry": this.after(f.attempt, { t: "retry", graph: f.graph, gen: f.gen }); return;
      case "reconnect": this.status.reconnects++; this.after(f.attempt, { t: "reconnectDue" }); return;
      case "readPatches": void this.readPatches(f.graph, f.gen, f.why, f.after); return;
      case "readWindows": void this.readWindows(f.graph, f.gen, f.why, f.from); return;
    }
  }

  /** Patches after a revision, parsed; one that does not continue the log is for the transition to judge, a record that is not a patch is reported here. */
  private async readPatches(graph: string, gen: number, why: Why, after: string): Promise<void> {
    try {
      const head = this.heads.get(graph);
      // up to the head seen at open: immutable, so cached; later reads use the moving head
      const to = head !== undefined && num(after) < num(head) && !this.filled.has(graph) ? head : undefined;
      const path = ENGINE_ENDPOINTS.patches(graph, after, to), timesPath = ENGINE_ENDPOINTS.revisions(graph, after, to);
      this.filled.add(graph);
      // the commit times of the same range (engine 3.54); an older engine has none, and its revisions are placed by order
      const [text, timesText] = await Promise.all([this.text(path), this.text(timesPath).catch(() => "")]);
      const patches: Patch[] = [];
      for (const [i, raw] of parseRecords(text, path, true, (r) => this.reject(r)).entries()) {
        const p = parsePatch(raw, path, `patch #${i + 1}`, (r) => this.reject(r));
        if (p) patches.push(p);
      }
      this.step({ t: "patches", graph, gen, why, patches, times: revisionTimes(parseRecords(timesText, timesPath, true, (r) => this.reject(r))) });
    } catch (e) { this.step({ t: "readFailed", graph, gen, why, error: (e as Error).message }); }
  }

  /** Windows from the last window seen (inclusive: a window may have been revised). */
  private async readWindows(graph: string, gen: number, why: Why, from: number | undefined): Promise<void> {
    try {
      const path = ENGINE_ENDPOINTS.windows(graph, from === undefined ? undefined : new Date(from * 1000).toISOString());
      const batches: WindowBatch[] = [];
      for (const [i, raw] of parseRecords(await this.text(path), path, true, (r) => this.reject(r)).entries()) {
        if (this.evidence && (raw as { type?: string } | null)?.type === "coverage") continue;
        const r = batchFromWire(raw);
        if (!r.ok) { this.reject({ source: path, where: `line ${i + 1}`, errors: r.errors }); continue; }
        batches.push(r.batch);
      }
      this.step({ t: "windows", graph, gen, why, batches });
    } catch (e) { this.step({ t: "readFailed", graph, gen, why, error: (e as Error).message }); }
  }

  private descriptor(g: SpaceGraph, fallback: GraphInfo["descriptor"]): GraphInfo["descriptor"] | null {
    if (g.descriptor === undefined) return fallback;
    const checked = checkDescriptor(g.descriptor);
    if (!checked.ok) {
      this.reject({ source: ENGINE_ENDPOINTS.space, where: `descriptor of ${g.id}`, errors: checked.errors });
      return null;
    }
    return checked.value;
  }

  /** An activation is reconciled once, atomically, from the authoritative space and the complete retained graph metadata. */
  private async readActivation(): Promise<void> {
    const read = ++this.activationRead;
    try {
      const doc = parseSpace(JSON.parse(await this.text(ENGINE_ENDPOINTS.space)));
      if (read !== this.activationRead) return;
      const previous = this.doc;
      if (previous?.run !== doc.run) throw new Error("The engine run changed.");
      const space = doc.graphs.map((g) => g.id);
      if (!previous || !sameIds(previous, doc)) {
        for (const g of doc.graphs) this.heads.set(g.id, g.head);
        this.doc = doc;
        this.catalogGraph = doc.graphs.find((g) => g.role === "catalog")?.id;
        this.step({ t: "activation", space, meta: {} });
        return;
      }
      const oldById = new Map(this.info?.graphs.map((g) => [g.id, g]) ?? []);
      const loaded = await Promise.all(doc.graphs.flatMap((g) => {
        const old = oldById.get(g.id);
        if (!old) return [];
        return [(async () => {
          const descriptor = this.descriptor(g, old.descriptor);
          const raw = await this.text(ENGINE_ENDPOINTS.ontology(g.id)).then((text) => JSON.parse(text));
          return descriptor ? { id: g.id, old, meta: this.graphMeta(g, descriptor, raw, old.definition) } : null;
        })()];
      }));
      if (read !== this.activationRead) return;
      if (loaded.some((item) => !item?.meta)) {
        this.step({ t: "activationFailed", error: "the activated graph metadata could not be read completely" });
        return;
      }
      for (const g of doc.graphs) this.heads.set(g.id, g.head);
      const meta: Record<string, GraphMeta> = {};
      for (const item of loaded) {
        if (!item || !item.meta) continue;
        if (!sameMeta(item.old, item.meta)) meta[item.id] = item.meta;
        Object.assign(item.old, item.meta);
      }
      this.doc = doc;
      this.catalogGraph = doc.graphs.find((g) => g.role === "catalog")?.id;
      if (this.info) this.info.id = doc.space;
      this.step({ t: "activation", space, meta });
    } catch (e) {
      if (read === this.activationRead) this.step({ t: "activationFailed", error: (e as Error).message });
    }
  }

  /** An event of the stream after the `attempt`-th backoff delay: one table for a read's retry and a reconnect. */
  private after(attempt: number, e: StreamInput): void {
    const delays = this.opts.backoff ?? [500, 1000, 2000, 5000];
    const t = setTimeout(() => { this.timers.delete(t); this.step(e); }, delays[Math.min(attempt - 1, delays.length - 1)]);
    this.timers.add(t);
  }

  // ---- the socket: made and closed here, its life (when to reconnect, whether it is wanted) is the stream's `link` ----
  private openSocket(): void {
    if (this.ws) return;
    const WS = this.opts.WebSocket ?? globalThis.WebSocket;
    if (!WS) { this.step({ t: "socketUnavailable" }); return; }
    let ws: WebSocket;
    try { ws = new WS(this.url(ENGINE_ENDPOINTS.ws).replace(/^http/, "ws")); } catch (e) { this.step({ t: "socketClosed", why: (e as Error).message }); return; }
    this.ws = ws;
    ws.onopen = () => {
      // resume after the last sequence number seen; the engine sends what was missed, or a gap notice when its history no longer reaches back
      ws.send(subscribeMessage([...this.sinks.keys()], this.stream.seq, false, this.doc?.run));
      if (!this.doc?.run) this.step({ t: "socketOpened" });
    };
    ws.onmessage = (ev) => this.onMessage(String(ev.data));
    ws.onclose = () => { if (this.ws === ws) this.ws = null; this.step({ t: "socketClosed" }); };
    ws.onerror = () => { /* onclose follows */ };
  }

  /** A socket message becomes an event of the stream; what does not parse is reported and dropped. */
  private onMessage(raw: string): void {
    if (this.stream.link.k === "closed") return;
    let m;
    try { m = parseWsMessage(JSON.parse(raw)); } catch (e) { this.reject({ source: "ws", where: "message", errors: [`not JSON: ${(e as Error).message}`] }); return; }
    if ("seq" in m && m.seq !== undefined) this.step({ t: "seq", seq: m.seq });
    switch (m.type) {
      case "patch": { const p = parsePatch(m.patch, "ws", `patch of ${m.graph}`, (r) => this.reject(r)); if (p) this.step({ t: "wsPatch", graph: m.graph, patch: p, seq: m.seq, time: m.time }); return; }
      case "windows": {
        const r = batchFromWire(m.batch);
        if (!r.ok) { this.reject({ source: "ws", where: `windows of ${m.graph}`, errors: r.errors }); return; }
        this.step({ t: "wsWindows", graph: m.graph, batch: r.batch, seq: m.seq });
        return;
      }
      case "time": { const t = instantSeconds(m.logicalTime); if (Number.isFinite(t)) this.step({ t: "wsTime", logicalTime: t }); return; }
      case "activation": this.step({ t: "wsActivation", catalogRevision: m.catalogRevision, graphs: m.graphs.map((g) => g.id), seq: m.seq }); return;
      case "gap": this.step({ t: "wsGap", firstSeq: m.firstSeq }); return;
      case "error": this.step({ t: "wsError", code: m.code, message: m.message }); return;
      case "end": this.step({ t: "wsEnd", seq: m.seq }); return;
      case "snapshot": case "draft": return; // snapshots follow a gap or a subscription without `after`, which the resync reload reads over HTTP; drafts are the editor's
      case "hello": {
        if (!this.doc?.run) return;
        if ((m.space as { run?: string } | null)?.run !== this.doc.run) {
          this.dispose();
          this.resync("The engine run changed.");
          return;
        }
        this.step({ t: "socketOpened" });
        void this.readEvidence().then(() => this.evidenceChanged(), () => this.resync("Cannot read the evidence history."));
        return;
      }
      case "evidence": {
        if (this.doc?.run !== m.run || !this.evidence) {
          this.dispose();
          this.resync("The evidence does not match the run.");
          return;
        }
        const last = this.evidence.at(-1);
        if (!last || BigInt(m.evidence.cut) > BigInt(last.cut)) {
          this.evidence.push(m.evidence);
          this.evidenceChanged();
        }
        return;
      }
      case "other": return;
    }
  }

  // ---- lineage, evaluate, rejections ----
  private async pages(graph: string, kind: "lineage" | "reverseLineage" | "references", element: string, version?: string, cut?: string) {
    const run = this.doc?.run;
    const key = kind === "references" ? "revision" : "cut";
    const field = kind === "references" ? "references" : kind === "lineage" ? "sources" : "partOf";
    const count = kind === "lineage" ? "sourceCount" : "count";
    const ids = new Set<string>(), cursors = new Set<string>();
    const items: Record<string, unknown>[] = [];
    let first: Record<string, unknown> | undefined;
    let after: string | undefined;
    let path = "";
    try {
      do {
        path = kind === "references" ? ENGINE_ENDPOINTS.references(graph, after) : ENGINE_ENDPOINTS[kind](graph, element, after);
        if (run && version !== undefined) path += `&run=${encodeURIComponent(run)}&${key}=${encodeURIComponent(version)}`;
        if (run && cut !== undefined) path += `&cut=${encodeURIComponent(cut)}`;
        const response = await this.get(path);
        if (response.status === 404 && !first && !run) return null;
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const page = await response.json();
        if (!page || page.graph !== graph || (kind !== "references" && page.element !== element) ||
            !Array.isArray(page[field]) || !/^\d+$/.test(page[count]) ||
            (page.next != null && typeof page.next !== "string"))
          throw new Error("Invalid page.");
        if (run && (page.run !== run || version === undefined || page[key] !== version || (cut !== undefined && page.cut !== cut)))
          throw new Error("The run or revision changed.");
        if (first && (first[count] !== page[count] || first.run !== page.run || first[key] !== page[key] || first.complete !== page.complete))
          throw new Error("The pages refer to different results.");
        first ??= page;
        for (const item of page[field]) {
          const id = kind === "references" ? item.id?.value ?? item.id :
            JSON.stringify([item.graph, item.kind, item.element, item.role, item.sink, item.rule]);
          if (ids.has(id)) throw new Error("Repeated result.");
          ids.add(id);
          items.push(item);
        }
        after = page.next ?? undefined;
        if (after !== undefined && (!after || !page[field].length || cursors.has(after))) throw new Error("Invalid page cursor.");
        if (after) cursors.add(after);
      } while (after);
      if (!first || String(items.length) !== String(first[count])) throw new Error("The result count is incorrect.");
      return { ...first, [field]: items, next: null };
    } catch (error) {
      this.reject({ source: path, where: kind, errors: [(error as Error).message] });
      throw error;
    }
  }

  async lineage(graph: string, element: string, cut = this.evidence?.at(-1)?.cut): Promise<Lineage | null> {
    return parseLineage(await this.pages(graph, "lineage", element, cut));
  }

  async reverseLineage(graph: string, element: string, cut = this.evidence?.at(-1)?.cut): Promise<ReverseLineage | null> {
    return parseReverseLineage(await this.pages(graph, "reverseLineage", element, cut));
  }

  async references(graph: string, revision = this.evidence?.at(-1)?.revisions[graph], cut?: string): Promise<Reference[]> {
    const page = await this.pages(graph, "references", "", revision, cut);
    return parseReferencePage(page).references;
  }

  /** Rendered documents by URL with the ETag they came with (a content digest, engine 3.9). Every request asks again with If-None-Match, the head and a revision alike: a revision number is unique only within one run of the engine. */
  private documents = new Map<string, { etag: string; text: DocumentText }>();
  async document(graph: string, revision?: string): Promise<DocumentText | null> {
    const path = ENGINE_ENDPOINTS.document(graph, revision);
    const have = this.documents.get(path);
    let res: Response;
    try { res = await this.f(this.url(path), have ? { headers: { "If-None-Match": have.etag } } : undefined); } catch (e) { throw new Error(`engine not reachable at ${this.base}: ${(e as Error).message}`); }
    if (res.status === 304 && have) return have.text;
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status} ${(await res.text()).slice(0, 160)}`);
    const text: DocumentText = { revision: res.headers.get("X-Revision") ?? revision ?? "", digest: res.headers.get("X-Document-Digest") ?? "", markdown: await res.text() };
    const etag = res.headers.get("ETag");
    if (etag) this.documents.set(path, { etag, text });
    return text;
  }

  onRejected(cb: (r: Rejection) => void): () => void { return this.bus.on(cb); }

  // ---- definitions ----
  readonly definitions: DefinitionService = {
    modules: () => this.readModules(),
  };

  private async readModules(): Promise<ModuleText[]> {
    const list = parseModules(JSON.parse(await this.text(ENGINE_ENDPOINTS.definitions)));
    const out: ModuleText[] = [];
    for (const m of list) out.push({ ...m, text: await this.text(ENGINE_ENDPOINTS.definition(m.module)) });
    return out;
  }

  dispose(): void {
    this.activationRead++;
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    this.step({ t: "dispose" }); // the generations move on (what was in flight delivers nothing), the socket closes, the status says closed
  }
}
