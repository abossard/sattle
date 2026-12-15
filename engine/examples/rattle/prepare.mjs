import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { backwater, meals } from "./pond.ts";
import { cases } from "./cases.ts";
import { at, changes } from "./world.ts";

const pond = process.argv.includes("--pond");
const entities = {
  ...(pond ? { Reading: ["tag", "amount", "tick"] } : {}),
  Atom: ["tag", "rank", "symbol", "mass?"], Water: ["tag"], Molecule: ["tag", "formula"],
  Animal: ["tag", "rank", "groupTag", "sex"], Species: ["tag", "total?", "females?", "males?"],
  Report: ["tag", "rank", "groupTag", "sex"], Loan: ["tag", "groupTag", "tick", "status"], Book: ["tag", "status"],
  Weight: ["tag", "groupTag", "tick", "amount", "at"], Wind: ["tag", "groupTag", "tick", "amount", "at"], Scale: ["tag", "grams?"],
  Clock: ["tag", "tick", "hour"], Hive: ["tag", "gain?", "status?"], Beacon: ["tag", "status"],
  Letter: ["tag", "leftTag", "rightTag"], Resident: ["tag", "street"], Street: ["tag"],
  Station: ["tag", "amount", "blame?"],
};
const pairs = {
  Bond: ["Atom", "Atom"], Contains: ["Water", "Atom"], Member: ["Species", "Animal"], SameAs: ["Report", "Report"],
  Eats: ["Species", "Species"], DependsOn: ["Species", "Species"], Track: ["Station", "Station"], Writes: ["Street", "Street"],
};
const numeric = new Set(["rank", "mass", "total", "females", "males", "tick", "amount", "gain", "hour"]);
const field = prop => {
  const name = prop.replace("?", "");
  return { name, type: name === "at" ? "Instant" : numeric.has(name) || name === "grams" ? "Integer" : "Text",
    ...(name === "grams" ? { events: { temporality: "gauge", combine: "max", period: "1m" } } : {}), ...(prop.endsWith("?") ? { optional: true } : {}) };
};
const fields = ["kind", "tag", "symbol", "rank", "groupTag", "sex", "leftTag", "rightTag", "tick", "amount", "status", "hour", "street", "at"];
const sources = { facts: "Fact", weights: "WeightRow", winds: "WindRow" };
const domain = type => type.toLowerCase();
const module = {
  module: "rattle", version: "1.0.0", imports: [],
  space: { name: "rattle", sources: Object.entries(sources).map(([name, rows]) => ({ name, adapter: "record", rows })), graphs: [] },
  identities: Object.keys(entities).map(type => ({ name: domain(type), type, components: [field("tag")] })),
  entities: Object.entries(entities).map(([name, properties]) => ({
    name, properties: properties.map(p => ({ ...field(p), ...(p === "tag" ? { label: true } : {}) })),
  })),
  relationships: Object.entries(pairs).map(([name, [from, to]]) =>
    ({ name, from, to, ...(name === "Writes" ? { properties: [field("total")] } : {}) })),
  rows: Object.values(sources).map(name => ({ name, fields: (name === "Fact" ? fields : ["groupTag", "amount", "tick", "at"]).map(field) })),
};
const ref = ref => ({ ref }), lit = lit => ({ lit }), fn = (fn, ...args) => ({ fn, args });
const eq = (a, b) => fn("==", a, b);
const choose = (test, yes, no) => fn("iff", test, yes, no);
const key = (type, value) => ({ identity: domain(type), args: [value] });
const refs = (prefix, names) => Object.fromEntries(names.map(name => [name, ref(prefix + name)]));
const programs = [];

function projection(graph, ports = ["world"]) {
  const program = {
    graph, ontology: "rattle", history: 120, parameters: [],
    inputs: ports.map(name => sources[name] ? { name, rows: "rattle." + sources[name], time: "at", lateness: name === "winds" ? "0s" : "2h" } : { name, ontology: "rattle" }),
    verbs: [], wires: [],
  };
  programs.push(program);
  module.space.graphs.push({ name: graph, projection: graph, master: graph === "world", inputs: Object.fromEntries(ports.map(p => [p, p])) });
  const add = (id, verb, settings, ...from) => {
    program.verbs.push({ id, verb, ...(sources[ports[0]] && (verb === "nodes" || verb === "edges") ? { rule: id } : {}), ...settings });
    from.forEach((f, i) => program.wires.push({ from: f, to: id, ...(verb === "join" ? { port: i ? "right" : "left" } : i ? { port: verb === "fold" ? "policy" : "edges" } : {}) }));
    return id;
  };
  const match = (id, label, variable, graph = "world") =>
    add(id, "graph-match", { graph, pattern: { nodes: [{ var: variable, label }] } });
  const matchEdge = (id, label) => add(id, "graph-match", { graph: "world", pattern: {
    nodes: [{ var: "a", label: pairs[label][0] }, { var: "b", label: pairs[label][1] }],
    edges: [{ var: "link", label, from: "a", to: "b" }],
  } });
  const where = (id, from, condition) => add(id, "where", { condition }, from);
  const project = (id, from, columns) => add(id, "project", { columns }, from);
  const summarize = (id, from, by, aggregates) => add(id, "summarize", { by, aggregates }, from);
  const joinRows = (id, l, r, ...keys) => add(id, "join", { kind: "inner", on: keys.map(([left, right]) => ({ left, right })) }, l, r);
  const walk = (id, from, edge, min, max, direction = "out") =>
    add(id, "traverse", { graph: "world", traverse: { edge, from: "a", to: "b", direction, min, max } }, from);
  const node = (id, from, label, props) => add(id, "nodes", {
    target: { nodes: [{ var: "n", label, id: key(label, props.tag), props }] },
  }, from);
  const edge = (id, from, label, left, right, props = {}) => add(id, "edges", { target: {
    nodes: [{ var: "u", label: pairs[label][0], id: key(pairs[label][0], left) }, { var: "v", label: pairs[label][1], id: key(pairs[label][1], right) }],
    edges: [{ var: "e", label, from: "u", to: "v", props }],
  } }, from);
  return { add, match, matchEdge, where, project, summarize, joinRows, walk, node, edge };
}

{
  const { add, where, summarize, node, edge } = projection("world", ["facts"]);
  add("inputs", "rows", { source: "facts" });
  for (const label of pond ? ["Animal"] : ["Resident", "Atom", "Animal", "Report", "Loan", "Weight", "Wind", "Letter", "Clock", "Station", "Bond", "SameAs", "Eats", "Track"]) {
    const rows = where("read" + label, "inputs", eq(ref("kind"), lit(label)));
    if (pairs[label]) edge("write" + label, rows, label, ref("leftTag"), ref("rightTag"));
    else node("write" + label, rows, label, refs("", entities[label].filter(n => !n.endsWith("?"))));
    if (label === "Weight") {
      const minutes = add("scaleMinutes", "window", { window: { time: "at", period: "1m" } }, rows);
      const measured = summarize("grams", minutes, { tag: ref("groupTag"), windowStart: ref("windowStart") },
        { grams: fn("max", ref("amount")) });
      node("scales", measured, "Scale", refs("", ["tag", "grams"]));
    }
    if (label === "Animal") node("writeSpecies", rows, "Species", { tag: ref("groupTag") });
  }
}

{
  const { match, node } = projection("town");
  node("addresses", match("residents", "Resident", "r"), "Resident", refs("r.", ["tag", "street"]));
}

const atom = refs("a.", ["tag", "rank", "symbol"]);
const oxygen = v => eq(ref(v + ".symbol"), lit("O"));
for (let i = 0; i < 4; i++) {
  const { match, matchEdge, where, node, edge, project } = projection("case" + i);
  let start = match("atoms", "Atom", "a");
  if (i === 1 || i === 3) start = where("oxygen", start, oxygen("a"));
  const mass = [["H", 1], ["C", 12], ["N", 14], ["O", 16]].reduceRight((otherwise, [symbol, value]) =>
    choose(eq(ref("a.symbol"), lit(symbol)), lit(value), otherwise), lit(0));
  const rows = project("fields", start, { ...atom, ...(i === 2 ? { mass } : {}) });
  node("copy", rows, "Atom", refs("", i === 2 ? ["tag", "rank", "symbol", "mass"] : ["tag", "rank", "symbol"]));
  if (i === 3) edge("keep", where("both", matchEdge("bonds", "Bond"), fn("and", oxygen("a"), oxygen("b"))), "Bond", ref("a.tag"), ref("b.tag"));
}

{
  const { match, walk, where, project, summarize, joinRows, node, edge } = projection("case4");
  const roots = where("oxygen", match("atoms", "Atom", "a"), oxygen("a"));
  const bonds = walk("neighbors", roots, "Bond", 1, 1, "either");
  const counts = summarize("counts", bonds, { tag: ref("a.tag") }, { n: fn("count"), h: fn("countif", eq(ref("b.symbol"), lit("H"))) });
  const water = where("water", counts, fn("and", eq(ref("h"), lit(2)), eq(ref("n"), lit(2))));
  node("molecules", water, "Water", { tag: ref("tag") });
  const members = project("members", walk("around", roots, "Bond", 0, 1, "either"), { center: ref("a.tag"), ...refs("b.", ["rank", "symbol"]), member: ref("b.tag") });
  const selected = joinRows("choose", water, members, ["tag", "center"]);
  node("parts", selected, "Atom", { tag: ref("member"), ...refs("", ["rank", "symbol"]) });
  edge("contains", selected, "Contains", ref("tag"), ref("member"));
}

{
  const { match, walk, summarize, node } = projection("case5");
  const bonds = walk("connected", match("atoms", "Atom", "a"), "Bond", 0, 12, "either");
  const counts = { tag: fn("arg_min", ref("b.rank"), ref("b.tag")) };
  let formula = lit("");
  for (const symbol of ["C", "H", "N", "O", "O18", "S"]) {
    const n = "n" + symbol;
    counts[n] = fn("countif", eq(ref("b.symbol"), lit(symbol)));
    const suffix = [2, 3, 4].reduce((other, count) => choose(eq(ref(n), lit(count)), lit(String(count)), other), lit(""));
    formula = fn("concat", formula, choose(eq(ref(n), lit(0)), lit(""), fn("concat", lit(symbol), suffix)));
  }
  const parts = summarize("composition", bonds, { origin: ref("a.tag") }, counts);
  node("molecules", parts, "Molecule", { tag: ref("tag"), formula });
}

{
  const { match, summarize, node } = projection("case6");
  const min = field => fn("arg_min", ref("a.rank"), ref("a." + field));
  const choice = summarize("pair", match("animals", "Animal", "a"), refs("a.", ["groupTag", "sex"]), { tag: min("tag"), rank: min("rank") });
  node("chosen", choice, "Animal", refs("", ["tag", "rank", "groupTag", "sex"]));
}

for (const n of [7, 8]) {
  const { add, match, project, summarize, walk, node, edge } = projection("case" + n);
  const animals = match("reports", n === 7 ? "Animal" : "Report", "a");
  const fields = ["tag", "rank", "groupTag", "sex"];
  const named = n === 7 ? project("names", animals, refs("a.", fields)) :
    summarize("names", walk("aliases", animals, "SameAs", 0, 1, "either"), { sourceTag: ref("a.tag") },
      Object.fromEntries(fields.map(k => [k, fn("arg_min", ref("b.rank"), ref("b." + k))])));
  const unique = add("unique", "distinct", {}, project("animals", named, refs("", fields)));
  const count = sex => fn("countif", eq(ref("sex"), lit(sex)));
  const census = summarize("census", unique, { species: ref("groupTag") }, { total: fn("count"), females: count("F"), males: count("M") });
  node("species", census, "Species", { tag: ref("species"), ...refs("", ["total", "females", "males"]) });
  node("individuals", unique, "Animal", refs("", fields));
  edge("members", unique, "Member", ref("groupTag"), ref("tag"));
}

{
  const { match, walk, node, edge } = projection("case9");
  const animals = match("species", "Species", "a");
  node("names", animals, "Species", { tag: ref("a.tag") });
  edge("dependencies", walk("food", animals, "Eats", 1, 8), "DependsOn", ref("a.tag"), ref("b.tag"));
}

{
  const { match, summarize, node } = projection("case10");
  const books = summarize("latest", match("loans", "Loan", "a"), { tag: ref("a.groupTag") }, { status: fn("arg_max", ref("a.tick"), ref("a.status")) });
  node("books", books, "Book", refs("", ["tag", "status"]));
}

{
  const { add, summarize, node } = projection("case11", ["weights"]);
  const readings = add("scales", "rows", { source: "weights" });
  const hours = add("hours", "window", { window: { time: "at", period: "1h" } }, readings);
  const difference = summarize("weights", hours, { tag: ref("groupTag"), windowStart: ref("windowStart") }, {
    first: fn("arg_min", ref("tick"), ref("amount")), last: fn("arg_max", ref("tick"), ref("amount")),
  });
  node("gains", difference, "Hive", { tag: ref("tag"), gain: fn("-", ref("last"), ref("first")) });
}

{
  const { add, summarize, node } = projection("case12", ["winds"]);
  const readings = add("wind", "rows", { source: "winds" });
  const minutes = add("minutes", "window", { window: { time: "at", period: "1m" } }, readings);
  const samples = summarize("samples", minutes, { tag: ref("groupTag"), windowStart: ref("windowStart") },
    { speed: fn("max", ref("amount")) });
  const policy = add("thresholds", "values", { values: {
    columns: { tag: "Text", high: "Integer", low: "Integer", required: "Integer" },
    rows: [{ tag: "west", high: 60, low: 40, required: 3 }],
  } });
  const streak = (name, test, limit) => choose(fn(test, fn("coalesce", ref("v"), ref(limit)), ref(limit)),
    fn("+", ref(name), lit(1)), lit(0));
  const up = streak("up", ">", "high"), down = streak("down", "<", "low");
  const changes = add("weather", "fold", { fold: {
    by: ["tag"], observe: { v: fn("max", ref("speed")) }, policy: ["high", "low", "required"],
    state: {
      up: { start: lit(0), next: up }, down: { start: lit(0), next: down },
      flag: { start: lit("calm"), next: choose(fn(">=", up, ref("required")), lit("storm"),
        choose(fn(">=", down, ref("required")), lit("calm"), ref("flag"))) },
    }, show: "flag",
  } }, samples, policy);
  const current = summarize("latest", changes, { tag: ref("tag") }, { flag: fn("arg_max", ref("windowStart"), ref("to")) });
  node("beacons", current, "Beacon", { tag: ref("tag"), status: ref("flag") });
}

{
  const { add, match, project, summarize, joinRows, node } = projection("case13", ["world", "case11"]);
  const labels = project("names", match("scales", "Scale", "s"), { s: ref("s"), tag: ref("s.tag") });
  const readings = add("readings", "series", { graph: "world", series: {
    element: "s", property: "grams", lookback: "1h", lateness: "0s", freshness: "5m",
  } }, labels);
  const policy = add("limit", "values", { values: { columns: { tag: "Text", gap: "Integer" }, rows: [{ tag: "fern", gap: 5 }] } });
  const missing = choose(eq(ref("n"), lit(0)), fn("+", ref("missing"), lit(1)), lit(0));
  const states = add("freshness", "fold", { fold: {
    by: ["tag"], observe: { n: fn("count", ref("grams")) }, policy: ["gap"],
    state: {
      missing: { start: lit(0), next: missing },
      flag: { start: lit("Reported"), next: choose(fn(">=", missing, ref("gap")), lit("No data"), lit("Reported")) },
    }, show: "flag",
  } }, readings, policy);
  const latest = summarize("latest", states, { tag: ref("tag") }, { status: fn("arg_max", ref("windowStart"), ref("to")) });
  const gains = project("gains", match("hives", "Hive", "h", "case11"), { hive: ref("h.tag"), gain: ref("h.gain") });
  node("report", joinRows("combine", latest, gains, ["tag", "hive"]), "Hive", refs("", ["tag", "gain", "status"]));
}

{
  const { match, project, joinRows, summarize, node, edge } = projection("case14", ["world", "town"]);
  const letters = project("routes", match("letters", "Letter", "a"), refs("a.", ["leftTag", "rightTag"]));
  const residents = match("homes", "Resident", "r", "town");
  const addresses = suffix => project(suffix + "Address", residents, { [suffix]: ref("r.street"), [suffix + "Person"]: ref("r.tag") });
  const sender = joinRows("sender", letters, addresses("origin"), ["leftTag", "originPerson"]);
  const both = joinRows("recipient", sender, addresses("destination"), ["rightTag", "destinationPerson"]);
  const count = summarize("totals", both, refs("", ["origin", "destination"]), { total: fn("count") });
  node("streets", residents, "Street", { tag: ref("r.street") });
  edge("mail", count, "Writes", ref("origin"), ref("destination"), { total: ref("total") });
}

{
  const { match, matchEdge, where, project, joinRows, node, edge } = projection("case15", ["world", "case7"]);
  const rare = where("risk", match("census", "Species", "s", "case7"), fn("<", fn("coalesce", ref("s.total"), lit(2)), lit(2)));
  const names = project("names", rare, { rareTag: ref("s.tag") });
  node("atRisk", names, "Species", { tag: ref("rareTag") });
  const meals = project("food", matchEdge("meals", "Eats"), { predator: ref("a.tag"), prey: ref("b.tag") });
  const linked = joinRows("predators", meals, names, ["prey", "rareTag"]);
  node("hunters", linked, "Species", { tag: ref("predator") });
  edge("eats", linked, "Eats", ref("predator"), ref("prey"));
}

{
  const { add, match, matchEdge, project, joinRows, walk, summarize, node } = projection("case16");
  const stations = match("stations", "Station", "a");
  const tracks = project("links", matchEdge("tracks", "Track"), { src: ref("a.tag"), dst: ref("b.tag"), kind: lit("track") });
  const order = Array.from({ length: 18 }, (_, i) => i);
  const propagate = (id, key, value, threshold) => {
    const own = project(id, stations, { [key]: ref("a.tag"), [value]: choose(fn(">=", ref("a.amount"), lit(threshold)), lit(17), lit(0)) });
    return add(id + "Routes", "fixpoint", { fixpoint: { key, value, order, edges: { from: "src", to: "dst" },
      through: { by: "kind", maps: { track: order.map(i => Math.max(0, i - 1)) } } } }, own, tracks);
  };
  const severe = propagate("severe", "tag", "red", 2);
  const warning = propagate("warning", "station", "amber", 1);
  const levels = joinRows("levels", severe, warning, ["tag", "station"]);
  const amount = choose(fn(">", ref("red"), lit(0)), lit(2), choose(fn(">", ref("amber"), lit(0)), lit(1), lit(0)));
  const paths = walk("routes", stations, "Track", 0, 16);
  const blame = summarize("blame", paths, { origin: ref("a.tag") }, { culprit: fn("arg_max", ref("b.amount"), ref("b.tag")) });
  node("status", joinRows("combine", levels, blame, ["tag", "origin"]), "Station",
    { tag: ref("tag"), amount, blame: choose(eq(amount, lit(0)), lit(""), ref("culprit")) });
}

if (pond) {
  const { add, match, node, edge, where } = projection("habitat");
  node("species", match("inhabitants", "Species", "a"), "Species", { tag: ref("a.tag") });
  const eats = add("meals", "values", { values: { columns: { hunter: "Text", food: "Text" }, rows: meals } });
  edge("diet", eats, "Eats", ref("hunter"), ref("food"));
  const samples = add("samples", "values", { values: {
    columns: { tag: "Text", amount: "Integer", tick: "Integer" }, rows: [{ tag: "Inlet", amount: 100, tick: 0 }],
  } });
  node("observations", samples, "Reading", refs("", ["tag", "amount", "tick"]));
  const inlet = where("inlet", samples, eq(ref("tag"), lit("Inlet")));
  node("supply", inlet, "Reading", {
    tag: lit("Nutrients"), amount: choose(fn(">", ref("amount"), lit(0)), lit(152), lit(48)), tick: ref("tick"),
  });
  module.space.sources = module.space.sources.filter(s => s.name === "facts");
  module.space.graphs = module.space.graphs.filter(g => ["world", "habitat", "case9"].includes(g.name));
  module.space.graphs.find(g => g.name === "case9").inputs.world = "habitat";
}

const folder = process.argv[2];
mkdirSync(folder, { recursive: true });
mkdirSync(join(folder, "definitions"));
mkdirSync(join(folder, "capture"));
for (const original of [module, ...programs]) {
  if (pond && original.graph && !module.space.graphs.some(g => g.name === original.graph)) continue;
  const program = structuredClone(original);
  const filename = "rattle." + (program.graph ?? "module") + ".gkql.json";
  const item = program.graph?.startsWith("case") && cases[Number(program.graph.slice(4))];
  if (item) {
    const verb = program.verbs.find(v => v.id === item.operation);
    for (const path of item.field.split(" ")) {
      const steps = path.split(".");
      const name = steps.pop();
      const owner = steps.reduce((obj, k) => obj[k], verb);
      owner[name] = item.start === "count_distinct" ? fn(item.start, ref("rightTag")) : item.start;
    }
  }
  writeFileSync(join(folder, "definitions", filename), JSON.stringify(program, null, 2) + "\n");
}
const inhabitants = [...new Set(backwater.flatMap(({ hunter, food }) => [hunter, food]))];
const batches = pond ? [inhabitants.map(groupTag => ({ kind: "Animal", tag: groupTag, groupTag }))] : changes();
const records = batches.flatMap((facts, minute) => {
  const capture = at(minute);
  const group = facts.flatMap(fact => {
    const event = fact.kind === "Weight" || fact.kind === "Wind";
    const at = event ? new Date(Date.UTC(2026, 0, 1, 0, fact.tick)).toISOString() : capture;
    const key = fact.kind + "/" + fact.tag;
    const values = Object.fromEntries(fields.map(k => [k, k === "at" ? at : fact[k] ?? (numeric.has(k) ? 0 : "")]));
    const entries = [{ source: "records:Fact", key, payload: fact.removed ? { key, deleted: true } : { key, values } }];
    if (event) entries.push({ source: "records:" + fact.kind + "Row", key: "sample/" + key,
      payload: { key, values: { groupTag: fact.groupTag, amount: fact.amount, tick: fact.tick, at } } });
    return entries;
  });
  return group.map((row, index) => JSON.stringify({ v: 1, capturedAt: capture, ...row,
    meta: { receiptGroup: "stage" + minute, index, size: group.length } }));
});
records.unshift(JSON.stringify({ v: 1, source: "records:Fact", capturedAt: "2026-01-01T00:00:00Z", key: "start", payload: {} }));
writeFileSync(join(folder, "capture", "facts.ndjson"), records.join("\n") + "\n");
