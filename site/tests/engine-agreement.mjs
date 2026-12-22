// Compares the engine of this site with the Sattle engine: node site/tests/engine-agreement.mjs [seed] [steps]
// Build engine/src/Sattle.Cli in Release first.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { openEngine } from "../../engine/examples/rattle/archive/engine.mjs";
import { projection, reference, literal, call, fields, change, cut } from "../../engine/examples/rattle/archive/exercise.mjs";
import { things, rows } from "../home.js";
import * as E from "../engine.js";

const props = o => Object.entries(o).map(([name, type]) => ({ name, type: type.replace("?", ""), ...type.endsWith("?") && { optional: true } }));
const inputs = { ThingRow: { tag: "Text", sensor: "Text", base: "Integer" }, SensorRow: { tag: "Text", on: "Integer" }, LinkRow: { thing: "Text", giver: "Text" } };

const home = projection("home", Object.keys(inputs));
const list = home.rows("ThingRow");
home.node("things", list, "Thing", fields("", "tag", "base"));
home.node("sensors", home.rows("SensorRow"), "Sensor", fields("", "tag", "on"));
home.edge("watched", list, "Thing", reference("tag"), "WatchedBy", "Sensor", reference("sensor"));
home.edge("cables", home.rows("LinkRow"), "Thing", reference("thing"), "GetsPowerFrom", "Thing", reference("giver"));

const answer = projection("answer", ["home"]);
const own = answer.project("own", answer.pair("watch", "home", "Thing", "WatchedBy", "Sensor"), {
  tag: reference("a.tag"),
  state: call("iff", call("==", reference("a.base"), literal(1)), literal("Yes"), call("iff", call("==", reference("b.on"), literal(1)), literal("No"), literal("Unknown"))),
});
const links = answer.project("links", answer.pair("cables", "home", "Thing", "GetsPowerFrom", "Thing"), { thing: reference("a.tag"), giver: reference("b.tag") });
const spread = answer.add("spread", "fixpoint", { fixpoint: { key: "tag", value: "state", order: E.ORDER, edges: { from: "thing", to: "giver" } } }, own, links);
answer.node("answers", spread, "Answer", fields("", "tag", "state"));

const programs = { home: home.program, answer: answer.program };
const types = { Thing: { tag: "Text", base: "Integer" }, Sensor: { tag: "Text", on: "Integer" }, Answer: { tag: "Text", state: "Text" }, ArchiveTime: { tag: "Text" } };
const clock = projection("clock", ["ClockRow"]);
clock.node("now", clock.rows("ClockRow"), "ArchiveTime", { tag: literal("clock") });
programs.clock = clock.program;
const all = { home: Object.keys(inputs), answer: ["home"], clock: ["ClockRow"] };
const module = {
  module: "rattle", version: "1.0.0",
  rows: [...Object.entries(inputs).map(([name, c]) => ({ name, fields: props(c) })), { name: "ClockRow", fields: props({ tick: "Integer" }) }],
  space: { name: "rattle", sources: [...Object.keys(inputs), "ClockRow"].map(name => ({ name, adapter: "record", rows: name })),
    graphs: Object.entries(all).map(([name, ins], i) => ({ name, projection: name, master: i === 0, inputs: Object.fromEntries(ins.map(s => [s, s])) })) },
  entities: Object.entries(types).map(([name, c]) => ({ name, properties: props(c) })),
  identities: Object.keys(types).map(name => ({ name: name.toLowerCase(), type: name, components: props({ tag: "Text" }) })),
  relationships: [["WatchedBy", "Thing", "Sensor"], ["GetsPowerFrom", "Thing", "Thing"]].map(([name, from, to]) => ({ name, from, to, properties: [] })),
};

function historyOf(seed, steps) {
  const rnd = E.random(seed), have = new Map(rows.map(r => [r.id, r])), dark = new Set(), expected = [], world = E.openWorld(things);
  const cuts = [cut(0, ...things.map(t => change("ThingRow", t.tag, { tag: t.tag, sensor: t.sensor, base: t.base ? 1 : 0 })),
    ...["cat", "none"].map(s => change("SensorRow", s, { tag: s, on: 1 })), ...rows.map(r => change("LinkRow", r.id, { thing: r.from, giver: r.to })))];
  world.apply(rows.map(row => ({ w: 1, row })));
  const keep = () => { const oracle = E.recompute(things, [...have.values()], [...dark]).value; const page = Object.fromEntries(world.states()); for (const t of things) if (oracle[t.tag] !== page[t.tag]) throw new Error("page engine and oracle differ"); expected.push(page); };
  keep();
  for (let i = 1; i <= steps; i++) {
    const records = [], batch = [];
    for (let n = 0; n < 1 + Math.floor(rnd() * 3); n++) {
      if (rnd() < .3) { const tag = "cat"; if (records.some(r => r.key === tag)) continue; const on = dark.has(tag); on ? dark.delete(tag) : dark.add(tag); records.push(change("SensorRow", tag, { tag, on: on ? 1 : 0 })); batch.push({ sensor: tag, on }); }
      else if (have.size && rnd() < .6) { const id = [...have.keys()][Math.floor(rnd() * have.size)]; if (records.some(r => r.key === id)) continue; batch.push({ w: -1, row: have.get(id) }); have.delete(id); records.push(change("LinkRow", id)); }
      else { const pick = () => things[Math.floor(rnd() * things.length)].tag, row = { id: `n${i}-${n}`, from: pick(), to: pick() }; have.set(row.id, row); batch.push({ w: 1, row }); records.push(change("LinkRow", row.id, { thing: row.from, giver: row.to })); }
    }
    world.apply(batch); cuts.push(cut(i, ...records)); keep();
  }
  return { cuts, expected };
}

if (process.env.WRITE_RULE) writeFileSync(new URL("../home-rule.gkql.json", import.meta.url), JSON.stringify(answer.program, null, 2) + "\n");
assert.deepEqual(JSON.parse(readFileSync(new URL("../home-rule.gkql.json", import.meta.url), "utf8")), answer.program, "the site shows the rule that this check uses");
const [seed = 11, steps = 60] = process.argv.slice(2).map(Number), { cuts, expected } = historyOf(seed, steps);
const engine = await openEngine({ module, programs, cuts });
try {
  const frames = await engine.history(["answer"]);
  frames.forEach((f, i) => {
    const { entities } = f.graphs.find(g => g.id === "answer").snapshot.extent;
    const got = Object.fromEntries(entities.map(e => { const p = Object.fromEntries(e.properties.map(x => [x.property.value, x.value.value])); return [p.tag, p.state]; }));
    for (const t of things) assert.equal(got[t.tag], expected[i][t.tag], `cut ${i}, ${t.tag}`);
  });
  console.log(`${frames.length} of ${cuts.length} cuts agree with the Sattle engine`);
} finally { await engine.close(); }
