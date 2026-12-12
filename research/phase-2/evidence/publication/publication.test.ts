// Captured in-process from 69ddfcd SpaceHost by Program.cs. No network or browser.
import { expect, it, vi } from "vitest";
import { EngineSource } from "../src/source/engine";
import { BASE, FakeSocket, collect, makeFetch, ndjson } from "./fixtures/engine-fake";
import data from "../../pages.json";

it("combines lineage pages from two cuts into a complete set of the expected size that never existed", async () => {
  const calls: URL[] = [];
  const src = new EngineSource(BASE, {
    fetch: async url => {
      calls.push(new URL(String(url)));
      return Response.json(calls.length === 1 ? data.page1 : data.page2);
    },
  });
  const line = await src.lineage("rolled", data.page1.element);
  expect(calls.map(u => u.searchParams.get("limit"))).toEqual(["500","500"]);
  expect(calls.map(u => u.searchParams.get("after"))).toEqual([null,data.page1.next]);
  expect(line).toMatchObject({ complete: true, sourceCount: "501", next: null });
  const ids = line!.sources.map(s => s.element);
  expect(ids.length).toBe(501);
  expect(new Set(ids).size).toBe(501);
  expect(ids).not.toEqual(data.before);
  expect(ids).not.toEqual(data.after);
  expect(ids).toEqual([...data.before.slice(0,-1), data.after.at(-1)]);
  src.dispose();
});

it("resumes against a different run with the same /space and receives no correction", async () => {
  const log: string[] = [];
  const routes: Record<string, () => { body: unknown }> = {
    "GET /space": () => ({ body: data.space }),
    "GET /graphs/master/patches?after=0&to=1": () => ({ body: ndjson(data.patches) }),
    "GET /graphs/master/revisions?after=0&to=1": () => ({ body: ndjson(data.times) }),
    "GET /graphs/master/windows?format=batches": () => ({ body: "" }),
    "GET /graphs/master/patches?after=1": () => ({ body: "" }),
    "GET /graphs/master/revisions?after=1": () => ({ body: "" }),
  };
  for (const graph of ["master","rolled","catalog"] as const) {
    routes["GET /graphs/" + graph + "/snapshot?revision=0&references=false"] = () => ({ body: data[`${graph}Genesis`] });
    routes["GET /graphs/" + graph + "/ontology"] = () => ({ body: data[`${graph}Ontology`] });
  }
  FakeSocket.instances = [];
  const src = new EngineSource(BASE, { fetch: makeFetch(routes, log), WebSocket: FakeSocket as never, backoff: [1] });
  try {
    await src.open();
    const { events } = collect(src, "master");
    await vi.waitFor(() => expect(FakeSocket.instances).toHaveLength(1));
    FakeSocket.instances[0].close();
    await vi.waitFor(() => expect(FakeSocket.instances).toHaveLength(2));
    const peer = FakeSocket.instances[1];
    peer.push({ type: "hello", protocol: "3", space: data.space });
    await vi.waitFor(() => expect(log.filter(k => k === "GET /graphs/master/windows?format=batches")).toHaveLength(2));
    expect(JSON.parse(peer.sent[0])).toMatchObject({ after: "2", graphs: ["master"] });
    expect(log).toContain("GET /graphs/master/patches?after=1");
    expect(src.connection.status.state).toBe("live");
    expect(events.filter(e => e.type === "resync")).toHaveLength(0);
    const ids = events.flatMap(e => e.type === "patch" ? e.patch.edits.flatMap(ed => ed.kind === "entity" ? [ed.id] : []) : []);
    expect(ids).toEqual([data.patches[0].edits[0].id.value]);
    expect(ids).not.toEqual([data.replacement.extent.entities[0].id.value]);
  } finally { src.dispose(); }
});

it("loses one graph's source at a fixed cut when the cursor keys tie", async () => {
  let page = 0;
  const src = new EngineSource(BASE, {
    fetch: async () => Response.json(++page === 1 ? data.fixedFirst : data.fixedLast),
  });
  try {
    const result = await src.lineage("rolled", data.fixedFirst.element);
    expect(page).toBe(2);
    expect(result).toMatchObject({ complete: true, sourceCount: "501", next: null });
    expect(result!.sources).toHaveLength(500);
  } finally { src.dispose(); }
});

// Synthetic pages isolate the client cap, independent of the server's ordering.
it("stops after twenty pages while a source remains", async () => {
  let calls = 0;
  const sources = Array.from({length: 10001}, (_, i) => ({
    ...data.page1.sources[0], element: "e:" + String(i).padStart(5, "0"),
  }));
  const src = new EngineSource(BASE, {
    fetch: async url => {
      const params = new URL(String(url)).searchParams;
      const start = 500 * calls++;
      expect(params.get("limit")).toBe("500");
      expect(params.get("after")).toBe(start ? "i\u001f" + sources[start - 1].element : null);
      const page = sources.slice(start, start + 500);
      return Response.json({ ...data.page1, sources: page, sourceCount: "10001", contributions: "10001",
        next: start + page.length < sources.length ? "i\u001f" + page.at(-1)!.element : null });
    },
  });
  try {
    const result = await src.lineage("rolled", data.page1.element);
    expect(calls).toBe(20);
    expect(result).toMatchObject({ complete: true, sourceCount: "10001", next: null });
    expect(result!.sources).toHaveLength(10000);
  } finally { src.dispose(); }
});

// Supply the pages in sequence. No other graph changes occur during the test.
it.each(["reverse", "references"] as const)("stops before the last %s page", async mode => {
  const reverse = mode === "reverse";
  const limit = reverse ? 500 : 1000;
  const pages = reverse ? 20 : 100;
  const count = pages * limit + 1;
  let calls = 0;
  const src = new EngineSource(BASE, {
    fetch: async url => {
      const params = new URL(String(url)).searchParams;
      expect(params.get("limit")).toBe(String(limit));
      expect(params.get("after")).toBe(calls ? String(calls) : null);
      const start = calls++ * limit;
      const next = calls < pages + 1 ? String(calls) : null;
      const ids = Array.from({ length: Math.min(limit, count - start) }, (_, i) => "e:" + (start + i));
      return Response.json(reverse ?
        { graph: "master", element: "e:item", partOf: ids.map(element => ({element, graph: "rolled", role: "i"})), count: String(count), next } :
        { references: ids.map(id => ({id, state: "absent"})), next });
    },
  });
  try {
    if (reverse) {
      const result = await src.reverseLineage("master", "e:item");
      expect(result).toMatchObject({count: "10001", next: null});
      expect(result!.partOf).toHaveLength(count - 1);
    } else {
      const result = await src.references("master");
      expect(result).toHaveLength(count - 1);
      expect(result.at(-1)?.id).toBe("e:99999");
    }
    expect(calls).toBe(pages);
  } finally { src.dispose(); }
});

it.each(["forward", "reverse", "references"] as const)("keeps the first %s page after HTTP 500", async mode => {
  let calls = 0;
  const src = new EngineSource(BASE, {
    fetch: async url => {
      if (++calls === 2) {
        expect(new URL(String(url)).searchParams.get("after")).toBeTruthy();
        return new Response(null, { status: 500 });
      }
      if (mode === "forward") return Response.json(data.page1);
      const ids = data.page1.sources;
      return Response.json(mode === "reverse" ?
        {graph: "master", element: "e:item", partOf: ids, count:"501", next: "more"} :
        {references: ids.map(s => ({id: s.element, state: "absent"})), next: "more"});
    },
  });
  const errors: string[] = [];
  src.onRejected(r => errors.push(...r.errors));
  try {
    if (mode === "forward") {
      const result = await src.lineage("rolled", data.page1.element);
      expect(result).toMatchObject({complete: true, sourceCount: "501", next: data.page1.next});
      expect(result!.sources).toHaveLength(500);
    } else if (mode === "reverse") {
      const result = await src.reverseLineage("master", "e:item");
      expect(result).toMatchObject({count: "501", next: "more"});
      expect(result!.partOf).toHaveLength(500);
    } else expect(await src.references("master")).toHaveLength(500);
    expect(calls).toBe(2);
    expect(errors).toEqual(["HTTP 500"]);
  } finally { src.dispose(); }
});
