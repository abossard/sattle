// The state of the project. Each fact names its limit and its source in the repository.
const num = n => n.toLocaleString("en-US");
const level = { 1: "Tested from start to end", 2: "Recorded or tested in part", 3: "Read in the code" };
const repo = "https://github.com/abossard/sattle/blob/main/";

export const facts = [
  { is: "holds", text: "The engine and a separate evaluator give the same graphs for 72 small systems.", value: "866 tests passed", l: 2, limit: "Both programs use the same parser and the same rule checker. Not all of the tests compare the two programs.", src: "engine/tests/Sattle.Differential/DifferentialTests.cs" },
  { is: "holds", text: "This site and the Sattle engine give the same results for the rule of the example.", value: "61 of 61 recorded times", l: 1, limit: "One random history.", src: "site/tests/engine-agreement.mjs" },
  { is: "holds", text: "Sattle and SQLite give the same graphs for six rules.", value: "5,742 of 5,742 results", l: 1, limit: "Three random histories with 41 steps each. SQLite uses no code of Sattle.", src: "engine/tests/outside/sqlite.mjs" },
  { is: "holds", text: "The engine recovers after a sudden stop.", value: "4 of 4 restarts", l: 1, limit: "Four random positions in the journal.", src: "engine/tests/Sattle.Tests/ProcessKillTests.cs" },
  { is: "holds", text: "A replay made a graph with 1.9 million nodes.", value: "74,320,054 records", l: 2, limit: "Synthetic input. The first run did not meet two of four limits. The second run met all four. The first full window took 22.6 seconds.", src: "EVIDENCE.md" },
  { is: "holds", text: "The town archive accepts the correct rule and rejects an incorrect rule in each case.", value: "17 of 17 cases", l: 1, limit: "We used known answers. No new player took part.", src: "engine/examples/rattle/README.md" },
  { is: "holds", text: "A shop accepted an order that was not in the database.", value: "Answer 201 and 0 orders", l: 2, limit: "One run on one computer.", src: "research/release/evaluation/queue/README.md" },
  { is: "holds", text: "Sattle gives the same health states as Azure when the rules are an input.", value: "47 of 47 signals", l: 1, limit: "Two recorded times with the same states. The test does not include one type of signal. It does not test if Sattle can find the rules.", src: "lab/health-model/checkpoint.py" },
  { is: "holds", text: "A network reported traffic as forwarded, and also as dropped.", value: "209 of 209 selected reports", l: 2, limit: "The reports are from one test client. A network rule blocks its traffic. The recordings are private, and two reports can describe different packets.", src: "research/phase-0/observations.md" },
  { is: "holds", text: "The time for one change does not grow with the graph.", value: "0.045 ms at 16,000 packages", l: 2, limit: "One type of join on a busy computer. It needed 3,341 ms before the correction. A step after a refused step still needs one copy of the state.", src: "engine/PERF.md" },
  { is: "fails", text: "The engine has no cutoff and no drain for old windows.", value: "The paper has both", l: 3, limit: "The core paper describes a rule that the engine does not have.", src: "docs/gkql-conformance.md" },
  { is: "open", text: "Does a person learn from the games?", value: "No result", l: 2, limit: "One player could not find the first task in an earlier lesson. We changed the lesson after that.", src: "EVIDENCE.md" },
  { is: "open", text: "How well does Sattle explain an unfamiliar system?", value: "Not measured", l: 3, limit: "No independent record connects a delivery to the stored document. Without it, we do not have the correct answer.", src: "EVIDENCE.md" },
];
const speed = { sizes: [1000, 4000, 16000, 64000], before: [179.454, 709.613, 3340.536], now: [.084, .067, .045, .053] };


export const aims = [
  { name: "One story", today: ["The site, the paper and the games use the same six ideas", "The archive page has a link to each older part"], goal: "A new reader can describe Sattle in one sentence.", next: "Ask five new readers for a summary.", proof: "All five give the same summary after one minute." },
  { name: "A paper that people finish", today: ["Each formula has a figure that calculates", "The proofs are in the core paper"], goal: "A reader finishes the paper and knows its limit.", next: "Repeat the order experiment 20 times.", proof: "Three readers name one thing that Sattle cannot know." },
  { name: "A correct engine that is easy to use", today: ["The engine agrees with a separate evaluator", "One change needs less than 1 ms in a graph of 64,000 packages", "A program can use six calls. There is no published package"], goal: "One program and one small interface.", next: "Publish a package with a version.", proof: "The work for one change stays the same when the graph grows, in all example spaces." },
  { name: "Rules that a person can draw", today: ["Canvas has a visual editor and a step debugger", "A new rule needs many definitions before its first result"], goal: "One file and a result that changes during the edit.", next: "Give a default value to each definition.", proof: "A person who does not write programs changes a rule without help." },
  { name: "A workspace that starts with a question", today: ["Canvas shows the records behind a link, the history and the effect of a rule change", "The saved example starts with one question. It operates in the browser without an engine"], goal: "The first screen asks one question and shows how to find the answer.", next: "Test the first screen with new users.", proof: "A new user finds one reason in one minute." },
  { name: "Games that make you think", today: ["Seven short games in the browser", "A story with 17 cases that needs the engine"], goal: "Short games, then the archive.", next: "Watch five new players.", proof: "A player solves a new problem one week later." },
];

export const steps = [
  { name: "Save the work", what: "The archive game and its checks are in Git.", check: "A clean copy of the repository passes the game check.", state: "done" },
  { name: "One site", what: "One public site has the paper, the games and the checks. The older pages are removed.", check: "No public page disagrees with the engine.", state: "done" },
  { name: "Games without installation", what: "Seven short games operate in the browser.", check: "Five new players finish two games without help.", state: "next" },
  { name: "The short paper and one real experiment", what: "The paper has one source and live formulas. The order experiment is a kit. It did not run with real containers yet.", check: "A stranger repeats the experiment.", state: "next" },
  { name: "The correct engine", what: "The engine does not copy its state for each step. SQLite gives the same graphs for six rules.", check: "The work for one change stays the same when the graph grows.", state: "done" },
  { name: "The engine in one program", what: "One program, one interface with six calls, and plain CSV files as input.", check: "A new user has a first graph after five minutes.", state: "next" },
  { name: "The workspace starts with a question", what: "Canvas opens at one moment of the example and asks what changed.", check: "A new user finds one reason in one minute.", state: "next" },
  { name: "People and the field", what: "A study with new players and a later visit. Then the study of an unfamiliar system.", check: "We publish the results, also if they are negative.", state: "later" },
];
const decisions = [
  { q: "What does a visitor see first?", a: "The idea. Azure is the difficult test of the idea.", how: "Assumed. We examine it again after the first readers." },
  { q: "How do the workspace and the games operate without installation?", a: "The example uses a small engine in the page. Canvas uses a saved example.", how: "Decided with options. We also examine the Sattle engine as WebAssembly." },
  { q: "What happens to the older parts?", a: "We remove them from the tree. Git keeps each one.", how: "Decided by the owner of the project. The archive page has a link to each part." },
  { q: "Which example teaches, and which one proves?", a: "A home that you know only by telephone teaches. The recorded order proves.", how: "Decided with options. Agents proposed about 40 worlds, and judges scored 14. We test it with people next." },
];

export function speedChart() {
  const X = i => 74 + i * 165, Y = v => 270 - (Math.log10(v) + 2) * 40, line = a => a.map((v, i) => (i ? "L" : "M") + X(i) + " " + Y(v)).join("");
  const dots = (a, c, n) => a.map((v, i) => `<circle cx="${X(i)}" cy="${Y(v)}" r="6" class="${c}"><title>${n}, ${num(speed.sizes[i])} packages: ${v} ms</title></circle>`).join("");
  return `<svg viewBox="0 0 660 330" class="speed" role="img" aria-label="Time for one change against graph size. Before the correction, the time grows from 179 to 3,341 milliseconds. After it, the time stays below 0.1 milliseconds.">
    ${[.01, .1, 1, 10, 100, 1000].map(v => `<path d="M74 ${Y(v)} H590" class="grid"/><text x="64" y="${Y(v) + 5}" class="end">${num(v)}</text>`).join("")}${speed.sizes.map((s, i) => `<text x="${X(i)}" y="298" class="mid">${num(s)}</text>`).join("")}<text x="325" y="323" class="mid">Packages in the graph</text><text x="4" y="18">Milliseconds for one change</text>
    <g class="rough"><path d="${line(speed.before)}" class="ink"/><path d="${line(speed.now)}" class="blue"/></g>${dots(speed.before, "ink", "Before")}${dots(speed.now, "blue", "Now")}<text x="${X(2) + 16}" y="${Y(speed.before[2]) + 5}" class="b">With a copy of the state</text><text x="${X(1) + 8}" y="${Y(.067) - 16}" class="b">Now</text></svg>`;
}


export function mountPlan(today, route) {
  let show = "all", open = 0;
  today.innerHTML = `<h2><span>What holds, what fails and what is open</span></h2><p class="intro">Each line gives its limit and its source. The checks are from December 2026.</p>
    <figure class="wide"><div class="split"><div><h3>One type of join was slow. We corrected it.</h3><p>The engine copied its complete state before each step of this join. Now it keeps a second state for a test of the step. The time does not grow with the graph, and the results are the same. The second state needs about 1.4 times the memory.</p>
      <details><summary>Show the numbers in a table</summary><table><thead><tr><th>Packages</th><th>Before</th><th>Now</th></tr></thead><tbody>${speed.sizes.map((s, i) => `<tr><td>${num(s)}</td><td>${speed.before[i] ? num(Math.round(speed.before[i])) + " ms" : "not measured"}</td><td>${speed.now[i]} ms</td></tr>`).join("")}</tbody></table></details></div><div class="scroll">${speedChart()}</div></div><figcaption>Each value is the median of 40 changes on a busy computer. The times are not exact. Each line on the scale is ten times more.</figcaption></figure>
    <div class="tools" role="group" aria-label="Filter">${[["all", "All"], ["holds", "Holds"], ["fails", "Fails"], ["open", "Open"]].map(([k, t]) => `<button data-show="${k}">${t} (${k === "all" ? facts.length : facts.filter(f => f.is === k).length})</button>`).join("")}</div><div class="facts"></div>`;
  const drawFacts = () => {
    today.querySelectorAll("[data-show]").forEach(b => b.setAttribute("aria-pressed", b.dataset.show === show));
    today.querySelector(".facts").innerHTML = facts.filter(f => show === "all" || f.is === show).map(f => `<div class="fact ${f.is}"><span class="is">${{ holds: "Holds", fails: "Fails", open: "Open" }[f.is]}</span><div><b>${f.text}</b><p>${f.limit}</p></div><strong>${f.value}</strong><p class="src">${level[f.l]}<br><a href="${repo + f.src}">${f.src.split("/").at(-1)}</a></p></div>`).join("");
  };
  today.addEventListener("click", e => { const b = e.target.closest("[data-show]"); if (b) { show = b.dataset.show; drawFacts(); } });
  drawFacts();

  route.innerHTML = `<h1>Plan</h1><p class="intro">Sattle has six aims. Select one to see its state, its goal and the proof that we need.</p>
    <div class="wants"><div class="wantlist" role="group" aria-label="Aims"></div><div class="want" aria-live="polite"></div></div>
    <h2><span>The steps</span></h2><p class="intro">Each step ends with a check that a person can repeat.</p>
    <ol class="steps">${steps.map(s => `<li class="${s.state}"><div><h3>${s.name}</h3><p>${s.what}</p></div><div><span>Complete when</span><p>${s.check}</p></div><div><span>State</span><p>${{ done: "Complete", next: "In work", later: "Later" }[s.state]}</p></div></li>`).join("")}</ol>
    <h2><span>The decisions behind this plan</span></h2><div class="choices">${decisions.map(d => `<div><h3>${d.q}</h3><p><b>${d.a}</b></p><p class="quiet">${d.how}</p></div>`).join("")}</div>`;
  const drawAim = () => {
    const w = aims[open];
    route.querySelector(".wantlist").innerHTML = aims.map((x, i) => `<button data-want="${i}" aria-pressed="${i === open}"><b>${x.name}</b></button>`).join("");
    route.querySelector(".want").innerHTML = `<div class="split"><div><h2 class="h3">Today</h2><ul>${w.today.map(t => `<li>${t}</li>`).join("")}</ul></div><div class="goal"><h2 class="h3">Goal</h2><p>${w.goal}</p></div></div><div class="split"><div><h2 class="h3">Next step</h2><p>${w.next}</p></div><div><h2 class="h3">Proof</h2><p>${w.proof}</p></div></div>`;
  };
  route.addEventListener("click", e => { const b = e.target.closest("[data-want]"); if (b) { open = +b.dataset.want; drawAim(); route.querySelector(`[data-want="${open}"]`).focus({ preventScroll: true }); } });
  drawAim();
}
