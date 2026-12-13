import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

const [, , port, pictures, definitions] = process.argv;
const test = process.env.TEST_CASE;
assert(["base", "withdraw", "marked", "late", "late_delete", "late_revision", "lost", "expiry", "editor", "retained"].includes(test));
assert(/^\d+$/.test(port) && Number(port) > 0 && Number(port) < 65536);
const cuts = JSON.parse(readFileSync("research/phase-3/evidence/evidence-model.json"))[test];
const root = resolve("canvas");
const { chromium } = createRequire(import.meta.url)("playwright");
const { createServer } = await import(createRequire(join(root, "package.json")).resolve("vite"));
process.env.VITE_CANVAS_EXAMPLES = "off";
process.env.ENGINE_PORT = port;
const vite = await createServer({ root, server: { host: "127.0.0.1", port: 0, hmr: false }, logLevel: "error" });
let browser;
const warning = setTimeout(() => console.warn("Warning. The browser check still runs after 90 s."), 90000);
try {
  await vite.listen();
  browser = await chromium.launch({ timeout: 0, channel: "chrome" });
  const page = await browser.newPage({ viewport: { width: 1680, height: 1100 }, reducedMotion: "reduce" });
  page.setDefaultTimeout(0);
  const errors = [];
  const replies = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.text().includes("children with the same key")) errors.push(message.text()); });
  page.on("response", response => {
    const url = new URL(response.url());
    if (url.pathname.startsWith("/engine/")) replies.push({ url, response });
  });
  const host = test === "editor" ? "?engine=http://127.0.0.1:" + port : "";
  const start = performance.now();
  await page.goto(vite.resolvedUrls.local[0] + host + "#source=engine&view=data");
  const control = (role, name) => page.getByRole(role, { name, exact: true });
  const graph = control("combobox", "Graph");
  const list = control("combobox", "List");
  const inspector = page.locator('aside[aria-label="Inspector"]');
  const selection = inspector.locator("code").first();
  const timeline = control("group", "Time of the graph space");
  const slider = timeline.getByRole("slider");
  const row = type => page.getByRole("grid").getByRole("row").filter({ hasText: type });
  const picture = label => page.screenshot({ path: join(pictures, `${test}-${label}.png`) });
  const wait = () => inspector.getByText("Loading lineage…").waitFor({ state: "hidden" });
  const elements = control("tab", "Elements");
  await elements.or(page.getByText("Could not load the source", { exact: true })).first().waitFor();
  assert(await elements.isVisible(), (await page.locator("body").innerText()).slice(0, 500));
  const log = { test, browser: browser.version(), readyMs: Math.round(performance.now() - start), visited: [] };
  const answer = path => replies.findLast(r => r.url.pathname === "/engine/" + path)?.response;
  async function checkLineage(id, name, reverse = false) {
    const path = "/engine/graphs/" + name + "/lineage" + (reverse ? "/reverse" : "");
    const request = replies.findLast(r => r.url.pathname === path && r.url.searchParams.get("element") === id);
    assert.equal(request?.response.status(), 200, path);
    const result = await request.response.json();
    const document = await answer("evidence").json();
    const cut = document.cuts.findLast(c => c.logicalTime === cuts[0].frontier);
    assert.equal(request.url.searchParams.get("run"), document.run);
    assert.equal(request.url.searchParams.get("cut"), cut.cut);
    assert.equal(result.run, document.run);
    assert.equal(result.cut, cut.cut);
    assert.equal(result.element, id);
    assert.equal(result.graph, name);
    return result;
  }

  async function properties(wanted) {
    const table = inspector.locator('h3:text-is("Properties") + [aria-label="Properties"]');
    await table.waitFor();
    const pairs = await table.getByRole("row").evaluateAll(rows =>
      rows.map(row => [row.cells[0].innerText, row.cells[1].innerText]));
    const expected = Object.entries(wanted).map(([key, value]) =>
      [["name", "threshold", "unit"].includes(key) ? "minute." + key : key, String(value)]);
    assert.equal(pairs.length, expected.length);
    assert.deepEqual(Object.fromEntries(pairs), Object.fromEntries(expected));
  }

  async function checkGraph(id, cut, revision) {
    await graph.selectOption(id);
    const data = cut?.[id] ?? { entities: {}, relationships: [] };
    const counts = `${Object.keys(data.entities).length} nodes · ${data.relationships.length} edges`;
    await page.locator('section[aria-label="Graph"]').getByText(counts, { exact: true }).waitFor();
    const time = cut ? cut.frontier.slice(5).replace("T", " ") : "0 s";
    assert.equal(await slider.getAttribute("aria-valuetext"), `${time}, revision ${revision}`);
    if (cut) {
      const text = await timeline.innerText();
      assert(text.includes(`Late rows ${cut.lateRows}`), text);
      assert.equal(text.includes("sourceLoss"), cut.gap[id], text);
      if (cut.gap[id]) assert(text.includes("2026-11-25T09:39:00Z"), text);
    }
    log.visited.push({ id, time, revision, counts });
  }

  async function checkEditor() {
    await control("tab", "Projection editor").click();
    const area = page.getByLabel("GKQL source");
    const source = async () => JSON.parse(await area.inputValue());
    const policy = JSON.parse(readFileSync(join(definitions, "minute.policy.gkql.json")));
    const response = suffix => page.waitForResponse(r => r.url().endsWith(suffix));
    const live = async () => {
      const r = await fetch("http://127.0.0.1:" + port + "/graphs/health/snapshot");
      return (await r.json()).extent.entities[0].properties.find(p => p.property.value === "state").value.value;
    };
    const previewAndCommit = async (before, after) => {
      const preview = response("/preview");
      await control("button", "Preview").click();
      const forecast = await (await preview).json();
      assert(forecast.scope.complete);
      const anticipated = forecast.graphs.find(g => g.id === "health");
      assert.equal(anticipated.diff.edits.length, 1);
      const state = edit => edit.properties.find(p => p.property.value === "state").value.value;
      assert.equal(state(anticipated.diff.edits[0].before), before);
      assert.equal(state(anticipated.diff.edits[0].after), after);
      assert.equal(await live(), before);
      await control("table", "Output graphs of the preview").waitFor();
      await picture("preview-" + after);
      await control("button", "Commit…").click();
      const commit = response("/commit");
      await control("button", "Commit").click();
      const revision = (await (await commit).json()).catalogRevision;
      await page.getByText(new RegExp("Committed catalog revision " + revision)).first().waitFor();
      assert.equal(await live(), after);
      log.visited.push({ revision, before, after });
    };
    await control("combobox", "Projection").selectOption({ label: "minute: policy" });
    await page.locator('[data-step="average"]').click();
    const wire = control("combobox", "Input operation");
    assert.equal(await wire.inputValue(), "cpu");
    await wire.selectOption("");
    await control("tab", "GKQL").click();
    assert.equal((await source()).wires.some(w => w.to === "average"), false);
    await control("button", "Undo edit").click();
    assert.deepEqual(await source(), policy);
    const original = await area.inputValue();
    assert(original.includes("1200000.0"));
    await area.fill(original.replace("1200000.0", "1200000"));
    const check = response("/text/minute.policy.gkql.json");
    await control("button", "Check & store").click();
    const rejected = await (await check).json();
    assert.equal(rejected.ok, false);
    assert(rejected.diagnostics.some(d => d.message.includes("threshold") && d.message.includes("Decimal")));
    await page.getByText("Local changes", { exact: true }).waitFor({ state: "hidden" });
    await control("button", "Commit…").click();
    assert(await control("button", "Commit").isDisabled());
    await control("button", "Cancel").click();
    const badPreview = response("/preview");
    await control("button", "Preview").click();
    assert.equal((await badPreview).status(), 422);
    assert.equal(await control("table", "Output graphs of the preview").count(), 0);
    await area.fill(original.replace("1200000.0", "1200635.0"));
    await control("button", "Check & store").click();
    await page.getByText("Projection checked", { exact: true }).waitFor();
    await previewAndCommit("Unhealthy", "Healthy");
    await page.reload();
    await control("tab", "Projection editor").click();
    await control("combobox", "Projection").selectOption({ label: "minute: policy" });
    await control("tab", "GKQL").click();
    assert((await area.inputValue()).includes("1200635.0"));
    await control("tab", "Versions and preview").click();
    const releases = control("table", "Releases of the module");
    const boxes = releases.getByRole("checkbox");
    await boxes.nth(0).check();
    await boxes.nth(1).check();
    await control("button", "Compare two versions").click();
    await page.getByText(/Between the versions/).first().waitFor();
    const restoring = response("/restore");
    await releases.getByRole("button", { name: "Restore into draft" }).first().click();
    assert.equal((await (await restoring).json()).ok, true);
    await page.waitForFunction(() => document.body.innerText.includes("restore patch") || document.querySelector('textarea[aria-label="GKQL source"]')?.value.includes("1200000.0"));
    assert.deepEqual(await source(), policy);
    for (const [action, next, value] of [["Undo", "Redo", "1200635.0"], ["Redo", "Undo", "1200000.0"]]) {
      await control("button", action + " restore release").click();
      await control("button", next + " restore release").waitFor();
      assert((await area.inputValue()).includes(value));
    }
    await previewAndCommit("Healthy", "Unhealthy");
    await control("tab", "Versions and preview").click();
    await boxes.nth(2).waitFor();
    await boxes.nth(0).check();
    assert.equal(await boxes.nth(2).isChecked(), false);
  }

  async function checkHistory() {
    const withdrawn = { withdraw: "10:02:00", late_delete: "10:06:00" }[test];
    const notice = withdrawn && `Sattle recorded the withdrawal at 2026-11-25T${withdrawn}Z (capture time).`;
    await control("tab", "Elements").click();
    await page.locator('section[aria-label="Graph"] canvas').first().waitFor();
    const space = await answer("space").json();
    if (test === "late_revision") {
      const cut = control("combobox", "Cut");
      const current = inspector.locator('h3:text-is("Properties") + [aria-label="Properties"]');
      const previous = inspector.locator('h3:text-is("Previous properties") + [aria-label="Properties"]');
      const unknown = inspector.getByText("Unknown", { exact: true });
      await graph.selectOption("health");
      await control("button", "Previous point in time").click();
      await control("button", "Previous point in time").click();
      await cut.selectOption("3");
      await row("Signal").click();
      await inspector.getByText(/compareMean/).first().waitFor();
      for (const [receipt, state] of [["4", "Unhealthy"], ["7", "Healthy"]]) {
        assert((await current.innerText()).includes(state));
        assert.equal(await unknown.count(), 0);
        if (receipt === "7") await control("button", "Next point in time").click();
        await cut.selectOption(receipt);
        await inspector.getByText("The calculation for the late change is not complete.", { exact: true }).waitFor();
        assert(await unknown.isVisible());
        assert.equal(await current.count(), 0);
        assert((await previous.innerText()).includes(state));
        await picture("pending-" + receipt);
        log.visited.push({ receipt, state: "Unknown", previous: state });
        if (receipt === "4") {
          await control("button", "Next point in time").click();
          await current.waitFor();
          await inspector.getByText(/compareMean/).first().waitFor();
          await picture("correction");
        }
      }
      await cut.selectOption("8");
      await inspector.getByText(/Removed in this revision/).first().waitFor();
      assert(await unknown.isVisible());
      assert.equal(await current.count() + await previous.count(), 0);
      return;
    }
    assert.equal(space.input.logicalTime, cuts.at(-1).frontier);
    assert.equal(space.protocol, "3");
    if (test === "base") {
      await graph.selectOption("health");
      await row("Signal").click();
      await wait();
      const master = inspector.getByTitle(/^e:/);
      const id = await master.getAttribute("title");
      await master.press("Enter");
      await inspector.getByText("receiptKey", { exact: true }).first().waitFor();
      assert.equal(await graph.inputValue(), "master");
      assert.equal(await list.inputValue(), "entity");
      assert.equal(await selection.innerText(), id);
      assert.equal(await row("Reading").getAttribute("aria-selected"), "true");
      assert.equal(await slider.getAttribute("aria-valuetext"), "11-25 09:59:00Z, revision 1");
      assert.match(await timeline.innerText(), /3 added/);
      await wait();
      await picture("link");
      const evidence = await answer("evidence").json();
      const delivery = evidence.cuts.find(c => c.input === "Receipt");
      assert(delivery?.receipt);
      await control("combobox", "Cut").selectOption(delivery.cut);
      assert.equal(await slider.getAttribute("aria-valuetext"), "11-25 09:59:00Z, revision 0");
      const receipt = timeline.getByText("Source receipt", { exact: true });
      assert(await receipt.isVisible(), "Missing receipt detail");
      await receipt.click();
      const detail = JSON.parse(await timeline.getByLabel("Receipt fields").innerText());
      assert.deepEqual(detail, delivery.receipt);
      assert.equal(detail.key, cuts[0].master.entities.Reading.receiptKey);
      assert.equal(detail.accepted, true);
      assert.equal(detail.withdrawal, false);
      await picture("receipt");
      await control("button", "Latest").click();
    }
    assert(await control("button", "Start").isEnabled(), "The logical time is missing from the time control.");
    await control("button", "Start").click();
    for (const id of ["master", "health"]) await checkGraph(id, null, 0);
    let revision = 0, previous = "Unknown";
    for (const [i, cut] of cuts.entries()) {
      await control("button", "Next point in time").click();
      const changed = previous !== cut.state;
      if (changed) revision++;
      previous = cut.state;
      for (const id of ["master", "health"]) await checkGraph(id, cut, revision);
      if (!i && cut.state !== "Unknown") {
        const { Reading, Resource } = cut.master.entities;
        await graph.selectOption("master");
        await row("Resource").click();
        await wait();
        const resource = await selection.innerText();
        await properties(Resource);
        assert.deepEqual((await checkLineage(resource, "master", true)).partOf, []);
        assert.match(await inspector.innerText(), /MetricRow/);
        await row("Reading").click();
        await wait();
        const reading = await selection.innerText();
        await properties({ ...Reading, subject: Resource.name, seconds: 60 });
        const source = await checkLineage(reading, "master");
        assert.deepEqual(source.inputs, ["MetricRow"]);
        assert.equal(source.rule, "recordReading");
        assert.equal(source.records[0].key, Reading.receiptKey);
        assert.equal(source.records[0].sink, source.sink);
        assert(source.records[0].source && source.records[0].version);
        if (notice) await inspector.getByText(notice, { exact: true }).waitFor();
        const text = await inspector.innerText();
        assert.equal(text.includes("recorded the withdrawal"), !!notice);
        for (const part of ["MetricRow", "recordReading", source.projectionDigest, source.records[0].version]) assert(text.includes(part), part);
        const reverse = await checkLineage(reading, "master", true);
        await picture("reading");
        await list.selectOption("relationship");
        await row("Reports").click();
        const targets = await inspector.locator("button[title]").evaluateAll(items => items.map(item => item.title));
        assert.deepEqual(targets.slice(0, 2), [resource, reading]);
        await list.selectOption("entity");
        await graph.selectOption("health");
        await row("Signal").click();
        await wait();
        const signal = await selection.innerText();
        await properties({ ...cut.health.entities.Signal, unit: "nanocores", policy: "Test threshold", subject: Resource.name,
          at: Reading.at, seconds: 60, total: Reading.total, count: Reading.count, receiptKey: Reading.receiptKey });
        assert.deepEqual(reverse.partOf.map(x => x.element), [signal]);
        const result = await checkLineage(signal, "health");
        assert.deepEqual(result.sources.map(x => x.element), [reading]);
        assert.equal(result.rule, "compareMean");
        if (notice) await inspector.getByText(notice, { exact: true }).waitFor();
        assert.equal((await inspector.innerText()).includes("recorded the withdrawal"), !!notice);
        await inspector.getByText("Property sources", { exact: true }).click();
        const propertiesOfSignal = control("table", "Property sources");
        assert.match(await propertiesOfSignal.innerText(), /threshold/);
        assert.match(await propertiesOfSignal.innerText(), /Creation · compareMean/);
        assert.match(await propertiesOfSignal.innerText(), /cpu_1 → cpu_2 → average_1 → signal_1/);
        const lineage = await inspector.innerText();
        for (const part of ["compareMean", result.projectionDigest, "cpu_1 → cpu_2 → average_1 → signal_1", "1 of 1"]) assert(lineage.includes(part), part);
        await inspector.getByTitle(reading, { exact: true }).click();
        await wait();
        assert.equal(await graph.inputValue(), "master");
        assert.equal(await selection.innerText(), reading);
        assert.equal(await row("Reading").getAttribute("aria-selected"), "true");
        await inspector.getByTitle(signal, { exact: true }).click();
        assert.equal(await graph.inputValue(), "health");
        assert.equal(await selection.innerText(), signal);
        assert.equal(await row("Signal").getAttribute("aria-selected"), "true");
      }
      if (revision === 2 && changed) {
        await inspector.getByText("Removed in this revision.", { exact: false }).waitFor();
        assert(await inspector.getByText("Unknown", { exact: true }).isVisible());
        assert.equal(await inspector.locator("del").count(), 12);
      }
      if (!changed) assert.match(await timeline.innerText(), /No graph change/);
      await picture(String(i + 1));
    }
    assert(await control("button", "Latest").isDisabled());
    if (test === "late_delete") {
      const evidence = await answer("evidence").json();
      const change = evidence.cuts.find(c => c.receipt?.lateChange);
      assert(change?.receipt.accepted && change.receipt.withdrawal);
      await control("button", "Previous point in time").click();
      await control("combobox", "Cut").selectOption(change.cut);
      await row("Signal").click();
      await inspector.getByRole("heading", { name: "Previous properties", exact: true }).waitFor();
      assert(await inspector.getByText("Unknown", { exact: true }).isVisible());
      assert.equal(await inspector.getByRole("heading", { name: "Properties", exact: true }).count(), 0);
      await picture("pending");
    }
    if (test === "lost" || test === "marked") {
      if (test === "marked") assert.match(await inspector.innerText(), /Unhealthy/);
      else assert.match(await timeline.innerText(), /Unknown/);
      await control("tab", "Graph space").click();
      for (const id of ["master", "health"])
        assert(await control("group", "Graph " + id).getByText("Gap in evidence", { exact: true }).isVisible());
      await picture("coverage");
    }
    if (test === "base") {
      await control("tab", "Projection editor").click();
      for (const name of ["ingest", "policy"]) {
        await control("combobox", "Projection").selectOption({ label: "minute: " + name });
        await control("tab", "GKQL").click();
        const source = await page.getByLabel("GKQL source").inputValue();
        assert.deepEqual(JSON.parse(source), JSON.parse(readFileSync(join(definitions, `minute.${name}.gkql.json`))));
      }
      await page.route("**/graphs/health/lineage?*", route => route.fulfill({ status: 500 }));
      await page.goto(vite.resolvedUrls.local[0] + "#source=engine&view=data");
      await page.reload();
      await control("tab", "Elements").click();
      await graph.selectOption("health");
      await row("Signal").click();
      await inspector.getByText(/Lineage is incomplete/).first().waitFor();
      assert.doesNotMatch(await inspector.innerText(), /compareMean|no correspondence data/);
      await picture("failed-read");
    }
  }
  async function checkRetention() {
    await control("tab", "Elements").click();
    await graph.selectOption("health");
    await row("Signal").click();
    const step = control("button", "Previous point in time");
    const history = await answer("evidence").json();
    const prior = history.cuts.findLast(c => c.input === "Receipt");
    assert.equal(prior.revisions.health, "2");
    assert.equal(prior.logicalTime, "2026-11-25T10:01:00Z");
    await step.click();
    await control("combobox", "Cut").selectOption(prior.cut);
    assert.equal(await slider.getAttribute("aria-valuetext"), "11-25 10:01:00Z, revision 2");
    assert.match(await timeline.innerText(), /No graph change/);
    assert.doesNotMatch(await timeline.innerText(), /cause metrics/);
    const current = inspector.locator('h3:text-is("Properties") + [aria-label="Properties"]');
    assert.match(await current.innerText(), /Healthy/);
    assert.doesNotMatch(await current.innerText(), /Unhealthy/);
    const group = history.cuts.find(c => c.input === "Group" && c.logicalTime === prior.logicalTime);
    await control("combobox", "Cut").selectOption(group.cut);
    assert.equal(await slider.getAttribute("aria-valuetext"), "11-25 10:01:00Z, revision 2");
    const fields = inspector.locator('h3:text-is("Properties") + [aria-label="Properties"]');
    assert.match(await fields.innerText(), /Healthy/);
    assert.doesNotMatch(await fields.innerText(), /Unhealthy/);
    await picture("available");
    await step.click();
    await timeline.getByText("The graph history for this cut is unavailable.").waitFor();
    assert.match(await slider.getAttribute("aria-valuetext"), /09:59:00Z, revision 1 unavailable/);
    assert.doesNotMatch(await page.locator("body").innerText(), /Unhealthy|Healthy|UsageNanoCores/);
    assert.equal(await page.locator("canvas").count(), 0);
    await picture("unavailable");
    await control("button", "Latest").click();
    await control("tab", "Elements").click();
    await row("Signal").waitFor();
    assert.equal(await slider.getAttribute("aria-valuetext"), "11-25 10:02:00Z, revision 3");
    assert.match(await fields.innerText(), /Unhealthy/);
  }
  if (test === "editor") await checkEditor();
  else if (test === "retained") await checkRetention();
  else await checkHistory();
  assert.deepEqual(errors, []);
  console.log(JSON.stringify(log));
} finally {
  clearTimeout(warning);
  await browser?.close();
  await vite.close();
}
