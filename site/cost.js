import { openWorld, recompute, manyPonds } from "./engine.js";
import { things, rows } from "./pond.js";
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
