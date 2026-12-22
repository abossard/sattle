// The figures of the paper. Each figure has one small state, a pure drawing and the same numbers in its formula.
import { picture, skins } from "../draw.js";
import { openWorld, recompute, why, link } from "../engine.js";
import { things, rows } from "../home.js";
import { games } from "../games.js";
import { board, signals, worlds } from "../puzzles.js";
import { mountCost } from "../cost.js";
import { speedChart } from "../plan.js";
const $ = id => document.getElementById(id), home = skins.home, say = v => home.say[v].toLowerCase(), name = t => home.names[t];
const facts = (gone = [], off = [], list = rows) => { const have = list.filter(r => !gone.includes(r.id)); return { have, value: recompute(things, have, off).value }; };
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

const clocks = games.find(g => g.id === "freezer");
figure("identity", { same: false }, {
  act: s => ({ same: !s.same }),
  draw: ({ same }) => {
    // Without the statement, the plan ends at "Fuse 2" and the street cable starts at "Baby room". A coffee stain hides the rest of the plan.
    const list = [{ tag: "freezer" }, { tag: "socket2" }, { tag: "fuse2", sensor: "stain" }, { tag: "baby" }, { tag: "station", base: true }], at = t => same && t === "baby" ? "fuse2" : t;
    const v = recompute(list.filter(t => !same || t.tag !== "baby"), [["freezer", "socket2"], ["socket2", "fuse2"], ["baby", "station"]].map(([from, to], i) => ({ id: i, from: at(from), to: at(to) })), ["stain"]).value;
    const box = (x, art, text, value, y = 150) => `<g class="thing ${value}" transform="translate(${x} ${y})"><g class="rough">${home.art[art]}</g><text y="${art === "freezer" ? 116 : 62}" class="mid big">${text}</text><text y="${art === "freezer" ? 138 : 84}" class="mid">${home.say[value]}</text></g>`;
    const wire = (x1, x2, y1 = 150, y2 = 150) => `<path class="link" d="M${x1} ${y1} Q${(x1 + x2) / 2} ${(y1 + y2) / 2 + 26} ${x2} ${y2}" marker-end="url(#tip)"/>`;
    return { drawing: `<svg viewBox="0 0 900 310" class="picture names" role="img" aria-label="${same ? "One fuse with two names. The freezer has power." : "Two names for a fuse. The freezer is Unknown."}">${wire(152, 262)}${wire(328, 438)}${same ? wire(530, 700, 150, 130) : wire(640, 716, 150, 134)}
      ${box(90, "freezer", "Freezer", v.freezer)}${box(294, "socket2", "Socket 2", v.socket2)}${same ? `${box(486, "fuse2", "Fuse 2 = Baby room", v.fuse2)}` : `${box(470, "fuse2", "Plan: Fuse 2", v.fuse2)}<path d="M500 96 C520 78 560 92 552 120 C548 146 508 142 498 126 C488 114 488 106 500 96Z" fill="#a9713f" opacity=".5"/>${box(612, "fuse1", "Label: Baby room", v.baby)}`}${box(780, "station", "Power station", v.station, 130)}
      ${same ? `<path class="rope" d="M400 40 Q486 8 572 40"/><text x="486" y="66" class="mid hand">“Is it off now?” “Yes, the freezer is quiet!”</text>` : ""}</svg>`,
      controls: check("same", same, "Mia switches “Baby room” off and listens"),
      numbers: same ? "S has one pair: (Fuse 2, Baby room). The names describe <b>one fuse</b>, and a path reaches the power station." : "S is empty. The two names describe <b>two fuses</b>, and the path of the freezer ends at “Fuse 2”." };
  },
});
figure("support", { gone: [] }, {
  act: (s, d) => d.rec ? { gone: toggle(s.gone, d.rec) } : s,
  draw: s => {
    const { have, value } = facts(s.gone), w = ["r9", "r10"].map(r => s.gone.includes(r) ? 0 : 1), sum = w[0] + w[1];
    return { drawing: picture({ rows, gone: new Set(s.gone), states: map(value), chosen: "phone", path: value.phone === "Yes" ? pathOf(have, [], "phone") : new Set(), live: "records" }),
      numbers: `From socket 1 to fuse 1: w = ${w[0]} + ${w[1]} = <b>${sum}</b>. ${sum ? "The connection is in the graph." : "The connection is not in the graph."} Dad’s phone: <b>${say(value.phone)}</b>.` };
  },
});
figure("change", { gone: [], at: "phone", touched: [] }, {
  act: (s, d) => {
    if (d.tag) return { ...s, at: d.tag };
    const w = openWorld(things), row = rows.find(r => r.id === d.rec); w.apply(facts(s.gone).have.map(row => ({ w: 1, row })));
    return { ...s, gone: toggle(s.gone, d.rec), touched: [...w.apply([{ w: s.gone.includes(d.rec) ? 1 : -1, row }]).touched] };
  },
  draw: s => {
    const { have, value } = facts(s.gone), next = [...new Set(have.filter(r => r.from === s.at).map(r => r.to))], start = things.find(t => t.tag === s.at).base ? "Yes" : "No";
    return { drawing: picture({ rows, gone: new Set(s.gone), states: map(value), chosen: s.at, touched: new Set(s.touched), path: new Set(next.map(t => link(s.at, t))) }),
      numbers: `v(${name(s.at)}) = max(${[start, ...next.map(t => `v(${name(t)})`)].join(", ")}) = max(${[start, ...next.map(t => value[t])].join(", ")}) = <b>${value[s.at]}</b>.${s.touched.length ? ` T contains ${s.touched.length} of 12 things.` : ""}` };
  },
});
figure("exactness", { a: 6, da: 2, b: 4, db: 2 }, {
  act: (s, d) => d.slide ? { ...s, [d.slide]: d.value } : s,
  draw: ({ a, da, b, db }) => {
    const U = 38, X = 118, Y = 46, part = (x, y, w, h, cls, sym, t) => w && h ? `<g class="part ${cls}" data-sym="exactness-${sym}"><rect x="${x}" y="${y}" width="${w * U}" height="${h * U}"/><text x="${x + w * U / 2}" y="${y + h * U / 2 + 6}">${t}</text></g>` : "";
    return { values: { a, da, b, db },
      drawing: `<svg viewBox="0 0 560 ${Y + 7 * U + 12}" class="square" role="img" aria-label="${a} old and ${da} new devices, ${b} old and ${db} new strips">${part(X, Y, a, b, "", 0, a * b)}${part(X + a * U, Y, da, b, "strip", 2, da * b)}${part(X, Y + b * U, a, db, "strip", 3, a * db)}${part(X + a * U, Y + b * U, da, db, "corner", 4, da * db)}
        <g class="side"><text x="${X + a * U / 2}" y="${Y - 14}">${a ? "old devices" : ""}</text>${da ? `<text x="${X + (a + da / 2) * U}" y="${Y - 14}">new</text>` : ""}<text x="56" y="${Y + b * U / 2 + 6}">${b ? "old strips" : ""}</text>${db ? `<text x="56" y="${Y + (b + db / 2) * U + 6}">new strips</text>` : ""}</g></svg>`,
      controls: slider("a", "Old devices", a, 8, a) + slider("da", "New devices", da, 3, da) + slider("b", "Old strips", b, 5, b) + slider("db", "New strips", db, 2, db),
      numbers: `Here, each device fits each strip. ${da} · ${b} + ${a} · ${db} + ${da} · ${db} = <b>${da * b + a * db + da * db}</b> new pairs. Bob finds ${da * b + a * db}${da * db ? ` and forgets <b>${da * db}</b>` : ""}.` };
  },
});
const clock = h => String(12 + (h >> 1)).padStart(2, "0") + (h % 2 ? ":30" : ":00");
figure("time", { about: 8, learned: 8 }, {
  act: (s, d) => d.slide ? { ...s, [d.slide]: d.value } : s,
  draw: s => {
    const r = board(s.about, s.learned), n = signals.filter(q => q.about <= s.about && q.learned <= s.learned).length;
    return { values: { about: clock(s.about), learned: clock(s.learned) }, drawing: clocks.show({ ...s, task: 0 }).stage,
      controls: slider("about", "t: the time that you ask about", s.about, 12, clock(s.about)) + slider("learned", "n: the time of your notes", s.learned, 18, clock(s.learned)),
      numbers: `a(${clock(s.about)}, ${clock(s.learned)}) uses ${n} of 3 notes. ${r ? `The last one is from ${r.who}: “${r.says}” <b>${r.power ? "Has power" : "No power"}.</b>` : "<b>No note</b> can answer."}` };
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
const loop = [...rows, { id: "r14", from: "strip", to: "strip" }];
const scenes = [
  { gone: ["r8"], list: loop, at: "tv" }, { at: "tv", path: true }, { gone: ["r8"], touched: ["strip", "tv", "lamp", "phone", "lights"] },
  { gone: ["r8"], list: loop, at: "strip" }, { gone: ["r8"], off: ["cat"], at: "tv" },
];
const story = document.querySelector(".story"), box = document.createElement("div");
box.className = "storyboard"; box.innerHTML = `<div class="scene"></div>`; story.before(box); box.append(story);
let shown = -1;
const scene = i => {
  if (i === shown) return; shown = i;
  const c = scenes[i], { have, value } = facts(c.gone, c.off, c.list);
  box.querySelector(".scene").innerHTML = picture({ rows: c.list ?? rows, gone: new Set(c.gone), dark: new Set(c.off), states: map(value), chosen: c.at, touched: new Set(c.touched), path: c.path ? pathOf(have, [], c.at) : new Set(), live: false });
  [...story.children].forEach((li, n) => li.classList.toggle("now", n === i));
};
const follow = () => { const mid = innerHeight * .62; let i = 0; [...story.children].forEach((li, n) => { if (li.getBoundingClientRect().top < mid) i = n; }); scene(i); };
addEventListener("scroll", follow, { passive: true }); addEventListener("resize", follow); follow();
