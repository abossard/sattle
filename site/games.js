import { picture, skins } from "./draw.js";
import { rows } from "./home.js";
import * as P from "./puzzles.js";
const k = skins.home, names = k.names, the = t => /^(fuse|socket)/.test(t) ? names[t].toLowerCase() : t === "phone" ? "phone" : t === "tv" ? "TV" : names[t].toLowerCase(), list = a => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a.at(-1);
const clock = h => { const t = 720 + h * 30; return String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0"); };
const good = t => `<p class="verdict good" role="status">${t}</p>`, bad = t => `<p class="verdict bad" role="status">${t}</p>`, plain = t => `<p class="verdict" role="status">${t}</p>`;
const answers = r => new Map(Object.entries(r));
const button = (id, text, main) => `<button data-a="${id}"${main ? ' class="main"' : ""}>${text}</button>`;
const o = 'stroke="var(--ink)" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"';

// Each game: data, a first state, a pure `next(state, action)` and a pure `show(state)`.
export const games = [
  { id: "dark", title: "What goes dark?", idea: "Change", hook: "Something changes at home. Select each thing that the engine must calculate again. Leave the others alone.",
    first: { round: 0, pick: [], done: false, won: 0 }, rounds: P.waves.length,
    next(s, a) {
      if (a.tag && !s.done) return { ...s, pick: s.pick.includes(a.tag) ? s.pick.filter(t => t !== a.tag) : [...s.pick, a.tag] };
      if (a.a === "check") { const want = P.waveAnswer(s.round), ok = want.size === s.pick.length && s.pick.every(t => want.has(t)); return { ...s, done: true, ok, won: s.won + ok }; }
      if (a.a === "next") return { ...this.first, round: (s.round + 1) % P.waves.length, won: s.round + 1 === P.waves.length ? 0 : s.won };
      if (a.a === "again") return { ...s, pick: [], done: false, won: s.won - s.ok };
      return s;
    },
    solved: s => s.won === P.waves.length && s.done,
    show(s) {
      const w = P.waves[s.round], want = P.waveAnswer(s.round), c = w.changes[0], gone = new Set(c.w === -1 ? [c.row.id] : []), dark = new Set(c.sensor ? [c.sensor] : []);
      const missed = [...want].filter(t => !s.pick.includes(t)), extra = s.pick.filter(t => !want.has(t));
      return { text: `<h3>${w.text}</h3>${s.done ? (s.ok ? good("Correct.") : bad([missed.length && `You missed: ${list(missed.map(the))}.`, extra.length && `Not necessary: ${list(extra.map(the))}.`].filter(Boolean).join(" "))) + `<p>${w.after}</p>${s.round + 1 === P.waves.length && s.won < P.waves.length ? `<p>${s.won} of 5 rounds are correct. Correct all 5 rounds to complete the game.</p>` : ""}` : `<p class="quiet">${s.pick.length ? "You selected: " + list(s.pick.map(the)) + "." : "You selected nothing. That can be correct."}</p>`}
        <div class="row">${s.done ? button("next", s.round + 1 === P.waves.length ? "Start again" : "Next change", true) + button("again", "Try this one again") : button("check", "Check", true)}</div>`,
        stage: picture({ rows, gone, dark, touched: s.done ? want : new Set(s.pick), picked: new Set(s.pick), live: "items", states: s.done ? answers(P.cutResult({ rows }, new Set([...gone, ...dark]))) : undefined }) };
    } },
  { id: "phone", title: "Turn off Dad’s phone", idea: "Support", hook: "It is midnight, and Dad still reads the news. Pull as few plugs as possible.",
    first: { round: 0, off: [], won: [] }, rounds: P.cuts.length,
    next(s, a) {
      const t = a.rec ?? a.sensor;
      if (t) return P.fixed.includes(t) ? { ...s, wall: true } : { ...s, wall: false, off: s.off.includes(t) ? s.off.filter(x => x !== t) : [...s.off, t] };
      if (a.a === "next") return { ...s, round: (s.round + 1) % P.cuts.length, off: [], won: this.best(s) ? [...new Set([...s.won, s.round])] : s.won };
      if (a.a === "clear") return { ...s, off: [] };
      return s;
    },
    best(s) { const l = P.cuts[s.round]; return P.cutResult(l, new Set(s.off))[l.tag] === l.want && s.off.length === P.fewest(l).n; },
    solved(s) { return new Set([...s.won, ...(this.best(s) ? [s.round] : [])]).size === P.cuts.length; },
    show(s) {
      const l = P.cuts[s.round], off = new Set(s.off), result = P.cutResult(l, off), min = P.fewest(l), hit = result[l.tag] === l.want, n = s.off.length;
      return { text: `<h3>${l.goal}</h3><p>Now the ${the(l.tag)}: <b>${k.say[result[l.tag]]}</b>. Actions: <b>${n}</b>.</p>
        ${hit ? (n === min.n ? good(`${n === 1 ? "One action" : n + " actions"}. A smaller number is not possible. This page tried each smaller set.${min.found.length > 1 ? ` There are ${min.found.length} solutions of this size.` : ""}`) + `<p>${l.after}</p>` : plain(`It works. ${min.n} ${min.n === 1 ? "action is" : "actions are"} sufficient.`)) : `<p class="quiet">${s.wall ? "This wire is in the wall. You cannot pull it." : l.want === "Unknown" ? "No power means that you know where each plug is. For Unknown, something must hide a plug." : "Select a number to pull the plug or to switch the fuse."}</p>`}
        <div class="row"><button data-sensor="cat" aria-pressed="${off.has("cat")}">${off.has("cat") ? k.cat[1] : k.cat[2]}</button></div>
        <div class="row">${button("next", s.round + 1 === P.cuts.length ? "First goal" : "Next goal", hit && n === min.n)}${button("clear", "Start again")}</div>`,
        stage: picture({ rows: l.rows, gone: off, dark: new Set(off.has("cat") ? ["cat"] : []), chosen: l.tag, live: "records", states: answers(result) }) };
    } },
  { id: "worlds", title: "The fridge light", idea: "Limits", hook: "Two worlds give the same record, but the truth is different. Buy one instrument that shows a difference.",
    first: { round: 0, tried: [], end: false, won: [] }, rounds: P.worlds.length,
    next(s, a) {
      if (a.tool !== undefined) { const i = +a.tool, hit = P.splits(P.worlds[s.round].tools[i]); return { ...s, tried: [...new Set([...s.tried, i])], end: hit, gave: false, won: hit ? [...new Set([...s.won, s.round])] : s.won }; }
      if (a.a === "none") { const ok = !P.worlds[s.round].tools.some(P.splits); return { ...s, end: ok, gave: !ok, won: ok ? [...new Set([...s.won, s.round])] : s.won }; }
      if (a.a === "next") return { ...s, round: (s.round + 1) % P.worlds.length, tried: [], end: false, gave: false };
      return s;
    },
    solved: s => s.won.length === P.worlds.length,
    show(s) {
      const w = P.worlds[s.round];
      return { text: `<h3>${w.title}</h3><p>${w.ask}</p>${s.end ? good(s.tried.length < 2 ? "Correct, and at the lowest price." : "Correct.") + `<p>${w.lesson}</p>${w.real ? `<p class="quiet">${w.real}</p>` : ""}` : s.gave ? bad("This is not correct. One instrument here shows a difference.") : s.tried.length ? plain("The reading is the same in both worlds. You paid, and you know nothing new.") : `<p class="quiet">Each instrument costs one coin. Think before you buy.</p>`}
        <p>Coins spent: <b>${s.tried.length}</b></p><div class="row">${s.end ? button("next", s.round + 1 === P.worlds.length ? "First pair" : "Next pair", true) : button("none", "No instrument here shows a difference")}</div>`,
        stage: `<div class="twin"><div class="shared"><b>Both worlds give this record</b><p>${w.record}</p></div>
          <div class="w"><b>World A</b><p>${w.a}</p></div><div class="w"><b>World B</b><p>${w.b}</p></div>
          ${w.tools.map(([name, a, b], i) => s.tried.includes(i) ? `<div class="tool${a === b ? "" : " differs"}"><b>${name}</b><span>A: ${a}</span><span>B: ${b}</span></div>` : `<button class="tool" data-tool="${i}"${s.end ? " disabled" : ""}><b>${name}</b><span>Buy for one coin</span></button>`).join("")}</div>` };
    } },
  { id: "freezer", title: "Who melted the ice cream?", idea: "Time", hook: "Your notes said that the freezer was on. Today they say that it was off, for the same minute. Nobody lied. Move the two clocks and find the reason.",
    first: { about: 4, learned: 4, task: 0 }, rounds: P.boardTasks.length,
    next(s, a) {
      const t = P.boardTasks[s.task];
      if (a.id) return { ...s, [a.id]: +a.value };
      if (a.a === "next" && t.ok(s.about, s.learned)) return { ...s, task: Math.min(s.task + 1, P.boardTasks.length - 1) };
      if (a.a === "again") return this.first;
      return s;
    },
    solved: s => s.task === P.boardTasks.length - 1 && P.boardTasks[s.task].ok(s.about, s.learned),
    show(s) {
      const r = P.board(s.about, s.learned), t = P.boardTasks[s.task], ok = t.ok(s.about, s.learned), last = s.task === P.boardTasks.length - 1, X = v => 70 + v * 30, Y = v => 380 - v * 18, say = r ? r.power ? "Has power" : "No power" : "No note";
      return { text: `<h3>Task ${s.task + 1} of ${P.boardTasks.length}</h3><p>${t.text}</p>
        <label class="slide">Clock 1: the time that you ask about <b>${clock(s.about)}</b><input id="about" type="range" min="0" max="12" value="${s.about}"></label>
        <label class="slide">Clock 2: the time of your notes <b>${clock(s.learned)}</b><input id="learned" type="range" min="0" max="18" value="${s.learned}"></label>
        ${ok ? good("Correct.") + `<p>${t.after}</p>` : `<p class="quiet">The notes say: ${say.toLowerCase()}${r ? `, because of ${r.who}` : ""}. ${t.hint}</p>`}<div class="row">${last ? button("again", "Start again") : `<button data-a="next" class="main"${ok ? "" : " disabled"}>Next task</button>`}</div>`,
        stage: `<svg viewBox="0 0 640 440" class="plane" role="img" aria-label="Notes by the time of the event and the time of the note. The freezer: ${say}."><rect x="70" y="${Y(18)}" width="${12 * 30}" height="${18 * 18}" class="floor"/><rect x="70" y="${Y(s.learned)}" width="${X(s.about) - 70}" height="${380 - Y(s.learned)}" class="known"/>
          ${[0, 4, 8, 12].map(v => `<path d="M${X(v)} 380 v6" class="ax"/><text x="${X(v)}" y="402" class="mid">${clock(v)}</text>`).join("")}${[0, 6, 12, 18].map(v => `<path d="M70 ${Y(v)} h-6" class="ax"/><text x="60" y="${Y(v) + 5}" class="end">${clock(v)}</text>`).join("")}
          <text x="250" y="428" class="mid">Clock 1: the time of the event</text><text x="8" y="${Y(18) - 16}">Clock 2: the time of the note</text>
          ${P.signals.map(q => `<g class="sig${r?.id === q.id ? " on" : q.about <= s.about && q.learned <= s.learned ? "" : " out"}"><circle cx="${X(q.about)}" cy="${Y(q.learned)}" r="15"/><text x="${X(q.about)}" y="${Y(q.learned) + 5}" class="mid">${q.id}</text><text x="${X(q.about)}" y="${Y(q.learned) + (q.id === 1 ? -22 : 33)}" class="mid">${q.who}: ${q.power ? "on" : "off"}</text></g>`).join("")}
          <path d="M${X(s.about)} 380 V${Y(s.learned)} H70" class="cross"/><circle cx="${X(s.about)}" cy="${Y(s.learned)}" r="6" class="here"/>
          <g class="thing ${r?.power ? "Yes" : r ? "No" : "Unknown"}" transform="translate(546 214)">${k.art.freezer}</g><text x="546" y="350" class="mid big">${say}</text></svg>` };
    } },
  { id: "fuse", title: "Is it off now?", idea: "Identity", hook: "Four fuses have old labels. Nobody knows which room they supply. You switch fuses off, and Mia shouts which rooms are dark. Give each fuse its room with only two shouts.",
    first: { round: 0, off: [], tests: [], guess: [null, null, null, null], done: false, won: 0 }, rounds: P.houses.length,
    next(s, a) {
      if (a.fuse !== undefined && !s.done) return { ...s, off: s.off.includes(+a.fuse) ? s.off.filter(f => f !== +a.fuse) : [...s.off, +a.fuse].sort() };
      if (a.a === "shout" && s.off.length) return { ...s, tests: [...s.tests, s.off], off: [] };
      if (a.room !== undefined && !s.done) { const [f, r] = a.room.split(":").map(Number); return { ...s, guess: s.guess.map((x, i) => i === f ? r : x === r ? null : x) }; }
      if (a.a === "check") { const ok = P.houses[s.round].every((r, f) => r === s.guess[f]); return { ...s, done: true, ok, won: s.won + (ok && s.tests.length <= 2) }; }
      if (a.a === "next") return s.round + 1 === P.houses.length ? this.first : { ...this.first, round: s.round + 1, won: s.won };
      if (a.a === "again") return { ...this.first, round: s.round, won: s.won - (s.done && s.ok && s.tests.length <= 2) };
      return s;
    },
    solved: s => s.won === P.houses.length && s.done,
    show(s) {
      const left = P.possible(s.round, s.tests).length, all = s.guess.every(g => g !== null);
      return { text: `<p>Shouts: <b>${s.tests.length}</b></p><ol class="shouts">${s.tests.map(t => `<li>You switch off ${list(t.map(f => `“${P.labels[f]}”`))}. Mia shouts: ${list(P.shout(s.round, t).map(r => P.rooms[r]))}.</li>`).join("")}</ol>
        ${s.done ? (s.ok ? good(s.tests.length <= 2 ? "Correct, with two shouts." : "Correct. But two shouts are sufficient.") + "<p>The label and the room are two names for one fuse. The words did not show it. Your test did.</p>" : bad("One or more rooms are not correct. Compare the shouts.")) : `<p class="quiet">${left === 1 ? "Only one solution is possible now. Give each fuse its room." : `${left} solutions are possible.${s.tests.length ? "" : " You can switch off more than one fuse at the same time."}`}</p>`}
        <div class="row">${s.done ? button("next", s.round + 1 === P.houses.length ? "Start again" : "Next house", s.ok) + button("again", "Try this house again") : `<button data-a="shout" class="main"${s.off.length ? "" : " disabled"}>“Is it off now?”</button><button data-a="check"${all ? "" : " disabled"}>Check the rooms</button>`}</div>`,
        stage: `<div class="desk"><div class="fusebox">${P.labels.map((l, f) => `<div><button data-fuse="${f}" aria-pressed="${s.off.includes(f)}"><svg viewBox="-30 -42 60 84" class="${s.off.includes(f) ? "No" : "Yes"} thing" aria-hidden="true">${k.art.fuse1}</svg><b>${l}</b><span>${s.off.includes(f) ? "off" : "on"}</span></button><div class="roomlist" role="group" aria-label="Room of ${l}">${P.rooms.map((r, i) => `<button data-room="${f}:${i}" aria-pressed="${s.guess[f] === i}">${r}</button>`).join("")}</div></div>`).join("")}</div></div>` };
    } },
  { id: "bob", title: "Uncle Bob’s list", idea: "Exactness", hook: "Uncle Bob keeps a list: which device gets power from which socket? He reads only the new notes, and he forgets one case. Find a day on which his list is wrong.",
    first: { book: { have: [], books: [], bob: [], truth: [] }, pick: [], days: 0, stars: [] }, rounds: 3,
    next(s, a) {
      if (a.card) return { ...s, pick: s.pick.includes(a.card) ? s.pick.filter(c => c !== a.card) : [...s.pick, a.card] };
      if (a.a === "day") {
        const d = P.bobDay(s.book, s.pick), wrong = JSON.stringify([...d.bob]) !== JSON.stringify([...d.truth]), was = JSON.stringify([...s.book.bob]) === JSON.stringify([...s.book.truth]);
        const stars = [wrong && "wrong", wrong && was && s.pick.length === 2 && "small", [...d.bob.values()].some(v => v < 0) && "less"].filter(Boolean);
        return { book: { have: d.have, books: d.books, bob: [...d.bob], truth: [...d.truth] }, pick: [], days: s.days + 1, stars: [...new Set([...s.stars, ...stars])] };
      }
      if (a.a === "again") return { ...this.first, stars: s.stars };
      return s;
    },
    solved: s => s.stars.length === 3,
    show(s) {
      const wrong = JSON.stringify(s.book.bob) !== JSON.stringify(s.book.truth), lines = m => m.length ? m.map(([x, n]) => `<li><span>${x.replace("|", ": ")}</span><b>${n < 0 ? "−" + -n : n}×</b></li>`).join("") : "<li><span>Nothing</span></li>", star = (id, t) => `<li class="${s.stars.includes(id) ? "got" : ""}">${t}</li>`;
      return { text: `<h3>${s.days ? "Evening of day " + s.days : "Day 1"}</h3><p>Select notes that arrive today. Select an old note to withdraw it. Then close the day.</p>${s.days ? wrong ? good("Bob’s list is wrong.") : plain("Bob’s list is correct. Try another day.") : ""}
        <ul class="stars">${star("wrong", "Make Bob’s list wrong.")}${star("small", "Start when both lists agree. Do it with only two notes.")}${star("less", "Give a device fewer than zero sockets.")}</ul>
        ${s.stars.includes("small") ? "<p>Bob compares new devices with old strips, and old devices with new strips. He never compares a new device with a new strip. This is the third term of the formula in the paper.</p>" : ""}
        ${s.stars.includes("less") ? "<p>Bob removes a line one time for the device and one time for the strip. If both leave on the same day, he removes one line two times. One minus two is minus one.</p>" : ""}
        <div class="row">${button("day", "Close the day", true)}${button("again", "New list")}</div>`,
        stage: `<div class="desk"><div class="cardsets">${P.bobCards.map(c => `<button data-card="${c.id}" class="ticket ${c.side}${s.book.have.includes(c.id) ? " have" : ""}" aria-pressed="${s.pick.includes(c.id)}"><b>${c.text}</b><span>${s.book.have.includes(c.id) ? (s.pick.includes(c.id) ? "goes away today" : "an old note") : s.pick.includes(c.id) ? "new today" : "not used"}</span></button>`).join("")}</div>
          <div class="lists"><div><b>Bob’s list</b><ul>${lines(s.book.bob)}</ul></div><div><b>The correct list</b><ul>${lines(s.book.truth)}</ul></div></div></div>` };
    } },
  { id: "circle", title: "All plugs in, all lights out", idea: "Extra", hook: "One lamp, two power strips and one wall socket. Put each plug in, and leave everything dark.",
    first: { where: { lamp: null, A: null, B: null } }, rounds: 1,
    next(s, a) {
      if (a.put) { const [p, h] = a.put.split(":"); return { where: { ...s.where, [p]: s.where[p] === h ? null : h } }; }
      return a.a === "clear" ? this.first : s;
    },
    solved: s => P.allDark(s.where),
    show(s) {
      const v = P.lit(s.where), all = P.plugs.every(p => s.where[p]), label = { lamp: "Lamp", A: "Strip A", B: "Strip B", wall: "Wall" }, at = { lamp: [110, 150], A: [320, 250], B: [320, 90], wall: [560, 170] };
      const cable = P.plugs.filter(p => s.where[p]).map(p => { const [x1, y1] = at[p], h = s.where[p], [x2, y2] = at[h]; return h === p ? `<path class="link" d="M${x1 + 84} ${y1} C${x1 + 180} ${y1 - 20} ${x1 + 60} ${y1 - 104} ${x1 + 6} ${y1 - 28}" marker-end="url(#plug)"/>` : `<path class="link" d="M${x1 + (x2 > x1 ? 86 : x2 < x1 ? -86 : p === "A" ? -30 : 30)} ${y1 + (x1 === x2 ? (y2 > y1 ? 22 : -22) : 0)} Q${(x1 + x2) / 2 + (x1 === x2 ? (p === "A" ? -70 : 70) : 0)} ${(y1 + y2) / 2 + 40} ${x2 + (x1 === x2 ? (p === "A" ? -30 : 30) : x2 > x1 ? -86 : 86) * (h === "wall" ? .45 : 1)} ${y2 + (x1 === x2 ? (y2 > y1 ? -24 : 24) : 0)}" marker-end="url(#plug)"/>`; }).join("");
      const art = (id, inner) => `<g class="thing ${v[id] === "Yes" ? "Yes" : "No"}" transform="translate(${at[id]})"><g class="rough">${inner}</g><text y="${id === "lamp" ? 118 : id === "wall" ? 52 : 44}" class="mid">${label[id]}</text></g>`;
      return { text: `${P.plugs.map(p => `<div class="puts" role="group" aria-label="${label[p]}"><b>${label[p]}</b>${P.holes.map(h => `<button data-put="${p}:${h}" aria-pressed="${s.where[p] === h}">${label[h]}</button>`).join("")}</div>`).join("")}
        ${P.allDark(s.where) ? good("Each plug is in, and everything is dark.") + "<p>8 of the 27 ways do this. The strips supply each other, but no path reaches the wall. If you only count plugs, everything looks correct.</p>" : all ? plain(v.lamp === "Yes" ? "The lamp is on. Try again." : "The lamp is dark, but one strip still has power.") : `<p class="quiet">Choose a hole for each plug.</p>`}
        <p class="quiet">Do not plug a power strip into a power strip at home. It can cause a fire.</p><div class="row">${button("clear", "Pull all plugs")}</div>`,
        stage: `<svg viewBox="0 0 640 340" class="plane picture" role="img" aria-label="The lamp is ${v.lamp === "Yes" ? "on" : "dark"}">${cable}${art("lamp", k.art.lamp)}${art("A", k.art.strip)}${art("B", k.art.strip)}${art("wall", k.art.socket1)}</svg>` };
    } },
];

export function mountGames(el, saved, keep) {
  let s = { open: "dark", solved: [], play: {}, ...saved };
  const cur = () => games.find(g => g.id === s.open), of = g => s.play[g.id] ?? g.first;
  el.innerHTML = `<div class="gamelist" role="group" aria-label="Games"></div><div class="game"><header><h2></h2><p class="hook"></p><p class="quiet swipe">Move the picture to the side to see all its parts.</p></header><div class="stage scroll"></div><div class="side"></div></div>`;
  const $ = q => el.querySelector(q);
  let held = null; // The slider in use stays the same element, so that a drag continues.
  function side(html) {
    const box = $(".side");
    if (!held) { box.innerHTML = html; return; }
    const next = document.createElement("div"); next.innerHTML = html;
    const keep = held.closest("label"), twin = next.querySelector("#" + held.id).closest("label"); let before = true;
    keep.querySelector("b").textContent = twin.querySelector("b").textContent;
    for (const n of [...box.childNodes]) if (n !== keep) n.remove();
    for (const n of [...next.childNodes]) if (n === twin) before = false; else before ? keep.before(n) : box.append(n);
  }
  function draw() {
    const g = cur(), st = of(g), out = g.show(st), f = document.activeElement, inside = el.contains(f), mark = el.contains(f) && f.id ? "#" + f.id : el.contains(f) ? ["open", "a", "tool", "card", "sensor", "rec", "tag", "fuse", "room", "put"].map(x => f.dataset?.[x] !== undefined && `[data-${x}="${f.dataset[x]}"]`).find(Boolean) : null, left = $(".stage").scrollLeft;
    $(".gamelist").innerHTML = games.map(x => `<button data-open="${x.id}" aria-pressed="${x.id === s.open}"><b>${x.title}</b><span>${x.idea}${s.solved.includes(x.id) ? ", solved" : ""}</span></button>`).join("");
    $("header h2").textContent = g.title; $(".hook").textContent = g.hook; $(".stage").innerHTML = out.stage; side((g.rounds > 1 && st.round !== undefined ? `<p class="quiet">${st.round + 1} of ${g.rounds}</p>` : "") + out.text + (s.solved.includes(g.id) ? `<p class="solved">You completed this game.${g.idea === "Extra" ? "" : ` Its idea is ${g.idea.toLowerCase()}. <a href="paper/#${g.idea.toLowerCase()}">Read about it in the paper</a>`}</p>` : "")); $(".stage").scrollLeft = left;
    const t = mark && $(mark);
    if (inside && document.activeElement !== t) (t && !t.disabled ? t : $(".side .main:not(:disabled)") ?? $(".side :is(input, button):not(:disabled)"))?.focus({ preventScroll: true });
  }
  function act(a) {
    if (a.open) { s = { ...s, open: a.open }; if (location.hash.startsWith("#play")) history.replaceState(null, "", "#play-" + a.open); }
    else { const g = cur(), n = g.next(of(g), a); s = { ...s, play: { ...s.play, [g.id]: n }, solved: g.solved(n) ? [...new Set([...s.solved, g.id])] : s.solved }; }
    keep(s); draw();
  }
  const hot = "[data-open],[data-a],[data-tool],[data-card],[data-sensor],[data-rec],[data-tag],[data-fuse],[data-room],[data-put]";
  el.addEventListener("click", e => { const t = e.target.closest(hot); if (t && !t.disabled) act({ ...t.dataset }); });
  el.addEventListener("keydown", e => { const t = e.target.closest("[data-rec],[data-tag]"); if (t && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); act({ ...t.dataset }); } });
  el.addEventListener("input", e => { if (e.target.type === "range") { held = e.target; act({ id: held.id, value: held.value }); held = null; } });
  draw();
  return { open: id => act({ open: id }) };
}
