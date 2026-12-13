import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const { chromium } = createRequire(import.meta.url)("playwright");
const output = resolve(process.argv[2]);
const vite = await createServer({ root: fileURLToPath(new URL("../", import.meta.url)), server: { host: "127.0.0.1", port: 0, hmr: false }, logLevel: "error" });
let browser, page;
const warning = setTimeout(() => console.warn("Warning. The browser check still runs after 90 s."), 90000);
try {
  await vite.listen();
  browser = await chromium.launch({ channel: "chrome" });
  page = await browser.newPage({ viewport: { width: 1680, height: 1100 }, reducedMotion: "reduce" });
  page.setDefaultTimeout(0);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") console.error(m.text().slice(0, 350)); });
  const get = (role, name) => page.getByRole(role, { name, exact: true });
  const panel = get("complementary", "Rattle in Sattle");
  const shot = name => page.screenshot({ path: resolve(output, name + ".png") });
  const pick = get("combobox", "Case");
  const check = get("button", "Check answer");
  const answer = panel.getByRole("combobox").last();
  const enter = async number => {
    await pick.selectOption("rattle-" + number);
    await page.locator('select').filter({ has: page.locator('option:checked', { hasText: new RegExp("rattle: case" + number + "$") }) }).first().waitFor();
    await get("button", "Apply setting").waitFor();
  };
  const submit = async () => {
    await check.click();
    await panel.getByText(/All revisions match\.|First difference at revision/).or(panel.getByRole("alert")).first().waitFor();
    const message = await panel.innerText();
    if (!/All revisions match\.|First difference at revision/.test(message)) throw new Error(message);
    return message;
  };
  await page.goto(vite.resolvedUrls.local[0] + "#source=engine&view=editor&guide=rattle-1");
  await enter(1);
  await get("button", "Hint").click();
  assert.match(await submit(), /First difference at revision 2/);
  await shot("rattle-error");
  await get("button", "2 Error").click();
  await get("combobox", "Graph").waitFor();
  assert.equal(await get("combobox", "Graph").inputValue(), "world");
  assert.match(await page.getByRole("slider", { name: /Time of the graph space/ }).getAttribute("aria-valuetext"), /revision 2$/);
  await get("button", "Edit rule").click();

  const firstErrors = [1, 2, 2, 1, 4, 1, 1, 1, 2, 1, 2, 1, 3, 5, 1, 3, 1];
  const choices = ["a.symbol", "==", 0, "and", "==", "either", "arg_min", "F", "either", 8, "arg_max", "-", "and", ">=", "count", "<", 16];
  for (const [i, choice] of choices.entries()) {
    await enter(i);
    assert((await submit()).includes("First difference at revision " + firstErrors[i]));
    await answer.selectOption(String(choice));
    const stored = page.waitForResponse(r => r.url().endsWith("/text/rattle.case" + i + ".gkql.json"));
    await get("button", "Apply setting").click();
    assert((await (await stored).json()).ok);
    const message = await submit();
    assert.match(message, /All revisions match\./);
    assert.equal(await panel.getByRole("button", { name: /Pass$/ }).count(), 7);
    console.log(i, "passed all seven revisions", browser.version());
    if (i === 16) await shot("rattle-success");
  }
  assert.deepEqual(errors, []);
} catch (e) {
  if (page) { console.log((await page.locator("body").innerText()).slice(0, 850)); await page.screenshot({ path: resolve(output, "rattle-failed.png") }); }
  throw e;
} finally {
  clearTimeout(warning);
  await browser?.close();
  await vite.close();
}
