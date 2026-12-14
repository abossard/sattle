import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const { chromium } = createRequire(import.meta.url)("playwright");
const pictures = ".work/knowledge-graph/browser";
mkdirSync(pictures, { recursive: true });
const port = Number(process.argv[2] ?? 5281);
assert(Number.isInteger(port) && port > 0 && port <= 65535);
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1560, height: 1000 }, reducedMotion: "reduce" });
const errors = [];
page.on("pageerror", error => errors.push(error.message));
const role = (type, name) => page.getByRole(type, { name, exact: true });
const graph = name => role("combobox", "Graph").selectOption(name);
const click = name => role("button", name).click();
const select = name => role("radio", `Select ${name}`).click();
const show = async (...items) => {
  await page.waitForFunction(words => words.every(word => document.body.innerText.includes(word)), items);
  console.log(items.join(" · "));
};
const picture = async name => {
  if (name !== "stopped") await page.getByText("Loading lineage…").waitFor({ state: "hidden" });
  await page.screenshot({ path: join(pictures, name + ".png") });
};

try {
  await page.goto(`http://127.0.0.1:${port}/`);
  await show("Graph archive: 87 nodes", "94 edges");
  await graph("brief");
  await show("Research findings", "Read the final store by token: 5", "Questions with different answers: 0",
    "Cedar\t3/3\t3/3\t1", "Maple\t3/3\t3/3\t1", "Pine\t3/3\t3/3\t1");
  await picture("findings");
  const states = ["Unknown", "Yes", "Conflict", "Yes", "Yes", "Unknown", "Unknown", "Yes"];
  const counts = [0, 1, 2, 2, 1, 0, 0, 1];
  for (let i = states.length - 1; i >= 0; i--) {
    if (i < states.length - 1) await click("Previous point in time");
    await show(`revision ${i + 1}`, `The mean meets the test threshold.\t${states[i]}\t`);
    const row = page.getByRole("row").filter({ hasText: "The mean meets the test threshold." });
    assert.equal((await row.innerText()).split("\t").at(-1), String(counts[i]));
  }
  await graph("support");
  await role("tab", "Elements").click();
  await select("Threshold");
  await show("result\tUnknown", "sources\t1 of 1");
  await click("Next point in time");
  await show("result\tYes", "facts Recorded · Threshold", "facts Question · Threshold", "sources\t2 of 2");
  await click("Recorded · Threshold");
  await show("archive Recorded", "keepReading_1");
  await click("Recorded");
  await show("total\t2401268", "samples\t2", "readingRecord", "lab/collector/recordings/app-metrics.ndjson#L1",
    "Sattle recorded the withdrawal at 2026-11-25T10:06:00Z");
  await page.getByText("readingRecord (readonly)", { exact: true }).first().scrollIntoViewIfNeeded();
  await picture("original");
  await graph("support");
  await select("Threshold");
  await click("Next point in time");
  await role("combobox", "Cut").selectOption("93");
  await show("result\tConflict", "no\t1", "yes\t1", "sources\t3 of 3", "facts Control · Threshold");
  await role("button", "Control · Threshold").scrollIntoViewIfNeeded();
  await picture("conflict");
  await click("Control · Threshold");
  await show("no\t1", "yes\t0", "The total must be at least 1200000 times the sample count.");
  await click("Control");
  await show("total\t2399998", "Controlled input");
  await click("Next point in time");
  await show("2399998 → 2400000");
  await click("Next point in time");
  await show("Removed in this revision", "total\t2400000");
  await select("Recorded");
  await show("total\t2401268");
  await click("Next point in time");
  await role("combobox", "Cut").selectOption("100");
  await page.getByText("Source receipt", { exact: true }).click();
  await show('"withdrawal": true', '"accepted": true', "Previous properties", "Unknown");
  await picture("withdrawal");
  await role("combobox", "Cut").selectOption("101");
  await show("Removed in this revision", "research.key\tRecorded");
  await click("Latest");
  await show("readingRows · Recorded · 2026-11-25T10:08:00Z");
  await graph("priorities");
  await select("Read the final store by token");
  await show("open\t5", "priority\t1");
  await page.getByRole("button", { name: /^Read the final store/ }).click();
  await show("support Scheduled order", "support Immediate order", "support Gateway write",
    "support Event output", "support Seat reservation", "sources\t5 of 5");
  await graph("topics");
  await select("Send succeeded");
  await show("questions\t2", "ideas\t3", "causes\t1", "sources\t3 of 3");
  await show("facts A scheduled reminder", "facts Two orders share one", "facts Two orders share a message");
  await click("Fit");
  await page.getByText("Includes (3)", { exact: true }).click();
  await picture("topics");
  assert.deepEqual(errors, []);
} catch (error) {
  await picture("stopped");
  console.log((await page.locator("body").innerText()).slice(-1200));
  throw error;
} finally {
  await browser.close();
}
