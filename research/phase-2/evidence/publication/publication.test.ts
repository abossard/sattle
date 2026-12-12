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
