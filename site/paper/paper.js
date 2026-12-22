// The figures of the paper. Each figure has one small state, a pure drawing and the same numbers in its formula.
import { picture, place, skins } from "../draw.js";
import { openWorld, recompute, why, ORDER, link } from "../engine.js";
import { things, rows } from "../pond.js";
import { games } from "../games.js";
import { board, signals, worlds } from "../puzzles.js";
import { mountCost } from "../cost.js";
import { speedChart } from "../plan.js";
const $ = id => document.getElementById(id), pond = skins.pond, say = v => pond.say[v], low = t => pond.names[t].toLowerCase();
const list = a => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a.at(-1);
const facts = (gone = [], off = []) => { const have = rows.filter(r => !gone.includes(r.id)); return { have, value: recompute(things, have, off).value }; };
const pathOf = (have, off, tag) => new Set(why(things, have, off, tag).path.map(l => link(l.from, l.to)));
const map = o => new Map(Object.entries(o));
const toggle = (a, x) => a.includes(x) ? a.filter(y => y !== x) : [...a, x];

// mount: draw(state) gives the drawing, the numbers of the formula and the controls. act(state, dataset) gives the next state.
function figure(id, first, { draw, act }) {
  const el = $("fig-" + id), num = $("num-" + id);
  let s = first, held;
  const render = () => {
    const out = draw(s), focus = document.activeElement, mark = el.contains(focus) && ["rec", "tag", "set"].find(k => focus.dataset?.[k]), left = el.querySelector(".scroll")?.scrollLeft;
    if (held) { el.querySelector(".draw").innerHTML = out.drawing; for (const b of el.querySelectorAll("label b")) b.textContent = out.values[b.dataset.of]; }
    else el.innerHTML = `<div class="draw scroll">${out.drawing}</div>${out.controls ? `<div class="controls">${out.controls}</div>` : ""}`;
    if (left) el.querySelector(".scroll").scrollLeft = left;
    if (num) num.innerHTML = out.numbers;
    if (mark && !held) el.querySelector(`[data-${mark}="${focus.dataset[mark]}"]`)?.focus({ preventScroll: true });
  };
  const go = d => { const next = act(s, d); if (next !== s) { s = next; render(); } };
  el.addEventListener("click", e => { const t = e.target.closest("[data-rec],[data-tag],[data-set]"); if (t) go({ ...t.dataset }); });
  el.addEventListener("keydown", e => { const t = e.target.closest("[data-rec],[data-tag]"); if (t && /^(Enter| )$/.test(e.key)) { e.preventDefault(); go({ ...t.dataset }); } });
  el.addEventListener("input", e => { if (e.target.type === "range") { held = e.target; go({ slide: held.name, value: +held.value }); held = null; } });
  render();
}
const slider = (name, text, value, max, shown, min = 0) => `<label class="slide">${text} <b data-of="${name}">${shown}</b><input type="range" name="${name}" min="${min}" max="${max}" value="${value}"></label>`;
const check = (set, on, text) => `<button data-set="${set}" aria-pressed="${on}">${text}</button>`;

const hares = games.find(g => g.id === "hares"), clocks = games.find(g => g.id === "board");
figure("identity", { vet: true }, {
  act: s => ({ vet: !s.vet }),
  draw: s => ({
    drawing: hares.show({ round: s.vet ? 1 : 0, animals: 0, tags: 0, done: true, ok: true }).stage,
    controls: check("vet", s.vet, "The vet confirms J"),
    numbers: s.vet ? "S has one pair: (north J, south J). The three records with different keys give <b>2 hares</b>." : "S is empty. The three records with different keys give <b>3 hares</b>.",
  }),
});
figure("support", { gone: [] }, {
  act: (s, d) => d.rec ? { gone: toggle(s.gone, d.rec) } : s,
  draw: s => {
    const { have, value } = facts(s.gone), w = ["r2", "r3"].map(r => s.gone.includes(r) ? 0 : 1), sum = w[0] + w[1];
    return { drawing: picture({ skin: "pond", rows, gone: new Set(s.gone), states: map(value), chosen: "heron", path: value.heron === "Yes" ? pathOf(have, [], "heron") : new Set(), live: "records" }),
      numbers: `Link from heron to minnow: w = ${w[0]} + ${w[1]} = <b>${sum}</b>. ${sum ? "The link is in the graph." : "The link is not in the graph."} The heron is <b>${say(value.heron)}</b>.` };
  },
});
figure("change", { gone: [], at: "minnow", touched: [] }, {
  act: (s, d) => {
    if (d.tag) return { ...s, at: d.tag };
    const w = openWorld(things), row = rows.find(r => r.id === d.rec); w.apply(facts(s.gone).have.map(row => ({ w: 1, row })));
    return { ...s, gone: toggle(s.gone, d.rec), touched: [...w.apply([{ w: s.gone.includes(d.rec) ? 1 : -1, row }]).touched] };
  },
  draw: s => {
    const { have, value } = facts(s.gone), next = [...new Set(have.filter(r => r.from === s.at).map(r => r.to))], start = things.find(t => t.tag === s.at).base ? "Yes" : "No";
    const inner = next.map(t => `v(${low(t)})`), vals = next.map(t => value[t] === "Yes" ? "Yes" : value[t]);
    return { drawing: picture({ skin: "pond", rows, gone: new Set(s.gone), states: map(value), chosen: s.at, touched: new Set(s.touched), path: new Set(next.map(t => link(s.at, t))) }),
      numbers: `v(${low(s.at)}) = max(${[start, ...inner].join(", ")}) = max(${[start, ...vals].join(", ")}) = <b>${value[s.at]}</b>.${s.touched.length ? ` T contains ${s.touched.length} of 8 items.` : ""}` };
  },
});
figure("exactness", { a: 6, da: 2, b: 4, db: 2 }, {
  act: (s, d) => d.slide ? { ...s, [d.slide]: d.value } : s,
  draw: ({ a, da, b, db }) => {
    const U = 38, X = 118, Y = 46, part = (x, y, w, h, cls, sym, t) => w && h ? `<g class="part ${cls}" data-sym="exactness-${sym}"><rect x="${x}" y="${y}" width="${w * U}" height="${h * U}"/><text x="${x + w * U / 2}" y="${y + h * U / 2 + 6}">${t}</text></g>` : "";
    return { values: { a, da, b, db },
      drawing: `<svg viewBox="0 0 560 ${Y + 7 * U + 12}" class="square" role="img" aria-label="${a} old and ${da} new passengers, ${b} old and ${db} new boats">${part(X, Y, a, b, "", 0, a * b)}${part(X + a * U, Y, da, b, "strip", 2, da * b)}${part(X, Y + b * U, a, db, "strip", 3, a * db)}${part(X + a * U, Y + b * U, da, db, "corner", 4, da * db)}
        <g class="side"><text x="${X + a * U / 2}" y="${Y - 14}">${a ? "old passengers" : ""}</text>${da ? `<text x="${X + (a + da / 2) * U}" y="${Y - 14}">new</text>` : ""}<text x="56" y="${Y + b * U / 2 + 6}">${b ? "old boats" : ""}</text>${db ? `<text x="56" y="${Y + (b + db / 2) * U + 6}">new boats</text>` : ""}</g></svg>`,
      controls: slider("a", "Old passengers", a, 8, a) + slider("da", "New passengers", da, 3, da) + slider("b", "Old boats", b, 5, b) + slider("db", "New boats", db, 2, db),
      numbers: `All cards have the same key here. ${da} · ${b} + ${a} · ${db} + ${da} · ${db} = <b>${da * b + a * db + da * db}</b> new pairs. The clerk finds ${da * b + a * db}${da * db ? ` and forgets <b>${da * db}</b>` : ""}.` };
  },
});
const clock = m => { const t = 350 + m; return String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0"); };
figure("time", { about: 10, learned: 22 }, {
  act: (s, d) => d.slide ? { ...s, [d.slide]: d.value } : s,
  draw: s => {
    const r = board(s.about, s.learned), n = signals.filter(q => q.about <= s.about && q.learned <= s.learned).length;
    return { values: { about: clock(s.about), learned: clock(s.learned) }, drawing: clocks.show({ ...s, task: 0 }).stage,
      controls: slider("about", "t: the time of the event", s.about, 15, clock(s.about)) + slider("learned", "n: the time of the evidence", s.learned, 30, clock(s.learned)),
      numbers: `a(${clock(s.about)}, ${clock(s.learned)}) uses ${n} of 4 records. ${r ? `The last one is record ${r.id}: <b>${r.signal}</b>.` : "<b>No record</b> can answer."}` };
  },
});
const order = worlds.find(w => w.real), reads = [["The answer of the shop", "201", "201"], ["The number of waiting messages", "0", "0"], ["The number of messages without a receipt", "1", "0"]];
figure("limits", { use: [0, 1] }, {
  act: (s, d) => d.set ? { use: toggle(s.use, +d.set).sort() } : s,
  draw: s => {
    const O = i => s.use.length ? "(" + s.use.map(u => reads[u][i]).join(", ") + ")" : "( )", same = O(1) === O(2);
    return { drawing: `<table class="two"><thead><tr><th>Reading</th><th>World a: the reader is paused</th><th>World b: the reader resumed</th></tr></thead><tbody>${reads.map(([t, a, b], i) => `<tr class="${s.use.includes(i) ? "used" : "unused"}" data-sym="limits-1"><td>${check(i, s.use.includes(i), t)}</td><td>${a}</td><td>${b}</td></tr>`).join("")}<tr class="truth" data-sym="limits-2"><td>The correct answer: orders in the database</td><td>0</td><td>1</td></tr></tbody></table>`,
      numbers: `O(a) = ${O(1)} and O(b) = ${O(2)}. ${same ? "The records are equal, but q(a) = 0 and q(b) = 1. <b>No rule is correct in both worlds.</b>" : "The records are different. <b>A correct rule exists.</b>"}` };
  },
});
mountCost($("fig-cost"));
$("fig-speed").innerHTML = `<div class="scroll">${speedChart()}</div>`;

// A symbol has the same name in the formula, in its list, in the text and in the figure. Point to one, and all of them light up.
const light = (sym, on) => { for (const e of document.querySelectorAll(`[data-sym="${sym}"]`)) e.classList.toggle("lit", on); };
let pinned;
document.addEventListener("pointerover", e => { const t = e.target.closest?.("[data-sym]"); if (t) light(t.dataset.sym, true); });
document.addEventListener("pointerout", e => { const t = e.target.closest?.("[data-sym]"); if (t && t.dataset.sym !== pinned) light(t.dataset.sym, false); });
document.addEventListener("click", e => { const t = e.target.closest?.(".math [data-sym], p [data-sym]"); if (pinned) light(pinned, false); pinned = t && t.dataset.sym !== pinned ? t.dataset.sym : undefined; if (pinned) light(pinned, true); for (const b of document.querySelectorAll(".symbols button")) b.setAttribute("aria-pressed", b.dataset.sym === pinned); });

// The idea, drawn: the page moves, and the picture stays.
const scenes = [
  { states: false }, { at: "kite", path: true }, { gone: ["r10"], at: "midge" },
  { gone: ["r10"], touched: ["midge", "minnow", "frog", "perch", "heron", "kite"] }, { gone: ["r10"], off: ["lens"], at: "midge" },
];
const story = document.querySelector(".story"), box = document.createElement("div");
box.className = "storyboard"; box.innerHTML = `<div class="scene"></div>`; story.before(box); box.append(story);
let shown = -1;
const scene = i => {
  if (i === shown) return; shown = i;
  const c = scenes[i], { have, value } = facts(c.gone, c.off);
  box.querySelector(".scene").innerHTML = picture({ skin: "pond", rows, gone: new Set(c.gone), dark: new Set(c.off), states: c.states === false ? undefined : map(value), chosen: c.at, touched: new Set(c.touched), path: c.path ? pathOf(have, [], c.at) : new Set(), live: false });
  [...story.children].forEach((li, n) => li.classList.toggle("now", n === i));
};
const follow = () => { const mid = innerHeight * .62; let i = 0; [...story.children].forEach((li, n) => { if (li.getBoundingClientRect().top < mid) i = n; }); scene(i); };
addEventListener("scroll", follow, { passive: true }); addEventListener("resize", follow); follow();
