// The live check. Random histories, the page engine, a separate full calculation, and an optional planted fault.
import { openWorld, recompute, random, randomJoinHistory, joinAgrees, possible, shrink } from "./engine.js";
import { things, rows } from "./pond.js";
const sensors = ["bank", "deck", "lens"], num = n => n.toLocaleString("en-US");

// fault: "path" forgets to look above a change. It is wrong on purpose.
export function graphHistory(seed, fault, steps = 12) {
  const rnd = random(seed), have = new Map(rows.map(r => [r.id, r])), dark = new Set(), world = openWorld(things), log = [];
  world.apply(rows.map(row => ({ w: 1, row })));
  const shown = new Map(world.states());
  for (let i = 0; i < steps; i++) {
    const batch = [], text = [];
    for (let n = 0, m = 1 + Math.floor(rnd() * 2); n < m; n++) {
      if (rnd() < .2) { const sensor = sensors[Math.floor(rnd() * 3)], on = dark.has(sensor); on ? dark.delete(sensor) : dark.add(sensor); batch.push({ sensor, on }); text.push(`${sensor} camera ${on ? "on" : "off"}`); }
      else if (have.size && rnd() < .55) { const row = [...have.values()][Math.floor(rnd() * have.size)]; have.delete(row.id); batch.push({ w: -1, row }); text.push(`withdraw ${row.from} eats ${row.to}`); }
      else { const pick = () => things[Math.floor(rnd() * things.length)].tag, row = { id: `n${i}.${n}`, from: pick(), to: pick() }; have.set(row.id, row); batch.push({ w: 1, row }); text.push(`add ${row.from} eats ${row.to}`); }
    }
    const { states } = world.apply(batch), direct = new Set(batch.flatMap(c => c.sensor ? things.filter(t => t.sensor === c.sensor).map(t => t.tag) : [c.row.from]));
    for (const s of states) if (!fault || direct.has(s.tag)) shown.set(s.tag, s.is);
    log.push(text.join(", "));
    const want = recompute(things, [...have.values()], [...dark]).value, bad = things.find(t => shown.get(t.tag) !== want[t.tag]);
    if (bad) return { batches: i + 1, log, bad: bad.tag, got: shown.get(bad.tag), want: want[bad.tag] };
  }
  return { batches: steps };
}

export function mountCheck(el) {
  el.innerHTML = `<div class="tools"><button class="main" data-run>Run 2,000 random histories</button><label><input type="checkbox" id="faultPath"> Fault 1: do not calculate the items above a change</label><label><input type="checkbox" id="faultJoin"> Fault 2: forget the pairs that are new on both sides</label></div>
    <div class="meter"><i></i></div><div class="checks" aria-live="polite"><p class="quiet">This check examines the small engine on this page. It uses the same 2,000 random histories on each computer.</p></div>`;
  const $ = q => el.querySelector(q);
  let running = 0;
  $("#faultPath").onchange = $("#faultJoin").onchange = () => { running++; $(".meter i").style.width = 0; $(".checks").innerHTML = `<p class="quiet">You changed the faults. Start the check again.</p>`; };
  $("[data-run]").onclick = async () => {
    const me = ++running, fault = $("#faultPath").checked, term = !$("#faultJoin").checked, out = { batches: 0, joins: 0, graphBad: 0, joinBad: 0 };
    let first, firstJoin;
    for (let seed = 1; seed <= 2000; seed++) {
      const g = graphHistory(seed, fault), h = randomJoinHistory(random(seed)), j = joinAgrees(h, term);
      out.batches += g.batches; out.joins += j ? j.step + 1 : h.length;
      if (g.bad) { out.graphBad++; if (!first || g.log.length < first.log.length) first = g; }
      if (j) { out.joinBad++; firstJoin ??= h; }
      if (seed % 100 === 0) {
        $(".meter i").style.width = seed / 20 + "%";
        await new Promise(r => setTimeout(r)); if (me !== running) return;
      }
    }
    const rowText = (r, side) => `${r.w > 0 ? "add" : "withdraw"} ${side} (${r.k}, ${r.v})`;
    const small = firstJoin && shrink(firstJoin, s => possible(s) && joinAgrees(s, term));
    $(".checks").innerHTML = `<div class="result ${out.graphBad ? "bad" : "good"}"><b>${out.graphBad ? num(out.graphBad) + " of 2,000 histories give an incorrect result" : "No difference"}</b><p>The pond rule: the page compared the incremental calculation with a recalculation after each of ${num(out.batches)} groups of changes.</p>
      ${first ? `<p>The shortest history with an incorrect result: ${first.log.join(", then ")}. The engine with the fault gives ${skinWord(first.got)} for the ${first.bad}. The correct result is ${skinWord(first.want)}.</p>` : ""}</div>
      <div class="result ${out.joinBad ? "bad" : "good"}"><b>${out.joinBad ? num(out.joinBad) + " of 2,000 histories give an incorrect result" : "No difference"}</b><p>The join: ${num(out.joins)} groups of changes, with changes on both sides.</p>
      ${small ? `<p>The page removed each change that is not necessary for the fault. These changes stay: ${small.map(s => [...s.da.map(r => rowText(r, "left")), ...s.db.map(r => rowText(r, "right"))].join(" and ")).join(", then ")}. Both rows are new in the same group of changes.</p>` : ""}</div>`;
  };
}
const skinWord = v => ({ Yes: "Fed", No: "Hungry", Unknown: "Unknown" })[v];
