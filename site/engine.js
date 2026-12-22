// A small incremental graph engine for the vision page.
// Data in: rows with a weight of +1 or -1. Data out: the changes to the result graph.
// The rule is the `fixpoint` verb of Sattle: the greatest value in the order No, Unknown, Yes
// of a node and of all nodes that it depends on.

export const ORDER = ["No", "Unknown", "Yes"];
const rank = v => ORDER.indexOf(v);
const greatest = (a, b) => (rank(b) > rank(a) ? b : a);
const at = (map, key) => { if (!map.has(key)) map.set(key, new Set()); return map.get(key); };
export const link = (from, to) => from + ">" + to;

// things: [{ tag, sensor, base }]. A base gives Yes. A thing with a dark sensor gives Unknown.
export function openWorld(things) {
  const thing = new Map(things.map(t => [t.tag, t]));
  const bySensor = new Map();
  for (const t of things) at(bySensor, t.sensor).add(t.tag);
  const support = new Map(), out = new Map(), into = new Map(), dark = new Set();
  const own = tag => { const t = thing.get(tag); return t.base ? "Yes" : dark.has(t.sensor) ? "Unknown" : "No"; };
  const state = new Map(things.map(t => [t.tag, own(t.tag)]));

  // changes: { w: 1 | -1, row: { id, from, to } } or { sensor, on }
  // work counts one step for each row that an operation reads.
  function apply(changes) {
    let work = 0;
    const seeds = new Set(), links = [];
    for (const c of changes) {
      work++;
      if (c.sensor !== undefined) {
        if (dark.has(c.sensor) === !c.on) continue;
        c.on ? dark.delete(c.sensor) : dark.add(c.sensor);
        for (const tag of bySensor.get(c.sensor) ?? []) { work++; seeds.add(tag); }
        continue;
      }
      const { id, from, to } = c.row, key = link(from, to), rows = at(support, key), before = rows.size;
      c.w > 0 ? rows.add(id) : rows.delete(id);
      if (!before === !rows.size) continue;
      if (rows.size) { at(out, from).add(to); at(into, to).add(from); } else { out.get(from).delete(to); into.get(to).delete(from); support.delete(key); }
      links.push({ w: rows.size ? 1 : -1, from, to });
      seeds.add(from);
    }
    const touched = new Set(seeds);
    for (const tag of touched) for (const parent of into.get(tag) ?? []) { work++; touched.add(parent); }
    const before = new Map([...touched].map(tag => [tag, state.get(tag)]));
    for (const tag of touched) { work++; state.set(tag, own(tag)); }
    const queue = new Set(touched);
    for (const tag of queue) {
      queue.delete(tag);
      let value = state.get(tag);
      for (const next of out.get(tag) ?? []) { work++; value = greatest(value, state.get(next)); }
      if (value === state.get(tag)) continue;
      state.set(tag, value);
      for (const parent of into.get(tag) ?? []) { work++; queue.add(parent); }
    }
    const states = [...touched].filter(t => before.get(t) !== state.get(t)).map(tag => ({ tag, was: before.get(tag), is: state.get(tag) }));
    return { work, touched, links, states };
  }
  return { apply, state: tag => state.get(tag), states: () => new Map(state), support: key => [...(support.get(key) ?? [])], links: () => [...support.keys()] };
}

// The oracle. It shares no code with openWorld: it walks back from each source of a value.
export function recompute(things, rows, darkSensors = []) {
  let work = 0;
  const back = {}, value = {};
  for (const r of rows) { work++; (back[r.to] ??= []).push(r.from); }
  const spread = (starts, v) => {
    const stack = [...starts];
    while (stack.length) {
      const tag = stack.pop();
      if (value[tag]) continue;
      value[tag] = v;
      for (const p of back[tag] ?? []) { work++; stack.push(p); }
    }
  };
  work += things.length;
  spread(things.filter(t => t.base).map(t => t.tag), "Yes");
  spread(things.filter(t => !t.base && darkSensors.includes(t.sensor)).map(t => t.tag), "Unknown");
  for (const t of things) value[t.tag] ??= "No";
  return { work, value };
}

// The shortest support for a result: the path and the rows behind each link.
export function why(things, rows, darkSensors, tag) {
  const { value } = recompute(things, rows, darkSensors), want = value[tag], thing = new Map(things.map(t => [t.tag, t]));
  const ends = t => want === "Yes" ? t.base : want === "Unknown" ? darkSensors.includes(t.sensor) && !t.base : false;
  const from = new Map([[tag, null]]);
  for (const [here] of from) {
    if (ends(thing.get(here))) {
      const path = [];
      for (let t = here; from.get(t) !== null; t = from.get(t)) path.unshift({ from: from.get(t), to: t, rows: rows.filter(r => r.from === from.get(t) && r.to === t) });
      return { value: want, end: here, path, seen: [...from.keys()] };
    }
    for (const r of rows) if (r.from === here && !from.has(r.to)) from.set(r.to, here);
  }
  return { value: want, end: null, path: [], seen: [...from.keys()] };
}

// Rows whose withdrawal alone changes the result.
export const critical = (things, rows, dark, tag) => {
  const now = recompute(things, rows, dark).value[tag];
  return rows.filter(r => recompute(things, rows.filter(x => x !== r), dark).value[tag] !== now).map(r => r.id);
};

// The smallest sets of links that change a result from Yes. Exhaustive, smallest size first.
export function smallestCuts(things, rows, tag, max = 4) {
  const links = [...new Set(rows.map(r => link(r.from, r.to)))];
  const pick = (n, start = 0) => n ? links.slice(start).flatMap((l, i) => pick(n - 1, start + i + 1).map(rest => [l, ...rest])) : [[]];
  for (let n = 1; n <= max; n++) {
    const found = pick(n).filter(cut => recompute(things, rows.filter(r => !cut.includes(link(r.from, r.to)))).value[tag] !== "Yes");
    if (found.length) return found;
  }
  return [];
}

// A join of two tables on a key, on changes only. Tables are lists of { w, k, v }.
// With term = false the calculation leaves out the rows that change on both sides in one batch.
export const join = (a, b) => a.flatMap(x => b.filter(y => y.k === x.k).map(y => ({ w: x.w * y.w, k: x.v + "|" + y.v })));
export const total = rows => {
  const sum = new Map();
  for (const { w, k, v = "" } of rows) { const key = v === "" ? k : k + "|" + v; sum.set(key, (sum.get(key) ?? 0) + w); }
  return new Map([...sum].filter(([, w]) => w).sort());
};
export const joinChange = (a, b, da, db, term = true) => [...join(da, b), ...join(a, db), ...(term ? join(da, db) : [])];
// The recalculation shares no code with join: it adds the rows first, then compares each pair of rows that stays.
export const joinFull = (a, b) => {
  const sum = new Map(), left = [...total(a)], right = [...total(b)];
  for (const [x, n] of left) for (const [y, m] of right) if (x.split("|")[0] === y.split("|")[0]) { const key = x.split("|")[1] + "|" + y.split("|")[1]; sum.set(key, (sum.get(key) ?? 0) + n * m); }
  return new Map([...sum].filter(([, w]) => w).sort());
};
// A history is possible if it removes no row that is absent.
export const possible = steps => {
  const have = new Map();
  return steps.every(s => ["da", "db"].every(side => s[side].every(r => { const key = side + r.k + "|" + r.v, n = (have.get(key) ?? 0) + r.w; have.set(key, n); return n >= 0; })));
};
export function joinAgrees(steps, term) {
  let a = [], b = [], result = [];
  for (const [i, { da, db }] of steps.entries()) {
    result = [...result, ...joinChange(a, b, da, db, term)];
    a = [...a, ...da]; b = [...b, ...db];
    const got = total(result), want = joinFull(a, b);
    if (JSON.stringify([...got]) !== JSON.stringify([...want])) return { step: i, got, want };
  }
  return null;
}

export function random(seed) { // mulberry32: the same seed gives the same history on every machine
  return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

export function randomJoinHistory(rnd, steps = 5) {
  const a = [], b = [];
  const side = (have, names) => Array.from({ length: 1 + Math.floor(rnd() * 2) }, () => {
    if (have.length && rnd() < .35) { const [r] = have.splice(Math.floor(rnd() * have.length), 1); return { ...r, w: -1 }; }
    const r = { w: 1, k: "k" + Math.floor(rnd() * 3), v: names[Math.floor(rnd() * names.length)] };
    have.push(r); return r;
  });
  return Array.from({ length: steps }, () => ({ da: side(a, ["a1", "a2", "a3"]), db: side(b, ["b1", "b2", "b3"]) }));
}

// Remove steps and rows while the failure stays. The result is a small counterexample.
export function shrink(steps, fails) {
  for (let again = true; again;) {
    again = false;
    const smaller = [
      ...steps.map((_, i) => steps.filter((_, j) => j !== i)),
      ...steps.flatMap((s, i) => ["da", "db"].flatMap(side => s[side].map((_, r) => steps.map((t, j) => j === i ? { ...t, [side]: t[side].filter((_, q) => q !== r) } : t)))),
    ];
    for (const next of smaller) if (next.length && fails(next)) { steps = next; again = true; break; }
  }
  return steps;
}

// n separate ponds. With shared = true, all ponds take their water from one spring: a change there reaches all of them.
export function manyPonds(pond, n, shared = false) {
  const things = [], rows = [];
  for (let i = 0; i < n; i++) {
    for (const t of pond.things) things.push({ ...t, tag: t.tag + "#" + i, sensor: t.sensor + "#" + i, base: t.base && !shared });
    for (const r of pond.rows) rows.push({ id: r.id + "#" + i, from: r.from + "#" + i, to: r.to + "#" + i });
    if (shared) for (const t of pond.things) if (t.base) rows.push({ id: "s" + t.tag + "#" + i, from: t.tag + "#" + i, to: "spring" });
  }
  if (shared) { things.push({ tag: "spring", sensor: "spring" }, { tag: "rain", sensor: "spring", base: true }); rows.push({ id: "rain", from: "spring", to: "rain" }); }
  return { things, rows };
}
