// The state of the workspace. The log of changes is the only thing that is stored.
// All else (records, answers, history) is calculated from the log and the rule.
import { openWorld, recompute, why, critical, city } from "./engine.js";
import { things, rows as notes, tonight } from "./home.js";

export const start = { skin: "home", log: [], at: null, chosen: "tv", gaps: true, size: 100 };

export const ruleThings = ({ gaps }) => things.map(t => ({ ...t, sensor: gaps ? t.sensor : "none" }));
const facts = log => {
  const have = new Map(notes.map(r => [r.id, r])), dark = new Set(), extra = [];
  for (const { changes } of [{ changes: tonight }, ...log]) for (const c of changes) {
    if (c.sensor) c.on ? dark.delete(c.sensor) : dark.add(c.sensor);
    else { c.w > 0 ? have.set(c.row.id, c.row) : have.delete(c.row.id); if (!notes.some(r => r.id === c.row.id) && !extra.some(r => r.id === c.row.id)) extra.push(c.row); }
  }
  return { have, dark, all: [...notes, ...extra] };
};
const inverse = changes => changes.map(c => c.sensor ? { ...c, on: !c.on } : { ...c, w: -c.w });
// Undo adds the opposite change. The history keeps both.
const lastOpen = log => log.findLastIndex((e, i) => e.undoes === undefined && !log.some(u => u.undoes === i));
const load = things => { const w = openWorld(things); w.apply(notes.map(row => ({ w: 1, row }))); w.apply(tonight); return w; };
// The home of the person is home 0 of the city. Its street cable goes to the main cable.
const inCity = r => ({ id: r.id + "#0", from: r.from === "station" ? "station" : r.from + "#0", to: r.to === "station" ? "main" : r.to + "#0" });
const asCity = changes => changes.map(c => c.sensor ? { sensor: c.sensor + "#0", on: c.on } : { w: c.w, row: inCity(c.row) });

export function openWorkspace(saved = {}, changed = () => {}) {
  let s = { ...start, ...saved }, world, big, last;
  function rebuild() {
    const things = ruleThings(s);
    world = load(things); last = null;
    for (const { changes } of s.log) last = world.apply(changes);
    big = null;
    if (s.size > 1) { const { things: all, rows } = city({ things, rows: notes }, s.size); big = { all, world: openWorld(all), others: rows.filter(r => !r.id.endsWith("#0")) }; big.world.apply(rows.map(row => ({ w: 1, row }))); big.world.apply(asCity(tonight)); for (const { changes } of s.log) big.world.apply(asCity(changes)); }
  }
  rebuild();
  const set = next => { s = { ...s, ...next }; changed(); };
  // A change starts from the graph that the person sees, not from a later one.
  const shown = () => facts(s.at === null ? s.log : s.log.slice(0, s.at));
  function change(changes, text, undoes) {
    if (s.at !== null) s = { ...s, at: null };
    last = world.apply(changes);
    const cost = big ? big.world.apply(asCity(changes)).work : last.work;
    set({ log: [...s.log, { changes, text, cost, undoes, touched: [...last.touched] }] });
  }
  return {
    get state() { return s; }, set,
    change, toggle(id) { const { have, all } = facts(s.log); if (shown().have.has(id) !== have.has(id)) return set({ at: null }); const row = all.find(r => r.id === id), w = have.has(id) ? -1 : 1; change([{ w, row }], "Note " + id.slice(1) + (w > 0 ? " is valid again" : " is crossed out")); },
    sensor(tag, name) { const on = facts(s.log).dark.has(tag); if (shown().dark.has(tag) !== on) return set({ at: null }); change([{ sensor: tag, on }], name + (on ? " on" : " off")); },
    add(from, to, text) { const n = facts(s.log).all.length + 1; change([{ w: 1, row: { id: "r" + n, from, to } }], text); },
    undo() { const i = lastOpen(s.log); if (i >= 0) change(inverse(s.log[i].changes), "Undo: " + s.log[i].text, i); },
    rule(next) { s = { ...s, ...next }; rebuild(); changed(); },
    reset() { s = { ...start, skin: s.skin, size: s.size }; rebuild(); changed(); },
    view() {
      const now = s.at === null, log = now ? s.log : s.log.slice(0, s.at), { have, dark, all } = facts(log), things = ruleThings(s), rows = [...have.values()];
      const full = recompute(things, rows, [...dark]), states = now ? world.states() : new Map(Object.entries(full.value));
      const entry = log.at(-1), shown = s.gaps ? [...dark] : [];
      return { ...s, now, canUndo: lastOpen(s.log) >= 0, rows: all, gone: new Set(all.filter(r => !have.has(r.id)).map(r => r.id)), dark, states, entry, touched: new Set(entry?.touched ?? []),
        full: big ? recompute(big.all, [...big.others, ...rows.map(inCity)], shown.map(x => x + "#0")).work : full.work, agrees: things.every(t => states.get(t.tag) === full.value[t.tag]),
        why: why(things, rows, shown, s.chosen), critical: critical(things, rows, shown, s.chosen) };
    },
  };
}
