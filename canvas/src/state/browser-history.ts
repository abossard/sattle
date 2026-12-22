// The browser's history and the store: the hash opens the store at the start and on Back, Forward or a link, and each step in the store is an entry.
import { dispatch, useStore } from "./store";
import { actionsFor, formatHash, isStep, parseHash, routeOf, type Route } from "./url";

/** A move in time (a drag of the slider, Play) replaces the entry at this rate: browsers refuse a page that writes its history more often. */
const REPLACE_MS = 400;

export function connectHistory(): void {
  let shown: Route = routeOf(useStore.getState());   // what the current entry stands for, written or about to be
  let timer: ReturnType<typeof setTimeout> | undefined;
  const replace = () => {
    clearTimeout(timer); timer = undefined;
    const hash = formatHash(shown);
    if (location.hash !== hash) history.replaceState(null, "", hash);
  };
  const follow = () => {
    clearTimeout(timer); timer = undefined;
    for (const a of actionsFor(parseHash(location.hash, routeOf(useStore.getState())), useStore.getState())) dispatch(a);
    shown = routeOf(useStore.getState());
    replace();
  };
  let waiting = false, opened = false;
  const write = () => {
    const now = routeOf(useStore.getState()), step = !opened && isStep(shown, now);
    waiting = opened = false;
    if (formatHash(now) === formatHash(shown)) return;
    if (step) { if (timer) replace(); history.pushState(null, "", formatHash(now)); shown = now; }
    else { shown = now; timer ??= setTimeout(replace, REPLACE_MS); }
  };
  follow();
  addEventListener("popstate", follow);
  addEventListener("hashchange", follow);
  // one press can dispatch several actions (a graph, a time and an element): they are one step
  useStore.subscribe((s, prev) => {
    // where a source opens is not a step, also when it does not have the graph that the link names
    opened ||= s.load.status === "ready" && prev.load.status !== "ready";
    if (waiting || (s.sourceId === prev.sourceId && s.view === prev.view && s.guide === prev.guide && s.load === prev.load && s.activeGraph === prev.activeGraph && s.time === prev.time && s.selection === prev.selection)) return;
    waiting = true;
    queueMicrotask(write);
  });
}
