// Start ./scripts/demo-replay.sh --speed 10. In a second terminal run npm --prefix canvas run document-live.
// Exit 1 on a mismatch; 2 when it could not observe a live update (no document graph, or the engine had already finished when the page opened).
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const base = process.argv[2] ?? "http://localhost:5173/";
const chrome = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const port = 9300 + Math.floor(Math.random() * 600);
const proc = spawn(chrome, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "sattle-doc-"))}`, "--window-size=1440,900", "--use-angle=metal", "--ignore-gpu-blocklist", "--no-first-run", "about:blank"], { stdio: "ignore", detached: true });
const stop = () => { try { process.kill(-proc.pid); } catch { proc.kill(); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const done = (code, msg) => { console[code ? "error" : "log"](msg); stop(); process.exit(code); };
let target;
for (let i = 0; !target; i++) {
  if (proc.exitCode !== null || proc.signalCode !== null) done(2, "Chrome stopped before it opened the page.");
  if (i === 50) console.warn("Warning. Waiting for Chrome after 50 checks.");
  try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === "page"); } catch {}
  if (!target) await sleep(200);
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pending = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text).slice(0, 300));
  return r.result.result.value;
};
await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: `${base}#source=engine&view=data` });
for (let i = 0; ; i++) {
  const status = await evaluate("window.__sattle?.store.getState().load.status").catch(() => "");
  if (status === "ready") break;
  if (status === "error") done(2, "Canvas could not load the engine source.");
  if (i === 150) console.warn("Warning. Waiting for the engine source after 150 checks.");
  await sleep(200);
}

const graph = await evaluate(`window.__sattle.ws.info.graphs.find((g) => g.document)?.id ?? ""`);
if (!graph) done(2, "The engine has no document graph.");
const input = await (await fetch(new URL("engine/health", base))).json();
if (input.done) done(2, "The replay ended before the document check. Start it again at a lower speed.");
await evaluate(`window.__noReload = true; window.__sattle.store.getState().dispatch({ type: "ui/activeGraph", graph: ${JSON.stringify(graph)} })`);

/** What the page shows: the revision and the digest of the document view. */
const shown = () => evaluate(`(() => { const s = document.querySelector('section[aria-label^="Document"]'); if (!s) return null; const b = [...s.querySelectorAll('[class*=Badge]')]; const rev = /revision (\\d+)/.exec(b[0]?.textContent ?? ""); return rev ? { revision: rev[1], digest: b[1]?.getAttribute("title") ?? "", busy: s.getAttribute("aria-busy") } : null; })()`);
const head = async () => { const r = await fetch(new URL(`engine/graphs/${encodeURIComponent(graph)}/document`, base)); return { revision: r.headers.get("X-Revision"), digest: r.headers.get("X-Document-Digest") }; };

const seen = new Set();
for (let i = 0; ; i++) {
  if (!(await evaluate("window.__noReload === true"))) done(1, "The page was reloaded.");
  const state = await evaluate("window.__sattle.store.getState().connection?.state");
  const s = await shown();
  if (s && s.busy !== "true") {
    seen.add(s.revision);
    if (state === "ended") break;
  }
  if (i === 4800) console.warn("Warning. Waiting for the end of the stream after 4,800 checks.");
  await sleep(250);
}
const final = await shown(), want = await head();
if (!final) done(1, "document-live: the page shows no document at the end");
if (final.revision !== want.revision || final.digest !== want.digest) done(1, `document-live: the page shows revision ${final.revision} ${final.digest.slice(0, 19)}, the engine's head is revision ${want.revision} ${want.digest.slice(0, 19)}`);
if (seen.size < 2) done(2, `The page showed only revision ${[...seen].join(", ")}. Start the replay again at a lower speed.`);
done(0, `document-live: ${graph} followed the stream without a reload through revisions ${[...seen].join(", ")} and ends at revision ${final.revision}, digest ${final.digest.slice(0, 19)} as the engine answers`);
