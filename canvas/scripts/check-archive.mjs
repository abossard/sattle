import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const { chromium } = createRequire(import.meta.url)("playwright");
const output = resolve(process.argv[2]);
const url = process.argv[3] ?? "http://127.0.0.1:5392/";
const submissions = readFileSync(new URL("../tests/fixtures/rattle-archive.ndjson", import.meta.url), "utf8").trim().split("\n").map(line => JSON.parse(line));
mkdirSync(output, { recursive: true });

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(180_000);
const errors = [];
page.on("pageerror", error => errors.push(error.message));
page.on("console", message => { if (/GL_INVALID|WebGL: INVALID|Shader Error/.test(message.text())) errors.push(message.text()); });
const control = (role, name) => page.getByRole(role, { name, exact: true });
const press = name => control("button", name).click();
const screenshot = name => page.screenshot({ path: resolve(output, name + ".png"), fullPage: true });
const reply = action => page.waitForResponse(r => r.url().endsWith("/archive") && r.request().postDataJSON().action === action);
const time = control("combobox", "Time");
async function seek(index) {
  if (await time.inputValue() === String(index)) return;
  const response = page.waitForResponse(r => r.url().endsWith("/archive") && r.request().postDataJSON().action === "preview" && r.request().postDataJSON().index === index);
  await time.selectOption(String(index));
  assert.equal((await response).status(), 200);
  await page.locator(".work-status .fui-Spinner").waitFor({ state: "hidden" });
}
async function check(expected) {
  const response = reply("check");
  await press("Check");
  const answer = await (await response).json();
  assert(answer[expected], JSON.stringify(answer));
  if (expected === "failure") {
    await page.getByRole("alert").first().waitFor();
    assert.equal(await time.inputValue(), String(answer.failure.index));
  } else if (expected === "passed") await page.locator(".success").waitFor();
}

try {
  for (const { visit, number, choice, files, evidence } of submissions) {
    const tutorial = visit === "tutorial";
    const name = visit + "-" + number;
    await page.goto("about:blank");
    const opening = reply("open");
    await page.goto(url + "#" + visit + "/" + number + (choice === undefined ? "" : "/example"));
    const start = await (await opening).json();
    assert.equal(start.selection?.number, number, JSON.stringify(start.error));
    assert.equal(start.selection.visit, visit);
    if (choice !== undefined) {
      if (number === 0) await press("Open North");
      const options = page.locator(".answer");
      await options.nth(choice ? 0 : 1).click();
      await check("failure");
      await screenshot(name + "-error");
      await options.nth(choice).click();
      await check("passed");
      await screenshot(name + "-lesson");
      const practice = reply("open");
      await press("Try it yourself");
      assert(!(await (await practice).json()).selection.example);
    }
    if (tutorial) await press("Write your rule");
    if (tutorial && number === 0) {
      await press("Add field");
      await page.getByLabel("Field name", { exact: true }).last().fill("symbol");
    }
    if (evidence?.operation) {
      await seek(evidence.time);
      await page.getByText("Draft ready", { exact: true }).waitFor();
      await control("tab", "Debug").click();
      await control("combobox", "Replay step").selectOption({ index: 1 });
      await page.getByRole("region", { name: "Step debugger" }).getByText(evidence.operation + " · summarize").waitFor();
      await screenshot(name + "-first-error");
    }
    for (const [file, program] of Object.entries(files)) {
      const model = file === "model";
      await press(model ? "Model" : file);
      const tab = control("tab", model ? "JSON" : "GKQL");
      if (await tab.isVisible()) await tab.click();
      const editor = page.getByLabel(model ? "Model JSON" : "GKQL source", { exact: true });
      if ((tutorial && number >= 5) || (!tutorial && !evidence?.operation)) assert.equal(await editor.inputValue(), "");
      const stored = reply("preview");
      await editor.fill(JSON.stringify(program, null, 2) + "\n");
      await stored;
    }
    await page.getByText("Draft ready", { exact: true }).waitFor();
    if (evidence) {
      await seek(evidence.time);
      await press("Records");
      await page.locator("button.record").filter({ hasText: " / " + evidence.key }).first().click();
      await press("Use this record");
      if (evidence.operation) {
        await page.getByLabel("First incorrect operation").fill(evidence.operation);
        await page.getByLabel("Incorrect amount").fill(String(evidence.amount));
      }
      if (evidence.missing) {
        await control("combobox", "Conclusion").selectOption("Unknown");
        await control("combobox", "Which record would settle the question?").selectOption({ label: evidence.missing });
      }
    }
    const publish = !tutorial && number === 2;
    await check(publish ? "readyToPublish" : "passed");
    if (publish) {
      for (const [action, label] of [["compare", "Compare with published graphs"], ["publish", "Publish here"], ["restart", "Restart and verify"], ["restore", "Restore previous version"]]) {
        const response = reply(action);
        await press(label);
        const result = await (await response).json();
        assert(result.receipt || result.comparison?.some(g => g.edits.length), JSON.stringify(result));
        if (action === "restore") {
          assert(result.passed);
          await page.locator(".success").waitFor();
          assert.deepEqual(JSON.parse(await page.getByLabel("GKQL source").inputValue()), files.impact);
        }
      }
    }
    if (tutorial) {
      await press("Explore the scene");
      await page.locator(".scene-actions button").first().waitFor();
      await seek(0);
      await press("Result");
      if (number === 9) {
        await press("Other path");
        await seek(3);
        await control("button", "Other path").waitFor({ state: "hidden" });
        await seek(5);
        await control("button", "Other path").waitFor();
      }
      if (number === 16) {
        const train = page.locator('[data-type="Board"]').filter({ hasText: "T4" });
        assert.match(await train.innerText(), /Hold/);
        await press("Keep for comparison");
        await seek(10);
        await train.click();
        assert.match(await train.innerText(), /Clear/);
        assert.match(await page.getByRole("region", { name: "Selected element" }).innerText(), /R1 → R4/);
        await seek(0);
        await train.getByText("Hold").waitFor();
      }
    }
    await screenshot(name);
    console.log(name, "passed", browser.version());
  }
  assert.deepEqual(errors, []);
} catch (error) {
  await screenshot("failure");
  console.log((await page.locator("body").innerText()).slice(-1200));
  throw error;
} finally {
  await browser.close();
}
