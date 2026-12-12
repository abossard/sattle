// Run this test after the local server completes the replay.
// Set TEST_CASE to the name in expected.json.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const [, , port, pictures] = process.argv;
assert(/^[0-9]+$/.test(port) && Number(port) > 0 && Number(port) <= 65535, "Supply the local engine port.");
const test = process.env.TEST_CASE ?? (process.env.WITHDRAWAL === "1" ? "withdraw" : process.env.MARKED === "1" ? "marked" : "base");
assert(["base", "withdraw", "marked", "late", "late_delete", "lost", "expiry"].includes(test), test);
const cuts = JSON.parse(readFileSync(new URL("expected.json", import.meta.url)))[test];
// In these tests both graphs change only when the health state changes.
const changes = cuts.filter((cut, i) => cut.state !== (cuts[i - 1]?.state ?? "Unknown"));
const lastRevision = changes.length;
const fallback = "This source provides no correspondence data. Only entities with the same id are linked.";
const { chromium } = createRequire(import.meta.url)("playwright");
const root = fileURLToPath(new URL("../../../canvas/", import.meta.url));
const { createServer } = await import(createRequire(join(root, "package.json")).resolve("vite"));
process.env.VITE_CANVAS_EXAMPLES = "off";
process.env.ENGINE_PORT = port;
const vite = await createServer({ root, server: { host: "127.0.0.1", port: 0, hmr: false }, logLevel: "error" });
let browser, page;
try {
  await vite.listen();
  browser = await chromium.launch({ channel: "chrome" });
  page = await browser.newPage({ viewport: { width: 1680, height: 1100 }, reducedMotion: "reduce" });
  const errors = [];
  const history = new Map();
  const requests = new Set();
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => requests.add(new URL(request.url()).pathname));
  page.on("response", response => {
    const { pathname, search } = new URL(response.url());
    if (pathname.startsWith("/engine/")) history.set(pathname + search, response);
  });
  await page.goto(vite.resolvedUrls.local[0] + "#source=engine&view=data");
  const tab = name => page.getByRole("tab", { name, exact: true }).click();
  const button = name => page.getByRole("button", { name, exact: true }).click();
  const graph = page.getByRole("combobox", { name: "Graph", exact: true });
  const list = page.getByRole("combobox", { name: "List", exact: true });
  const inspector = page.locator('aside[aria-label="Inspector"]');
  const timeline = page.getByRole("group", { name: "Time of the graph space", exact: true });
  const slider = timeline.getByRole("slider");
  const picture = label => pictures && page.screenshot({ path: join(pictures, `${test}-${label}.png`) });
  async function lineage() {
    await button("Fit");
    await inspector.getByText("Loading lineage…").waitFor({ state: "hidden" });
    return (await inspector.innerText()).split("Shared identity and lineage").at(-1).trim();
  }
  const results = { test, browser: browser.version(), revisions: [] };

  async function checkGraph(id, revision) {
    await graph.selectOption(id);
    assert.equal(await graph.inputValue(), id);
    const wanted = revision ? changes[revision - 1][id] : { entities: {}, relationships: [] };
    const nodes = Object.keys(wanted.entities).length;
    const edges = wanted.relationships.length;
    await page.locator('section[aria-label="Graph"]').getByText(`${nodes} nodes · ${edges} edges`, { exact: true }).waitFor();
    const time = await slider.getAttribute("aria-valuetext");
    const at = revision ? changes[revision - 1].frontier.slice(5).replace("T", " ") : "0 s";
    assert.equal(time, `${at}, revision ${revision}`);
    assert.equal(await slider.inputValue(), String(revision));
    assert.equal(await slider.getAttribute("max"), String(lastRevision));
    const visible = await page.locator("body").innerText();
    if (cuts.at(-1).lateRows) assert.doesNotMatch(visible, /late\s*rows?|\blate\b|lateness|10:05:00Z/i);
    if (cuts.at(-1).lost) assert.doesNotMatch(visible, /loss|lost|dropped|10:01:00Z/i);
    if (!lastRevision) assert.doesNotMatch(visible, /09:59:00Z|10:05:00Z|Unhealthy|Unknown/);
    if (revision) {
      const n = id === "master" ? 3 : 1;
      await timeline.getByText(revision === 1 ? `+ ${n} added` : `− ${n} removed`, { exact: true }).waitFor();
      const cause = revision === 1 ? "metrics#2" : { withdraw: "metrics#4", late_delete: "advance#5", expiry: "advance#4" }[test];
      await timeline.getByText(`cause ${cause} · catalog revision 2`, { exact: true }).waitFor();
    }
    results.revisions.push({ id, time, nodes, edges });
  }

  async function checkProperties(table, properties) {
    await table.waitFor();
    const pairs = await table.getByRole("row").evaluateAll(rows => rows.map(row =>
      [row.cells[0].innerText, row.cells[1].innerText]));
    assert.equal(pairs.length, Object.keys(properties).length);
    const fields = Object.entries(properties).map(([key, value]) =>
      [key === "name" || key === "threshold" ? "minute." + key : key, String(value)]);
    const actual = Object.fromEntries(pairs);
    assert.deepEqual(actual, Object.fromEntries(fields));
    return actual;
  }

  async function select(type, properties) {
    const row = page.getByRole("grid").getByRole("row").filter({ hasText: type });
    await row.click();
    const id = await inspector.locator("code").innerText();
    if (properties) {
      const table = inspector.locator('h3:text-is("Properties") + [aria-label="Properties"]');
      results[type] = { id, properties: await checkProperties(table, properties) };
    }
    return id;
  }

  await tab("Elements");
  await page.locator('section[aria-label="Graph"] canvas').first().waitFor();
  const space = await history.get("/engine/space").json();
  results.input = space.input;
  assert.equal(space.input.logicalTime, cuts.at(-1).frontier);
  assert.doesNotMatch(JSON.stringify(space), /"lateRows"/);
  for (const id of ["master", "health"]) {
    const prefix = `/engine/graphs/${id}/`;
    assert.equal(history.get(prefix + "snapshot?revision=0&references=false")?.status(), 200);
    const patches = history.get(prefix + "patches?after=0" + (lastRevision ? `&to=${lastRevision}` : ""));
    assert.equal(patches?.status(), 200);
    if (!lastRevision) assert.equal((await patches.text()).trim(), "");
  }
  if (cuts.at(-1).lost) {
    // The browser requests the batches. This response does not include the loss marker.
    const batches = history.get("/engine/graphs/master/windows?format=batches");
    assert.equal(batches?.status(), 200);
    assert.equal((await batches.text()).trim(), "");
    assert(!history.has("/engine/graphs/master/windows"));
  }
  if (lastRevision) await button("Start");
  await checkGraph("health", 0);
  await checkGraph("master", 0);
  if (!lastRevision) {
    assert(await slider.isDisabled());
    assert(await timeline.getByRole("button", { name: "Latest" }).isDisabled());
    await picture("empty");
  } else {
    await button("Next point in time");
    await checkGraph("master", 1);
    const { master, health } = cuts[0];
    const [relation, from, to] = master.relationships[0];
    const reverse = id => history.get(`/engine/graphs/master/lineage/reverse?element=${encodeURIComponent(id)}&limit=500`);
    const resource = await select(from, master.entities[from]);
    results.resourceLineage = await lineage();
    assert.equal(results.resourceLineage, fallback);
    if (test === "base") {
      assert.equal(reverse(resource)?.status(), 200);
      assert.deepEqual((await reverse(resource).json()).partOf, []);
      await picture("resource");
    }
    const reading = await select(to, master.entities[to]);
    results.readingLineage = await lineage();
    results.readingReverseStatus = reverse(reading)?.status();
    assert(!requests.has("/engine/graphs/master/lineage"));
    assert.doesNotMatch(await inspector.innerText(), /eventhub:metrics|enqueuedTimeUtc|recordReading|MetricRow|inputs/i);
    await picture("reading");
    await list.selectOption("relationship");
    await select(relation);
    const links = await inspector.locator("button[title]").evaluateAll(items => items.map(item => item.title));
    assert.deepEqual(links.slice(0, 2), [resource, reading]);
    results[relation] = [resource, reading];
    await list.selectOption("entity");

    await checkGraph("health", 1);
    const signal = await select("Signal", health.entities.Signal);
    const forward = `/engine/graphs/health/lineage?element=${encodeURIComponent(signal)}&limit=500`;
    results.lineage = await lineage();
    results.lineageStatus = history.get(forward)?.status();
    assert.doesNotMatch(results.lineage, /inputs|MetricRow/i);
    await picture("signal");
    if (lastRevision === 1) {
      assert.equal(results.lineageStatus, 200);
      assert.equal(results.readingReverseStatus, 200);
      assert.match(results.readingLineage, /health UsageNanoCores/);
      assert.match(results.lineage, /compareMean/);
      assert.match(results.lineage, /1 of 1/);
      assert.match(results.lineage, /cpu_1 → cpu_2 → average_1 → signal_1/);
      const link = inspector.getByTitle(reading, { exact: true });
      if (test === "marked") {
        assert(await timeline.getByRole("button", { name: "Latest" }).isDisabled());
        assert.doesNotMatch(await page.locator("body").innerText(), /loss|lost|dropped|10:01:00Z/i);
      }
      const time = await timeline.innerText();
      await link.click();
      assert.equal(await inspector.locator("code").innerText(), reading);
      await inspector.getByText("master", { exact: true }).waitFor();
      await inspector.getByText("receiptKey", { exact: true }).first().waitFor();
      assert.equal(await graph.inputValue(), "health");
      assert.equal(await timeline.innerText(), time);
      assert.equal(await list.inputValue(), "entity");
      const rows = page.getByRole("grid").getByRole("row");
      assert.equal(await rows.count(), 2);
      assert.match(await rows.last().innerText(), /Signal/);
      if (test === "base") await picture("link");
    } else {
      assert.equal(results.lineageStatus, 404);
      assert.equal((await history.get(forward).json()).error.code, "UnknownElement");
      assert.equal(results.readingReverseStatus, 404);
      assert.equal((await reverse(reading).json()).error.code, "UnknownElement");
      assert.equal(results.readingLineage, fallback);
      assert.equal(results.lineage, fallback);
      await button("Latest");
      await checkGraph("health", 2);
      await inspector.getByText("Removed in this revision.", { exact: false }).waitFor();
      await checkProperties(inspector.getByRole("table", { name: "Properties" }), health.entities.Signal);
      assert.equal(await inspector.locator("del").count(), Object.keys(health.entities.Signal).length);
      await picture("removal");
      await checkGraph("master", 2);
    }
  }
  await page.getByText("Rejected: 0", { exact: true }).waitFor();
  assert(!requests.has("/engine/health"));
  if (test === "base") {
    // Canvas opens a draft. Do not change it or commit it.
    await tab("Projection editor");
    for (const name of ["ingest", "policy"]) {
      await page.getByRole("combobox", { name: "Projection", exact: true }).selectOption({ label: "minute: " + name });
      await tab("GKQL");
      const source = await page.getByLabel("GKQL source").inputValue();
      const file = new URL(`definitions/minute.${name}.gkql.json`, import.meta.url);
      assert.deepEqual(JSON.parse(source), JSON.parse(readFileSync(file)));
      results[name] = JSON.parse(source).verbs.map(verb => verb.id);
      await picture(name);
    }
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify(results, null, 2));
} finally {
  await page?.close();
  await browser?.close();
  await vite.close();
}
