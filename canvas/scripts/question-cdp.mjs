// The first visit to the saved example in real Chrome, driven over CDP: the question, the answer, Back and Forward, Play, all tools, links.
// Each run uses a desktop and a phone size in light and dark, and writes a screenshot of each step.
// Usage: node scripts/question-cdp.mjs BASE-URL SCREENSHOT-DIR [chrome-path]   (serve the app first: npm run dev, or vite preview)
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [base, out, chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const port = 9300 + Math.floor(Math.random() * 600);
const proc = spawn(chrome, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "sattle-question-"))}`, "--use-angle=metal", "--ignore-gpu-blocklist", "--no-first-run", "about:blank"], { stdio: "ignore", detached: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  let targets = [];
  for (let i = 0; i < 300 && !targets.length; i++) { await sleep(200); targets = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json(), () => []); }
  const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pending = new Map(), problems = [], ignored = [], beside = new Set();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    // a script that Chrome itself puts beside the page has its own context: its errors are not the page's
    if (m.method === "Runtime.executionContextCreated" && m.params.context.auxData?.isDefault === false) beside.add(m.params.context.id);
    if (m.method === "Runtime.exceptionThrown") (beside.has(m.params.exceptionDetails.executionContextId) ? ignored : problems).push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") problems.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
    pending.get(m.id)?.(m); pending.delete(m.id);
  };
  const send = (method, params = {}) => new Promise((res) => { pending.set(++id, res); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expression) => {
    const { result } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails).slice(0, 400));
    return result.result.value;
  };
  const until = async (what, expression) => { for (let i = 0; i < 300; i++) { if (await evaluate(expression).catch(() => false)) return; await sleep(100); } throw new Error(`no ${what}: ${await evaluate("location.href + '\\n' + document.body.innerText.slice(0, 600)")}`); };
  const STATE = "window.__sattle.store.getState()";
  const press = async (name) => assert.ok(await evaluate(`(() => { const b = [...document.querySelectorAll("button")].find((x) => (x.getAttribute("aria-label") ?? x.textContent) === ${JSON.stringify(name)} && !x.disabled); b?.click(); return !!b; })()`), `no button ${name}`);
  /** what a person sees: the graph, its revision, the selected element, the answer, whether the filters are open */
  const view = () => evaluate(`(() => { const s = ${STATE}, h = window.__sattle.ws.history(s.activeGraph); return { graph: s.activeGraph, revision: h.revisionAt(h.cursor), selected: s.selection?.id ?? null, answer: document.querySelector('section[aria-label="Question"] [role=status]')?.textContent ?? null, filters: !!document.querySelector('aside[aria-label^="Search"]') }; })()`);
  const open = async (hash) => {
    await send("Page.navigate", { url: "about:blank" }); await sleep(150);
    await send("Page.navigate", { url: base + hash });
    await until("open example", `${STATE}.load.status === "ready"`);
    await sleep(1500);
  };
  const topOfGraph = () => evaluate(`document.querySelector(".graph-view").getBoundingClientRect().top + scrollY`);
  const shot = async (name) => { await sleep(900); writeFileSync(join(out, `${name}.png`), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64")); };
  await send("Page.enable"); await send("Runtime.enable");

  const WEB = "e:3qqvk4h254pfaxhfhuptusdo7b";
  for (const [size, width, height] of [["desktop", 1440, 900], ["phone", 390, 844]]) for (const scheme of ["light", "dark"]) {
    const name = `${size}-${scheme}`;
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile: size === "phone" });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }] });
    await send("Page.navigate", { url: base }); await sleep(300); await evaluate("localStorage.clear()");

    // the question: revision 2, quiet, the graph on the first screen
    await open("");
    assert.deepEqual(await view(), { graph: "readiness", revision: "2", selected: null, answer: "", filters: false });
    const canvas = await evaluate(`(() => { const r = document.querySelector(".graph-view").getBoundingClientRect(); return { top: r.top, bottom: r.bottom, wide: document.documentElement.scrollWidth }; })()`);
    assert.ok(canvas.bottom <= height, `${name}: the graph ends at ${canvas.bottom} px of ${height}`);
    assert.ok(canvas.wide <= width, `${name}: the page is ${canvas.wide} px wide`);
    await shot(`${name}-1-question`);

    // the answer, then Back and Forward
    const asked = { graph: "readiness", revision: "2", selected: null, answer: "", filters: false };
    const answered = { graph: "readiness", revision: "3", selected: WEB, answer: "The cause is the input instances#15. It changed web (readyInstances 0 → 3, state NotReady → Ready) and api.", filters: false };
    const top = await topOfGraph();
    await press("Show me"); await sleep(600);
    assert.deepEqual(await view(), answered);
    assert.equal(await topOfGraph(), top, `${name}: the graph moves when the answer comes`);
    const link = await evaluate("location.hash");
    assert.equal(link, `#source=demo&view=data&graph=readiness&time=180&node=readiness/${WEB}`);
    await shot(`${name}-2-answer`);
    await evaluate("history.back()"); await sleep(600);
    assert.deepEqual(await view(), asked, "Back returns to the question");
    await evaluate("history.forward()"); await sleep(600);
    assert.deepEqual(await view(), answered, "Forward returns to the answer");

    // the report at an earlier time
    await open("#source=demo&view=data&graph=readinessReport&time=120");
    await until("calm sentence", `document.body.innerText.includes("This source has the document only for revision 5.")`);
    assert.equal(await evaluate(`document.querySelectorAll(".fui-MessageBar").length`), 0);
    await shot(`${name}-3-report`);

    // all tools, and the choice at the next visit
    await open("");
    await press("Open all tools"); await sleep(400);
    assert.deepEqual([(await view()).filters, await evaluate("document.activeElement.textContent")], [true, "Open the question"]);
    await open("");
    const next = await view();
    assert.deepEqual([next.graph, next.filters, next.answer], ["master", true, null]);
    await shot(`${name}-4-tools`);
    // the filters go with their controls: the answer is drawn
    await evaluate(`${STATE}.dispatch({ type: "filter/set", graph: "readiness", filter: { hiddenTypes: ["Workload"] } })`);
    await press("Open the question"); await sleep(400);
    assert.equal((await view()).filters, false);
    await press("Show me"); await sleep(600);
    assert.equal(await evaluate(`(() => { const { graph, scene } = window.__sattle.ws.pane("readiness"); return graph.nodes.filter((n, i) => n && scene.nodeVisible(i)).length; })()`), 2, `${name}: a filter hides the answer`);
    assert.ok(await evaluate(`document.querySelector('aside[aria-label="Inspector"]').textContent.includes("changed in this revision")`), `${name}: the graph that "Show me" opens does not mark its changes`);
    await shot(`${name}-5-question-again`);

    // a link that another person sends
    await open(link);
    assert.deepEqual(await view(), answered, "the link opens the answer");
  }

  // Play shows each revision of the graph once; by hand each point of the time line is there
  await open("");
  await evaluate(`(() => { window.seen = []; const add = () => { const h = window.__sattle.ws.history("readiness"); if (window.seen.at(-1) !== h.cursor) window.seen.push(h.cursor); }; window.moves = 0; window.__sattle.store.subscribe((s, p) => { if (s.time.now !== p.time.now) { window.moves++; add(); } }); })()`);
  await press("Start"); await press("Play");
  await until("end of play", `!!document.querySelector('button[aria-label="Play"]') && window.seen.at(-1) === 5`);
  const played = await evaluate("({ seen: window.seen, moves: window.moves })");
  assert.deepEqual(played, { seen: [0, 1, 2, 3, 4, 5], moves: 6 });
  await press("Start"); await sleep(100);
  const points = await evaluate("window.__sattle.ws.axisPoints().length");
  let steps = 0;
  while (await evaluate(`(() => { const b = document.querySelector('button[aria-label="Next point in time"]'); if (b.disabled) return false; b.click(); return true; })()`)) { steps++; await sleep(30); }
  assert.equal(steps, points - 1);

  // the graph stays at its place at each width
  for (const width of [320, 390, 480, 600, 700, 768, 1000, 1200, 1440, 1920]) {
    await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
    await open("");
    const top = await topOfGraph();
    await press("Show me"); await sleep(400);
    assert.equal(await topOfGraph(), top, `${width} px: the graph moves when the answer comes`);
  }

  // a link to a graph that the example does not have: one Back step leaves the page
  await open("#source=demo&view=data&graph=nosuch&time=120");
  assert.equal(await evaluate("location.hash"), "#source=demo&view=data&graph=master&time=120");
  await evaluate("setTimeout(() => history.back(), 50)");
  await until("page before the link", `location.href === "about:blank"`);

  // an old link opens its view as before
  await open("#source=demo&view=space");
  assert.equal(await evaluate(`${STATE}.view + " " + ${STATE}.time.following`), "space true");
  assert.deepEqual(problems, []);
  console.log(`question: 4 first visits passed; Play made ${played.moves} moves, by hand ${steps} steps for ${points} points${ignored.length ? `; errors beside the page: ${ignored.join("; ")}` : ""}`);
} finally { try { process.kill(-proc.pid); } catch { proc.kill(); } }
