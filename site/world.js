// The state of the workspace. The log of changes is the only thing that is stored.
// All else (records, answers, history) is calculated from the log and the rule.
import { openWorld, recompute, why, critical, manyPonds } from "./engine.js";
import { things as animals, rows as meals } from "./pond.js";

export const start = { skin: "pond", log: [], at: null, chosen: "heron", base: "algae", gaps: true, size: 100 };

export const ruleThings = ({ base, gaps }) => animals.map(t => ({ ...t, base: t.tag === base, sensor: gaps ? t.sensor : "none" }));
const facts = log => {
  const have = new Map(meals.map(r => [r.id, r])), dark = new Set(), extra = [];
  for (const { changes } of log) for (const c of changes) {
    if (c.sensor) c.on ? dark.delete(c.sensor) : dark.add(c.sensor);
    else { c.w > 0 ? have.set(c.row.id, c.row) : have.delete(c.row.id); if (!meals.some(r => r.id === c.row.id) && !extra.some(r => r.id === c.row.id)) extra.push(c.row); }
  }
  return { have, dark, all: [...meals, ...extra] };
};
const inverse = changes => changes.map(c => c.sensor ? { ...c, on: !c.on } : { ...c, w: -c.w });
// Undo adds the opposite change. The history keeps both.
const lastOpen = log => log.findLastIndex((e, i) => e.undoes === undefined && !log.some(u => u.undoes === i));
const load = things => { const w = openWorld(things); w.apply(meals.map(row => ({ w: 1, row }))); return w; };
const onEngine = (changes, i) => changes.map(c => c.sensor ? { sensor: c.sensor + i, on: c.on } : { w: c.w, row: { id: c.row.id + i, from: c.row.from + i, to: c.row.to + i } });

export function openWorkspace(saved = {}, changed = () => {}) {
  let s = { ...start, ...saved }, world, big, last;
  function rebuild() {
    const things = ruleThings(s);
    world = load(things); last = null;
    for (const { changes } of s.log) last = world.apply(changes);
    big = null;
    if (s.size > 1) { const m = manyPonds({ things, rows: meals }, s.size); big = openWorld(m.things); big.apply(m.rows.map(row => ({ w: 1, row }))); for (const { changes } of s.log) big.apply(onEngine(changes, "#0")); }
  }
  rebuild();
  const set = next => { s = { ...s, ...next }; changed(); };
  // A change starts from the graph that the person sees, not from a later one.
  const shown = () => facts(s.at === null ? s.log : s.log.slice(0, s.at));
  function change(changes, text, undoes) {
    if (s.at !== null) s = { ...s, at: null };
    last = world.apply(changes);
    const cost = big ? big.apply(onEngine(changes, "#0")).work : last.work;
    set({ log: [...s.log, { changes, text, cost, undoes, touched: [...last.touched] }] });
  }
  return {
    get state() { return s; }, set,
    change, toggle(id) { const { have, all } = facts(s.log); if (shown().have.has(id) !== have.has(id)) return set({ at: null }); const row = all.find(r => r.id === id), w = have.has(id) ? -1 : 1; change([{ w, row }], "Record " + id.slice(1) + (w > 0 ? " returned" : " withdrawn")); },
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
        full: full.work + recompute(things, meals).work * (s.size - 1), agrees: things.every(t => states.get(t.tag) === full.value[t.tag]),
        why: why(things, rows, shown, s.chosen), critical: critical(things, rows, shown, s.chosen) };
    },
  };
}
