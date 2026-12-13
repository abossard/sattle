import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const [, , capture, base, above, pictures] = process.argv;
const cli = process.env.SATTLE_TEST_CLI ?? resolve("engine/src/Sattle.Cli/bin/Release/net11.0/sattle.dll");
const { chromium } = createRequire(import.meta.url)("playwright");
const root = fileURLToPath(new URL("../", import.meta.url));
let port = 0, host, browser, vite;

async function start(defs) {
  host = spawn("dotnet", [cli, "serve", capture, "--defs", defs, "--space", "metricTest", "--chunk", "1",
    "--lateness", "60s", "--advance-every", "60s", "--no-flush", "--port", String(port)]);
  host.stderr.pipe(process.stderr);
  let output = "";
  await new Promise((ready, reject) => {
    host.once("error", reject);
    host.once("exit", code => reject(new Error(`Engine exit ${code}. ${output}`)));
    host.stdout.on("data", data => {
      output += data;
      if (output.includes("replay finished")) ready();
    });
  });
  const actual = Number(output.match(/serving http:\/\/127\.0\.0\.1:(\d+)/)?.[1]);
  assert(actual > 0 && (!port || port === actual));
  port = actual;
  return (await fetch(`http://127.0.0.1:${port}/space`)).json();
}

async function stop() {
  if (host && host.exitCode === null && host.kill()) await once(host, "exit");
}

const warning = setTimeout(() => console.warn("Warning. The browser check still runs after 60 s."), 60000);
try {
  const first = await start(base);
  process.env.VITE_CANVAS_EXAMPLES = "off";
  process.env.ENGINE_PORT = String(port);
  vite = await createServer({ root, server: { host: "127.0.0.1", port: 0, hmr: false }, logLevel: "error" });
  await vite.listen();
  browser = await chromium.launch({ timeout: 0, channel: "chrome" });
  const page = await browser.newPage({ viewport: { width: 1680, height: 1100 }, reducedMotion: "reduce" });
  page.setDefaultTimeout(0);
  const subscriptions = [];
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("websocket", socket => socket.on("framesent", frame => {
    if (!socket.url().endsWith("/engine/ws")) return;
    const message = JSON.parse(frame.payload);
    if (message.op === "subscribe") subscriptions.push(message);
  }));
  await page.goto(vite.resolvedUrls.local[0] + "#source=engine&view=data");
  const inspect = async state => {
    await page.getByRole("tab", { name: "Elements", exact: true }).click();
    await page.getByRole("combobox", { name: "Graph", exact: true }).selectOption("health");
    await page.getByRole("grid").getByRole("row").filter({ hasText: "Signal" }).click();
    const inspector = page.locator('aside[aria-label="Inspector"]');
    await inspector.getByText(state, { exact: true }).first().waitFor();
    await inspector.getByText("Loading lineage…").waitFor({ state: "hidden" });
    await page.screenshot({ path: join(pictures, "reconnect-" + state + ".png") });
  };
  await inspect("Unhealthy");
  await stop();
  const updated = page.waitForResponse(r => r.url().endsWith("/engine/space") && r.ok());
  const second = await start(above);
  assert.notEqual(first.run, second.run);
  assert.equal(first.seq, second.seq);
  assert.deepEqual(first.graphs.map(g => [g.id, g.head]), second.graphs.map(g => [g.id, g.head]));
  assert.equal((await (await updated).json()).run, second.run);
  await inspect("Healthy");
  assert.equal(subscriptions[0]?.run, first.run);
  assert.equal(subscriptions.at(-1)?.run, second.run);
  assert.deepEqual(errors, []);
  console.log(browser.version(), "Unhealthy to Healthy", first.seq, subscriptions);
} finally {
  clearTimeout(warning);
  await browser?.close();
  await vite?.close();
  await stop();
}
