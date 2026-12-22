// The URL hash and the store stay in step: `#source=demo&view=data&graph=readiness&time=180&node=readiness/ID`. Pure parse and format here;
// browser-history.ts wires them to the browser.
import { DEFAULT_SOURCE, SOURCES } from "./sources";
import type { Action, Place, State, View } from "./types";
import { lessonOf, sourceForLesson } from "../tutorial/lessons";

export const VIEW_IDS: View[] = ["data", "space", "editor", "ontology"];
export interface Route { source: string; view: View; guide?: string | null; place?: Place }

/** A place names its graph, itself or through its element. Without a time it follows the newest data, without an element nothing is selected. */
function parsePlace(p: URLSearchParams): Place | undefined {
  const kind = p.has("node") ? "entity" as const : "relationship" as const;
  const [, of, id] = /^([^/]+)\/(.+)$/s.exec(p.get("node") ?? p.get("edge") ?? "") ?? [];
  const graph = p.get("graph") || of;
  if (!graph) return undefined;
  const time = p.get("time") ? Number(p.get("time")) : NaN, cut = p.get("cut");
  return { graph, ...(Number.isFinite(time) ? { time, ...(cut ? { cut } : {}) } : {}), ...(id ? { selection: { graph: of, kind, id } } : {}) };
}

/** Missing or unknown parts keep the current route (or the defaults at start): a hash `#view=ontology` changes only the view. */
export function parseHash(hash: string, current: Route = { source: DEFAULT_SOURCE, view: "data" }): Route {
  const p = new URLSearchParams(hash.replace(/^#/, ""));
  const lesson = lessonOf(p.get("guide"));
  const specified = p.get("source");
  const source = lesson?.space ? sourceForLesson(lesson)
    : specified && SOURCES.some(s => s.id === specified) ? specified : lesson ? sourceForLesson(lesson) : current.source;
  const view = VIEW_IDS.includes(p.get("view") as View) ? (p.get("view") as View) : lesson?.view ?? current.view;
  const place = parsePlace(p);
  return { source, view, ...(lesson ? { guide: lesson.id } : {}), ...(place ? { place } : {}) };
}

const text = (v: string) => encodeURIComponent(v).replace(/%3A/g, ":").replace(/%2F/g, "/");
export function formatHash({ source, view, guide, place }: Route): string {
  const at = place?.selection;
  const parts: [string, string | number | null | undefined][] = [["source", source], ["view", view], ["guide", guide], ["graph", place?.graph], ["time", place?.time], ["cut", place?.cut],
    [at?.kind === "entity" ? "node" : "edge", at && `${at.graph}/${at.id}`]];
  return "#" + parts.flatMap(([k, v]) => (v === undefined || v === null || v === "" ? [] : [`${k}=${text(String(v))}`])).join("&");
}

/** Where the state is. While a source loads, or when it failed, the place is the one it was asked for. */
export function routeOf(s: State): Route {
  const place = s.load.status !== "ready" ? s.load.place
    : { graph: s.activeGraph, ...(s.time.following ? {} : { time: s.time.now, ...(s.time.cut ? { cut: s.time.cut } : {}) }), ...(s.selection ? { selection: s.selection } : {}) };
  return { source: s.sourceId || DEFAULT_SOURCE, view: s.view, guide: s.guide, ...(place ? { place } : {}) };
}

/** Whether a person who went from `a` to `b` made a step that the Back button returns from. A move in time alone is none, and neither is the place that a source opens at. */
export function isStep(a: Route, b: Route): boolean {
  const stop = (r: Route, place: boolean) => formatHash({ ...r, place: place && r.place ? { ...r.place, time: undefined, cut: undefined } : undefined });
  return stop(a, false) !== stop(b, false) || (!!a.place && !!b.place && stop(a, true) !== stop(b, true));
}

/** Actions that bring an open source to a place. A graph that the source does not have is left out. */
export function placeActions(p: Place, s: Pick<State, "graphs" | "activeGraph" | "time" | "selection">): Action[] {
  const has = (graph: string) => s.graphs.some((g) => g.id === graph);
  const selection = p.selection && has(p.selection.graph) ? p.selection : null;
  const t = p.time ?? s.time.last;
  const out: Action[] = [];
  if (has(p.graph) && p.graph !== s.activeGraph) out.push({ type: "ui/activeGraph", graph: p.graph });
  if (t !== s.time.now || p.cut !== s.time.cut) out.push({ type: "time/seek", t, ...(p.cut ? { cut: p.cut } : {}) });
  if (selection?.id !== s.selection?.id || selection?.graph !== s.selection?.graph) out.push({ type: "select/element", selection });
  return out;
}

/** Actions that bring the store to the route (nothing when it already is there). */
export function actionsFor(r: Route, s: Pick<State, "sourceId" | "view" | "guide" | "load" | "graphs" | "activeGraph" | "time" | "selection">): Action[] {
  const out: Action[] = [];
  if ((r.guide ?? null) !== (s.guide ?? null)) out.push({ type: "ui/guide", lesson: r.guide ?? null });
  if (r.view !== s.view) out.push({ type: "ui/view", view: r.view });
  const other = r.source !== s.sourceId;
  if (other || (r.place && s.load.status !== "ready" && JSON.stringify(r.place) !== JSON.stringify(s.load.place))) out.push({ type: "source/opening", id: r.source, ...(r.place ? { place: r.place } : {}) });
  else if (r.place && s.load.status === "ready") out.push(...placeActions(r.place, s));
  return out;
}
