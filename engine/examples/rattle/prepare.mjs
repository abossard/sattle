import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cases, edit } from "./cases.ts";
import { at, changes } from "./world.ts";

const entities = {
  Atom: ["tag", "rank", "symbol", "mass?"], Water: ["tag"], Molecule: ["tag", "formula"],
  Animal: ["tag", "rank", "groupTag", "sex"], Species: ["tag", "total?", "females?", "males?"],
  Report: ["tag", "rank", "groupTag", "sex"], Loan: ["tag", "groupTag", "tick", "status"], Book: ["tag", "status"],
  Weight: ["tag", "groupTag", "tick", "amount", "hour"], Wind: ["tag", "groupTag", "tick", "amount"],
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
  return { name, type: numeric.has(name) ? "Integer" : "Text", ...(prop.endsWith("?") ? { optional: true } : {}) };
};
const fields = ["kind", "tag", "symbol", "rank", "groupTag", "sex", "leftTag", "rightTag", "tick", "amount", "status", "hour", "street"];
const domain = type => type.toLowerCase();
const module = {
  module: "rattle", version: "1.0.0", imports: [],
  space: { name: "rattle", sources: [{ name: "facts", adapter: "record", rows: "Fact" }], graphs: [] },
  identities: Object.keys(entities).map(type => ({ name: domain(type), type, components: [field("tag")] })),
  entities: Object.entries(entities).map(([name, properties]) => ({
    name, properties: properties.map(p => ({ ...field(p), ...(p === "tag" ? { label: true } : {}) })),
  })),
  relationships: Object.entries(pairs).map(([name, [from, to]]) =>
    ({ name, from, to, ...(name === "Writes" ? { properties: [field("total")] } : {}) })),
  rows: [{ name: "Fact", fields: fields.map(field) }],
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
    inputs: ports.map(name => name === "facts" ? { name, rows: "rattle.Fact" } : { name, ontology: "rattle" }),
    verbs: [], wires: [],
  };
  programs.push(program);
  module.space.graphs.push({ name: graph, projection: graph, master: graph === "world", inputs: Object.fromEntries(ports.map(p => [p, p])) });
  const add = (id, verb, settings, ...from) => {
    program.verbs.push({ id, verb, ...(ports[0] === "facts" && (verb === "nodes" || verb === "edges") ? { rule: id } : {}), ...settings });
    from.forEach((f, i) => program.wires.push({ from: f, to: id, ...(verb === "join" ? { port: i ? "right" : "left" } : {}) }));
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
  const { add, where, node, edge } = projection("world", ["facts"]);
  add("inputs", "rows", { source: "facts" });
  for (const label of ["Resident", "Atom", "Animal", "Report", "Loan", "Weight", "Wind", "Letter", "Clock", "Station", "Bond", "SameAs", "Eats", "Track"]) {
    const rows = where("read" + label, "inputs", eq(ref("kind"), lit(label)));
    if (pairs[label]) edge("write" + label, rows, label, ref("leftTag"), ref("rightTag"));
    else node("write" + label, rows, label, refs("", entities[label].filter(n => !n.endsWith("?"))));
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
  const { match, summarize, node, project, joinRows, where } = projection("case11");
  const readings = project("values", match("scales", "Weight", "a"), { ...refs("a.", ["groupTag", "hour", "tick", "amount"]), all: lit(1) });
  const clock = project("now", match("clock", "Clock", "c"), { current: ref("c.hour"), one: lit(1) });
  const closed = where("closed", joinRows("hours", readings, clock, ["all", "one"]), fn("<", ref("hour"), ref("current")));
  const difference = summarize("weights", closed, { tag: ref("groupTag"), hourNumber: ref("hour") }, {
    first: fn("arg_min", ref("tick"), ref("amount")), last: fn("arg_max", ref("tick"), ref("amount")),
  });
  node("gains", difference, "Hive", { tag: ref("tag"), gain: fn("-", ref("last"), ref("first")) });
}

{
  const { match, project, joinRows, where, summarize, node } = projection("case12");
  const readings = match("wind", "Wind", "a");
  const atOffset = (name, n) => project(name, readings, { [name + "Key"]: ref("a.groupTag"), [name + "At"]: fn("+", ref("a.tick"), lit(n)), [name]: ref("a.amount") });
  const recent = joinRows("two", atOffset("now", 0), atOffset("last", 1), ["nowKey", "lastKey"], ["nowAt", "lastAt"]);
  const triple = joinRows("three", recent, atOffset("first", 2), ["nowKey", "firstKey"], ["nowAt", "firstAt"]);
  const all = (op, value) => ["now", "last", "first"].map(k => fn(op, ref(k), lit(value))).reduce((a, b) => fn("and", a, b));
  const classified = project("classify", triple, { tag: ref("nowKey"), tick: ref("nowAt"), storm: all(">", 60), calm: all("<", 40) });
  const events = where("changes", classified, fn("or", ref("storm"), ref("calm")));
  const current = summarize("latest", events, { beacon: ref("tag") }, { flag: fn("arg_max", ref("tick"), choose(ref("storm"), lit("storm"), lit("calm"))) });
  node("beacons", current, "Beacon", { tag: ref("beacon"), status: ref("flag") });
}

{
  const { match, project, summarize, joinRows, node } = projection("case13", ["world", "case11"]);
  const latest = summarize("latest", match("weights", "Weight", "a"), { tag: ref("a.groupTag"), one: lit(1) }, { last: fn("max", ref("a.tick")) });
  const clock = project("now", match("clock", "Clock", "c"), { current: ref("c.tick"), all: lit(1) });
  const status = choose(fn(">=", fn("-", ref("current"), ref("last")), lit(5)), lit("No data"), lit("Reported"));
  const gains = project("gains", match("hives", "Hive", "h", "case11"), { hive: ref("h.tag"), gain: ref("h.gain") });
  const current = joinRows("status", latest, clock, ["one", "all"]);
  node("scales", joinRows("report", current, gains, ["tag", "hive"]), "Hive", { tag: ref("tag"), gain: ref("gain"), status });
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
  const { match, walk, summarize, node } = projection("case16");
  const network = walk("routes", match("stations", "Station", "a"), "Track", 0, 16);
  const worst = summarize("worst", network, { tag: ref("a.tag") }, {
    amount: fn("max", ref("b.amount")), station: fn("arg_max", ref("b.amount"), ref("b.tag")),
  });
  node("status", worst, "Station", { tag: ref("tag"), amount: ref("amount"), blame: choose(eq(ref("amount"), lit(0)), lit(""), ref("station")) });
}

const folder = process.argv[2];
mkdirSync(folder, { recursive: true });
mkdirSync(join(folder, "definitions"));
mkdirSync(join(folder, "capture"));
for (const program of [module, ...programs]) {
  const filename = "rattle." + (program.graph ?? "module") + ".gkql.json";
  const item = program.graph?.startsWith("case") && cases[Number(program.graph.slice(4))];
  writeFileSync(join(folder, "definitions", filename), item ? edit(structuredClone(program), item, item.start) : JSON.stringify(program, null, 2) + "\n");
}
const records = changes().flatMap((facts, minute) => facts.map(fact => {
  const key = fact.kind + "/" + fact.tag;
  const values = Object.fromEntries(fields.map(k => [k, fact[k] ?? (numeric.has(k) ? 0 : "")]));
  return JSON.stringify({ v: 1, source: "records:Fact", capturedAt: at(minute), key, payload: fact.removed ? { key, deleted: true } : { key, values } });
}));
writeFileSync(join(folder, "capture", "facts.ndjson"), records.join("\n") + "\n");
