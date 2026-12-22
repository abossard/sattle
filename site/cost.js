import { openWorld, recompute, city } from "./engine.js";
import { things, rows } from "./home.js";
const num = n => n.toLocaleString("en-US");

// The rows that one change reads, and the rows that a recalculation reads, in a city with n homes.
export function measure(n, id = "r8#0") {
  const c = city({ things, rows }, n), w = openWorld(c.things), row = c.rows.find(r => r.id === id);
  w.apply(c.rows.map(row => ({ w: 1, row })));
  const { work, touched } = w.apply([{ w: -1, row }]);
  return { one: work, items: touched.size, all: recompute(c.things, c.rows.filter(r => r !== row)).work };
}
export function mountCost(el) {
  const sizes = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
  el.innerHTML = `<label class="slide">Number of homes in the city <b></b><input id="homes" type="range" min="0" max="${sizes.length - 1}" value="6"></label><div class="pair"></div>
    <details><summary>Show the numbers in a table</summary><table><thead><tr><th>Homes</th><th>One plug</th><th>The main cable</th><th>Recalculation</th></tr></thead><tbody>${[1, 10, 100, 1000].map(n => { const a = measure(n), b = measure(n, "main"); return `<tr><td>${num(n)}</td><td>${num(a.one)} rows</td><td>${num(b.one)} rows</td><td>${num(a.all)} rows</td></tr>`; }).join("")}</tbody></table></details>`;
  const draw = () => {
    const n = sizes[el.querySelector("input").value], a = measure(n), b = measure(n, "main"), max = Math.max(a.all, b.all, b.one);
    el.querySelector("label b").textContent = num(n);
    el.querySelector(".pair").innerHTML = [["Mia pulls the plug of the power strip.", a], ["A digger cuts the main cable of the city.", b]].map(([t, r]) => `<div><h3>${t}</h3><p class="quiet">${num(r.items)} of ${num(n * 11 + 2)} items calculated again</p><div class="bars"><div><span>Incremental calculation</span><b>${num(r.one)} rows</b><i class="live" style="width:${Math.max(r.one / max * 100, .4)}%"></i></div><div><span>Recalculation</span><b>${num(r.all)} rows</b><i style="width:${r.all / max * 100}%"></i></div></div></div>`).join("");
  };
  el.querySelector("input").oninput = draw; draw();
}
