import { describe, expect, it } from "vitest";
import { initialState } from "../src/state/reducer";
import type { GraphSummary, Place, State } from "../src/state/types";
import { actionsFor, formatHash, isStep, parseHash, routeOf, type Route } from "../src/state/url";

const cur = { source: "engine", view: "data" as const };
const web = { graph: "readiness", kind: "entity" as const, id: "e:web/1" };
const link = { graph: "capabilities", kind: "relationship" as const, id: "r: a&b=ü" };
/** An open source with three graphs whose time goes from 0 to 1380. */
const state = (over: Partial<State> = {}): State => ({
  ...initialState(), sourceId: "demo", load: { status: "ready", message: "", ms: 1 }, activeGraph: "master", time: { now: 1380, following: true, first: 0, last: 1380 },
  graphs: ["master", "readiness", "capabilities"].map((id) => ({ id })) as GraphSummary[], ...over,
});
describe("url hash", () => {
  it.each([
    ["#source=demo&view=space", cur, { source: "demo", view: "space" }],
    ["#view=editor", cur, { source: "engine", view: "editor" }],
    ["#source=synth-small", cur, { source: "synth-small", view: "data" }],
    ["#source=nope&view=nope", cur, { source: "engine", view: "data" }],
    ["", cur, { source: "engine", view: "data" }],
    ["", undefined, { source: "demo", view: "data" }],
    ["#source=demo&graph=readiness&time=180&node=readiness/e:web/1", cur, { source: "demo", view: "data", place: { graph: "readiness", time: 180, selection: web } }],
    ["#edge=capabilities/r:x", cur, { source: "engine", view: "data", place: { graph: "capabilities", selection: { ...link, id: "r:x" } } }],
    ["#graph=readiness&time=soon&cut=4&node=nothing", cur, { source: "engine", view: "data", place: { graph: "readiness" } }],
    ["#time=180", cur, { source: "engine", view: "data" }],
  ])("%j parses to %j", (hash, current, want) => expect(parseHash(hash, current)).toEqual(want));
  it.each<[string, Route]>([
    ["#source=synth-100k&view=ontology", { source: "synth-100k", view: "ontology" }],
    ["#source=demo&view=data&graph=readiness&time=180&node=readiness/e:web/1", { source: "demo", view: "data", place: { graph: "readiness", time: 180, selection: web } }],
    ["#source=engine&view=space&graph=master&time=1767261605.5&cut=37&edge=capabilities/r:%20a%26b%3D%C3%BC", { source: "engine", view: "space", place: { graph: "master", time: 1767261605.5, cut: "37", selection: link } }],
  ])("%s formats and parses to the same route", (hash, route) => expect([formatHash(route), parseHash(hash)]).toEqual([hash, route]));
  it("keeps a scoped lesson on its declared data source", () => {
    expect(parseHash("#source=synth-small&guide=trace-submission")).toEqual({ source: "flow-review", view: "data", guide: "trace-submission" });
  });
  it.each([["trace-submission", "flow-review"], ["inspect-coverage", "flow-review"], ["kiln-policy", "kiln-example"]])(
    "opens %s on its example engine", (guide, source) =>
      expect(parseHash("#source=engine&guide=" + guide)).toEqual({ source, view: "data", guide }));
  it("opens a lesson in its engine view from a short link", () => expect(parseHash("#guide=first-projection")).toEqual({ source: "engine", view: "editor", guide: "first-projection" }));
  it("links the same lesson to an alternate view", () => {
    const route = { source: "engine", view: "data" as const, guide: "first-projection" };
    expect(parseHash(formatHash(route))).toEqual(route);
  });
  it("closes the guide through ordinary view links", () => expect(actionsFor(parseHash("#view=data", cur), state({ sourceId: "engine", guide: "start" }))).toEqual([{ type: "ui/guide", lesson: null }]));
  it.each([
    [{ source: "engine", view: "editor" as const }, { sourceId: "engine", view: "data" as const }, ["ui/view"]],
    [{ source: "demo", view: "data" as const }, { sourceId: "engine", view: "data" as const }, ["source/opening"]],
    [{ source: "demo", view: "space" as const }, { sourceId: "engine", view: "data" as const }, ["ui/view", "source/opening"]],
    [{ source: "engine", view: "data" as const }, { sourceId: "engine", view: "data" as const }, []],
  ])("route %j against state %j gives %j", (r, s, types) => expect(actionsFor(r, state(s)).map((a) => a.type)).toEqual(types));
  const at = { graph: "readiness", time: 180, selection: web };
  const shown = { activeGraph: "readiness", time: { now: 180, following: false, first: 0, last: 1380 }, selection: web };
  it.each<[string, Place | undefined, Partial<State>, unknown[]]>([
    ["a place in an open source", at, {}, [{ type: "ui/activeGraph", graph: "readiness" }, { type: "time/seek", t: 180 }, { type: "select/element", selection: web }]],
    ["the place it already shows", at, shown, []],
    ["the same graph at the newest time with nothing selected", { graph: "readiness" }, shown, [{ type: "time/seek", t: 1380 }, { type: "select/element", selection: null }]],
    ["another cut at the same time", { ...at, cut: "4" }, { ...shown, time: { ...shown.time, cut: "5" } }, [{ type: "time/seek", t: 180, cut: "4" }]],
    ["a graph that the source does not have", { graph: "gone", selection: { ...web, graph: "gone" } }, {}, []],
    ["an old link without a place", undefined, shown, []],
    ["a source that still opens", at, { load: { status: "loading", message: "", ms: 0 } }, [{ type: "source/opening", id: "demo", place: at }]],
    ["a source that already opens there", at, { load: { status: "loading", message: "", ms: 0, place: at } }, []],
  ])("%s", (_, place, over, actions) => {
    const r: Route = { source: "demo", view: "data", ...(place ? { place } : {}) };
    expect(actionsFor(r, state(over))).toEqual(actions);
  });
  it.each<[string, Partial<State>, Place | undefined]>([
    ["follows the newest data", {}, { graph: "master" }],
    ["shows a time, a cut and an element", { ...shown, time: { ...shown.time, cut: "5" } }, { ...at, cut: "5" }],
    ["still opens at the place of the link", { load: { status: "loading", message: "", ms: 0, place: at } }, at],
    ["failed to open: the link keeps its place", { load: { status: "error", message: "x", ms: 0, place: at } }, at],
  ])("the route of a state that %s", (_, over, place) => expect(routeOf(state(over)).place).toEqual(place));
  it.each<[string, Place | undefined, Place | undefined, Partial<Route>, boolean]>([
    ["a move in time", at, { ...at, time: 240 }, {}, false],
    ["a selected element", { graph: "readiness", time: 120 }, at, {}, true],
    ["another graph", { graph: "master" }, { graph: "readiness" }, {}, true],
    ["another view", at, at, { view: "space" }, true],
    ["the place that a source opens at", undefined, at, {}, false],
  ])("%s: an entry in the history of the browser", (_, a, b, change, step) =>
    expect(isStep({ source: "demo", view: "data", place: a }, { source: "demo", view: "data", place: b, ...change })).toBe(step));
});
