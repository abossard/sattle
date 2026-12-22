import test from "node:test";
import assert from "node:assert/strict";
import * as E from "../engine.js";
import * as P from "../puzzles.js";
import { things, rows } from "../pond.js";
import { openWorkspace } from "../world.js";
import { graphHistory } from "../check.js";
import { measure } from "../paper.js";
import { games } from "../games.js";
const same = (a, b) => JSON.stringify([...a]) === JSON.stringify([...b]);

const sorted = m => Object.fromEntries([...(m instanceof Map ? m : Object.entries(m))].sort());

test("incremental result equals the oracle after every batch", () => {
  let batches = 0, more = 0;
  for (let seed = 1; seed <= 1500; seed++) {
    const rnd = E.random(seed), world = E.openWorld(things), have = new Map(), dark = new Set();
    for (let step = 0; step < 14; step++) {
      const batch = Array.from({ length: 1 + Math.floor(rnd() * 3) }, (_, n) => {
        if (rnd() < .15) { const sensor = ["bank", "deck", "lens"][Math.floor(rnd() * 3)], on = dark.has(sensor); on ? dark.delete(sensor) : dark.add(sensor); return { sensor, on }; }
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
  assert.equal(E.why(things, rows, [], "heron").value, "Yes");
});

test("waves", () => { const want = [["heron", "perch"], [], ["frog", "heron", "kite", "midge", "minnow", "perch"], ["frog", "heron", "kite"], ["heron", "perch"]]; want.forEach((w, i) => assert.deepEqual([...P.waveAnswer(i)].sort(), w)); });
test("cuts have a proved minimum", () => { for (const c of P.cuts) { const f = P.fewest(c); assert.ok(f.n >= 1); assert.notEqual(P.cutResult(c, new Set())[c.tag], c.want); } });
test("exactly one instrument splits each pair, and none splits the last", () => { assert.deepEqual(P.worlds.map(w => w.tools.filter(P.splits).length), [1, 1, 1, 1, 1, 0]); });
test("board", () => {
  assert.equal(P.board(10, 10).signal, "Hold"); assert.equal(P.board(10, 21).signal, "Hold"); assert.equal(P.board(10, 22).signal, "Clear"); assert.equal(P.board(10, 30).id, 3);
  assert.deepEqual([...Array(31).keys()].filter(a => P.board(a, 30)?.signal === "Hold"), [5, 6, 7]);
});
test("the board uses only the evidence that had arrived, for all pairs of times", () => {
  for (let about = 0; about < 16; about++) for (let learned = 0; learned < 31; learned++) {
    let want;
    for (const s of P.signals) if (s.about <= about && s.learned <= learned && (!want || s.about > want.about || s.about === want.about && s.learned > want.learned)) want = s;
    assert.equal(P.board(about, learned)?.id, want?.id, `${about} ${learned}`);
  }
});
test("hares match the archive case", () => assert.deepEqual([0, 1, 2, 3].map(P.hareCount), [{ animals: 3, tags: 2 }, { animals: 2, tags: 2 }, { animals: 3, tags: 2 }, { animals: 4, tags: 2 }]));
test("clerk", () => {
  const one = P.clerkDay({}, ["hare1", "reed1"]); assert.ok(!same(one.clerk, one.truth));
  const a = P.clerkDay({}, ["hare1"]), b = P.clerkDay(a, ["reed1"]); assert.ok(same(b.clerk, b.truth));
  const c = P.clerkDay(b, ["hare1", "reed1"]); assert.equal(c.clerk.get("Hare|Reed"), -1); assert.equal(c.truth.size, 0);
});
test("the work of a recalculation is a real count, for many copies also", () => {
  const w = openWorkspace({ size: 1000 }); for (const id of ["r10", "r9"]) w.toggle(id);
  const m = E.manyPonds({ things, rows }, 1000), gone = ["r10#0", "r9#0"];
  assert.equal(w.view().full, E.recompute(m.things, m.rows.filter(r => !gone.includes(r.id))).work);
});
test("undo walks back through the history", () => {
  const w = openWorkspace(); w.toggle("r10"); w.sensor("lens", "Lens"); w.add("kite", "minnow", "x"); w.undo(); w.undo(); w.undo();
  const v = w.view(); assert.equal(v.states.get("kite"), "Yes"); assert.equal(v.gone.has("r10"), false); assert.equal(v.dark.size, 0); assert.equal(v.canUndo, false); assert.equal(v.agrees, true);
});
// Plays each game to the end through its pure functions, first with a wrong move.
const g = id => games.find(x => x.id === id);
const play = (id, moves) => { const x = g(id); let s = x.first; for (const m of moves) { x.show(s); s = x.next(s, m); } x.show(s); return x.solved(s); };
test("who must look again", () => { assert.ok(!play("wave", [{ tag: "algae" }, { a: "check" }])); assert.ok(play("wave", P.waves.flatMap((_, i) => [...[...P.waveAnswer(i)].map(tag => ({ tag })), { a: "check" }, ...(i < 4 ? [{ a: "next" }] : [])]))); });
test("starve the heron", () => { assert.ok(!play("cut", [{ rec: "r1" }])); assert.ok(play("cut", P.cuts.flatMap(c => [...P.fewest(c).found[0].map(t => ["bank", "deck", "lens"].includes(t) ? { sensor: t } : { rec: t }), { a: "next" }]))); });
test("two worlds", () => { assert.ok(!play("worlds", [{ a: "none" }])); assert.ok(play("worlds", P.worlds.flatMap(w => { const i = w.tools.findIndex(P.splits); return [i < 0 ? { a: "none" } : { tool: String(i) }, { a: "next" }]; }))); });
test("the 06:00 board", () => { const set = (a, l) => [{ id: "about", value: a }, { id: "learned", value: l }]; assert.ok(play("board", [...set(10, 10), { a: "next" }, ...set(10, 22), { a: "next" }, ...set(6, 30)])); });
test("hares", () => { let at = { animals: 1, tags: 1 }; assert.ok(play("hares", P.hares.flatMap((_, i) => { const c = P.hareCount(i), m = ["animals", "tags"].flatMap(k => Array.from({ length: Math.abs(c[k] - at[k]) }, () => ({ step: `${k}:${Math.sign(c[k] - at[k])}` }))); at = c; return [...m, { a: "check" }, ...(i < 3 ? [{ a: "next" }] : [])]; }))); });
test("the lazy clerk", () => { assert.ok(play("clerk", [{ card: "hare1" }, { card: "reed1" }, { a: "day" }, { a: "again" }, { card: "hare1" }, { a: "day" }, { card: "reed1" }, { a: "day" }, { card: "hare1" }, { card: "reed1" }, { a: "day" }])); });
test("the live check passes, and it finds the planted fault", () => {
  let bad = 0, planted = 0;
  for (let s = 1; s <= 2000; s++) { bad += !!graphHistory(s, false).bad; planted += !!graphHistory(s, true).bad; }
  assert.equal(bad, 0); assert.ok(planted > 1000);
});
test("cost", () => { assert.deepEqual(measure(1000), { one: 16, all: 27998 }); assert.deepEqual(measure(1000, true), { one: 28002, all: 19002 }); });

test("shuffle the mail", () => {
  assert.deepEqual(P.orders.map(o => P.holder(o, "slip").who), Array(6).fill("Mira"));
  assert.deepEqual(new Set(P.orders.map(o => P.holder(o, "book").who)), new Set(["Jo", "Mira", ""]));
  const send = o => o.map(slip => ({ slip }));
  assert.ok(!play("mail", [...send(P.orders[0]), { a: "never" }]));
  assert.ok(play("mail", [...send(P.orders[0]), { a: "clear" }, ...send(P.orders[1]), { a: "never" }, { key: "book" }, ...send(["s2", "s1", "s3"])]));
});
test("break the rule", () => {
  for (const [symbol, n] of [["O18", 2], ["18O", 2], ["1O8", 1], ["OO", 3], ["N", 0]]) assert.equal(P.exposed(["O", "H", symbol]).filter(Boolean).length, n, symbol);
  assert.ok(play("rule", [{ symbol: "O18" }, { symbol: "OO" }]));
});
