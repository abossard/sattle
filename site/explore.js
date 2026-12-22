import { picture, skins } from "./draw.js";
import { ORDER } from "./engine.js";
const list = a => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a.at(-1);
const num = n => n.toLocaleString("en-US");

export function reason(v) {
  const k = skins[v.skin], name = t => k.names[t], here = name(v.chosen), w = v.why, rec = l => (l.rows.length > 1 ? "records " : "record ") + list(l.rows.map(r => r.id.slice(1)));
  const steps = w.path.map(l => `<li>${name(l.from)} ${k.verb} ${name(l.to).toLowerCase()} <span class="ref">${rec(l)}</span></li>`);
  if (w.value === "Yes") steps.push(`<li>${name(w.end)} is the source.</li>`);
  if (w.value === "Unknown") steps.push(`<li>The ${k.sensors[{ heron: "bank", kite: "bank", frog: "bank", perch: "deck", minnow: "deck" }[w.end] ?? "lens"].toLowerCase()} is off. Thus a missing record about the ${name(w.end).toLowerCase()} is not evidence.</li>`);
  if (w.value === "No") steps.push(`<li>The rule examined: ${list(w.seen.map(t => name(t).toLowerCase()))}. No path reaches the source.</li><li>${v.gaps ? "All " + (v.skin === "pond" ? "cameras" : "probes") + " for these items are on." : "This rule does not show gaps."}</li>`);
  const c = v.critical.map(id => id.slice(1));
  const depend = w.value === "No" ? "" : c.length ? `This result needs ${c.length > 1 ? "each of the records " : "record "}${list(c)}.` : w.path.length ? "No single withdrawal changes this result. A second path supports it." : "";
  return `<h2 class="h3">${here}: <span class="${w.value}">${k.say[w.value]}</span></h2><ol class="why">${steps.join("")}</ol><p class="quiet">${depend}</p>`;
}
export function cost(v) {
  const a = v.entry?.cost ?? 0, max = Math.max(a, v.full), wide = n => `width:${Math.max(n / max * 100, .4)}%`;
  return `<div class="bars"><div><span>Incremental calculation</span><b>${v.entry ? num(a) + " rows" : "no change yet"}</b><i style="${wide(a)}" class="live"></i></div><div><span>Recalculation</span><b>${num(v.full)} rows</b><i style="${wide(v.full)}"></i></div></div>`;
}

export function mountExplore(el, ws, small) {
  const pathOf = v => new Set(v.why.path.map(l => l.from + ">" + l.to));
  el.innerHTML = small ? `<p class="means"></p><p class="quiet swipe">Move the picture to the side to see all eight animals.</p><div class="scene scroll"></div><div class="under"><div><p class="said" aria-live="polite"></p><section class="answer" aria-live="polite"></section></div><div><p class="quiet">Work for one change in 100 such ponds</p><div class="cost"></div></div></div>` : `
    <div class="tools"><div class="seg" role="group" aria-label="Names">${Object.entries(skins).map(([k, x]) => `<button data-skin="${k}">${x.name}</button>`).join("")}</div>
      <label>Size <select id="size">${[1, 10, 100, 1000].map(n => `<option value="${n}">${num(n)} ${n > 1 ? "copies" : "copy"} of this graph</option>`).join("")}</select></label>
      <span class="grow"></span><button data-do="undo">Undo</button><button data-do="reset">Start again</button></div>
    <p class="means"></p><p class="quiet swipe">Move the picture to the side to see all eight items.</p><div class="bench"><div><div class="scene scroll"></div><div class="rail"><label for="at">History</label><input id="at" type="range" min="0" step="1"><button data-do="now">Now</button><p class="said" aria-live="polite"></p></div>
    <section class="rule"><h2 class="h3">The rule</h2><div class="cards"><div><b>1. Read</b><p>Each record adds support to a link.</p></div><div><b>2. Start</b><p>The source is <select id="base" aria-label="Source"></select>. It starts as <span class="yesword"></span>.</p></div>
      <div><b>3. Show gaps</b><p><label><input type="checkbox" id="gaps"> If its <span class="eye"></span> is off, an item starts as Unknown.</label></p></div><div><b>4. Follow links</b><p>Each item gets the first value that it can reach in this order: <span class="order"></span>.</p></div></div>
      <details><summary>The same rule in GKQL</summary><p class="quiet">The Sattle engine used this text for one random history. The results agreed with this page at all 61 recorded times. </p><p class="fixed" hidden>You changed the rule on this page. This text shows the rule before your change.</p><div class="scroll"><pre id="gkql">The text loads when you open this part.</pre></div></details></section></div>
      <aside><section class="answer" aria-live="polite"></section><section><h2 class="h3">Work for the last change</h2><div class="cost"></div><p class="quiet">The numbers count the rows that a calculation reads. A row is one record, one link or one item.</p><p class="agree quiet"></p></section>
        <section><h2 class="h3">Evidence</h2><div class="sensors"></div><form class="add"><select id="addFrom" aria-label="From"></select><span class="verb"></span><select id="addTo" aria-label="To"></select><button>Add record</button></form></section></aside></div>`;
  const $ = q => el.querySelector(q);
  let told = "";
  const tell = (e, k, log) => { const [c] = e.changes; return e.undoes !== undefined ? "Undo: " + tell(log[e.undoes], k, log) : c.sensor ? `${k.sensors[c.sensor]} ${c.on ? "on" : "off"}` : e.text.startsWith("New") ? `New record: ${k.names[c.row.from]} ${k.verb} ${k.names[c.row.to].toLowerCase()}` : e.text; };
  function draw() {
    const v = ws.view(), k = skins[v.skin], focus = document.activeElement?.closest?.("[data-rec],[data-tag],[data-sensor],[data-do]"), kind = focus && el.contains(focus) && ["rec", "tag", "sensor", "do"].find(k => focus.dataset[k]), key = kind ? `[data-${kind}="${focus.dataset[kind]}"]` : null, left = $(".scene").scrollLeft;
    $(".scene").innerHTML = picture({ ...v, path: pathOf(v), dark: v.dark });
    $(".scene").scrollLeft = left;
    const refocus = () => { const t = key && $(key); if (key) (t && !t.disabled ? t : $("#at:not(:disabled)") ?? $("[data-do=reset]"))?.focus({ preventScroll: true }); };
    $(".cost").innerHTML = cost(v);
    const changed = v.touched.size;
    $(".said").textContent = v.entry ? `${tell(v.entry, k, v.log)}. ${changed ? `The engine calculated ${changed} of ${num(8 * v.size)} items again.` : v.entry.changes[0].sensor ? `The engine calculated no item again, because the rule does not use the ${v.skin === "pond" ? "cameras" : "probes"}.` : "The engine calculated no item again. A different record supports the same link."}` : small ? "Select a record number to withdraw it. Dashed rings then show the items that the engine calculates again." : "Select a record number to withdraw it. Select an item to see the reason for its result.";
    $(".means").textContent = k.means;
    const html = !small || v.entry || v.chosen !== "heron" ? reason(v) : "";
    if (html !== told) $(".answer").innerHTML = told = html;
    if (small) return refocus();
    $(".agree").textContent = v.agrees ? ((v.entry?.cost ?? 0) >= v.full ? "In one small graph, the incremental calculation can read more rows. Select a larger size. " : "") + "A separate recalculation gives the same results." : "The recalculation gives different results. This page has an error.";
    el.querySelectorAll("[data-skin]").forEach(b => b.setAttribute("aria-pressed", b.dataset.skin === v.skin));
    $("#size").value = v.size; $("#gaps").checked = v.gaps; $(".verb").textContent = k.verb; $(".eye").textContent = v.skin === "pond" ? "camera" : "probe"; $(".yesword").textContent = k.say.Yes;
    $(".order").textContent = [...ORDER].reverse().map(o => k.say[o]).join(", then ");
    $(".fixed").hidden = v.gaps && v.base === "algae";
    const options = Object.entries(k.names).map(([t, n]) => `<option value="${t}">${n}</option>`).join("");
    for (const [q, val] of [["#base", v.base], ["#addFrom", $("#addFrom").value || "kite"], ["#addTo", $("#addTo").value || "minnow"]]) { $(q).innerHTML = options; $(q).value = val; }
    for (const o of $("#addTo").options) o.disabled = o.value === $("#addFrom").value;
    $(".sensors").innerHTML = Object.entries(k.sensors).map(([t, n]) => `<button data-sensor="${t}" aria-pressed="${!v.dark.has(t)}">${n}: ${v.dark.has(t) ? "off" : "on"}</button>`).join("");
    $("#at").max = v.log.length; $("#at").value = v.at ?? v.log.length; $("#at").disabled = !v.log.length; $("[data-do=now]").disabled = v.now; $("[data-do=undo]").disabled = !v.canUndo;
    if (!v.now) $(".said").textContent = `This is the graph after ${v.at} of ${v.log.length} changes. ` + (v.entry ? "The last change was: " + tell(v.entry, k, v.log) + "." : "No change was present.");
    refocus();
  }
  const act = t => {
    const name = x => skins[ws.state.skin].names[x];
    if (t.dataset.rec) ws.toggle(t.dataset.rec); else if (t.dataset.tag) ws.set({ chosen: t.dataset.tag });
    else if (t.dataset.skin) ws.set({ skin: t.dataset.skin }); else if (t.dataset.sensor) ws.sensor(t.dataset.sensor, skins[ws.state.skin].sensors[t.dataset.sensor]);
    else if (t.dataset.do === "now") ws.set({ at: null }); else if (t.dataset.do) ws[t.dataset.do]();
  };
  const hot = "[data-rec],[data-tag],[data-skin],[data-sensor],[data-do]";
  el.addEventListener("click", e => { const t = e.target.closest(hot); if (t) act(t); });
  el.addEventListener("keydown", e => { const t = e.target.closest("[data-rec],[data-tag]"); if (t && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); act(t); } });
  if (!small) {
    $("#addFrom").onchange = draw;
    $("#size").onchange = e => ws.rule({ size: +e.target.value }); $("#base").onchange = e => ws.rule({ base: e.target.value }); $("#gaps").onchange = e => ws.rule({ gaps: e.target.checked });
    $("#at").oninput = e => ws.set({ at: +e.target.value === ws.state.log.length ? null : +e.target.value });
    $(".add").onsubmit = e => { e.preventDefault(); const k = skins[ws.state.skin], a = $("#addFrom").value, b = $("#addTo").value; if (a !== b) ws.add(a, b, `New record: ${k.names[a]} ${k.verb} ${k.names[b].toLowerCase()}`); };
    $("details").ontoggle = async () => { const r = await fetch("pond-rule.gkql.json"); $("#gkql").textContent = await r.text(); };
  }
  draw();
  return draw;
}
