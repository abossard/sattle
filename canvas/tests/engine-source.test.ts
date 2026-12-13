import { describe, expect, it, vi } from "vitest";
import { EngineSource } from "../src/source/engine";
import { parseDiagnostics, parseSpace, parseWsMessage, batchFromWire, parseMeters, revisionTimes } from "../src/source/engine-protocol";
import type { EvidenceCut, StreamEvent } from "../src/source/types";
import type { Rejection } from "../src/core/validate";
import { parsePalette, parseReferences } from "../src/editor/palette";
import { parseColumns, parseOperatorRows, parseSchemas } from "../src/editor/service";

import { BASE, FakeSocket, baseRoutes, collect, descriptor, makeFetch, ndjson, ont, settle, space, tel, wirePatch } from "./fixtures/engine-fake";

describe("the engine's documents and stream messages are read into the viewer's types, and what an older engine leaves out reads as absent", () => {
  it("rejects other protocol versions", () => expect(() => parseSpace({ ...space(), protocol: "2" })).toThrow(/protocol 2/));
  it("space graphs carry role, direction and editability", () => {
    const d = parseSpace(space());
    expect(d.graphs.map((g) => [g.id, g.role, g.direction, g.editable])).toEqual([["catalog", "catalog", "readonly", false], ["master", "master", "mixed", true]]);
  });
  it("space graphs keep their complete descriptor for activation comparisons", () => {
    const current = descriptor("master", "3");
    expect(parseSpace(space({ graphs: [{ id: "master", descriptor: current }] })).graphs[0].descriptor).toEqual(current);
  });
  it.each([
    [{ type: "patch", graph: "g", patch: {} }, "patch"], [{ type: "gap", firstSeq: "5" }, "gap"], [{ type: "draft", draft: "d1", revision: "2", ok: true, diagnostics: [] }, "draft"], [{ type: "time", logicalTime: "x", rows: "1" }, "time"],
    [{ type: "activation", catalogRevision: "11", graphs: [] }, "activation"], [{ type: "end" }, "end"], [{ type: "future" }, "other"], [null, "other"],
  ])("ws message %j is %s", (m, t) => expect(parseWsMessage(m).type).toBe(t));
  it.each<[string, unknown, number | undefined]>([["an instant", "2026-11-09T20:01:00Z", Date.parse("2026-11-09T20:01:00Z") / 1000], ["null, before the first advance", null, undefined], ["absent (an engine before 3.54)", undefined, undefined], ["not an instant", "x", undefined]])("the commit time of a patch event: %s", (_, time, want) => {
    const m = parseWsMessage({ type: "patch", graph: "g", patch: {}, time });
    expect(m.type === "patch" && m.time).toBe(want);
  });
  it("the commit times of /revisions are keyed by revision; one without a time is left out", () => {
    expect(revisionTimes([{ revision: "1", time: null }, { revision: "2", time: "2026-11-09T20:01:00Z" }, null])).toEqual({ "2": Date.parse("2026-11-09T20:01:00Z") / 1000 });
  });
  it("windows batches keep the window start as epoch seconds", () => {
    const r = batchFromWire(tel("2026-11-10T10:41:00Z", 3));
    expect(r.ok && r.batch.t).toBe(Date.parse("2026-11-10T10:41:00Z") / 1000);
    expect(batchFromWire({ ...tel("nope", 1) }).ok).toBe(false);
  });
  it("reads named graph bindings and the producing file independently of graph names", () => {
    const graphs = parseSpace({ protocol: "3", space: "s", graphs: [
      { id: "review", inputPorts: { rules: "declarations" } },
      { id: "declarations", projection: "ownerPolicy", projectionFile: "project.ownerPolicy.gkql.json" },
      { id: "legacy" },
    ] }).graphs;
    expect(graphs[0].inputPorts).toEqual({ rules: "declarations" });
    expect(graphs.find(g => g.id === graphs[0].inputPorts?.rules)?.projectionFile).toBe("project.ownerPolicy.gkql.json");
    expect(graphs[2].inputPorts).toBeUndefined();
    expect(graphs[2].projectionFile).toBeUndefined();
  });
  it.each<[string, unknown, string | undefined]>([["a caption", "Services and what they depend on.", "Services and what they depend on."], ["no description (null)", null, undefined], ["an empty one", "", undefined], ["not text", 3, undefined]])("the description of a graph in /space: %s", (_, description, want) => {
    const doc = parseSpace({ protocol: "3", space: "s", graphs: [{ id: "g", role: "projection", description }] });
    expect(doc.graphs[0].description).toBe(want);
  });
  it.each([["master", "master"], ["input", "input"], ["projection", "projection"], ["catalog", "catalog"], ["something new", "projection"]])("the role of a graph in /space: %s", (role, want) => {
    expect(parseSpace({ protocol: "3", space: "s", graphs: [{ id: "g", role }] }).graphs[0].role).toBe(want);
  });
  it("diagnostics of the engine's checker: position, element and message", () => {
    expect(parseDiagnostics([{ code: "UnknownField", severity: "error", message: "m", line: 3, column: 4, element: "d:a/b" }])).toEqual([{ code: "UnknownField", severity: "error", focus: "d:a/b", message: "m", line: 3, col: 4 }]);
    expect(parseDiagnostics(undefined)).toEqual([]);
  });
});

// The editor's additions to the protocol: references per operator in the palette, the columns after each operator from a check, the rows
// after each operator in a preview. An older engine's answers read as before.
const ofType = { name: "ofType", targets: ["EntityType"], required: true, multiplicity: "1", scope: "outputOntology", meaning: "the type of the node" };
const column = { name: "s", kind: "Entity", type: "d:sattle.infra/type:Service", unit: null, item: null, required: true, role: "data", temporality: null, period: null };
describe("the palette lists the references of each operator and node type, and an older palette has none", () => {
  it.each<[string, unknown, number]>([
    ["an entry as the engine sends it", [ofType], 1],
    ["none", [], 0],
    ["not a list", "x", 0],
    ["an entry without a name or targets is left out", [{ targets: ["X"] }, { name: "n" }], 0],
  ])("%s", (_, raw, n) => expect(parseReferences(raw).length).toBe(n));
  it.each<[string, string]>([["1", "1"], ["+", "+"], ["?", "?"], ["many", "?"]])("multiplicity %s reads as %s", (m, want) => expect(parseReferences([{ ...ofType, multiplicity: m }])[0].multiplicity).toBe(want));
  it("the top level keyed by node type is read, an older palette has none, and operators keep theirs", () => {
    const p = parsePalette({ operators: [{ kind: "Match", references: [ofType] }], references: { PatternNode: [ofType], Rule: [] } });
    expect([p.references?.PatternNode[0].name, p.references?.Rule.length, p.operators[0].references?.[0].scope]).toEqual(["ofType", 0, "outputOntology"]);
    expect(parsePalette({ operators: [] }).references).toBeUndefined();
  });
});

describe("a check answer carries the columns after each operator, and an older engine sends none", () => {
  it("a check answer carries them by projection id, in the order of the operators", () => {
    const s = parseSchemas({ "d:m/projection:p": [{ op: "d:m/projection:p/op:services", name: "services", kind: "Match", window: null, columns: [column] }, { op: "x", name: "w", kind: "Window", window: "1m", columns: [] }] })!;
    expect(s["d:m/projection:p"].map((o) => [o.name, o.window, o.columns.length])).toEqual([["services", null, 1], ["w", "1m", 0]]);
  });
  it("an older engine sends none", () => expect(parseSchemas(undefined)).toBeUndefined());
  it("a column keeps what it says and nulls what it does not", () => expect(parseColumns([{ name: "v", kind: "Decimal", unit: "ms", role: "events", temporality: "gauge", period: "1m" }])[0]).toEqual({ name: "v", kind: "Decimal", type: null, unit: "ms", item: null, required: false, role: "events", temporality: "gauge", period: "1m" }));
});

describe("a preview carries the rows after each operator as text, and an absent cell stays absent", () => {
  it("are read with their sample, counts as text and the cells as text", () => {
    const [o] = parseOperatorRows([{ op: "o", name: "services", kind: "Match", columns: [column], rows: 12, weight: "12", sample: [{ weight: "1", cells: { s: "e:1", "s.name": "web" } }], truncated: false }]);
    expect([o.rows, o.weight, o.sample[0].cells["s.name"], o.truncated, o.columns[0].type]).toEqual(["12", "12", "web", false, "d:sattle.infra/type:Service"]);
  });
  it("no list is no rows", () => expect(parseOperatorRows(undefined)).toEqual([]));
  it("an absent cell stays absent instead of becoming the text \"null\"", () => {
    const [o] = parseOperatorRows([{ op: "o", columns: ["a", "b"], rows: "1", sample: [{ weight: "1", cells: { a: null, b: "null" } }] }]);
    expect(o.sample[0].cells, "an absent value reads like the text null").toEqual({ b: "null" });
  });
  it("columns named by their names alone, as the live engine sends them in a preview, keep their names", () => {
    const [o] = parseOperatorRows([{ op: "d:acme.svc/projection:serviceDeps/op:dependsOn__edges", columns: ["source", "target", "edge"], rows: "3", sample: [] }]);
    expect(o.columns.map((c) => [c.name, c.kind, c.required])).toEqual([["source", "", true], ["target", "", true], ["edge", "", true]]);
  });
});

/** A source opened against the fake engine with one patch of history and a socket; `extra` adds or replaces routes. */
const open = async (extra: Record<string, () => { status?: number; body: unknown }> = {}) => {
  FakeSocket.instances = [];
  const log: string[] = [];
  const routes = baseRoutes({
    "GET /graphs/master/patches?after=0&to=3": () => ({ body: ndjson([wirePatch(0, 1)]) }),
    "GET /graphs/master/windows?format=batches": () => ({ body: "" }),
    ...extra,
  });
  const src = new EngineSource(BASE, { fetch: makeFetch(routes, log), WebSocket: FakeSocket as never, backoff: [1] });
  await src.open();
  const sink = collect(src, "master");
  await settle();
  return { src, ws: FakeSocket.instances[0], events: sink.events, log };
};

describe("the engine source opens a space, delivers its history and stream in order, recovers from gaps and drops, and reads lineage and references", () => {
  it("opens the space: catalog and data graphs, genesis snapshots, visible rejection for the kernel's valueKind any", async () => {
    const src = new EngineSource(BASE, { fetch: makeFetch(baseRoutes()) });
    const rejected: Rejection[] = [];
    src.onRejected((r) => rejected.push(r));
    const info = await src.open();
    expect(info.graphs.map((g) => [g.id, g.role, g.direction])).toEqual([["catalog", "catalog", "readonly"], ["master", "master", "mixed"]]);
    expect(src.catalogGraph).toBe("catalog");
    expect(rejected.map((r) => r.where)).toEqual(["ontology of catalog"]);
    expect(rejected[0].errors.join()).toContain("valueKind");
  });

  it("delivers history in order, then caught-up, and reports invalid records", async () => {
    const routes = baseRoutes({
      "GET /graphs/master/patches?after=0&to=3": () => ({ body: ndjson([wirePatch(0, 1), { nonsense: true }, wirePatch(1, 2)]) }),
      "GET /graphs/master/windows?format=batches": () => ({ body: ndjson([tel("2026-11-10T10:41:00Z", 1), tel("2026-11-10T10:42:00Z", 2), { graph: "master" }]) }),
    });
    const src = new EngineSource(BASE, { fetch: makeFetch(routes), WebSocket: FakeSocket as never });
    const rejected: Rejection[] = [];
    src.onRejected((r) => rejected.push(r));
    await src.open();
    const { events } = collect(src, "master");
    await settle();
    expect(events.map((e) => (e.type === "patch" ? `p${e.patch.to.revision}` : e.type === "windows" ? `t${e.batch.values[0]}` : e.type))).toEqual(["p1", "p2", "t1", "t2", "caught-up"]);
    expect(rejected.some((r) => r.where === "patch #2")).toBe(true);
    expect(rejected.some((r) => r.where === "line 3")).toBe(true);
    src.dispose();
  });

  it.each<[string, Record<string, () => { body: unknown }>, (number | undefined)[]]>([
    ["with /revisions (engine 3.54) each patch has its commit time", { "GET /graphs/master/revisions?after=0&to=3": () => ({ body: ndjson([{ revision: "1", time: null }, { revision: "2", time: "2026-11-09T20:01:00Z" }]) }) }, [undefined, Date.parse("2026-11-09T20:01:00Z") / 1000]],
    ["without it (an older engine) the patches come without a time", {}, [undefined, undefined]],
  ])("the history: %s", async (_, extra, want) => {
    const routes = baseRoutes({ "GET /graphs/master/patches?after=0&to=3": () => ({ body: ndjson([wirePatch(0, 1), wirePatch(1, 2)]) }), "GET /graphs/master/windows?format=batches": () => ({ body: "" }), ...extra });
    const src = new EngineSource(BASE, { fetch: makeFetch(routes), WebSocket: FakeSocket as never });
    await src.open();
    const { events } = collect(src, "master");
    await settle();
    expect(events.flatMap((e) => (e.type === "patch" ? [e.time] : []))).toEqual(want);
    src.dispose();
  });

  it("starts the history at the first retained snapshot and applies the next patch", async () => {
    const retained = { descriptor: descriptor("master", "2"), extent: { entities: [], relationships: [] } };
    const { src, events } = await open({
      "GET /graphs/master/snapshot?revision=0&references=false": () => ({ status: 410, body: { error: { code: "Gap", lastAvailable: "2" } } }),
      "GET /graphs/master/snapshot?revision=2&references=false": () => ({ body: retained }),
      "GET /graphs/master/snapshot?references=false": () => ({ body: { ...retained, descriptor: descriptor("master", "3") } }),
      "GET /graphs/master/patches?after=2&to=3": () => ({ body: ndjson([wirePatch(2, 3)]) }),
    });
    try {
      expect((await src.snapshot("master")).version.revision).toBe("2");
      expect(events.flatMap(e => e.type === "patch" ? [e.patch.to.revision] : [])).toEqual(["3"]);
    } finally { src.dispose(); }
  });

  it("subscribes over the socket after the last revision, ignores duplicates, fills a skipped revision over HTTP, stamps live patches with logical time", async () => {
    FakeSocket.instances = [];
    const log: string[] = [];
    let after1: string | null = null;
    const routes = baseRoutes({
      "GET /graphs/master/patches?after=0&to=3": () => ({ body: ndjson([wirePatch(0, 1)]) }),
      "GET /graphs/master/patches?after=1": () => { after1 = "asked"; return { body: ndjson([wirePatch(1, 2), wirePatch(2, 3)]) }; },
      "GET /graphs/master/windows?format=batches": () => ({ body: "" }),
    });
    const src = new EngineSource(BASE, { fetch: makeFetch(routes, log), WebSocket: FakeSocket as never });
    await src.open();
    const { events } = collect(src, "master");
    await settle();
    const ws = FakeSocket.instances[0];
    expect(JSON.parse(ws.sent[0])).toEqual({ op: "subscribe", graphs: ["master"], drafts: false, after: "7" }); // only subscribed graphs, resumed after the sequence number of the space document
    ws.push({ type: "time", logicalTime: "2026-11-10T10:45:00Z", rows: "9" });
    ws.push({ type: "patch", graph: "master", patch: wirePatch(0, 1) });   // duplicate of history
    ws.push({ type: "patch", graph: "master", patch: wirePatch(2, 3) });   // skipped revision 2
    await settle();
    const revs = events.flatMap((e) => (e.type === "patch" ? [e.patch.to.revision] : []));
    expect(revs).toEqual(["1", "2", "3"]);
    expect(after1).toBe("asked");
    expect(src.connection.status.gapsFilled).toBe(1);
    ws.push({ type: "patch", graph: "master", patch: wirePatch(3, 4) });
    await settle();
    const last = events.filter((e) => e.type === "patch").pop() as Extract<StreamEvent, { type: "patch" }>;
    expect(last.patch.to.revision).toBe("4");
    expect(last.time).toBe(Date.parse("2026-11-10T10:45:00Z") / 1000);
    src.dispose();
  });

  it("reconnects with backoff and resumes after the last sequence number", async () => {
    FakeSocket.instances = [];
    const routes = baseRoutes({
      "GET /graphs/master/patches?after=0&to=3": () => ({ body: ndjson([wirePatch(0, 1)]) }),
      "GET /graphs/master/patches?after=1": () => ({ body: ndjson([wirePatch(1, 2)]) }),
      "GET /graphs/master/windows?format=batches": () => ({ body: "" }),
      "GET /graphs/master/windows": () => ({ body: "" }), // the catch-up after the reconnect reads from the last window
    });
    const src = new EngineSource(BASE, { fetch: makeFetch(routes), WebSocket: FakeSocket as never, backoff: [1] });
    await src.open();
    const { events } = collect(src, "master");
    await settle();
    expect(src.connection.status.state).toBe("live");
    FakeSocket.instances[0].push({ type: "windows", graph: "master", seq: "12", batch: tel("2026-11-10T10:41:00Z", 5) });
    FakeSocket.instances[0].close();
    await settle(30);
    expect(FakeSocket.instances.length).toBe(2);
    expect(src.connection.status.reconnects).toBe(1);
    expect(src.connection.status.state).toBe("live");
    expect(JSON.parse(FakeSocket.instances[1].sent[0]).after).toBe("12");
    expect(events.flatMap((e) => (e.type === "patch" ? [e.patch.to.revision] : []))).toEqual(["1", "2"]); // read over HTTP after the reconnect
    src.dispose();
  });

  it("a definition activation resets windows and reads it again; a history gap asks for a resync; end is forwarded", async () => {
    FakeSocket.instances = [];
    let reads = 0;
    const routes = baseRoutes({
      "GET /graphs/master/patches?after=0&to=3": () => ({ body: "" }),
      "GET /graphs/master/patches?after=0": () => ({ body: "" }),
      "GET /graphs/master/windows?format=batches": () => { reads++; return { body: ndjson([tel("2026-11-10T10:41:00Z", reads)]) }; },
    });
    const src = new EngineSource(BASE, { fetch: makeFetch(routes), WebSocket: FakeSocket as never });
    await src.open();
    const { events } = collect(src, "master");
    await settle();
    const ws = FakeSocket.instances[0];
    ws.push({ type: "activation", catalogRevision: "11", graphs: [{ id: "master", from: "1", to: "2" }] });
    await settle();
    expect(events.some((e) => e.type === "windows-reset")).toBe(true);
    expect(events.filter((e) => e.type === "windows").length).toBe(2);
    ws.push({ type: "gap", firstSeq: "5" });
    ws.push({ type: "end" });
    await settle();
    expect(events.some((e) => e.type === "resync")).toBe(true);
    expect(events.some((e) => e.type === "end")).toBe(true);
    expect(src.connection.status.state).toBe("ended");
    src.dispose();
  });

  it("an activation that brings a graph the space did not have asks for a reload", async () => {
    FakeSocket.instances = [];
    let current = space();
    const src = new EngineSource(BASE, { fetch: makeFetch(baseRoutes({
      "GET /space": () => ({ body: current }),
      "GET /graphs/master/patches?after=0&to=3": () => ({ body: "" }),
      "GET /graphs/master/windows?format=batches": () => ({ body: "" }),
    })), WebSocket: FakeSocket as never });
    await src.open();
    const { events } = collect(src, "master");
    await settle();
    current = space({ graphs: [...space().graphs, { id: "newGraph", role: "projection", head: "0", ontology: "acme.ops", inputs: [], direction: "forward", editable: false }] });
    FakeSocket.instances[0].push({ type: "activation", catalogRevision: "11", graphs: [{ id: "master", from: "3", to: "3" }, { id: "newGraph", from: "0", to: "1" }] });
    await settle();
    expect(events.some((e) => e.type === "resync")).toBe(true);
    expect(events.filter((e) => e.type === "windows-reset").length).toBe(0);
    src.dispose();
  });

  it("an activation with no state diffs reloads when the complete space membership changes and ends the old connection", async () => {
    FakeSocket.instances = [];
    let current = space();
    const log: string[] = [];
    const routes = baseRoutes({
      "GET /space": () => ({ body: current }),
      "GET /graphs/catalog/patches?after=0&to=10": () => ({ body: "" }),
      "GET /graphs/master/patches?after=0&to=3": () => ({ body: "" }),
      "GET /graphs/master/patches?after=0": () => ({ body: "" }),
      "GET /graphs/master/windows?format=batches": () => ({ body: "" }),
    });
    const src = new EngineSource(BASE, { fetch: makeFetch(routes, log), WebSocket: FakeSocket as never });
    await src.open();
    const master = collect(src, "master");
    const catalog = collect(src, "catalog");
    await settle();
    const spaceReads = log.filter((entry) => entry === "GET /space").length;
    current = space({ graphs: [space().graphs[0], { id: "empty", role: "projection", head: "0", ontology: "acme.ops", inputs: [], direction: "mixed", editable: true }] });
    FakeSocket.instances[0].push({ type: "activation", catalogRevision: "11", graphs: [] });
    await settle(40);
    expect([...master.events, ...catalog.events].filter((e) => e.type === "resync")).toHaveLength(1);
    expect(log.filter((entry) => entry === "GET /space").length).toBe(spaceReads + 1);
    expect(FakeSocket.instances[0].closed, "the old socket still subscribes to the removed graph").toBe(true);
    expect(src.connection.status.state, "the closed source still reports a live connection").not.toBe("live");
    src.dispose();
  });

  it("an activation during initial multi-graph history still emits caught-up after the replacement read", async () => {
    FakeSocket.instances = [];
    let release!: () => void;
    const holdInitialMaster = new Promise<void>((resolve) => { release = resolve; });
    const routes = baseRoutes({
      "GET /graphs/catalog/patches?after=0&to=10": () => ({ body: "" }),
      "GET /graphs/catalog/patches?after=0": () => ({ body: "" }),
      "GET /graphs/master/patches?after=0": () => ({ body: "" }),
      "GET /graphs/master/windows?format=batches": () => ({ body: "" }),
    });
    const baseFetch = makeFetch(routes);
    const fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      if (url.pathname === "/graphs/master/patches" && url.search === "?after=0&to=3") await holdInitialMaster;
      return baseFetch(input, init);
    }) as typeof globalThis.fetch;
    const src = new EngineSource(BASE, { fetch, WebSocket: FakeSocket as never });
    await src.open();
    const master = collect(src, "master");
    collect(src, "catalog");
    await settle(30);
    expect(FakeSocket.instances).toHaveLength(1);

    FakeSocket.instances[0].push({ type: "activation", catalogRevision: "11", graphs: [] });
    await settle(50);
    expect(master.events.filter((e) => e.type === "caught-up")).toHaveLength(1);

    release();
    await settle();
    src.dispose();
  });

  it("an authoritative activation invalidates a patch catch-up started before /space completed", async () => {
    FakeSocket.instances = [];
    let releaseSpace!: () => void;
    let releaseEarlyRead!: () => void;
    let activation = false;
    let catchUpReads = 0;
    let activationWindows = 0;
    const holdSpace = new Promise<void>((resolve) => { releaseSpace = resolve; });
    const holdEarlyRead = new Promise<void>((resolve) => { releaseEarlyRead = resolve; });
    const routes = baseRoutes({
      "GET /graphs/master/patches?after=0&to=3": () => ({ body: ndjson([wirePatch(0, 1)]) }),
      "GET /graphs/master/windows?format=batches": () => ({ body: "" }),
    });
    const baseFetch = makeFetch(routes);
    const fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      if (activation && url.pathname === "/space" && url.search === "") await holdSpace;
      if (activation && url.pathname === "/graphs/master/patches" && url.search === "?after=1") {
        catchUpReads++;
        if (catchUpReads === 1) {
          await holdEarlyRead;
          return new Response(ndjson([wirePatch(1, 2)]));
        }
        return new Response(ndjson([wirePatch(1, 2), wirePatch(2, 3)]));
      }
      if (activation && url.pathname === "/graphs/master/windows" && url.search.startsWith("?format=batches")) {
        activationWindows++;
        return new Response(ndjson([tel("2026-11-10T10:41:00Z", activationWindows === 1 ? 2 : 9)]));
      }
      return baseFetch(input, init);
    }) as typeof globalThis.fetch;
    const src = new EngineSource(BASE, { fetch, WebSocket: FakeSocket as never });
    await src.open();
    const { events } = collect(src, "master");
    await settle();
    const ws = FakeSocket.instances[0];

    activation = true;
    ws.push({ type: "activation", catalogRevision: "11", graphs: [] });
    ws.push({ type: "patch", graph: "master", patch: wirePatch(2, 3) });
    await settle(30);
    expect(catchUpReads).toBe(1);

    releaseSpace();
    await settle(30);
    expect(catchUpReads).toBe(2);
    expect(events.flatMap((e) => e.type === "windows" ? [e.batch.values[0]] : [])).toEqual([2]);
    releaseEarlyRead();
    await settle(30);

    expect(activationWindows).toBe(1);
    expect(events.flatMap((e) => e.type === "patch" ? [e.patch.to.revision] : [])).toEqual(["1", "2", "3"]);
    expect(events.flatMap((e) => e.type === "windows" ? [e.batch.values[0]] : []), "both the pre-authoritative and authoritative catch-up responses were accepted").toEqual([2]);
    src.dispose();
  });

  it("a membership resync reaches an active sink after the first historical subscriber left", async () => {
    FakeSocket.instances = [];
    let current = space();
    const src = new EngineSource(BASE, {
      fetch: makeFetch(baseRoutes({
        "GET /space": () => ({ body: current }),
        "GET /graphs/catalog/patches?after=0&to=10": () => ({ body: "" }),
        "GET /graphs/master/patches?after=0&to=3": () => ({ body: "" }),
        "GET /graphs/master/windows?format=batches": () => ({ body: "" }),
      })),
      WebSocket: FakeSocket as never,
    });
    await src.open();
    collect(src, "catalog").off();
    const active = collect(src, "master");
    await settle();
    expect(FakeSocket.instances).toHaveLength(1);

    current = space({ graphs: [space().graphs[0], { id: "empty", role: "projection", head: "0", ontology: "acme.ops", inputs: [], direction: "forward", editable: false }] });
    FakeSocket.instances[0].push({ type: "activation", catalogRevision: "11", graphs: [] });
    await settle(40);
    expect(active.events.filter((e) => e.type === "resync")).toHaveLength(1);
    src.dispose();
  });

  it("a membership resync while no sink listens reaches the next subscriber", async () => {
    FakeSocket.instances = [];
    let current = space();
    const src = new EngineSource(BASE, {
      fetch: makeFetch(baseRoutes({
        "GET /space": () => ({ body: current }),
        "GET /graphs/catalog/patches?after=0&to=10": () => ({ body: "" }),
        "GET /graphs/master/patches?after=0&to=3": () => ({ body: "" }),
        "GET /graphs/master/windows?format=batches": () => ({ body: "" }),
      })),
      WebSocket: FakeSocket as never,
    });
    await src.open();
    const first = collect(src, "master");
    await settle();
    expect(FakeSocket.instances).toHaveLength(1);
    first.off();

    current = space({ graphs: [space().graphs[0], { id: "empty", role: "projection", head: "0", ontology: "acme.ops", inputs: [], direction: "forward", editable: false }] });
    FakeSocket.instances[0].push({ type: "activation", catalogRevision: "11", graphs: [] });
    await settle(40);
    expect(src.status.state).toBe("ended");

    const next = collect(src, "catalog");
    expect(next.events.filter((e) => e.type === "resync")).toHaveLength(1);
    expect(collect(src, "catalog").events.filter((e) => e.type === "resync"), "a resync is delivered once").toHaveLength(0);
    src.dispose();
  });

  it("an activation whose authoritative space read transiently fails resyncs and closes the stale socket", async () => {
    FakeSocket.instances = [];
    let activationFailure = false;
    let spaceReads = 0;
    const routes = baseRoutes({
      "GET /space": () => {
        spaceReads++;
        if (activationFailure) {
          activationFailure = false;
          return { status: 503, body: { error: { code: "Temporary" } } };
        }
        return { body: space() };
      },
      "GET /graphs/catalog/patches?after=0&to=10": () => ({ body: "" }),
      "GET /graphs/master/patches?after=0&to=3": () => ({ body: "" }),
      "GET /graphs/master/windows?format=batches": () => ({ body: "" }),
    });
    const src = new EngineSource(BASE, { fetch: makeFetch(routes), WebSocket: FakeSocket as never });
    await src.open();
    const master = collect(src, "master");
    const catalog = collect(src, "catalog");
    await settle();
    const ws = FakeSocket.instances[0];
    expect(src.connection.status.state).toBe("live");

    activationFailure = true;
    ws.push({ type: "activation", catalogRevision: "11", graphs: [] });
    await settle(40);

    expect([...master.events, ...catalog.events].filter((e) => e.type === "resync")).toHaveLength(1);
    expect(ws.closed, "the stale socket remained open after the authoritative read failed").toBe(true);
    expect(src.connection.status.state, "the source still reports stale metadata as live").not.toBe("live");
    expect(spaceReads).toBe(2);
    src.dispose();
  });

  it("an activation whose retained ontology read transiently fails also resyncs and closes the stale socket", async () => {
    FakeSocket.instances = [];
    let activationFailure = false;
    const routes = baseRoutes({
      "GET /graphs/master/ontology": () => {
        if (activationFailure) {
          activationFailure = false;
          return { status: 503, body: { error: { code: "Temporary" } } };
        }
        return { body: ont("acme.ops") };
      },
      "GET /graphs/catalog/patches?after=0&to=10": () => ({ body: "" }),
      "GET /graphs/master/patches?after=0&to=3": () => ({ body: "" }),
      "GET /graphs/master/windows?format=batches": () => ({ body: "" }),
    });
    const src = new EngineSource(BASE, { fetch: makeFetch(routes), WebSocket: FakeSocket as never });
    await src.open();
    const master = collect(src, "master");
    const catalog = collect(src, "catalog");
    await settle();
    const ws = FakeSocket.instances[0];

    activationFailure = true;
    ws.push({ type: "activation", catalogRevision: "11", graphs: [] });
    await settle(40);

    expect([...master.events, ...catalog.events].filter((e) => e.type === "resync")).toHaveLength(1);
    expect(ws.closed).toBe(true);
    expect(src.connection.status.state).not.toBe("live");
    src.dispose();
  });

  it("a revised window, older than the newest, reaches the sinks with its new values", async () => {
    const { src, ws, events } = await open();
    ws.push({ type: "windows", graph: "master", batch: tel("2026-11-10T10:42:00Z", 2) });
    ws.push({ type: "windows", graph: "master", batch: tel("2026-11-10T10:41:00Z", 9) }); // window 10:41 revised after 10:42 was seen
    await settle();
    const values = events.flatMap((e) => (e.type === "windows" ? [e.batch.values[0]] : []));
    expect(values, "the user keeps the old value of 10:41 until a reload").toEqual([2, 9]);
    src.dispose();
  });

  it("a gap fill that fails says the connection is not live", async () => {
    const { src, ws } = await open({ "GET /graphs/master/patches?after=1": () => ({ status: 500, body: { error: { code: "Internal" } } }) });
    ws.push({ type: "patch", graph: "master", patch: wirePatch(2, 3) });  // revision 2 was skipped: the fill asks for it and fails
    await settle(40);
    expect(src.connection.status.state, "nothing is delivered any more, the status still says live").not.toBe("live");
    src.dispose();
  });

  it("a successful activation catch-up restores live after a prior catch-up failure", async () => {
    FakeSocket.instances = [];
    let catchUps = 0;
    const routes = baseRoutes({
      "GET /graphs/master/patches?after=0&to=3": () => ({ body: ndjson([wirePatch(0, 1)]) }),
      "GET /graphs/master/patches?after=1": () => {
        catchUps++;
        return catchUps === 1
          ? { status: 500, body: { error: { code: "Temporary" } } }
          : { body: ndjson([wirePatch(1, 2), wirePatch(2, 3)]) };
      },
      "GET /graphs/master/windows?format=batches": () => ({ body: "" }),
    });
    const src = new EngineSource(BASE, { fetch: makeFetch(routes), WebSocket: FakeSocket as never, backoff: [10_000] });
    await src.open();
    const { events } = collect(src, "master");
    await settle();
    const ws = FakeSocket.instances[0];
    expect(src.connection.status.state).toBe("live");

    ws.push({ type: "patch", graph: "master", patch: wirePatch(2, 3) });
    await settle(30);
    expect(catchUps).toBe(1);
    expect(src.connection.status.state).toBe("reconnecting");

    ws.push({ type: "activation", catalogRevision: "11", graphs: [{ id: "master" }] });
    await settle(50);
    expect(events.flatMap((e) => e.type === "patch" ? [e.patch.to.revision] : [])).toEqual(["1", "2", "3"]);
    expect(src.connection.status.state, "the authoritative catch-up completed, but the public status stayed reconnecting").toBe("live");
    src.dispose();
  });

  it("an activation refreshes both the ontology and the rule bindings for existing graphs", async () => {
    let binding = "first";
    const { src, ws, log, events } = await open({
      "GET /graphs/master/patches?after=1": () => ({ body: "" }),
      "GET /space": () => ({ body: space({ graphs: space().graphs.map(g => g.id === "master"
        ? { ...g, inputs: [binding], inputPorts: { rules: binding }, projectionFile: binding + ".gkql.json" } : g) }) }),
    });
    const before = log.filter((l) => l.includes("/graphs/master/ontology")).length;
    expect((await src.open()).graphs.find(g => g.id === "master")?.inputPorts).toEqual({ rules: "first" });
    binding = "second";
    ws.push({ type: "activation", catalogRevision: "11", graphs: [{ id: "master" }] });
    await settle(40);
    expect(log.filter((l) => l.includes("/graphs/master/ontology")).length, "a definition edit can change the ontology and its roles").toBeGreaterThan(before);
    expect(events).toContainEqual(expect.objectContaining({ type: "meta", meta: expect.objectContaining({
      inputs: ["second"], inputPorts: { rules: "second" }, projectionFile: "second.gkql.json",
    }) }));
    expect((await src.open()).graphs.find(g => g.id === "master")?.inputPorts).toEqual({ rules: "second" });
    src.dispose();
  });

  it("a metadata-only activation publishes complete retained GraphInfo once and does not repeat unchanged metadata", async () => {
    FakeSocket.instances = [];
    let current = space();
    let ontology: unknown = ont("acme.ops");
    const log: string[] = [];
    const routes = baseRoutes({
      "GET /space": () => ({ body: current }),
      "GET /graphs/master/ontology": () => ({ body: ontology }),
      "GET /graphs/master/patches?after=0&to=3": () => ({ body: "" }),
      "GET /graphs/master/patches?after=0": () => ({ body: "" }),
      "GET /graphs/master/windows?format=batches": () => ({ body: "" }),
    });
    const src = new EngineSource(BASE, { fetch: makeFetch(routes, log), WebSocket: FakeSocket as never });
    await src.open();
    const { events } = collect(src, "master");
    await settle();
    const spaceReads = log.filter((entry) => entry === "GET /space").length;

    current = space({ catalogRevision: "11", graphs: space().graphs.map((g) => g.id === "master" ? {
      ...g, role: "input", head: "9", ontology: "acme.next", inputs: ["catalog"], direction: "readonly", editable: false,
      projection: "renamed", inputPorts: { rules: "catalog" }, projectionFile: "renamed.gkql.json",
      description: "Retained graph metadata", document: true, descriptor: descriptor("master", "9"),
    } : g) });
    ontology = {
      ...ont("acme.next"),
      properties: [{ ...ont("acme.next").properties[0], presentation: [{ value: { kind: "text", value: "Ready" }, role: "ok" }] }],
    };
    FakeSocket.instances[0].push({ type: "activation", catalogRevision: "11", graphs: [] });
    await settle(50);

    const metas = events.filter((e): e is Extract<StreamEvent, { type: "meta" }> => e.type === "meta");
    expect(metas).toHaveLength(1);
    expect(metas[0].meta).toMatchObject({
      role: "input",
      descriptor: { version: { revision: { value: "9" } } },
      ontology: { reference: { id: "acme.next" } },
      presentation: [{ property: "name", roles: { Ready: "ok" } }],
      inputs: ["catalog"],
      inputPorts: { rules: "catalog" },
      projectionName: "renamed",
      projectionFile: "renamed.gkql.json",
      direction: "readonly",
      editable: false,
      description: "Retained graph metadata",
      document: true,
    });
    expect((await src.open()).graphs.find((g) => g.id === "master")).toMatchObject(metas[0].meta);
    expect(events.filter((e) => e.type === "resync")).toHaveLength(0);
    expect(log.filter((entry) => entry === "GET /space").length).toBe(spaceReads + 1);

    FakeSocket.instances[0].push({ type: "activation", catalogRevision: "12", graphs: [] });
    await settle(50);
    expect(events.filter((e) => e.type === "meta")).toHaveLength(1);
    expect(events.filter((e) => e.type === "resync")).toHaveLength(0);
    expect(log.filter((entry) => entry === "GET /space").length).toBe(spaceReads + 2);
    src.dispose();
  });

  it("the catalog graph is read without windows", async () => {
    FakeSocket.instances = [];
    const log: string[] = [];
    const src = new EngineSource(BASE, { fetch: makeFetch(baseRoutes({ "GET /graphs/catalog/patches?after=0&to=10": () => ({ body: "" }) }), log), WebSocket: FakeSocket as never });
    await src.open();
    collect(src, "catalog");
    await settle();
    expect(log.some((l) => l.includes("/graphs/catalog/windows"))).toBe(false);
    expect(JSON.parse(FakeSocket.instances[0].sent[0]).graphs).toEqual(["catalog"]);
    src.dispose();
  });

  it("definitions: lists modules with their text", async () => {
    const routes = baseRoutes({
      "GET /definitions": () => ({ body: [{ name: "acme.svc", version: "1.0.0", digest: "sha256:a", revision: "9" }] }),
      "GET /definitions/acme.svc": () => ({ body: "module acme.svc @ 1.0.0;" }),
    });
    const src = new EngineSource(BASE, { fetch: makeFetch(routes) });
    const d = src.definitions;
    expect(await d.modules()).toEqual([{ module: "acme.svc", version: "1.0.0", digest: "sha256:a", revision: "9", text: "module acme.svc @ 1.0.0;" }]);
  });

  it("lineage maps the engine record, and 404 is no lineage", async () => {
    const rec = { graph: "serviceTree", element: "r:1", kind: "relationship", projection: "serviceDeps", sink: "emit.4", rule: null, direction: "forward", operators: ["a", "b"], sources: [{ graph: "master", element: "e:2", kind: "entity", role: "s" }], sourceCount: "1", complete: true, groupKey: null };
    const src = new EngineSource(BASE, { fetch: makeFetch({ "GET /graphs/serviceTree/lineage?element=r%3A1&limit=500": () => ({ body: rec }), "GET /graphs/serviceTree/lineage?element=r%3A9&limit=500": () => ({ status: 404, body: { error: { code: "UnknownElement" } } }) }) });
    expect((await src.lineage("serviceTree", "r:1"))!.sources[0]).toEqual({ graph: "master", element: "e:2", kind: "entity", role: "s" });
    expect(await src.lineage("serviceTree", "r:9")).toBeNull();
  });

  it("a lifted edge's lineage is read page by page until the cursor ends", async () => {
    const rec = (sources: unknown[], next: string | null) => ({ graph: "capabilities", element: "r:L", kind: "relationship", projection: "capabilityView", sink: "lifted.1", rule: "lifted", direction: "readonly", operators: [], sources, sourceCount: "3", contributions: "3", complete: true, groupKey: null, next });
    const log: string[] = [];
    const src = new EngineSource(BASE, { fetch: makeFetch({
      "GET /graphs/capabilities/lineage?element=r%3AL&limit=500": () => ({ body: rec([{ graph: "serviceTree", element: "r:1", kind: "relationship", role: "d" }], "c1") }),
      "GET /graphs/capabilities/lineage?element=r%3AL&limit=500&after=c1": () => ({ body: rec([{ graph: "master", element: "e:2", kind: "entity", role: "sa" }, { graph: "master", element: "e:3", kind: "entity", role: "sb" }], null) }),
    }, log) });
    const l = (await src.lineage("capabilities", "r:L"))!;
    expect([l.sources.map((x) => x.element), l.contributions, l.next, log.length]).toEqual([["r:1", "e:2", "e:3"], "3", null, 2]);
  });

  it("reverse lineage lists what an element is part of, over pages, and 404 is nothing", async () => {
    const rev = (partOf: unknown[], next: string | null) => ({ graph: "master", element: "e:1", kind: "entity", partOf, count: "2", next, incompleteIn: ["health"] });
    const part = (g: string, e: string) => ({ graph: g, element: e, kind: "entity", role: "r", sink: "emit.1", rule: null });
    const src = new EngineSource(BASE, { fetch: makeFetch({
      "GET /graphs/master/lineage/reverse?element=e%3A1&limit=500": () => ({ body: rev([part("serviceTree", "e:a")], "n1") }),
      "GET /graphs/master/lineage/reverse?element=e%3A1&limit=500&after=n1": () => ({ body: rev([part("capabilities", "e:b")], null) }),
      "GET /graphs/master/lineage/reverse?element=e%3A9&limit=500": () => ({ status: 404, body: { error: { code: "UnknownElement" } } }),
    }) });
    const r = (await src.reverseLineage("master", "e:1"))!;
    expect([r.partOf.map((p) => `${p.graph}:${p.element}`), r.incompleteIn, r.next]).toEqual([["serviceTree:e:a", "capabilities:e:b"], ["health"], null]);
    expect(await src.reverseLineage("master", "e:9")).toBeNull();
  });

  describe.each(["forward", "reverse", "references"] as const)("the %s pages refer to one selection", direction => {
    const references = direction === "references";
    const limit = references ? 1000 : 500;
    const cuts = [{ cut: "3", logicalTime: null, rows: "1", lateRows: "0", partialWindows: [], revisions: { master: "1" } }];
    const routes = makeFetch(baseRoutes({
      "GET /space": () => ({ body: space({ run: "same" }) }),
      "GET /evidence": () => ({ body: { run: "same", cuts, complete: cuts.length === 1, incompleteCapture: cuts.length > 1 } }),
    }));
    it.each(["none", "large", "http", "different cut", "short", "repeat"])("reads all the pages or rejects the result (%s)", async fault => {
      const count = fault === "large" ? limit * (references ? 100 : 20) + 1 : limit + 1;
      let calls = 0;
      const urls: URL[] = [];
      const src = new EngineSource(BASE, { fetch: async url => {
        const path = new URL(String(url));
        if (!/lineage|references/.test(path.pathname)) return routes(url);
        urls.push(path);
        const start = calls++ * limit;
        if (start > 0 && fault === "http") return new Response(null, { status: 500 });
        const next = start + limit < count ? String(start + limit) : null;
        const size = start && fault === "short" ? 0 : Math.min(limit, count - start);
        const items = Array.from({ length: size }, (_, i) => {
          const index = i + start;
          const tied = index === limit && (!references || fault === "repeat");
          const element = "e:" + String(tied ? index - 1 : index).padStart(6, "0");
          return references ? { id: element, state: "absent" } :
            { element, graph: tied && fault !== "repeat" ? "mirror" : "master", role: "i", kind: "entity" };
        });
        const wrong = start && fault === "different cut";
        const page = { graph: "master", element: "e:item", run: "same", cut: wrong ? "4" : "3", revision: "1", next };
        return Response.json({ ...page, ...(references ? { references: items, count: String(count) } :
          direction === "forward" ? { sources: items, sourceCount: String(count), complete: true } : { partOf: items, count: String(count) }) });
      } });
      try {
        await src.open();
        const request = references ? src.references("master", "1", "3") : direction === "forward"
          ? src.lineage("master", "e:item", "3").then(l => l?.sources)
          : src.reverseLineage("master", "e:item", "3").then(l => l?.partOf);
        if (fault === "none" || fault === "large") {
          const items = await request;
          expect(items).toHaveLength(count);
          if (!references) expect(items!.slice(limit - 1, limit + 1).map(x => x.graph)).toEqual(["master", "mirror"]);
        } else await expect(request, fault).rejects.toThrow();
        expect(calls).toBe(Math.ceil(count / limit));
        for (const [i, url] of urls.entries()) {
          expect(url.searchParams.get("run")).toBe("same");
          expect(url.searchParams.get("cut")).toBe("3");
          expect(url.searchParams.get(references ? "revision" : "cut")).toBe(references ? "1" : "3");
          expect(url.searchParams.get("after")).toBe(i === 0 ? null : String(i * limit));
        }
      } finally { src.dispose(); }
    });
  });

  it("reloads a different run before the next patch even if the sequence number is the same", async () => {
    const { src, ws, events } = await open({
      "GET /space": () => ({ body: space({ run: "old" }) }),
      "GET /evidence": () => ({ body: { run: "old", cuts: [] } }),
    });
    try {
      ws.push({ type: "hello", space: space({ run: "old" }) });
      ws.close();
      await vi.waitFor(() => expect(FakeSocket.instances).toHaveLength(2));
      const peer = FakeSocket.instances[1];
      peer.push({ type: "hello", space: space({ run: "new" }) });
      peer.push({ type: "patch", graph: "master", seq: "8", patch: wirePatch(1, 2) });
      expect(events.filter(e => e.type === "resync")).toHaveLength(1);
      expect(events.filter(e => e.type === "patch")).toHaveLength(1);
      expect(JSON.parse(peer.sent[0])).toMatchObject({ run: "old", after: "7" });
    } finally { src.dispose(); }
  });

  it("updates a gap without a patch, including a missed cut at reconnect", async () => {
    const first = { cut: "1", logicalTime: "2026-11-25T09:59:00Z", rows: "1", lateRows: "0", partialWindows: [], revisions: { master: "1" } };
    const loss = { ...first, cut: "2", partialWindows: [{ graph: "master", windowStart: "2026-11-25T09:39:00Z", reason: "sourceLoss", count: "1" }] };
    const next = { ...loss, cut: "3", logicalTime: "2026-11-25T10:01:00Z" };
    const cuts: EvidenceCut[] = [first];
    const { src, ws, events } = await open({
      "GET /space": () => ({ body: space({ run: "same" }) }),
      "GET /evidence": () => ({ body: { run: "same", cuts, complete: cuts.length === 1, incompleteCapture: cuts.length > 1 } }),
      "GET /graphs/master/patches?after=1": () => ({ body: "" }),
    });
    try {
      ws.push({ type: "hello", space: space({ run: "same" }) });
      ws.push({ type: "evidence", run: "same", evidence: loss });
      expect(src.evidence).toEqual([first, loss]);
      ws.close();
      cuts.push(loss, next);
      await vi.waitFor(() => expect(FakeSocket.instances).toHaveLength(2));
      FakeSocket.instances[1].push({ type: "hello", space: space({ run: "same" }) });
      await vi.waitFor(() => expect(src.evidence).toEqual(cuts));
      expect(src.incompleteCapture).toBe(true);
      expect(src.evidenceComplete).toBe(false);
      expect(events.filter(e => e.type === "patch")).toHaveLength(1);
      expect(events.some(e => e.type === "evidence")).toBe(true);
    } finally { src.dispose(); }
  });

  it("references are read alone from the references route, page by page", async () => {
    const entry = (id: unknown, over: object = {}) => ({ id, state: "absent", graph: null, entityType: "AzureResource", identity: { domain: "azure", key: { resourceId: "/subscriptions/s/x" } }, uses: [{ relationshipType: "Concerns", end: "target", count: 4 }], ...over });
    const log: string[] = [];
    const src = new EngineSource(BASE, { fetch: makeFetch({
      "GET /graphs/master/references?limit=1000": () => ({ body: { graph: "master", references: [entry({ value: "e:x" }), { nonsense: true }], count: 3, next: "e:x" } }),
      "GET /graphs/master/references?limit=1000&after=e%3Ax": () => ({ body: { graph: "master", references: [entry("e:y", { state: "inOtherGraph", graph: "master", identity: null, uses: [] })], count: 3, next: null } }),
    }, log) });
    expect((await src.references("master")).map((r) => [r.id, r.state, r.graph, r.identity?.key.resourceId])).toEqual([["e:x", "absent", null, "/subscriptions/s/x"], ["e:y", "inOtherGraph", "master", undefined]]);
    expect(log.some((l) => l.includes("snapshot"))).toBe(false);
  });

  it.each([
    ["a retraction next to values", { ids: ["a"], values: [1], removed: ["b"] }, { ids: ["a"], removed: ["b"] }],
    ["a retraction alone, with empty ids and values", { ids: [], values: [], removed: ["b", "c"] }, { ids: [], removed: ["b", "c"] }],
    ["no retraction", { ids: ["a"], values: [1] }, { ids: ["a"], removed: undefined }],
  ])("a windows batch with %s", (_, body, want) => {
    const r = batchFromWire({ graph: "g", windowStart: "2026-01-01T00:00:00Z", target: "node", property: "cpu", tick: 3, ...body });
    expect(r.ok && { ids: r.batch.ids, removed: r.batch.removed }).toEqual(want);
  });
  it("a retraction that is not a list of ids is refused", () => expect(batchFromWire({ graph: "g", windowStart: "2026-01-01T00:00:00Z", target: "node", property: "cpu", ids: [], values: [], removed: [1] })).toMatchObject({ ok: false }));
  it.each([
    ["a meter of 3.67", { meters: [{ id: "value", target: "node", min: 0, max: 5 }] }],
    ["a warning level and thresholds of an engine before 3.67", { meters: [{ id: "value", target: "node", warn: 4, min: 0, max: 5 }], thresholds: [{ graph: "g", above: 4 }] }],
  ])("%s gives no warning level: the engine declares none, the viewer sets it", (_, body) => {
    expect(parseMeters(body).meters[0]).toEqual({ id: "value", target: "node", label: "value", unit: "", min: 0, max: 5, scale: "linear", auto: true });
  });
});
