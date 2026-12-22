import { openWorld, recompute, manyPonds } from "./engine.js";
import { things, rows } from "./pond.js";
import { games } from "./games.js";
import { cuts, cutResult, worlds } from "./puzzles.js";
import { picture } from "./draw.js";
import { speedChart } from "./plan.js";
const num = n => n.toLocaleString("en-US");

// The rows that one change reads, and the rows that a recalculation reads, for n ponds.
export function measure(n, shared) {
  const m = manyPonds({ things, rows }, n, shared), w = openWorld(m.things);
  const row = m.rows.find(r => r.id === (shared ? "rain" : "r7#0"));
  w.apply(m.rows.map(row => ({ w: 1, row })));
  return { one: w.apply([{ w: -1, row }]).work, all: recompute(m.things, m.rows.filter(r => r !== row)).work };
}
export function mountCost(el) {
  const sizes = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
  el.innerHTML = `<label class="slide">Number of ponds <b></b><input id="ponds" type="range" min="0" max="${sizes.length - 1}" value="6"></label><div class="pair"></div>
    <details><summary>Show the numbers in a table</summary><table><thead><tr><th>Ponds</th><th>Incremental, separate ponds</th><th>Incremental, one spring</th><th>Recalculation</th></tr></thead><tbody>${[1, 10, 100, 1000].map(n => { const a = measure(n), b = measure(n, true); return `<tr><td>${num(n)}</td><td>${num(a.one)}</td><td>${num(b.one)}</td><td>${num(a.all)} and ${num(b.all)}</td></tr>`; }).join("")}</tbody></table></details>`;
  const draw = () => {
    const n = sizes[el.querySelector("input").value], a = measure(n), b = measure(n, true), max = Math.max(a.all, b.all);
    el.querySelector("label b").textContent = num(n);
    el.querySelector(".pair").innerHTML = [["Separate ponds. You withdraw one record.", a], ["One spring supplies all ponds. The spring stops.", b]].map(([t, r]) => `<div><h3>${t}</h3><div class="bars"><div><span>Incremental calculation</span><b>${num(r.one)} rows</b><i class="live" style="width:${Math.max(r.one / max * 100, .4)}%"></i></div><div><span>Recalculation</span><b>${num(r.all)} rows</b><i style="width:${r.all / max * 100}%"></i></div></div></div>`).join("");
  };
  el.querySelector("input").oninput = draw; draw();
}

// The figures of the paper show the same drawings as the games, in one fixed state.
export function mountFigures($) {
  const still = (id, state) => games.find(g => g.id === id).show(state).stage, off = new Set(["r2", "r3"]);
  $("fig-identity").innerHTML = still("hares", { round: 1, animals: 2, tags: 2, done: true, ok: true });
  $("fig-support").innerHTML = picture({ skin: "pond", rows, gone: off, chosen: "heron", states: new Map(Object.entries(cutResult(cuts[1], off))), path: new Set(["heron>perch", "perch>minnow", "minnow>daphnia", "daphnia>algae"]), live: false });
  $("fig-exactness").innerHTML = `<svg viewBox="0 0 560 400" class="square" role="img" aria-label="A square in four parts: old with old, new with old, old with new, and new with new"><rect x="110" y="60" width="270" height="210"/><rect x="380" y="60" width="110" height="210" class="strip"/><rect x="110" y="270" width="270" height="90" class="strip"/><rect x="380" y="270" width="110" height="90" class="corner"/>
    <text x="245" y="172">A ⋈ B</text><text x="435" y="172">ΔA ⋈ B</text><text x="245" y="322">A ⋈ ΔB</text><text x="435" y="322" class="on">ΔA ⋈ ΔB</text><g class="side"><text x="245" y="42">old passengers</text><text x="435" y="42">new</text><text x="56" y="172">old boats</text><text x="56" y="322">new boats</text></g></svg>`;
  $("fig-time").innerHTML = still("board", { about: 10, learned: 22, task: 1 });
  const w = worlds.find(x => x.real), first = t => t.split(".")[0].replace(/^T/, "t");
  $("fig-limits").innerHTML = `<table class="two"><thead><tr><th></th><th>World A: ${first(w.a)}</th><th>World B: ${first(w.b)}</th></tr></thead><tbody><tr><td>Answer of the shop</td><td>201, created</td><td>201, created</td></tr><tr><td>Waiting messages</td><td>0</td><td>0</td></tr><tr class="hit"><td>Messages without a receipt</td><td>1</td><td>0</td></tr><tr><td>Correct answer: orders in the database</td><td>0</td><td>1</td></tr></tbody></table>`;
  $("fig-speed").innerHTML = speedChart();
}
