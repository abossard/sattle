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
