// Compares Sattle with SQLite: node engine/tests/outside/sqlite.mjs [seed] [steps]
// SQLite calculates each graph again from the records after each group of changes. It shares no code with Sattle.
// Node.js 24 is necessary. Build engine/src/Sattle.Cli in Release first.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { openEngine } from "../../examples/rattle/archive/engine.mjs";
import { projection, reference, literal, call, fields, change, cut } from "../../examples/rattle/archive/exercise.mjs";
import { random } from "../../../site/engine.js";

const [seed = 1, steps = 40] = process.argv.slice(2).map(Number);
const inputs = { PartRow: { tag: "Text", team: "Text", size: "Integer" }, NeedRow: { a: "Text", b: "Text" } };
const source = projection("parts", Object.keys(inputs));
source.node("part", source.rows("PartRow"), "Part", fields("", "tag", "team", "size"));
source.edge("need", source.rows("NeedRow"), "Part", reference("a"), "Needs", "Part", reference("b"));
const col = (p, id, from, names) => p.project(id, from, Object.fromEntries(Object.entries(names).map(([k, v]) => [k, reference(v)])));
const pairs = (p, id, from, a, b) => p.node(id, from, "Result", { tag: call("concat", reference(a), literal(">"), reference(b)), value: literal("yes") });

// Each case has a GKQL rule and an SQL query. Both give rows with a tag and values.
const cases = {
  filter: [p => { const m = p.match("all", "parts", "Part"); p.node("out", p.where("big", m, call(">", reference("a.size"), literal(5))), "Result", { tag: reference("a.tag"), n: reference("a.size") }); },
    "SELECT tag, size n FROM part WHERE size > 5"],
  twoLinks: [p => { const l = col(p, "l", p.pair("m1", "parts", "Part", "Needs", "Part"), { x: "a.tag", mid: "b.tag" }), r = col(p, "r", p.pair("m2", "parts", "Part", "Needs", "Part"), { via: "a.tag", y: "b.tag" });
      pairs(p, "out", p.join("j", l, r, "mid", "via"), "x", "y"); },
    "SELECT DISTINCT l.a || '>' || r.b tag, 'yes' value FROM link l JOIN link r ON l.b = r.a"],
  sameTeam: [p => { const l = col(p, "l", p.match("m1", "parts", "Part"), { x: "a.tag", t: "a.team" }), r = col(p, "r", p.match("m2", "parts", "Part"), { y: "a.tag", u: "a.team" });
      pairs(p, "out", p.join("j", l, r, "t", "u"), "x", "y"); },
    "SELECT l.tag || '>' || r.tag tag, 'yes' value FROM part l JOIN part r ON l.team = r.team"],
  totals: [p => { const g = p.summarize("g", p.match("all", "parts", "Part"), { team: reference("a.team") }, { n: call("count"), s: call("sum", reference("a.size")), lo: call("min", reference("a.size")), hi: call("max", reference("a.size")) });
      p.node("out", g, "Result", { tag: reference("team"), ...fields("", "n", "s", "lo", "hi") }); },
    "SELECT team tag, count(*) n, sum(size) s, min(size) lo, max(size) hi FROM part GROUP BY team"],
  // traverse uses the shortest distance. The start has the distance 0, so a circle does not add the start.
  // It also follows a link to an item that is absent. The start and the end must be present.
  reach: [p => { const t = p.add("walk", "traverse", { graph: "parts", traverse: { from: "a", to: "b", edge: "Needs", min: 1, max: 8, direction: "out" } }, p.match("all", "parts", "Part"));
      pairs(p, "out", t, "a.tag", "b.tag"); },
    "WITH RECURSIVE w(a, b, d) AS (SELECT a, b, 1 FROM need UNION SELECT w.a, need.b, d + 1 FROM w JOIN need ON need.a = w.b WHERE d < 8) SELECT DISTINCT a || '>' || b tag, 'yes' value FROM w WHERE a <> b AND a IN (SELECT tag FROM part) AND b IN (SELECT tag FROM part)"],
  best: [p => { const own = p.project("own", p.match("all", "parts", "Part"), { tag: reference("a.tag"), level: call("iff", call(">", reference("a.size"), literal(8)), literal("high"), call("iff", call(">", reference("a.size"), literal(4)), literal("middle"), literal("low"))) });
      const s = p.add("spread", "fixpoint", { fixpoint: { key: "tag", value: "level", order: ["low", "middle", "high"], edges: { from: "x", to: "y" } } }, own, col(p, "l", p.pair("m", "parts", "Part", "Needs", "Part"), { x: "a.tag", y: "b.tag" }));
      p.node("out", s, "Result", { tag: reference("tag"), value: reference("level") }); },
    `WITH RECURSIVE w(a, b) AS (SELECT tag, tag FROM part UNION SELECT w.a, link.b FROM w JOIN link ON link.a = w.b)
     SELECT w.a tag, CASE max(CASE WHEN size > 8 THEN 2 WHEN size > 4 THEN 1 ELSE 0 END) WHEN 2 THEN 'high' WHEN 1 THEN 'middle' ELSE 'low' END value FROM w JOIN part ON part.tag = w.b GROUP BY w.a`],
};

const props = o => Object.entries(o).map(([name, type]) => ({ name, type: type.replace("?", ""), ...type.endsWith("?") && { optional: true } }));
const programs = { parts: source.program }, graphs = { parts: Object.keys(inputs), clock: ["ClockRow"] };
for (const [name, [rule]] of Object.entries(cases)) { const p = projection(name, ["parts"]); rule(p); programs[name] = p.program; graphs[name] = ["parts"]; }
const clock = projection("clock", ["ClockRow"]);
clock.node("now", clock.rows("ClockRow"), "ArchiveTime", { tag: literal("clock") });
programs.clock = clock.program;
const types = { Part: inputs.PartRow, Result: { tag: "Text", value: "Text?", n: "Integer?", s: "Integer?", lo: "Integer?", hi: "Integer?" }, ArchiveTime: { tag: "Text" } };
const module = {
  module: "rattle", version: "1.0.0",
  rows: [...Object.entries(inputs).map(([name, c]) => ({ name, fields: props(c) })), { name: "ClockRow", fields: props({ tick: "Integer" }) }],
  space: { name: "rattle", sources: [...Object.keys(inputs), "ClockRow"].map(name => ({ name, adapter: "record", rows: name })),
    graphs: Object.entries(graphs).map(([name, ins]) => ({ name, projection: name, master: name === "parts", inputs: Object.fromEntries(ins.map(s => [s, s])) })) },
  entities: Object.entries(types).map(([name, c]) => ({ name, properties: props(c) })),
  identities: Object.keys(types).map(name => ({ name: name.toLowerCase(), type: name, components: props({ tag: "Text" }) })),
  relationships: [{ name: "Needs", from: "Part", to: "Part", properties: [] }],
};

const db = new DatabaseSync(":memory:"), rnd = random(seed), pick = n => Math.floor(rnd() * n), tags = Array.from({ length: 9 }, (_, i) => "p" + i);
db.exec("CREATE TABLE part(tag TEXT PRIMARY KEY, team TEXT, size INTEGER); CREATE TABLE need(id TEXT PRIMARY KEY, a TEXT, b TEXT); CREATE VIEW link AS SELECT DISTINCT a, b FROM need WHERE a IN (SELECT tag FROM part) AND b IN (SELECT tag FROM part)");
const put = db.prepare("INSERT INTO part VALUES (?, ?, ?) ON CONFLICT(tag) DO UPDATE SET team = excluded.team, size = excluded.size"), cutPart = db.prepare("DELETE FROM part WHERE tag = ?");
const add = db.prepare("INSERT INTO need VALUES (?, ?, ?)"), drop = db.prepare("DELETE FROM need WHERE id = ?");
const line = row => Object.entries(row).map(([k, v]) => `${k}=${v}`).sort().join(" ");
const answers = () => Object.fromEntries(Object.entries(cases).map(([name, [, sql]]) => [name, db.prepare(sql).all().map(line).sort()]));
const cuts = [], expected = [], needs = [];
for (let step = 0; step <= steps; step++) {
  const records = [], used = new Set();
  const part = tag => { const team = "t" + pick(3), size = pick(12); put.run(tag, team, size); records.push(change("PartRow", tag, { tag, team, size })); };
  if (!step) tags.slice(0, 7).forEach(part);
  for (let n = step ? 1 + pick(4) : 8; n--;) {
    const id = `${step}.${n}`, kind = step ? rnd() : 1, tag = tags[pick(9)];
    if (kind < .35 && !used.has(tag)) { used.add(tag); if (rnd() < .4) { cutPart.run(tag); records.push(change("PartRow", tag)); } else part(tag); }
    else if (kind < .6 && needs.length) { const [old] = needs.splice(pick(needs.length), 1); if (used.has(old)) { needs.push(old); continue; } used.add(old); drop.run(old); records.push(change("NeedRow", old)); }
    else { const a = tags[pick(9)], b = tags[pick(9)]; add.run(id, a, b); needs.push(id); used.add(id); records.push(change("NeedRow", id, { a, b })); }
  }
  cuts.push(cut(step, ...records)); expected.push(answers());
}

const engine = await openEngine({ module, programs, cuts });
try {
  const frames = await engine.history(Object.keys(cases)), rows = {};
  frames.forEach((frame, i) => { for (const name of Object.keys(cases)) {
    const got = frame.graphs.find(g => g.id === name).snapshot.extent.entities.map(e => line(Object.fromEntries(e.properties.map(x => [x.property.value.split(".").at(-1), x.value.value])))).sort();
    assert.deepEqual(got, expected[i][name], `rule ${name}, step ${i}, seed ${seed}`);
    rows[name] = (rows[name] ?? 0) + got.length;
  } });
  console.log(`seed ${seed}: ${frames.length} steps and ${Object.keys(cases).length} rules agree with SQLite. Compared results: ${JSON.stringify(rows)}`);
} finally { await engine.close(); }
