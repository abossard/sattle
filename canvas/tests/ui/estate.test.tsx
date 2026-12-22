// @vitest-environment jsdom
// The default source: the engine's output on the estate. Each tile answers what its graph is, in words a person reads (no internal ids), and a document is shown as a document.
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { describeGraph, typesHeld } from "../../src/app/tile";
import { isInternalId } from "../../src/core/naming";
import { connectHistory } from "../../src/state/browser-history";
import { initialState } from "../../src/state/reducer";
import { runtime } from "../../src/state/runtime";
import { dispatch, useStore } from "../../src/state/store";
import { emptyFilter } from "../../src/state/types";
import { openApp } from "./helpers";

// the default source is static files of the engine's output: serve them to fetch from the public directory
const files = import.meta.glob("/public/demo/estate/*.{json,ndjson,md}", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
beforeAll(() => {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const text = files[`/public${new URL(String(input), "http://localhost/").pathname}`];
    return text === undefined ? new Response("", { status: 404 }) : new Response(text);
  }) as typeof fetch;
});

const HAS_EDGES = ["master", "authored", "serviceTree", "capabilities", "readiness"];
const GRAPHS = [...HAS_EDGES, "readinessReport"];
const tile = (id: string) => screen.findByRole("group", { name: `Graph ${id}` });

describe("the default source shows the master and every projection of the estate, how their elements stand for each other, and its documents as documents", () => {
  it("shows the master and every projection, each with its edges where it has any", async () => {
    await openApp("demo", "space");
    for (const id of GRAPHS) await screen.findByRole("group", { name: `Graph ${id}` });
    for (const id of HAS_EDGES) {
      const header = within(screen.getByRole("group", { name: `Graph ${id}` })).getByText(/ nodes · .* edges/).textContent ?? "";
      expect(Number(/· ([\d,]+) edges/.exec(header)?.[1].replace(",", "")), `${id}: ${header}`).toBeGreaterThan(0);
    }
  });

  it("shows the report without an empty graph warning", async () => {
    await openApp("demo", "space");
    const t = await tile("readinessReport");
    expect(t.querySelector("canvas")).toBeNull();
    for (const id of GRAPHS) expect(within(await tile(id)).queryByText(/and no edges/)).toBeNull();
  });

  it("a lifted edge stands for the lower edges and nodes down to the master, and a master node is part of what is above it", async () => {
    await openApp("demo", "space");
    const ws = runtime.ws!;
    const lifted = [...ws.history("capabilities")!.graph.relationships()].find((r) => r.type.endsWith("DependsOn"))!;
    const edge = { graph: "capabilities", kind: "relationship", id: lifted.id } as const;
    ws.select(edge);
    await vi.waitFor(() => expect(ws.closure(edge).lower.get("master")?.size ?? 0).toBeGreaterThan(0));
    const { lower } = ws.closure(edge);
    expect([...(lower.get("serviceTree") ?? [])].some((k) => k.startsWith("e:"))).toBe(true);
    expect([...(lower.get("master") ?? [])].some((k) => k.startsWith("e:")), "the master edges the lifted edge aggregates").toBe(true);
    expect([...(lower.get("master") ?? [])].some((k) => k.startsWith("n:"))).toBe(true);

    const service = [...ws.history("master")!.graph.entities()].find((e) => e.type === "Service")!;
    const node = { graph: "master", kind: "entity", id: service.id } as const;
    ws.select(node);
    await vi.waitFor(() => expect(["serviceTree", "capabilities"].filter((g) => !(ws.closure(node).upper.get(g)?.size))).toEqual([]));
    dispatch({ type: "select/element", selection: null });
  });

  it("says where the highlight is partial and not where it is complete", async () => {
    await openApp("demo", "space");
    const ws = runtime.ws!;
    const incomplete = (files["/public/demo/estate/readiness.lineage.ndjson"].trim().split("\n").map((l) => JSON.parse(l)) as { element: string; complete: boolean }[]).find((r) => !r.complete)!;
    const state = { graph: "readiness", kind: incomplete.element.startsWith("e:") ? "entity" : "relationship", id: incomplete.element } as const;
    ws.select(state);
    await vi.waitFor(() => expect(ws.partialOf(state).below.map((b) => b.graph)).toContain("readiness"));
    expect(ws.partialOf(state).cutOff).toBe(false);

    const lifted = [...ws.history("capabilities")!.graph.relationships()].find((r) => r.type.endsWith("DependsOn"))!;
    const edge = { graph: "capabilities", kind: "relationship", id: lifted.id } as const;
    ws.select(edge);
    await vi.waitFor(() => expect(ws.closure(edge).lower.get("master")?.size ?? 0).toBeGreaterThan(0));
    expect(ws.partialOf(edge)).toEqual({ below: [], aboveIn: [], cutOff: false });
    dispatch({ type: "select/element", selection: null });
  });

  it("shows the service group and its three services at the last revision", async () => {
    await openApp("demo", "data");
    dispatch({ type: "ui/activeGraph", graph: "serviceTree" });
    const tree = await screen.findByRole("tree", { name: "Tree of serviceTree" });
    const items = within(tree).getAllByRole("treeitem");
    expect(items.every(r => r.getAttribute("aria-level") && r.textContent)).toBe(true);
    for (const name of ["shop", "web", "api", "database"]) expect(tree.textContent).toContain(name);
    const { treeOf } = await import("../../src/app/tree-model");
    const ws = runtime.ws!, info = ws.graphInfo("serviceTree")!;
    for (const t of ws.axisPoints()) {
      await act(async () => { dispatch({ type: "time/seek", t }); });
      const model = treeOf(ws.history("serviceTree")!.graph, info)?.model;
      if (model) await waitFor(() => {
        const bar = screen.queryByRole("group", { name: "Tree controls" });
        if (bar) expect(bar.textContent).toContain(` ${model.nodes.size.toLocaleString()} nodes`);
      });
    }
    expect(within(screen.getByRole("tablist", { name: "How to show this graph" })).getAllByRole("tab")[0].textContent).toBe("Tree");
  });

  it("opening a document graph from its tile shows the document view with the report, the graph is the other tab", async () => {
    await openApp("demo", "space");
    fireEvent.click(within(await tile("readinessReport")).getByRole("button", { name: "Open" }));
    expect(useStore.getState().view).toBe("data");
    expect(useStore.getState().activeGraph).toBe("readinessReport");
    expect((await screen.findByRole("tab", { name: "Document" })).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tab", { name: "Graph" }).getAttribute("aria-selected")).toBe("false");
    expect((await screen.findByLabelText("Document readinessReport", {})).textContent).toMatch(/Unit readiness/);
  });
});

describe("the default source opens on its question with few tools", () => {
  const manifest = JSON.parse(files["/public/demo/estate/manifest.json"]);
  const filters = () => screen.queryByRole("complementary", { name: "Search, filters and element list" });
  const shown = () => { const s = useStore.getState(), h = runtime.ws!.history(s.activeGraph)!; return [s.activeGraph, h.revisionAt(h.cursor), s.selection?.id ?? null]; };

  it("shows the moment before, then the change, its cause and the selected element; back again; all tools and the question again, without the filters that it hides", async () => {
    await openApp("demo", "data", "light", "question");
    const bar = within(await screen.findByRole("region", { name: "Question" }));
    expect(bar.getByRole("heading").textContent).toBe(manifest.question.text);
    expect([shown(), bar.getByRole("status").textContent, filters()]).toEqual([["readiness", "2", null], "", null]);
    fireEvent.click(bar.getByRole("button", { name: "Show me" }));
    await waitFor(() => expect(bar.getByRole("status").textContent).toBe("The cause is the input instances#15. It changed web (readyInstances 0 → 3, state NotReady → Ready) and api."));
    expect(shown()).toEqual(["readiness", "3", manifest.question.id]);
    expect(screen.getByRole("complementary", { name: "Inspector" }).textContent, "the ids and digests wait for all tools").not.toContain(manifest.question.id);
    fireEvent.click(bar.getByRole("button", { name: "Go back one step" }));
    await waitFor(() => expect(shown()).toEqual(["readiness", "2", null]));
    fireEvent.click(bar.getByRole("button", { name: "Open all tools" }));
    await waitFor(() => expect(filters()).toBeTruthy());
    expect([screen.queryByRole("region", { name: "Question" }), localStorage.getItem("sattle-canvas-start")]).toEqual([null, "tools"]);
    act(() => dispatch({ type: "filter/set", graph: "readiness", filter: { hiddenTypes: ["Workload"], search: "api", layout: "force" } }));
    fireEvent.click(screen.getByRole("button", { name: "Open the question" }));
    await screen.findByRole("region", { name: "Question" });
    expect(useStore.getState().filters.readiness).toEqual(emptyFilter());
  });
  it.each([["the choice of all tools", "data", "tools"], ["a link to another view", "space", "question"]] as const)("%s opens the newest data", async (_, view, start) => {
    await openApp("demo", view, "light", start);
    expect([useStore.getState().time.following, shown()[0]]).toEqual([true, "master"]);
  });
});

describe("a tile of the default source says what its graph is in words a person reads, never an internal id", () => {
  it.each(GRAPHS)("%s: the tile says in one line what the graph is, and neither that line nor any element's label is an internal id", async (id) => {
    await openApp("demo", "space");
    const t = await tile(id);
    const ws = runtime.ws!;
    const line = describeGraph(ws.graphInfo(id)!, typesHeld(ws.history(id)!.graph));
    expect(line.length).toBeGreaterThan(10);
    expect(isInternalId(line) || isInternalId(t.textContent ?? ""), `${id}: ${t.textContent?.slice(0, 200)}`).toBe(false);
    // the line may be followed by what the tile leaves out
    expect(within(t).getByText(line, { exact: false }), `${id} shows no line that says what it is`).toBeTruthy();
    const g = ws.history(id)!.graph;
    const labels = [...g.entities()].map((e) => g.label(e));
    expect(labels.length).toBeGreaterThan(0);
    for (const l of labels) { expect(l.trim(), id).not.toBe(""); expect(isInternalId(l), `${id}: ${l}`).toBe(false); }
  });

  it("a document graph shows the document: its title and figures, not its blocks as nodes", async () => {
    await openApp("demo", "space");
    const t = await tile("readinessReport");
    expect(await within(t).findByRole("heading", { name: "Unit readiness" })).toBeTruthy();
    expect(within(t).getByText("Units: 2")).toBeTruthy();
    expect(t.querySelector("canvas"), "a document tile draws no graph").toBeNull();
    expect(isInternalId(t.textContent ?? "")).toBe(false);
  });
});

// last in this file: the connection to the history of the browser stays
describe("a link to the default source", () => {
  it("that names a graph the source does not have opens the first graph and adds no step; the next graph adds one", async () => {
    useStore.setState(initialState());
    history.replaceState(null, "", "#source=demo&view=data&graph=nosuch&time=120");
    const entries = history.length;
    connectHistory();
    await waitFor(() => expect(location.hash).toBe("#source=demo&view=data&graph=master&time=120"), { timeout: 20000 });
    expect(history.length).toBe(entries);
    dispatch({ type: "ui/activeGraph", graph: "readiness" });
    await waitFor(() => expect(location.hash).toBe("#source=demo&view=data&graph=readiness&time=120"));
    expect(history.length).toBe(entries + 1);
  });
});
