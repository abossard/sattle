import test from "node:test";
import assert from "node:assert/strict";
import * as E from "../engine.js";
import * as P from "../puzzles.js";
import { things, rows } from "../home.js";
import { openWorkspace } from "../world.js";
import { graphHistory } from "../check.js";
import { measure } from "../cost.js";
import { games } from "../games.js";
const same = (a, b) => JSON.stringify([...a]) === JSON.stringify([...b]);

const sorted = m => Object.fromEntries([...(m instanceof Map ? m : Object.entries(m))].sort());

test("incremental result equals the oracle after every batch", () => {
  let batches = 0, more = 0;
  for (let seed = 1; seed <= 1500; seed++) {
    const rnd = E.random(seed), world = E.openWorld(things), have = new Map(), dark = new Set();
    for (let step = 0; step < 14; step++) {
      const batch = Array.from({ length: 1 + Math.floor(rnd() * 3) }, (_, n) => {
        if (rnd() < .15) { const sensor = "cat", on = dark.has(sensor); on ? dark.delete(sensor) : dark.add(sensor); return { sensor, on }; }
        if (have.size && rnd() < .4) { const id = [...have.keys()][Math.floor(rnd() * have.size)], row = have.get(id); have.delete(id); return { w: -1, row }; }
        const pick = () => things[Math.floor(rnd() * things.length)].tag;
        const row = { id: `x${step}.${n}`, from: pick(), to: pick() };       // loops are allowed
        have.set(row.id, row); return { w: 1, row };
      });
      const before = world.states(), { states } = world.apply(batch);
      const want = E.recompute(things, [...have.values()], [...dark]).value;
      assert.deepEqual(sorted(world.states()), sorted(want), `seed ${seed} step ${step}`);
      for (const s of states) before.set(s.tag, s.is);
      assert.deepEqual(sorted(before), sorted(want), "old graph plus changes gives the new graph");
      batches++; more += states.length;
    }
  }
  assert.ok(more > 1000);
});

test("the third join term is necessary", () => {
  let wrong = 0;
  for (let seed = 1; seed <= 500; seed++) {
    const h = E.randomJoinHistory(E.random(seed));
    assert.equal(E.joinAgrees(h, true), null);
    if (E.joinAgrees(h, false)) wrong++;
  }
  for (let seed = 1; seed <= 200; seed++) {
    const h = E.randomJoinHistory(E.random(seed)); assert.ok(E.possible(h));
    if (!E.joinAgrees(h, false)) continue;
    const small = E.shrink(h, s => E.possible(s) && E.joinAgrees(s, false)); assert.ok(E.possible(small)); assert.ok(small.length <= 3 && small.some(s => s.da.length && s.db.length));
  }
  assert.ok(wrong > 0);
});

test("a reason reaches the source", () => {
  assert.equal(E.why(things, rows, [], "tv").value, "Yes");
  const pads = [{ id: "a", from: "strip", to: "pad" }, { id: "b", from: "pad", to: "strip" }, { id: "c", from: "tv", to: "strip" }];
  assert.deepEqual(E.why(things, pads, [], "tv").circle, ["strip", "pad", "strip"]); assert.equal(E.why(things, pads.slice(1), [], "tv").circle, undefined);
});

test("what goes dark", () => assert.deepEqual([0, 1, 2, 3, 4].map(i => P.waveAnswer(i).size), [0, 1, 5, 5, 5]));
test("each goal has a proved minimum and a known number of solutions", () => {
  assert.deepEqual(P.cuts.map(c => { const f = P.fewest(c); assert.notEqual(P.cutResult(c, new Set())[c.tag], c.want); return [f.n, f.found.length]; }), [[1, 3], [2, 9], [1, 2], [1, 3], [2, 2]]);
});
test("exactly one instrument splits each pair, and none splits the last", () => { assert.deepEqual(P.worlds.map(w => w.tools.filter(P.splits).length), [1, 1, 1, 1, 0]); });
test("the ice cream", () => { assert.equal(P.board(8, 8).power, true); assert.equal(P.board(8, 13).power, true); assert.equal(P.board(8, 14).power, false); assert.equal(P.board(10, 16).power, true); });
test("the board uses only the evidence that had arrived, for all pairs of times", () => {
  for (let about = 0; about < 13; about++) for (let learned = 0; learned < 19; learned++) {
    let want;
    for (const s of P.signals) if (s.about <= about && s.learned <= learned && (!want || s.about > want.about || s.about === want.about && s.learned > want.learned)) want = s;
    assert.equal(P.board(about, learned)?.id, want?.id, `${about} ${learned}`);
  }
});
test("two shouts leave one solution in each house", () => {
  for (const h of P.houses.keys()) { assert.equal(P.possible(h, []).length, 24); assert.equal(P.possible(h, [[0, 1]]).length, 4); assert.equal(P.possible(h, [[0, 1], [0, 2]]).length, 1); }
});
test("8 of 27 ways put each plug in and leave everything dark", () => { assert.equal(P.ways.length, 27); assert.equal(P.ways.filter(w => P.lit(w).lamp !== "Yes").length, 10); assert.equal(P.ways.filter(P.allDark).length, 8); });
test("Uncle Bob forgets the pairs that are new on both sides", () => {
  const one = P.bobDay({}, ["lights", "red"]); assert.ok(!same(one.bob, one.truth));
  const a = P.bobDay({}, ["lights"]), b = P.bobDay(a, ["red"]); assert.ok(same(b.bob, b.truth));
  const c = P.bobDay(b, ["lights", "red"]); assert.equal(c.bob.get("Christmas lights|socket 2"), -1); assert.equal(c.truth.size, 0);
});
test("the work of a recalculation is a real count, for a complete city also", () => {
  const w = openWorkspace({ size: 1000 }); w.toggle("r4");
  const m = E.city({ things, rows }, 1000), gone = ["r8#0", "r4#0"];
  assert.equal(w.view().full, E.recompute(m.things, [...m.rows.filter(r => !gone.includes(r.id)), { id: "r14#0", from: "strip#0", to: "strip#0" }]).work);
});
test("undo walks back through the history", () => {
  const w = openWorkspace(); assert.equal(w.view().states.get("tv"), "No"); w.toggle("r8"); assert.equal(w.view().states.get("tv"), "Yes"); w.sensor("cat", "Cat"); w.add("pad", "strip", "x"); w.undo(); w.undo(); w.undo();
  const v = w.view(); assert.equal(v.states.get("tv"), "No"); assert.equal(v.gone.has("r8"), true); assert.equal(v.dark.size, 0); assert.equal(v.canUndo, false); assert.equal(v.agrees, true);
});
// Plays each game to the end through its pure functions, first with a wrong move.
const g = id => games.find(x => x.id === id);
const play = (id, moves) => { const x = g(id); let s = x.first; for (const m of moves) { x.show(s); s = x.next(s, m); } x.show(s); return x.solved(s); };
test("play: what goes dark", () => { assert.ok(!play("dark", [{ tag: "lamp" }, { a: "check" }])); assert.ok(play("dark", P.waves.flatMap((_, i) => [...[...P.waveAnswer(i)].map(tag => ({ tag })), { a: "check" }, ...(i < 4 ? [{ a: "next" }] : [])]))); });
test("play: turn off the phone", () => { assert.ok(!play("phone", [{ rec: "r1" }])); assert.ok(play("phone", P.cuts.flatMap(c => [...P.fewest(c).found[0].map(t => t === "cat" ? { sensor: t } : { rec: t }), { a: "next" }]))); });
test("two worlds", () => { assert.ok(!play("worlds", [{ a: "none" }])); assert.ok(play("worlds", P.worlds.flatMap(w => { const i = w.tools.findIndex(P.splits); return [i < 0 ? { a: "none" } : { tool: String(i) }, { a: "next" }]; }))); });
test("play: the ice cream", () => { const set = (a, l) => [{ id: "about", value: a }, { id: "learned", value: l }]; assert.ok(play("freezer", [...set(8, 8), { a: "next" }, ...set(8, 14), { a: "next" }, ...set(9, 16)])); });
test("play: is it off now", () => {
  const round = h => [{ fuse: 0 }, { fuse: 1 }, { a: "shout" }, { fuse: 0 }, { fuse: 2 }, { a: "shout" }, ...P.houses[h].map((r, f) => ({ room: `${f}:${r}` })), { a: "check" }];
  assert.ok(play("fuse", [...round(0), { a: "next" }, ...round(1), { a: "next" }, ...round(2)])); assert.ok(!play("fuse", [{ room: "0:0" }, { a: "check" }]));
});
test("play: the list of Bob", () => { assert.ok(play("bob", [{ card: "lights" }, { card: "red" }, { a: "day" }, { a: "again" }, { card: "lights" }, { a: "day" }, { card: "red" }, { a: "day" }, { card: "lights" }, { card: "red" }, { a: "day" }])); });
test("play: all plugs in", () => { assert.ok(!play("circle", [{ put: "lamp:wall" }, { put: "A:A" }, { put: "B:B" }])); assert.ok(play("circle", [{ put: "lamp:A" }, { put: "A:B" }, { put: "B:A" }])); });
test("the live check passes, and it finds the planted fault", () => {
  let bad = 0, planted = 0;
  for (let s = 1; s <= 2000; s++) { bad += !!graphHistory(s, false).bad; planted += !!graphHistory(s, true).bad; }
  assert.equal(bad, 0); assert.ok(planted > 1000);
});
test("cost", () => { assert.deepEqual(measure(1000), { one: 15, items: 5, all: 36998 }); assert.deepEqual(measure(1000, "main"), { one: 35002, items: 11001, all: 24002 }); });

