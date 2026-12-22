import { picture, skins } from "./draw.js";
import { rows } from "./pond.js";
import * as P from "./puzzles.js";
const text = t => t.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const k = skins.pond, names = k.names, list = a => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a.at(-1);
const clock = m => { const t = 350 + m; return String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0"); };
const good = t => `<p class="verdict good" role="status">${t}</p>`, bad = t => `<p class="verdict bad" role="status">${t}</p>`, plain = t => `<p class="verdict" role="status">${t}</p>`;
const answers = r => new Map(Object.entries(r));
const button = (id, text, main) => `<button data-a="${id}"${main ? ' class="main"' : ""}>${text}</button>`;

// Each game: data, a first state, a pure `next(state, action)` and a pure `show(state)`.
export const games = [
  { id: "wave", title: "Who gets a visit?", idea: "Change", hook: "One record changes. The engine visits each animal whose answer it must calculate again. Select these animals. Do not wake the others. The question for each animal is: does a path of arrows reach the algae?",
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
      const w = P.waves[s.round], want = P.waveAnswer(s.round), c = w.changes[0], gone = new Set(c.w === -1 ? [c.row.id] : []), dark = new Set(c.sensor ? [c.sensor] : []), all = c.w === 1 ? [...rows, c.row] : rows;
      const missed = [...want].filter(t => !s.pick.includes(t)), extra = s.pick.filter(t => !want.has(t)), name = t => names[t].toLowerCase();
      return { text: `<h3>${w.text}</h3>${s.done ? (s.ok ? good("Correct.") : bad([missed.length && `You missed the ${list(missed.map(name))}.`, extra.length && `You woke the ${list(extra.map(name))} for no reason.`].filter(Boolean).join(" "))) + `<p>${w.after}</p>${s.round + 1 === P.waves.length && s.won < P.waves.length ? `<p>${s.won} of 5 rounds are correct. Correct all 5 rounds to complete the game.</p>` : ""}` : `<p class="quiet">${s.pick.length ? "You selected the " + list(s.pick.map(name)) + "." : "You selected no animal. That can be correct."}</p>`}
        <div class="row">${s.done ? button("next", s.round + 1 === P.waves.length ? "Start again" : "Next change", true) + button("again", "Try this one again") : button("check", "Check", true)}</div>`,
        stage: picture({ skin: "pond", rows: all, gone, dark, touched: s.done ? want : new Set(s.pick), picked: new Set(s.pick), live: "items", states: s.done ? answers(P.cutResult({ rows: all }, new Set([...gone, ...dark]))) : undefined }) };
    } },
  { id: "cut", title: "Starve the heron", idea: "Support", hook: "Withdraw records until the answer changes. Use as few actions as possible. The bird is safe. You only remove the evidence of its lunch.",
    first: { round: 0, off: [], won: [] }, rounds: P.cuts.length,
    next(s, a) {
      const t = a.rec ?? a.sensor;
      if (t) return { ...s, off: s.off.includes(t) ? s.off.filter(x => x !== t) : [...s.off, t] };
      if (a.a === "next") return { ...s, round: (s.round + 1) % P.cuts.length, off: [], won: this.best(s) ? [...new Set([...s.won, s.round])] : s.won };
      if (a.a === "clear") return { ...s, off: [] };
      return s;
    },
    best(s) { const l = P.cuts[s.round]; return P.cutResult(l, new Set(s.off))[l.tag] === l.want && s.off.length === P.fewest(l).n; },
    solved(s) { return new Set([...s.won, ...(this.best(s) ? [s.round] : [])]).size === P.cuts.length; },
    show(s) {
      const l = P.cuts[s.round], off = new Set(s.off), result = P.cutResult(l, off), min = P.fewest(l), hit = result[l.tag] === l.want, n = s.off.length;
      return { text: `<h3>${l.goal}</h3><p>Now the ${names[l.tag].toLowerCase()} is <b>${k.say[result[l.tag]]}</b>. Actions: <b>${n}</b>.</p>
        ${hit ? (n === min.n ? good(`${n === 1 ? "One action" : n + " actions"}. A smaller number is not possible. This page tried each smaller set.${min.found.length > 1 ? ` There are ${min.found.length} solutions of this size.` : ""}`) + `<p>${l.after}</p>` : plain(`It works. ${min.n} ${min.n === 1 ? "action is" : "actions are"} sufficient.`)) : `<p class="quiet">${l.want === "Unknown" ? "Hungry means that no path reaches the algae and no camera on the path is off. Unknown needs one more condition." : "Each path to the algae must break."}</p>`}
        <div class="row">${Object.entries(k.sensors).map(([t, x]) => `<button data-sensor="${t}" aria-pressed="${!off.has(t)}">${x}: ${off.has(t) ? "off" : "on"}</button>`).join("")}</div>
        <div class="row">${button("next", s.round + 1 === P.cuts.length ? "First goal" : "Next goal", hit && n === min.n)}${button("clear", "Start again")}</div>`,
        stage: picture({ skin: "pond", rows: l.rows, gone: off, dark: new Set(s.off.filter(x => k.sensors[x])), chosen: l.tag, live: "records", states: answers(result) }) };
    } },
  { id: "worlds", title: "Two worlds", idea: "Limits", hook: "Two worlds give the same record, but the truth is different. Buy one instrument that shows a difference.",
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
  { id: "board", title: "The 06:00 board", idea: "Time", hook: "At 06:00 the station board showed Hold. Today the archive shows Clear for the same minute. Nobody lied. Move the two clocks and find the reason.",
    first: { about: 6, learned: 6, task: 0 }, rounds: P.boardTasks.length,
    next(s, a) {
      const t = P.boardTasks[s.task];
      if (a.id) return { ...s, [a.id]: +a.value };
      if (a.a === "next" && t.ok(s.about, s.learned)) return { ...s, task: Math.min(s.task + 1, P.boardTasks.length - 1) };
      if (a.a === "again") return this.first;
      return s;
    },
    solved: s => s.task === P.boardTasks.length - 1 && P.boardTasks[s.task].ok(s.about, s.learned),
    show(s) {
      const r = P.board(s.about, s.learned), t = P.boardTasks[s.task], ok = t.ok(s.about, s.learned), last = s.task === P.boardTasks.length - 1, X = v => 70 + v * 27, Y = v => 380 - v * 11;
      return { text: `<h3>Task ${s.task + 1} of ${P.boardTasks.length}</h3><p>${t.text}</p>
        <label class="slide">Time of the event <b>${clock(s.about)}</b><input id="about" type="range" min="0" max="15" value="${s.about}"></label>
        <label class="slide">What we knew at <b>${clock(s.learned)}</b><input id="learned" type="range" min="0" max="30" value="${s.learned}"></label>
        ${ok ? good("Correct.") + `<p>${t.after}</p>` : `<p class="quiet">The board shows ${r?.signal ?? "no record"}${r ? ` because of record ${r.id}` : ""}. ${t.hint}</p>`}<div class="row">${last ? button("again", "Start again") : `<button data-a="next" class="main"${ok ? "" : " disabled"}>Next task</button>`}</div>`,
        stage: `<svg viewBox="0 0 640 430" class="plane" role="img" aria-label="Records by event time and arrival time. The board shows ${r?.signal ?? "no record"}."><rect x="70" y="50" width="405" height="330" class="floor"/><rect x="70" y="${Y(s.learned)}" width="${X(s.about) - 70}" height="${380 - Y(s.learned)}" class="known"/>
          ${[0, 5, 10, 15].map(v => `<path d="M${X(v)} 380 v6" class="ax"/><text x="${X(v)}" y="402" class="mid">${clock(v)}</text>`).join("")}${[0, 10, 20, 30].map(v => `<path d="M70 ${Y(v)} h-6" class="ax"/><text x="60" y="${Y(v) + 5}" class="end">${clock(v)}</text>`).join("")}
          <text x="272" y="425" class="mid">Time of the event</text><text x="70" y="34">Time when the record arrived</text><path d="M${X(0)} ${Y(0)} L${X(15)} ${Y(15)}" class="diag"/>
          ${P.signals.map(q => `<g class="sig${r?.id === q.id ? " on" : q.about <= s.about && q.learned <= s.learned ? "" : " out"}"><circle cx="${X(q.about)}" cy="${Y(q.learned)}" r="15"/><text x="${X(q.about)}" y="${Y(q.learned) + 5}" class="mid">${q.id}</text><text x="${X(q.about)}" y="${Y(q.learned) + 31}" class="mid">${q.signal}</text></g>`).join("")}
          <path d="M${X(s.about)} 380 V${Y(s.learned)} H70" class="cross"/><circle cx="${X(s.about)}" cy="${Y(s.learned)}" r="6" class="here"/>
          <g transform="translate(560 90)"><path d="M0 0 V290 M-24 290 H24" class="post"/><g transform="rotate(${r?.signal === "Hold" ? 0 : 42})" class="arm"><rect x="-64" y="-12" width="70" height="24" class="${r?.signal ?? "none"}"/></g><circle r="9" class="hub"/><rect x="-56" y="118" width="112" height="46" class="sign"/><text y="148" class="mid big">${r?.signal ?? "No record"}</text></g></svg>` };
    } },
  { id: "hares", title: "One hare or two?", idea: "Identity", hook: "Two boats, two lists and the same tags. The graph keeps two hares apart until the vet confirms that they are one. How many hares does the graph show after each event?",
    first: { round: 0, animals: 1, tags: 1, done: false, won: 0 }, rounds: P.hares.length,
    next(s, a) {
      if (a.step && !s.done) { const [key, d] = a.step.split(":"); return { ...s, [key]: Math.max(0, Math.min(6, s[key] + +d)) }; }
      if (a.a === "check") { const c = P.hareCount(s.round), ok = c.animals === s.animals && c.tags === s.tags; return { ...s, done: true, ok, won: s.won + ok }; }
      if (a.a === "next") return s.round + 1 === P.hares.length ? this.first : { ...s, round: s.round + 1, done: false };
      if (a.a === "again") return { ...s, done: false };
      return s;
    },
    solved: s => s.round === P.hares.length - 1 && s.done && s.ok,
    show(s) {
      const c = P.hareCount(s.round), e = P.hares.slice(0, s.round + 1), vet = tag => e.reduce((v, x) => x.vet?.[0] === tag ? x.vet[1] : v, false), has = x => e.some(y => y.add?.includes(x));
      const hare = (x, y, tag) => `<g transform="translate(${x} ${y})"><path d="M-10 -20 C-20 -62 -4 -66 0 -24 M2 -24 C6 -66 24 -58 12 -20" class="fur"/><ellipse cy="2" rx="23" ry="21" class="fur"/><ellipse cx="0" cy="42" rx="31" ry="27" class="fur"/><circle cx="-8" cy="-2" r="3"/><circle cx="8" cy="-2" r="3"/><path d="M-4 8 L0 12 L4 8" class="nose"/><rect x="-14" y="30" width="28" height="24" class="tagc"/><text y="48" class="mid">${tag}</text></g>`;
      const boat = (x, name) => `<path d="M${x - 130} 190 H${x + 130} L${x + 96} 250 H${x - 96}Z" class="hull"/><text x="${x}" y="228" class="mid hullname">${name}</text>`;
      const step = (key, label) => `<div class="stepper"><span>${label}</span><button data-step="${key}:-1" aria-label="${label}: one less"${s.done ? " disabled" : ""}>−</button><b>${s[key]}</b><button data-step="${key}:1" aria-label="${label}: one more"${s.done ? " disabled" : ""}>+</button></div>`;
      return { text: `<h3>${P.hares[s.round].time}</h3><p>${P.hares[s.round].text}</p>${step("animals", "Hares")}${step("tags", "Different tags")}
        ${s.done ? (s.ok ? good("Correct.") : bad(c.animals !== s.animals ? (vet("J") ? "The number of hares is not correct. A rope makes two hares into one." : "The number of hares is not correct. No statement of the vet is active, so each hare counts.") : "The number of hares is correct. The number of tags is not. Count each letter one time.")) + (s.ok ? `<p>${["The same tag on two boats is not proof. The graph keeps two hares with the tag J until the vet confirms that they are one. The copy of the line for K adds no hare.", "One statement merges two hares. The number of tags stays the same.", "A new K arrives, and no person confirms it. So it counts as a new hare.", "The vet withdraws the statement, and the two hares split again. The merge did not remove a record."][s.round]}</p>` : "") : ""}
        <div class="row">${s.done ? (s.ok ? button("next", s.round + 1 === P.hares.length ? "Play again" : "Next event", true) : button("again", "Try again", true)) : button("check", "Check", true)}</div>`,
        stage: `<svg viewBox="0 0 640 330" class="boats" role="img" aria-label="Two boats with hares"><rect width="640" height="330" class="air"/><rect y="236" width="640" height="94" class="sea"/>${hare(115, 125, "J")}${has("N:K") ? hare(215, 125, "K") : ""}${hare(425, 125, "J")}${has("S:K") ? hare(525, 125, "K") : ""}${boat(165, "North")}${boat(475, "South")}
          ${vet("J") ? `<path d="M115 60 C180 0 360 0 425 60" class="rope"/><text x="270" y="42" class="mid">The vet: the same hare</text>` : ""}<path d="M0 250 q20 -10 40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0" class="wave"/>
          <text x="320" y="306" class="mid seatext">${s.done && s.ok ? `${c.animals} hares, ${c.tags} different tags` : ""}</text></svg>` };
    } },
  { id: "clerk", title: "The lazy clerk", idea: "Exactness", hook: "A clerk keeps the list of passengers and ports. The clerk reads only the new cards and forgets one case. Find a day on which the list is wrong.",
    first: { book: { have: [], books: [], clerk: [], truth: [] }, pick: [], days: 0, stars: [] }, rounds: 3,
    next(s, a) {
      if (a.card) return { ...s, pick: s.pick.includes(a.card) ? s.pick.filter(c => c !== a.card) : [...s.pick, a.card] };
      if (a.a === "day") {
        const d = P.clerkDay(s.book, s.pick), wrong = JSON.stringify([...d.clerk]) !== JSON.stringify([...d.truth]), was = JSON.stringify([...s.book.clerk]) === JSON.stringify([...s.book.truth]);
        const stars = [wrong && "wrong", wrong && was && s.pick.length === 2 && "small", [...d.clerk.values()].some(v => v < 0) && "less"].filter(Boolean);
        return { book: { have: d.have, books: d.books, clerk: [...d.clerk], truth: [...d.truth] }, pick: [], days: s.days + 1, stars: [...new Set([...s.stars, ...stars])] };
      }
      if (a.a === "again") return { ...this.first, stars: s.stars };
      return s;
    },
    solved: s => s.stars.length === 3,
    show(s) {
      const wrong = JSON.stringify(s.book.clerk) !== JSON.stringify(s.book.truth), lines = m => m.length ? m.map(([x, n]) => `<li><span>${x.replace("|", " sails to ")}</span><b>${n < 0 ? "−" + -n : n}×</b></li>`).join("") : "<li><span>Nobody sails</span></li>", star = (id, t) => `<li class="${s.stars.includes(id) ? "got" : ""}">${t}</li>`;
      return { text: `<h3>${s.days ? "Evening of day " + s.days : "Day 1"}</h3><p>Select cards to put them on the desk. Select a card on the desk to remove it. Then close the day.</p>${s.days ? wrong ? good("The list is wrong.") : plain("The list is correct. Try another day.") : ""}
        <ul class="stars">${star("wrong", "Make the list wrong.")}${star("small", "Start when both lists agree. Make the list wrong with only two cards.")}${star("less", "Make a passenger sail fewer than zero times.")}</ul>
        ${s.stars.includes("small") ? `<p>The clerk joins new passengers with old boats, and old passengers with new boats. No step includes a new passenger on a new boat. This is the third term of the formula in the paper.</p>` : ""}
        ${s.stars.includes("less") ? "<p>The clerk removes a trip one time for the passenger and one time for the boat. If both leave on the same day, the clerk removes one trip two times. One minus two is minus one.</p>" : ""}
        <div class="row">${button("day", "Close the day", true)}${button("again", "New desk")}</div>`,
        stage: `<div class="desk"><div class="cardsets">${P.clerkCards.map(c => `<button data-card="${c.id}" class="ticket ${c.side}${s.book.have.includes(c.id) ? " have" : ""}" aria-pressed="${s.pick.includes(c.id)}"><b>${c.text}</b><span>${s.book.have.includes(c.id) ? (s.pick.includes(c.id) ? "goes away today" : "on the desk") : s.pick.includes(c.id) ? "new today" : "not used"}</span></button>`).join("")}</div>
          <div class="lists"><div><b>The list of the clerk</b><ul>${lines(s.book.clerk)}</ul></div><div><b>The correct list</b><ul>${lines(s.book.truth)}</ul></div></div></div>` };
    } },
  { id: "mail", title: "Shuffle the mail", idea: "Extra", hook: "Three slips show who has the book. Deliver them in a different order and try to change the last answer.",
    first: { key: "slip", sent: [], seen: { slip: [], book: [] }, done: { slip: false, book: false } }, rounds: 2,
    next(s, a) {
      if (a.slip && !s.sent.includes(a.slip)) {
        const sent = [...s.sent, a.slip], full = sent.length === P.slips.length, seen = full ? { ...s.seen, [s.key]: [...new Set([...s.seen[s.key], sent.join()])] } : s.seen;
        return { ...s, sent, seen, done: full && s.key === "book" && P.holder(sent, "book").who !== "Mira" ? { ...s.done, book: true } : s.done };
      }
      if (a.a === "clear") return { ...s, sent: [], claim: undefined };
      if (a.a === "never") return { ...s, claim: true, done: s.seen.slip.length > 1 ? { ...s.done, slip: true } : s.done };
      if (a.key) return { ...s, key: a.key, sent: [], claim: undefined };
      return s;
    },
    solved: s => s.done.slip && s.done.book,
    show(s) {
      const h = P.holder(s.sent, s.key), left = P.slips.filter(x => !s.sent.includes(x.id)), full = !left.length, name = h ? h.who || "nobody, it is back" : "no slip yet";
      return { text: `<div class="row">${[["slip", "Keep each slip"], ["book", "Keep one slip for each book"]].map(([k, t]) => `<button data-key="${k}" aria-pressed="${s.key === k}">${t}</button>`).join("")}</div>
        <p>${s.key === "slip" ? "The key of a record is the number of the slip. The rule selects the slip with the latest event time." : "The key of a record is now the book. Each new slip replaces the slip before it."}</p>
        ${s.key === "slip" ? (s.claim ? (s.done.slip ? good("Correct. All 6 orders give the same answer: Mira.") + "<p>The rule reads the event time, not the arrival time. So the order of delivery has no effect. Now select the other key.</p>" : bad("Try two different orders first.")) : full ? plain(`You tried ${s.seen.slip.length} of 6 orders. The answer was always Mira.`) : "") : s.done.book && full && h.who !== "Mira" ? good("You changed the answer.") + "<p>Mira still has the book. The rule is the same, but the wrong key removed the evidence. The last slip is not always the latest event.</p>" : full ? plain("Mira is correct. Try a different order.") : ""}
        <div class="row">${s.key === "slip" ? button("never", "It is not possible", full) : ""}${button("clear", "Collect the slips")}</div>`,
        stage: `<div class="desk"><div class="lists"><div><b>In the mail bag</b><div class="slips">${left.map(x => `<button data-slip="${x.id}" class="ticket"><b>${x.text}</b><span>Deliver</span></button>`).join("") || "<p>The bag is empty.</p>"}</div></div>
          <div><b>Arrived at the library</b><ol>${s.sent.map((id, i) => `<li class="${s.key === "book" && i < s.sent.length - 1 ? "gone" : ""}">${P.slips.find(x => x.id === id).text}</li>`).join("") || "<li>No slip</li>"}</ol></div></div><div class="holder"><span>Who has the book?</span><b>${name[0].toUpperCase() + name.slice(1)}</b></div></div>` };
    } },
  { id: "rule", title: "Break the rule", idea: "Extra", hook: "Four rules select oxygen, and all four agree on this bench. Three of them are false. Add one atom that shows it.",
    first: { bench: ["O", "H", "O", "C"], tries: 0, best: 0, last: undefined }, rounds: 1,
    next(s, a) {
      if (a.symbol) { const bench = ["O", "H", "O", "C", a.symbol]; const n = P.exposed(bench).filter(Boolean).length; return { bench, tries: s.tries + 1, last: a.symbol, best: Math.max(s.best, n) }; }
      return s;
    },
    solved: s => s.best === 3,
    show(s) {
      const bad3 = P.exposed(s.bench), n = bad3.filter(Boolean).length;
      return { text: `<form class="atom"><label for="symbol">Symbol of the new atom</label><input id="symbol" maxlength="4" autocomplete="off" autocapitalize="off" spellcheck="false" value="${text(s.last ?? "")}"><button class="main">Put it on the bench</button></form>
        ${s.last === undefined ? `<p class="quiet">Write one to four letters or numbers. The symbol does not need to exist.</p>` : n === 3 ? good(`${text(s.last)} refutes all three false rules.`) + "<p>One example is sufficient to refute a rule. No number of good examples proves a rule. For this reason, the archive tests your rule on records that you did not see.</p>" : n ? plain(`${text(s.last)} refutes ${n} of 3 false rules. One atom can refute all three.`) : plain(`All four rules agree on ${text(s.last)}. You learned nothing about them.`)}`,
        stage: `<div class="desk"><div class="bench4">${s.bench.map((x, i) => `<div class="atom4${i === 4 ? " new" : ""}">${text(x)}</div>`).join("")}</div>
          <div class="rules4">${P.oxygen.map(([name, rule], i) => `<div class="${bad3[i] ? "broken" : ""}"><b>The symbol ${name}</b><span>Selects: ${s.bench.filter(rule).map(text).join(", ")}</span><em>${bad3[i] ? "Refuted" : i || n < 3 ? "Agrees" : "Stands"}</em></div>`).join("")}</div></div>` };
    } },
];

export function mountGames(el, saved, keep) {
  let s = { open: "wave", solved: [], play: {}, ...saved };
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
    const g = cur(), st = of(g), out = g.show(st), f = document.activeElement, inside = el.contains(f), mark = el.contains(f) && f.id ? "#" + f.id : el.contains(f) ? ["open", "a", "tool", "card", "step", "sensor", "rec", "tag", "slip", "key"].map(x => f.dataset?.[x] !== undefined && `[data-${x}="${f.dataset[x]}"]`).find(Boolean) : null, left = $(".stage").scrollLeft;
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
  const hot = "[data-open],[data-a],[data-tool],[data-card],[data-step],[data-sensor],[data-rec],[data-tag],[data-slip],[data-key]";
  el.addEventListener("click", e => { const t = e.target.closest(hot); if (t && !t.disabled) act({ ...t.dataset }); });
  el.addEventListener("keydown", e => { const t = e.target.closest("[data-rec],[data-tag]"); if (t && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); act({ ...t.dataset }); } });
  el.addEventListener("submit", e => { e.preventDefault(); const symbol = $("#symbol").value.trim(); if (symbol) act({ symbol }); });
  el.addEventListener("input", e => { if (e.target.type === "range") { held = e.target; act({ id: held.id, value: held.value }); held = null; } });
  draw();
  return { open: id => act({ open: id }) };
}
